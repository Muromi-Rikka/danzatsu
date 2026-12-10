import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentTrail, type TrackStep } from "./agent-trail";

const NOW = 1_764_000_000_000;

const steps: TrackStep[] = [
  { id: "read", title: "Read the spec", state: "done", duration: 8000 },
  {
    id: "patch",
    title: "Patch the parser",
    state: "running",
    status: "Editing",
    startedAt: NOW - 21_000,
    substeps: Array.from({ length: 9 }, (_, index) => ({
      id: `s${index}`,
      title: `Substep ${index + 1}`,
      state:
        index < 7 ? ("done" as const) : index === 7 ? ("running" as const) : ("pending" as const),
      detail: `file-${index}.ts`,
    })),
  },
  { id: "merge", title: "Merge it", state: "waiting", gate: true, ask: "Ship it to main?" },
  { id: "pr", title: "Open a pull request", state: "pending", gate: true },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentTrail> {
  const fixture = TestBed.createComponent(AgentTrail);
  fixture.componentRef.setInput("steps", steps);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentTrail>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function runningRow(fixture: ComponentFixture<AgentTrail>): HTMLElement {
  return root(fixture).querySelector('.ui-atrc__step[data-state="running"] .ui-atrc__row')!;
}

function stepItem(fixture: ComponentFixture<AgentTrail>, index: number): HTMLElement | null {
  return root(fixture).querySelectorAll<HTMLElement>(".ui-atrc__step").item(index);
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentTrail", () => {
  it("names the list after the task and counts the finished steps", () => {
    const fixture = mount({ title: "Nightly run", agent: { name: "Kestrel" } });

    expect(root(fixture).querySelector(".ui-atrc__count")!.textContent!.trim()).toBe("1/4");
    expect(root(fixture).querySelector(".ui-atrc__count")).toHaveAttribute(
      "aria-label",
      "1 of 4 steps done",
    );
    expect(root(fixture).querySelector("ol")).toHaveAttribute("aria-label", "Nightly run");
    expect(root(fixture).textContent).toContain("8s");
    expect(root(fixture).textContent).toContain("21s");
  });

  it("opens the running step and folds a long sub-step list around it", () => {
    const fixture = mount();

    const list = root(fixture).querySelector("ol")!;
    expect(runningRow(fixture)).toHaveAttribute("aria-expanded", "true");
    expect(list.textContent).toContain("Substep 8");
    expect(list.textContent).not.toContain("Substep 1");
    expect(root(fixture).textContent).toContain("+4 earlier");
  });

  it("shows every sub-step from the fold row and folds them again, keeping focus", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    const earlier = root(fixture).querySelector<HTMLElement>(
      ".ui-atrc__fold:not([aria-expanded])",
    )!;
    earlier.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(root(fixture).textContent).toContain("Substep 1");
    const fewer = [...root(fixture).querySelectorAll<HTMLElement>(".ui-atrc__fold")].find(
      (button) => button.textContent?.includes("Show fewer"),
    )!;
    expect(fewer).toHaveFocus();

    await user.keyboard("{Enter}");
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root(fixture).textContent).not.toContain("Substep 1");
    expect(
      [...root(fixture).querySelectorAll<HTMLElement>(".ui-atrc__fold")].find((button) =>
        button.textContent?.includes("4 earlier"),
      ),
    ).toHaveFocus();
  });

  it("toggles the sub-steps from the keyboard and marks closed ones inert", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    runningRow(fixture).focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();

    const subs = root(fixture).querySelector(".ui-atrc__subs")!;
    expect(subs).not.toHaveAttribute("data-open");
    expect(subs).toHaveAttribute("inert");
    expect(runningRow(fixture)).toHaveAttribute("aria-expanded", "false");

    await user.keyboard(" ");
    fixture.detectChanges();
    expect(subs).toHaveAttribute("data-open", "true");
    expect(subs).not.toHaveAttribute("inert");
    expect(runningRow(fixture)).toHaveAttribute("aria-expanded", "true");
  });

  it("opens the answer panel from Needs you, focuses Approve and closes on Esc", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    fixture.componentInstance.onApprove.subscribe(vi.fn());
    fixture.componentInstance.onDecline.subscribe(vi.fn());
    fixture.detectChanges();

    const needs = root(fixture).querySelector<HTMLElement>(".ui-atrc__needs")!;
    await user.click(needs);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(root(fixture).textContent).toContain("Ship it to main?");
    expect(root(fixture).querySelector(".ui-atrc__ask")).toHaveAttribute("data-open", "true");
    expect(root(fixture).querySelector<HTMLElement>("[data-approve]")).toHaveFocus();

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root(fixture).querySelector(".ui-atrc__ask")).not.toHaveAttribute("data-open");
    expect(needs).toHaveFocus();
  });

  it("routes approve and decline to the callbacks", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onDecline = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onApprove.subscribe(onApprove);
    fixture.componentInstance.onDecline.subscribe(onDecline);
    fixture.detectChanges();

    await user.click(root(fixture).querySelector<HTMLElement>(".ui-atrc__needs")!);
    fixture.detectChanges();
    await user.click(root(fixture).querySelector<HTMLElement>("[data-approve]")!);
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "merge" }));

    await user.click(root(fixture).querySelector<HTMLElement>(".ui-atrc__needs")!);
    fixture.detectChanges();
    const decline = [...root(fixture).querySelectorAll<HTMLElement>(".ui-atrc__ask-btn")][1];
    await user.click(decline);
    expect(onDecline).toHaveBeenCalledWith(expect.objectContaining({ id: "merge" }));
  });

  it("keeps the gate badge until the step is reached", () => {
    const fixture = mount();

    expect(root(fixture).textContent).toContain("Approval");
    expect(stepItem(fixture, 0)).toHaveAttribute("data-state", "done");
    expect(stepItem(fixture, 1)).toHaveAttribute("data-open", "true");
    expect(stepItem(fixture, 1)).toHaveAttribute("data-in", "on");
    expect(stepItem(fixture, 1)!.querySelector(".ui-atrc__mark")).toHaveAttribute(
      "data-kind",
      "running",
    );
    expect(stepItem(fixture, 2)!.querySelector(".ui-atrc__mark")).toHaveAttribute(
      "data-kind",
      "waiting",
    );
    expect(stepItem(fixture, 3)).toHaveAttribute("data-gate", "true");
    expect(stepItem(fixture, 3)!.querySelector(".ui-atrc__mark")).toHaveAttribute(
      "data-kind",
      "gate",
    );
  });

  it("honours the controlled expanded list", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const fixture = mount({ expanded: [], onExpandedChange });
    fixture.componentInstance.onExpandedChange.subscribe(onExpandedChange);

    expect(runningRow(fixture)).toHaveAttribute("aria-expanded", "false");
    await user.click(runningRow(fixture));
    expect(onExpandedChange).toHaveBeenCalledWith(["patch"]);
    fixture.detectChanges();
    expect(runningRow(fixture)).toHaveAttribute("aria-expanded", "false");
  });

  it("announces a step that finishes", () => {
    const fixture = mount();
    const finished: TrackStep[] = [
      { id: "read", title: "Read the spec", state: "done", duration: 8000 },
      { id: "merge", title: "Merge it", state: "done", gate: true, ask: "Ship it to main?" },
    ];
    fixture.componentRef.setInput("steps", finished);
    fixture.detectChanges();

    expect(root(fixture).querySelector('[role="status"]')).toHaveTextContent("Merge it");
    expect(root(fixture).querySelector('[role="status"]')).toHaveTextContent("Done");
  });

  it("shows a quiet empty state without steps", () => {
    const fixture = mount({ steps: [], title: "Nothing yet" });

    expect(root(fixture).textContent).toContain("No steps yet");
    expect(root(fixture).querySelector("ol")).toHaveAttribute("hidden");
  });
});
