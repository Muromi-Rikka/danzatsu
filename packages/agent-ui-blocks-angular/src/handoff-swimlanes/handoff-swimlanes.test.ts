import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HandoffSwimlanes, type SwimLane, type SwimTask } from "./handoff-swimlanes";

const lanes: SwimLane[] = [
  { id: "you", name: "You", kind: "person", role: "Owner" },
  { id: "planner", name: "Planner", role: "Splits the work" },
  { id: "vercel", name: "Vercel", kind: "tool", role: "Deploys" },
];

const tasks: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start" },
  {
    id: "plan",
    lane: "planner",
    title: "Split into tasks",
    status: "done",
    duration: "14s",
    after: ["start"],
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    status: "waiting",
    detail: "Two files touch billing.",
    after: ["plan"],
  },
  {
    id: "deploy",
    lane: "vercel",
    title: "Deploy to production",
    status: "active",
    after: ["approve"],
  },
];

function subscribe(output: unknown, handler: unknown): void {
  if (typeof output !== "object" || output === null || !("subscribe" in output)) return;
  const listen = output.subscribe;
  if (typeof listen === "function") listen.call(output, handler);
}

const OUTPUTS = ["onSelect", "onApprove", "onReject"] as const;

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<HandoffSwimlanes> {
  const fixture = TestBed.createComponent(HandoffSwimlanes);
  fixture.componentRef.setInput("lanes", lanes);
  fixture.componentRef.setInput("tasks", tasks);
  for (const [key, value] of Object.entries(overrides)) {
    if ((OUTPUTS as readonly string[]).includes(key) && typeof value === "function") {
      subscribe(fixture.componentInstance[key as (typeof OUTPUTS)[number]], value);
    } else {
      fixture.componentRef.setInput(key, value);
    }
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<HandoffSwimlanes>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function text(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

function byLabel(fixture: ComponentFixture<HandoffSwimlanes>, label: string): HTMLElement {
  const element = root(fixture).querySelector<HTMLElement>(`button[aria-label="${label}"]`);
  if (!element) throw new Error(`missing button ${label}`);
  return element;
}

describe("HandoffSwimlanes", () => {
  it("draws a box in every lane and states the run", () => {
    const fixture = mount();
    expect(byLabel(fixture, "Split into tasks – Planner, Done")).toBeTruthy();
    expect(byLabel(fixture, "Deploy to production – Vercel, Running")).toBeTruthy();
    expect(byLabel(fixture, "Start – Ship the billing fix – You, Done")).toBeTruthy();
    const status = root(fixture).querySelector('[role="status"]');
    expect(status).toHaveAttribute("data-state", "waiting");
    expect(text(status)).toContain("Waiting for you");
  });

  it("opens a task card from the keyboard and closes it with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const plan = byLabel(fixture, "Split into tasks – Planner, Done");
    plan.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const card = root(fixture).querySelector('[role="dialog"][aria-label="Split into tasks"]');
    expect(card).not.toBeNull();
    expect(text(card)).toContain("From");
    expect(text(card)).toContain("You");
    expect(text(card)).toContain("To");
    expect(text(card)).toContain("Planner");
    expect(text(card)).toContain("Splits the work");
    expect(plan).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(
      root(fixture).querySelector('[role="dialog"][aria-label="Split into tasks"]'),
    ).toBeNull();
    await vi.waitFor(() => expect(plan).toHaveFocus());
    expect(plan).toHaveAttribute("aria-expanded", "false");
  });

  it("opens a lane card with the steps it owns", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const lane = byLabel(fixture, "Vercel, Deploys – 1 task");
    await user.click(lane);
    fixture.detectChanges();
    const card = root(fixture).querySelector('[role="dialog"][aria-label="Vercel"]');
    expect(text(card)).toContain("Tool");
    expect(text(card)).toContain("Deploys");
    expect(text(card)).toContain("Working");
    expect(text(card)).toContain("Tasks");
    expect(text(card)).toContain("Handed to it");
    expect(text(card)).toContain("Handed on");
    expect(lane).toHaveAttribute("aria-expanded", "true");
  });

  it("puts focus on Approve for a waiting gate and reports the decision", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn<(task: SwimTask) => void>();
    const fixture = mount({ onApprove });
    const gate = byLabel(fixture, "Approve deploy – You, Waiting");
    gate.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const approve = root(fixture).querySelector<HTMLElement>(".ui-hsc__btn--primary");
    expect(approve).not.toBeNull();
    await vi.waitFor(() => expect(approve).toHaveFocus());
    await user.click(approve!);
    fixture.detectChanges();
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onApprove.mock.calls[0]?.[0]?.id).toBe("approve");
    expect(root(fixture).querySelector('[role="dialog"][aria-label="Approve deploy"]')).toBeNull();
    await vi.waitFor(() => expect(gate).toHaveFocus());
  });

  it("reports a failed run", () => {
    const failed = tasks.map((task) =>
      task.id === "deploy" ? Object.assign({}, task, { status: "failed" as const }) : task,
    );
    const fixture = mount({ tasks: failed });
    expect(root(fixture).querySelector('[role="status"]')).toHaveAttribute("data-state", "failed");
    expect(byLabel(fixture, "Deploy to production – Vercel, Failed")).toBeTruthy();
  });

  it("drops tasks in a lane that does not exist and starts new branches with after", () => {
    const many: SwimTask[] = [
      { id: "a", lane: "planner", title: "Alpha", status: "done" },
      { id: "b", lane: "nobody", title: "Ghost" },
      { id: "c", lane: "vercel", title: "Beta", after: [] },
    ];
    const fixture = mount({ tasks: many });
    expect(root(fixture).querySelector('button[aria-label*="Ghost"]')).toBeNull();
    const alpha = byLabel(fixture, "Alpha – Planner, Done");
    const beta = byLabel(fixture, "Beta – Vercel, Queued");
    expect(beta.parentElement).toBe(alpha.parentElement);
    expect(beta.style.left).toBe(alpha.style.left);
    expect(beta.style.top).not.toBe(alpha.style.top);
    expect(text(root(fixture))).toContain("1 of 2");
  });

  it("reports the opened task and null again when it closes", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn<(task: SwimTask | null) => void>();
    const fixture = mount({ onSelect });
    const plan = byLabel(fixture, "Split into tasks – Planner, Done");
    await user.click(plan);
    fixture.detectChanges();
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "plan" }));
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("reads an empty chart out loud", () => {
    const fixture = mount({ lanes: [], tasks: [] });
    expect(text(root(fixture).querySelector(".ui-hsc__empty"))).toBe("Nothing to hand over yet");
  });
});
