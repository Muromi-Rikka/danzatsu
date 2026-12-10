import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AgentStateMachine,
  type MachineState,
  type MachineTransition,
} from "./agent-state-machine";

const STATES: MachineState[] = [
  {
    id: "plan",
    label: "Planning",
    color: "#8b5cf6",
    tools: [{ name: "Linear", what: "the task" }],
    visits: 3,
    time: 6000,
  },
  {
    id: "tool",
    label: "Calling tool",
    color: "#0ea5e9",
    tools: [{ name: "GitHub", what: "search_code" }],
    visits: 2,
    time: 9000,
  },
  { id: "ask", label: "Waiting for you", kind: "waiting", col: 1, row: 1 },
  { id: "done", label: "Done", kind: "final", col: 2 },
];

const TRANSITIONS: MachineTransition[] = [
  { from: "plan", to: "tool", label: "needs data", count: 2 },
  { from: "tool", to: "tool", label: "timeout, retry", count: 1 },
  { from: "tool", to: "plan", label: "not enough", count: 1 },
  { from: "plan", to: "ask", label: "needs approval" },
  { from: "ask", to: "tool", label: "approved" },
  { from: "tool", to: "done", label: "answered" },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentStateMachine> {
  const fixture = TestBed.createComponent(AgentStateMachine);
  fixture.componentRef.setInput("states", STATES);
  fixture.componentRef.setInput("transitions", TRANSITIONS);
  fixture.componentRef.setInput("current", "tool");
  fixture.componentRef.setInput("agent", { name: "Atlas", model: "Opus 5.5" });
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentStateMachine>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<AgentStateMachine>, name: string): HTMLElement {
  const match = [...root(fixture).querySelectorAll<HTMLElement>("button")].find(
    (item) => item.getAttribute("aria-label") === name,
  );
  expect(match, `button "${name}"`).toBeDefined();
  return match!;
}

function card(fixture: ComponentFixture<AgentStateMachine>): HTMLElement | null {
  return root(fixture).querySelector(".ui-asmc__card");
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentStateMachine", () => {
  it("names every state with its visits and time", () => {
    const fixture = mount();

    expect(root(fixture).querySelector("section")).toHaveAttribute("aria-label", "Atlas – states");
    expect(button(fixture, "Planning, entered 3 times, 6s")).toBeInTheDocument();
    expect(
      button(fixture, "Calling tool – current state, entered 2 times, 9s"),
    ).toBeInTheDocument();
    expect(button(fixture, "Done, not reached yet")).toBeInTheDocument();
  });

  it("labels every count with its trigger and how often it fired", () => {
    const fixture = mount();

    expect(button(fixture, "needs data: Planning to Calling tool, 2 times")).toBeInTheDocument();
    expect(
      button(fixture, "timeout, retry: Calling tool to Calling tool, 1 time"),
    ).toBeInTheDocument();
    expect(
      button(fixture, "needs approval: Planning to Waiting for you, never"),
    ).toBeInTheDocument();
    expect(root(fixture).textContent).toContain("0×");
  });

  it("announces where the agent is now", () => {
    const fixture = mount();

    expect(root(fixture).querySelector('[role="status"]')!.textContent!.trim()).toBe(
      "Running · Calling tool",
    );
  });

  it("says Done when the run ends in a final state", () => {
    const fixture = mount({ current: "done" });

    const status = root(fixture).querySelector('[role="status"]')!;
    expect(status.textContent!.trim()).toBe("Done");
    expect(status.textContent).not.toContain("·");
  });

  it("opens a state card with its timing and where it leads", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(button(fixture, "Calling tool – current state, entered 2 times, 9s"));
    fixture.detectChanges();

    const dialog = card(fixture)!;
    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.getAttribute("aria-label")).toBe("Calling tool");
    expect(dialog.textContent).toContain("9s");
    expect(dialog.textContent).toContain("timeout, retry");
  });

  it("places the card beside its trigger", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(button(fixture, "Planning, entered 3 times, 6s"));
    const dialog = card(fixture)!;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog.dataset.side).toBe("below");
    });
    expect(dialog.style.left).not.toBe("");
    expect(dialog.style.top).not.toBe("");
  });

  it("closes a card with Escape and gives focus back", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const trigger = button(fixture, "Planning, entered 3 times, 6s");
    await user.click(trigger);
    fixture.detectChanges();
    expect(card(fixture)?.getAttribute("aria-label")).toBe("Planning");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(card(fixture)).toBeNull();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(trigger).toHaveFocus();
    });
  });

  it("approves and rejects the waiting state the agent sits in", async () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(AgentStateMachine);
    fixture.componentInstance.onApprove.subscribe(onApprove);
    fixture.componentInstance.onReject.subscribe(onReject);
    fixture.componentRef.setInput("states", STATES);
    fixture.componentRef.setInput("transitions", TRANSITIONS);
    fixture.componentRef.setInput("current", "ask");
    fixture.componentRef.setInput("agent", { name: "Atlas", model: "Opus 5.5" });
    fixture.detectChanges();

    const trigger = button(fixture, "Waiting for you – current state, not reached yet");
    await user.click(trigger);
    fixture.detectChanges();
    const approve = root(fixture).querySelector<HTMLElement>(
      ".ui-asmc__card .ui-asmc__btn--primary",
    )!;
    await user.click(approve);
    fixture.detectChanges();
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "ask" }));
    expect(card(fixture)).toBeNull();

    await user.click(trigger);
    fixture.detectChanges();
    const reject = root(fixture).querySelector<HTMLElement>(
      ".ui-asmc__card .ui-asmc__btn:not(.ui-asmc__btn--primary)",
    )!;
    await user.click(reject);
    fixture.detectChanges();
    expect(onReject).toHaveBeenCalledWith(expect.objectContaining({ id: "ask" }));
    expect(card(fixture)).toBeNull();
  });

  it("shows a card for a transition and reports the selection", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(AgentStateMachine);
    fixture.componentInstance.onSelect.subscribe(onSelect);
    fixture.componentRef.setInput("states", STATES);
    fixture.componentRef.setInput("transitions", TRANSITIONS);
    fixture.componentRef.setInput("current", "tool");
    fixture.detectChanges();

    await user.click(button(fixture, "needs approval: Planning to Waiting for you, never"));
    fixture.detectChanges();

    const dialog = card(fixture)!;
    expect(dialog.getAttribute("aria-label")).toBe("needs approval");
    expect(dialog.textContent).toContain("Waiting for you");
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        transition: expect.objectContaining({ label: "needs approval" }),
      }),
    );
  });
});
