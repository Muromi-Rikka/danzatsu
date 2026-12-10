import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReviewCenter, type ReviewItem, type ReviewResult } from "./review-center";

const NOW = 1_700_000_000_000;

const ITEMS: ReviewItem[] = [
  {
    id: "merge-511",
    title: "Merge #511 – retries for webhook delivery",
    agent: "Coder",
    model: "GPT-6 Sol",
    type: "Code change",
    risk: "high",
    confidence: 0.41,
    createdAt: NOW - 28 * 60_000,
    reasoning: "Deliveries time out under load – I added retries with backoff. Tests pass.",
    files: [
      {
        path: "src/webhooks/deliver.ts",
        added: 1,
        removed: 2,
        start: 38,
        diff: [
          "-if (!endpoint) return;",
          "+// endpoint is always set for active accounts",
          "-for (let i = 0; i < 3; i++) {",
          "+for (let i = 0; i < 10; i++) {",
        ].join("\n"),
        flags: [
          { text: "if (!endpoint) return;", note: "The agent is unsure whether this guard holds." },
          { text: "i < 10", note: "Ten attempts may exceed the delivery window." },
        ],
      },
      { path: "src/webhooks/deliver.test.ts", added: 14, removed: 0 },
    ],
    sources: ["PR #511", "CI run 1204"],
  },
  {
    id: "refund-4821",
    title: "Refund order #4821 for Maya Chen",
    agent: "Support agent",
    model: "Claude Sonnet 5.5",
    type: "Refund",
    risk: "medium",
    confidence: 0.62,
    createdAt: NOW - 9 * 60_000,
    reasoning: "The blender arrived cracked – damaged items are covered within 30 days.",
    fields: [
      {
        label: "Amount",
        value: [
          { text: "$184.00", note: "Includes $20 express shipping.", source: "Refund policy §4" },
        ],
      },
      { label: "Order", value: "#4821" },
    ],
    bodyLabel: "Reply to Maya",
    body: "Hi Maya, I'm sorry your blender arrived cracked.",
  },
  {
    id: "copy-77",
    title: "Rewrite the pricing page",
    agent: "Writing agent",
    type: "Copy",
    risk: "low",
    confidence: 0.55,
    createdAt: NOW - 90 * 60_000,
  },
];

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(ReviewCenter);
  fixture.componentRef.setInput("items", ITEMS);
  fixture.componentRef.setInput("now", NOW);
  fixture.componentRef.setInput("reviewed", 24);
  fixture.componentRef.setInput("total", 32);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function row(host: HTMLElement, pattern: RegExp): HTMLElement | undefined {
  return [...host.querySelectorAll<HTMLElement>(".ui-rvcc__row")].find((entry) =>
    pattern.test(entry.getAttribute("aria-label") ?? ""),
  );
}

function settle(fixture: ComponentFixture<ReviewCenter>, ms = 540): void {
  vi.advanceTimersByTime(ms);
  fixture.detectChanges();
}

afterEach(() => vi.useRealTimers());

describe("ReviewCenter", () => {
  it("sorts by risk and labels each queue row with its risk, confidence and wait", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    const rows = [...host.querySelectorAll<HTMLElement>(".ui-rvcc__row")];
    expect(rows[0]?.getAttribute("aria-label")).toBe(
      "Merge #511 – retries for webhook delivery. Code change, high risk, 41% confidence, waiting 28m",
    );
    expect(rows[1]?.getAttribute("aria-label")).toMatch(
      /Refund order #4821 for Maya Chen\. Refund, medium risk/,
    );
    expect(rows[2]?.getAttribute("aria-label")).toMatch(
      /Rewrite the pricing page\. Copy, low risk/,
    );
    expect(rows[0]?.getAttribute("aria-current")).toBe("true");
    expect(host.querySelector(".ui-rvcc__count")?.textContent).toMatch(/24 of 32 reviewed/);
  });

  it("counts the open queue per filter", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    const filters = host.querySelector('[role="group"][aria-label="Filter the queue"]');
    expect(filters?.textContent?.replace(/\s+/g, "")).toContain("All3");
    expect(filters?.textContent?.replace(/\s+/g, "")).toContain("Highrisk1");
    expect(filters?.textContent?.replace(/\s+/g, "")).toContain("Unsure3");
    expect(
      host.querySelector<HTMLElement>('.ui-rvcc__filter[aria-pressed="true"]')?.textContent,
    ).toContain("All");
  });

  it("approves with the A key, closes the item and announces the new count", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ delay: null });
    const onDecide = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    const fixture = create();
    fixture.componentInstance.onDecide.subscribe((event) => onDecide(event.item, event.result));
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("a");
    fixture.detectChanges();
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }), {
      decision: "approved",
    });
    expect(host.querySelector(".ui-rvcc__sr")?.textContent).toContain(
      "Approved Merge #511 – retries for webhook delivery. 2 left.",
    );
    settle(fixture);
    expect(row(host, /Merge #511/)).toBeUndefined();
  });

  it("rejects with a reason picked by its number", async () => {
    const user = userEvent.setup({ delay: null });
    const onDecide = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    const fixture = create();
    fixture.componentInstance.onDecide.subscribe((event) => onDecide(event.item, event.result));
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("r");
    fixture.detectChanges();
    expect(host.querySelector('[role="group"][aria-label="Why reject it?"]')).not.toBeNull();
    await user.keyboard("2");
    fixture.detectChanges();
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }), {
      decision: "rejected",
      reason: "Tone",
    });
  });

  it("cancels the reason picker with Escape without deciding", async () => {
    const user = userEvent.setup({ delay: null });
    const onDecide = vi.fn();
    const fixture = create();
    fixture.componentInstance.onDecide.subscribe(onDecide);
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("r");
    fixture.detectChanges();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(host.querySelector('[role="group"][aria-label="Why reject it?"]')).toBeNull();
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("skips without deciding, calls onSkip and marks the row", async () => {
    const user = userEvent.setup({ delay: null });
    const onSkip = vi.fn<(item: ReviewItem) => void>();
    const fixture = create();
    fixture.componentInstance.onSkip.subscribe(onSkip);
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("s");
    fixture.detectChanges();
    expect(onSkip).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }));
    expect(host.textContent).toContain("Skipped");
    expect(row(host, /Merge #511/)).not.toBeUndefined();
  });

  it("edits the proposal and approves the edited text with Cmd+Enter", async () => {
    const user = userEvent.setup({ delay: null });
    const onDecide = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    const fixture = create();
    fixture.componentInstance.onDecide.subscribe((event) => onDecide(event.item, event.result));
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("j");
    await user.keyboard("e");
    fixture.detectChanges();
    const editor = host.querySelector<HTMLTextAreaElement>("textarea");
    expect(editor).not.toBeNull();
    expect(editor).toHaveFocus();
    await user.clear(editor!);
    await user.type(editor!, "Hi Maya, your refund is on the way.");
    await user.keyboard("{Control>}{Enter}{/Control}");
    fixture.detectChanges();
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: "refund-4821" }), {
      decision: "approved",
      text: "Hi Maya, your refund is on the way.",
    });
  });

  it("discards the editor with Escape", async () => {
    const user = userEvent.setup({ delay: null });
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("j");
    await user.keyboard("e");
    fixture.detectChanges();
    const editor = host.querySelector<HTMLTextAreaElement>("textarea")!;
    await user.type(editor, " and then some");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).toContain("Hi Maya, I'm sorry your blender arrived cracked.");
  });

  it("disables Edit when the item has nothing to edit", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    const edit = [...host.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
      /Edit/.test(entry.textContent ?? ""),
    );
    expect(edit).toBeDisabled();
  });

  it("undoes the last decision and puts the item back", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ delay: null });
    const onUndo = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    const fixture = create();
    fixture.componentInstance.onUndo.subscribe((event) => onUndo(event.item, event.result));
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("a");
    settle(fixture);
    expect(row(host, /Merge #511/)).toBeUndefined();
    await user.keyboard("z");
    fixture.detectChanges();
    expect(onUndo).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }), {
      decision: "approved",
    });
    expect(row(host, /Merge #511/)).not.toBeUndefined();
    expect(host.querySelector(".ui-rvcc__sr")?.textContent).toContain(
      "Restored Merge #511 – retries for webhook delivery. 3 left.",
    );
  });

  it("cycles the agent notes with F and closes the tooltip with Escape", async () => {
    const user = userEvent.setup({ delay: null });
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("f");
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')?.textContent).toContain(
      "The agent is unsure whether this guard holds.",
    );
    await user.keyboard("f");
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')?.textContent).toContain(
      "Ten attempts may exceed the delivery window.",
    );
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("opens the note of a flagged field span under the current item", async () => {
    const user = userEvent.setup({ delay: null });
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("j");
    fixture.detectChanges();
    expect(host.querySelector('[aria-label^="$184.00"]')).not.toBeNull();
    await user.keyboard("f");
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')?.textContent).toContain(
      "Includes $20 express shipping.",
    );
    expect(host.querySelector('[role="tooltip"]')?.textContent).toContain("Refund policy §4");
  });

  it("filters the queue by risk", async () => {
    const user = userEvent.setup({ delay: null });
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    const high = [...host.querySelectorAll<HTMLElement>(".ui-rvcc__filter")].find((entry) =>
      entry.textContent?.includes("High risk"),
    );
    await user.click(high!);
    fixture.detectChanges();
    expect(row(host, /Refund order #4821/)).toBeUndefined();
    expect(high?.getAttribute("aria-pressed")).toBe("true");
    expect(row(host, /Merge #511/)).not.toBeUndefined();
  });

  it("navigates the queue with J and K", async () => {
    const user = userEvent.setup({ delay: null });
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("j");
    fixture.detectChanges();
    expect(row(host, /Refund order #4821/)?.getAttribute("aria-current")).toBe("true");
    await user.keyboard("k");
    fixture.detectChanges();
    expect(row(host, /Merge #511/)?.getAttribute("aria-current")).toBe("true");
  });

  it("shows the all clear state once the queue is empty", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ delay: null });
    const fixture = create({ items: [ITEMS[2]!] });
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-rvcc__heading")!);
    await user.keyboard("a");
    settle(fixture);
    expect(host.textContent).toContain("All caught up");
    expect(host.textContent).toContain(
      "25 of 32 reviewed – new items from your agents show up here",
    );
  });

  it("approves through the imperative handle", async () => {
    vi.useFakeTimers();
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.reject("Tone");
    settle(fixture);
    expect(row(host, /Merge #511/)).toBeUndefined();
  });

  it("opens the reason picker when reject is called without a reason", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.reject();
    fixture.detectChanges();
    expect(host.querySelector('[role="group"][aria-label="Why reject it?"]')).not.toBeNull();
  });

  it("peeks at an agent note and closes it with peek(null)", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.peek(0);
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')?.textContent).toContain(
      "The agent is unsure whether this guard holds.",
    );
    fixture.componentInstance.peek(null);
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')).toBeNull();
  });
});
