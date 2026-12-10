import { TestBed } from "@angular/core/testing";
import { describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import {
  acceptSuggestion,
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorSuggestion,
} from "./agent-cursors";

const blocks: CursorBlock[] = [
  { id: "title", kind: "title" as const, text: "Launch brief" },
  { id: "why", kind: "paragraph" as const, text: "Revenue per seat rises by 38%." },
  { id: "code", kind: "code" as const, text: "atlas migrate --dry-run" },
  {
    id: "owners",
    kind: "table" as const,
    rows: [
      [
        { id: "h0", text: "Area" },
        { id: "h1", text: "Owner" },
      ],
      [
        { id: "c0", text: "Meters", tone: "blue" as const },
        { id: "c1", text: "Platform" },
      ],
    ],
  },
];

const suggestions: CursorSuggestion[] = [
  {
    id: "s-1",
    agent: "researcher",
    block: "why",
    at: 8,
    insert: " year over year",
    note: "Say which year.",
  },
  { id: "s-2", agent: "writer", block: "why", at: 20, remove: 2 },
];

const agents: CursorAgent[] = [
  { id: "researcher", name: "Researcher", cost: 0.14 },
  { id: "writer", name: "Writer" },
];

const baseComments = [{ id: "c-1", agent: "writer", block: "why", at: 0, text: "Which year?" }];

function draw(
  extra: {
    suggestions?: CursorSuggestion[];
    comments?: typeof baseComments;
    height?: number;
    tab?: string | null;
    cursors?: Record<
      string,
      {
        block: string;
        at?: number;
        select?: number;
        doing?: string;
        typing?: boolean;
        point?: string;
        in?: string;
      } | null
    >;
  } = {},
) {
  TestBed.configureTestingModule({ imports: [AgentCursors] });
  const fixture = TestBed.createComponent(AgentCursors);
  fixture.componentRef.setInput("agents", agents);
  fixture.componentRef.setInput("blocks", blocks);
  fixture.componentRef.setInput("suggestions", extra.suggestions ?? suggestions);
  fixture.componentRef.setInput("comments", extra.comments ?? baseComments);
  fixture.componentRef.setInput(
    "cursors",
    extra.cursors ?? {
      researcher: { block: "why", at: 8, select: 4, doing: "Checking" },
    },
  );
  fixture.componentRef.setInput("tabs", [
    { id: "brief", label: "Brief" },
    { id: "notes", label: "Notes" },
  ]);
  if (extra.tab !== null) fixture.componentRef.setInput("tab", extra.tab ?? "brief");
  fixture.componentRef.setInput("title", "Launch brief");
  if (extra.height !== undefined) fixture.componentRef.setInput("height", extra.height);
  fixture.detectChanges();
  return fixture;
}

function chipOf(root: HTMLElement, pattern: RegExp): HTMLSpanElement {
  const chip = [...root.querySelectorAll<HTMLSpanElement>('span[role="button"]')].find((entry) =>
    pattern.test(entry.getAttribute("aria-label") ?? ""),
  );
  if (!chip) throw new Error("missing suggestion chip");
  return chip;
}

function textButton(root: HTMLElement, name: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => (entry.textContent ?? "").trim() === name,
  );
  if (!button) throw new Error(`missing button: ${name}`);
  return button;
}

describe("AgentCursors", () => {
  it("renders the document chrome and the blocks", () => {
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-acuc")).toBeTruthy();
    expect(root.querySelector('[role="tablist"][aria-label="Documents"]')).toBeTruthy();
    expect(
      root.querySelector('[role="tab"]')?.ownerDocument.querySelectorAll('[role="tab"]').length,
    ).toBe(2);
    const notes = [...root.querySelectorAll<HTMLElement>('[role="tab"]')].find(
      (entry) => (entry.textContent ?? "").trim() === "Notes",
    );
    expect(notes?.getAttribute("aria-selected")).toBe("false");
    expect(root.querySelector("h1")?.textContent).toContain("Launch brief");
    const prose = root.querySelector(".ui-acuc__text")?.textContent ?? "";
    expect(prose).toContain("Revenue ");
    expect(prose).toContain("per seat rises by 38%.");
    expect(root.querySelector(".ui-acuc__code")?.textContent?.trim()).toBe(
      "atlas migrate --dry-run",
    );
    expect(root.querySelector("table.ui-acuc__table")).toBeTruthy();
    expect(root.querySelector('[data-tone="blue"]')?.textContent).toBe("Meters");
  });

  it("marks the followed agent and reports changes", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onFollowingChange = vi.fn();
    fixture.componentInstance.onFollowingChange.subscribe(onFollowingChange);
    const face = [...root.querySelectorAll<HTMLButtonElement>(".ui-acuc__face")].find(
      (entry) => entry.getAttribute("aria-label") === "Researcher, Checking",
    );
    if (!face) throw new Error("missing face");
    expect(face.getAttribute("aria-pressed")).toBe("false");
    await user.click(face);
    fixture.detectChanges();
    expect(face.getAttribute("aria-pressed")).toBe("true");
    expect(onFollowingChange).toHaveBeenCalledWith("researcher");
    await user.click(face);
    fixture.detectChanges();
    expect(onFollowingChange).toHaveBeenLastCalledWith(null);
  });

  it("accepts a suggestion from its inline chip", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onAccept = vi.fn();
    fixture.componentInstance.onAccept.subscribe(onAccept);
    await user.click(chipOf(root, /Researcher suggests adding: *year over year/));
    fixture.detectChanges();
    const drawer = root.querySelector('[role="dialog"][aria-label="Researcher suggestion"]');
    expect(drawer?.textContent).toContain("Say which year.");
    await user.click(textButton(root, "Accept"));
    fixture.detectChanges();
    expect(onAccept).toHaveBeenCalledWith(suggestions[0]);
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it("opens a suggestion with the keyboard and closes it with Escape", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const chip = chipOf(root, /Researcher suggests adding: *year over year/);
    chip.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"][aria-label="Researcher suggestion"]')).toBeTruthy();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(chip);
  });

  it("rejects a suggestion", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onReject = vi.fn();
    fixture.componentInstance.onReject.subscribe(onReject);
    await user.click(chipOf(root, /Researcher suggests adding: *year over year/));
    fixture.detectChanges();
    await user.click(textButton(root, "Reject"));
    fixture.detectChanges();
    expect(onReject).toHaveBeenCalledWith(suggestions[0]);
  });

  it("accepts every suggestion at once", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onAcceptAll = vi.fn();
    fixture.componentInstance.onAcceptAll.subscribe(onAcceptAll);
    fixture.detectChanges();
    await user.click(textButton(root, "Accept all"));
    expect(onAcceptAll).toHaveBeenCalledTimes(1);
  });

  it("switches tabs and resolves a comment", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onTabChange = vi.fn();
    const onResolveComment = vi.fn();
    fixture.componentInstance.onTabChange.subscribe(onTabChange);
    fixture.componentInstance.onResolveComment.subscribe(onResolveComment);
    fixture.detectChanges();
    const notes = [...root.querySelectorAll<HTMLElement>('[role="tab"]')].find(
      (entry) => (entry.textContent ?? "").trim() === "Notes",
    );
    if (!notes) throw new Error("missing Notes tab");
    await user.click(notes);
    fixture.detectChanges();
    expect(onTabChange).toHaveBeenCalledWith("notes");
    const pin = root.querySelector<HTMLButtonElement>(".ui-acuc__pin-hit");
    expect(pin?.getAttribute("aria-label")).toBe("Writer commented: Which year?");
    expect(pin?.getAttribute("aria-expanded")).toBe("false");
    await user.click(root.querySelector<HTMLButtonElement>(".ui-acuc__resolve")!);
    expect(onResolveComment).toHaveBeenCalledWith(baseComments[0]);
  });

  it("moves between tabs with the arrow keys", async () => {
    const user = userEvent.setup();
    const fixture = draw({ tab: null });
    const root = fixture.nativeElement as HTMLElement;
    const onTabChange = vi.fn();
    fixture.componentInstance.onTabChange.subscribe(onTabChange);
    const doc = [...root.querySelectorAll<HTMLElement>('[role="tab"]')].find(
      (entry) => (entry.textContent ?? "").trim() === "Brief",
    );
    if (!doc) throw new Error("missing Brief tab");
    doc.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(onTabChange).toHaveBeenLastCalledWith("notes");
    const notes = [...root.querySelectorAll<HTMLElement>('[role="tab"]')].find(
      (entry) => (entry.textContent ?? "").trim() === "Notes",
    );
    expect(notes?.getAttribute("aria-selected")).toBe("true");
  });

  it("writes a reply to a comment", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onReply = vi.fn();
    fixture.componentInstance.onReply.subscribe(onReply);
    fixture.detectChanges();
    const reply = root.querySelector<HTMLInputElement>('input[placeholder="Reply…"]');
    if (!reply) throw new Error("missing reply input");
    await user.type(reply, "Last year{Enter}");
    fixture.detectChanges();
    expect(onReply).toHaveBeenCalledWith({ comment: baseComments[0], text: "Last year" });
    expect(reply.value).toBe("");
  });

  it("applies the height and the fade mask", () => {
    const fixture = draw({ height: 420 });
    const root = fixture.nativeElement as HTMLElement;
    const surface = root.querySelector<HTMLElement>(".ui-acuc");
    expect(surface?.hasAttribute("data-fade")).toBe(true);
    expect(surface?.style.getPropertyValue("--ui-acuc-height")).toBe("420px");
  });

  it("has no suggestion chrome when there is nothing to review", () => {
    const fixture = draw({ suggestions: [] });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-acuc__all")).toBeNull();
    expect(root.querySelector(".ui-acuc__ins")).toBeNull();
  });

  it("shifts the suggestions that follow in the same block", () => {
    const next = acceptSuggestion(blocks, suggestions, "s-1");
    expect(next.blocks.find((block) => block.id === "why")?.text).toBe(
      "Revenue  year over yearper seat rises by 38%.",
    );
    expect(next.suggestions).toEqual([{ ...suggestions[1], at: 35 }]);
  });

  it("removes the accepted suggestion and leaves other blocks alone", () => {
    const next = acceptSuggestion(blocks, suggestions, "s-2");
    expect(next.suggestions.map((entry) => entry.id)).toEqual(["s-1"]);
    expect(next.blocks.find((block) => block.id === "why")?.text).toBe(
      "Revenue per seat ris by 38%.",
    );
    expect(next.blocks[0]).toBe(blocks[0]);
  });
});
