import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApprovalGates, type ApprovalDecisionEvent, type ApprovalGate } from "./approval-gates";

const GATES: ApprovalGate[] = [
  {
    id: "migrate",
    agent: "Coder",
    kind: "tool",
    action: "Run the database migration",
    reason: "Writes to the production database",
    status: "approved",
    at: "6m ago",
    input: '{ "migration": "2026_11_05_add_seat_prices" }',
  },
  {
    id: "prices",
    agent: "Coder",
    logo: "claude",
    kind: "file",
    action: "Change prices in pricing.ts",
    reason: "Changes what customers pay from Monday",
    status: "open",
    at: "1m ago",
    diff: [
      {
        file: "src/billing/pricing.ts",
        lines: [
          { type: "same", text: "export const plans = {" },
          { type: "del", text: 'pro: { seat: 8, currency: "usd" },' },
          { type: "add", text: 'pro: { seat: 10, currency: "usd" },' },
        ],
      },
    ],
    context: ["Migration approved", "Checkout tests passed"],
    files: ["src/billing/pricing.ts"],
    holds: ["Deploy to production", "Post to #launch"],
  },
  {
    id: "email",
    agent: "Writer",
    kind: "message",
    action: "Email 1,284 trial users",
    reason: "Goes out to customers",
    status: "open",
    input: "Subject: What's new\n\nHi there…",
  },
  {
    id: "deploy",
    agent: "Deployer",
    kind: "tool",
    action: "Deploy to production",
    reason: "Irreversible",
    status: "edited",
    at: "2m ago",
  },
];

function create(
  gates: ApprovalGate[] = GATES,
  inputs: Record<string, unknown> = {},
): ComponentFixture<ApprovalGates> {
  const fixture = TestBed.createComponent(ApprovalGates);
  fixture.componentRef.setInput("gates", gates);
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function button(root: HTMLElement, text: string): HTMLElement | undefined {
  return [...root.querySelectorAll("button")].find((item) =>
    (item.textContent ?? "").trim().includes(text),
  );
}

function buttonAll(root: HTMLElement, text: string): HTMLElement[] {
  return [...root.querySelectorAll("button")].filter((item) =>
    (item.textContent ?? "").trim().includes(text),
  );
}

describe("ApprovalGates", () => {
  it("puts the first open request on top with its diff, holds and the decided list", () => {
    const fixture = create(GATES, { task: "Launch the new pricing page", live: true });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-gatec")).toHaveAttribute("data-state", "waiting");
    expect(root.textContent).toContain("Launch the new pricing page");
    expect(root.querySelector(".ui-gatec__pill")?.textContent).toContain("Waiting on you");
    expect(root.querySelector("h3.ui-gatec__card-action")?.textContent).toContain(
      "Change prices in pricing.ts",
    );
    expect(root.textContent).toContain("Changes what customers pay from Monday");
    expect(root.querySelector(".ui-gatec__held")?.textContent).toContain("Deploy to production");

    expect(root.querySelectorAll(".ui-gatec__dl[data-type='ctx']")).toHaveLength(1);
    expect(root.querySelectorAll(".ui-gatec__dl[data-type='add']")).toHaveLength(1);
    expect(root.querySelectorAll(".ui-gatec__dl[data-type='del']")).toHaveLength(1);
    expect(root.textContent).toContain("Added:");
    expect(root.textContent).toContain("Removed:");

    expect(root.querySelector(".ui-gatec__stack")).toHaveAttribute(
      "aria-label",
      "2 requests waiting – 1 of 2",
    );
    expect(root.querySelector(".ui-gatec__page-n")?.textContent).toContain("1 of 2");

    const decided = button(root, "Run the database migration");
    expect(decided?.textContent).toContain("Approved");
    expect(button(root, "Deploy to production")?.textContent).toContain("Approved with changes");
    expect(root.querySelector(".ui-gatec__row-tag")).toBeNull();
  });

  it("approves the top request, announces it, promotes the next and focuses Approve", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const decided: ApprovalDecisionEvent[] = [];
    fixture.componentInstance.onDecide.subscribe((event) => decided.push(event));

    await user.click(button(root, "Approve")!);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(decided).toEqual([{ id: "prices", decision: "approved", value: undefined }]);
    expect(root.querySelector("h3.ui-gatec__card-action")?.textContent).toContain(
      "Email 1,284 trial users",
    );
    expect(root.querySelector('[role="status"]')?.textContent).toContain(
      "Approved: Change prices in pricing.ts. 1 request left",
    );
    expect(document.activeElement).toBe(root.querySelector("[data-approve]"));
  });

  it("edits with ⌘↵ and leaves editing with Esc back to Ask for changes", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const decided: ApprovalDecisionEvent[] = [];
    fixture.componentInstance.onDecide.subscribe((event) => decided.push(event));

    await user.click(button(root, "Ask for changes")!);
    fixture.detectChanges();
    const field = root.querySelector<HTMLTextAreaElement>("textarea.ui-gatec__edit");
    expect(field).toBeTruthy();
    expect(field).toHaveFocus();
    expect(root.querySelector(".ui-gatec__label")?.textContent).toContain("What should change?");
    expect(button(root, "Approve with changes")).toBeDisabled();

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector("textarea")).toBeNull();
    expect(button(root, "Ask for changes")).toHaveFocus();

    await user.click(button(root, "Ask for changes")!);
    fixture.detectChanges();
    await user.type(
      root.querySelector<HTMLTextAreaElement>("textarea")!,
      "Raise only the pro seat",
    );
    fixture.detectChanges();
    expect(button(root, "Approve with changes")).toBeEnabled();
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    fixture.detectChanges();

    expect(decided).toEqual([
      { id: "prices", decision: "edited", value: "Raise only the pro seat" },
    ]);
    expect(root.querySelector('[role="status"]')?.textContent).toContain(
      "Approved with changes: Change prices in pricing.ts. 1 request left",
    );
  });

  it("plays the card out when the parent decides the top request", () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput(
      "gates",
      GATES.map((gate): ApprovalGate =>
        gate.id === "prices" ? { ...gate, status: "approved" } : gate,
      ),
    );
    fixture.detectChanges();
    fixture.detectChanges();

    const leaving = root.querySelector(".ui-gatec__card--leaving");
    expect(leaving).toHaveAttribute("data-decision", "approved");
    expect(leaving?.textContent).toContain("Change prices in pricing.ts");
    expect(root.querySelector("h3.ui-gatec__card-action")?.textContent).toContain(
      "Email 1,284 trial users",
    );
  });

  it("rejects the top request and keeps it as the point where the run stopped", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const decided: ApprovalDecisionEvent[] = [];
    fixture.componentInstance.onDecide.subscribe((event) => decided.push(event));

    await user.click(button(root, "Reject")!);
    fixture.detectChanges();

    expect(decided).toEqual([{ id: "prices", decision: "rejected", value: undefined }]);
    expect(button(root, "Change prices in pricing.ts")?.textContent).toContain("Stopped the run");
  });

  it("moves between open requests with the arrows and focuses Approve", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    button(root, "Approve")!.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(root.querySelector("h3.ui-gatec__card-action")?.textContent).toContain(
      "Email 1,284 trial users",
    );
    expect(root.querySelector(".ui-gatec__stack")).toHaveAttribute("data-count", "2");
    expect(document.activeElement).toBe(root.querySelector("[data-approve]"));

    await user.keyboard("{ArrowLeft}");
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector("h3.ui-gatec__card-action")?.textContent).toContain(
      "Change prices in pricing.ts",
    );
    expect(document.activeElement).toBe(root.querySelector("[data-approve]"));
  });

  it("opens and closes a decided row with Enter and Space", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    const row = button(root, "Run the database migration")!;
    const fold = root.querySelector("#" + row.getAttribute("aria-controls"));
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");

    row.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveAttribute("data-open");
    expect(root.textContent).toContain("Writes to the production database");

    await user.keyboard(" ");
    fixture.detectChanges();
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");
  });

  it("folds the full context open and back", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    const more = button(root, "Full context")!;
    const fold = root.querySelector("#" + more.getAttribute("aria-controls"));
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");
    expect(root.querySelector(".ui-gatec__diff")).not.toHaveAttribute("data-full");

    await user.click(more);
    fixture.detectChanges();
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveAttribute("data-open");
    expect(root.textContent).toContain("Checkout tests passed");
    expect(root.textContent).toContain("Touches");
    expect(root.querySelector(".ui-gatec__diff")).toHaveAttribute("data-full");

    await user.click(more);
    fixture.detectChanges();
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");
  });

  it("shows one open request without a pager", () => {
    const fixture = create([GATES[0]!, GATES[3]!, { ...GATES[2]!, holds: undefined }], {
      task: "Launch",
    });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-gatec__pager")).toHaveAttribute("data-off");
    expect(root.querySelector(".ui-gatec__page-n")?.textContent).toContain("1 of 1");
    expect(root.querySelector(".ui-gatec__back")).toBeNull();
  });

  it("reads as running with nothing waiting while the run is live", () => {
    const fixture = create(
      GATES.filter((gate) => gate.status !== "open"),
      { live: true },
    );
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-gatec__pill")?.textContent).toContain("Running");
    expect(root.querySelector(".ui-gatec__empty-title")?.textContent).toContain(
      "Nothing waits for you",
    );
    expect(root.textContent).toContain("New requests show up here as the agents ask");
  });

  it("stops the empty card when a request was rejected and the run is over", () => {
    const fixture = create([{ ...GATES[3]!, status: "rejected" }]);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-gatec")).toHaveAttribute("data-state", "stopped");
    expect(root.querySelector(".ui-gatec__empty-mark")).toHaveAttribute("data-state", "stopped");
    expect(root.querySelector(".ui-gatec__empty-title")?.textContent).toContain("The run stopped");
    expect(root.textContent).toContain("was rejected – nothing after it runs");
    expect(root.textContent).toContain("Stopped at “Deploy to production”");
  });
});
