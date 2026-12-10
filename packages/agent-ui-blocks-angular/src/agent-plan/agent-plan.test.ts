import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentPlan, type PlanStep } from "./agent-plan";

const steps: PlanStep[] = [
  { id: "1", title: "Map the routes", tool: "grep" },
  { id: "2", title: "Write migrations" },
  { id: "3", title: "Verify" },
];

const running: PlanStep[] = [
  { id: "1", title: "Map the routes", status: "done", duration: 4200 },
  { id: "2", title: "Write migrations", status: "active" },
  { id: "3", title: "Verify", status: "pending" },
];

function create(overrides: Record<string, unknown> = {}): ComponentFixture<AgentPlan> {
  const fixture = TestBed.createComponent(AgentPlan);
  fixture.componentRef.setInput("steps", steps);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function host(fixture: ComponentFixture<AgentPlan>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function rows(fixture: ComponentFixture<AgentPlan>): HTMLLIElement[] {
  return [...host(fixture).querySelectorAll<HTMLLIElement>("li.ui-plc__step")];
}

function status(fixture: ComponentFixture<AgentPlan>): HTMLElement {
  return host(fixture).querySelector('[role="status"]') as HTMLElement;
}

describe("AgentPlan", () => {
  it("renders the plan as an ordered list labelled with its title", () => {
    const fixture = create({ title: "Refactor billing" });
    expect(
      host(fixture).querySelector('ol.ui-plc__list[aria-label="Plan: Refactor billing"]'),
    ).not.toBeNull();
    expect(rows(fixture)).toHaveLength(3);
    expect(host(fixture).querySelector(".ui-plc__state-label")?.textContent).toBe("Plan · 3 steps");
  });

  it("renames a step with Enter, and Enter again saves", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(next: PlanStep[]) => void>();
    const fixture = create();
    fixture.componentInstance.onChange.subscribe(onChange);

    rows(fixture)[1]!.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const field = host(fixture).querySelector<HTMLInputElement>('input[aria-label="Step title"]')!;
    expect(field.value).toBe("Write migrations");

    await user.clear(field);
    await user.type(field, "Write the migration{Enter}");
    fixture.detectChanges();

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next.map((step) => step.title)).toEqual([
      "Map the routes",
      "Write the migration",
      "Verify",
    ]);
    expect(host(fixture).querySelector('input[aria-label="Step title"]')).toBeNull();
  });

  it("abandons an edit on Escape", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(next: PlanStep[]) => void>();
    const fixture = create();
    fixture.componentInstance.onChange.subscribe(onChange);

    await user.dblClick(
      [...host(fixture).querySelectorAll(".ui-plc__name")].find(
        (element) => element.textContent === "Verify",
      )!,
    );
    fixture.detectChanges();
    await user.type(
      host(fixture).querySelector<HTMLInputElement>('input[aria-label="Step title"]')!,
      "Nope{Escape}",
    );
    fixture.detectChanges();

    expect(onChange).not.toHaveBeenCalled();
    expect(host(fixture).querySelector(".ui-plc__name")).not.toBeNull();
    expect(host(fixture).querySelector('input[aria-label="Step title"]')).toBeNull();
  });

  it("reorders steps with Alt+ArrowDown and announces the move", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(next: PlanStep[]) => void>();
    const fixture = create();
    fixture.componentInstance.onChange.subscribe(onChange);

    rows(fixture)[0]!.focus();
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    fixture.detectChanges();

    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next.map((step) => step.id)).toEqual(["2", "1", "3"]);
    expect(status(fixture).textContent).toBe("Moved 'Map the routes' to position 2 of 3");
  });

  it("moves focus between steps with the arrow keys", async () => {
    const user = userEvent.setup();
    const fixture = create();

    rows(fixture)[0]!.focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(rows(fixture)[1]);

    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(rows(fixture)[0]);
  });

  it("removes the focused step with Delete", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(next: PlanStep[]) => void>();
    const fixture = create();
    fixture.componentInstance.onChange.subscribe(onChange);

    rows(fixture)[1]!.focus();
    await user.keyboard("{Delete}");

    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(onChange).toHaveBeenCalledTimes(1);
      },
      { interval: 5 },
    );
    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next.map((step) => step.id)).toEqual(["1", "3"]);
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(status(fixture).textContent).toBe("Removed 'Write migrations'");
      },
      { interval: 5 },
    );
  });

  it("adds a step at the end from the Add step field", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(next: PlanStep[]) => void>();
    const fixture = create();
    fixture.componentInstance.onChange.subscribe(onChange);

    const field = host(fixture).querySelector<HTMLInputElement>(
      'input[aria-label="Add a step at the end"]',
    )!;
    await user.type(field, "Notify the team{Enter}");
    fixture.detectChanges();

    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next).toHaveLength(4);
    expect(next[3]?.title).toBe("Notify the team");
    await vi.waitFor(() => expect(field.value).toBe(""));
  });

  it("hands the final order to onRun and swaps the tray with Cancel", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    const onCancel = vi.fn();
    const fixture = create({ onRun, onCancel });

    await user.click(host(fixture).querySelector<HTMLButtonElement>("button.ui-plc__run")!);
    expect(onRun).toHaveBeenCalledWith(steps);

    fixture.componentRef.setInput("status", "running");
    fixture.detectChanges();
    expect(host(fixture).querySelector("button.ui-plc__run")).toBeNull();
    expect(host(fixture).querySelector(".ui-plc__tail")?.hasAttribute("inert")).toBe(true);
    expect(host(fixture).querySelector(".ui-plc__status-label")?.textContent).toBe(
      "Running · 1 of 3",
    );
  });

  it("marks the running step and reports its status as text", () => {
    const fixture = create({ steps: running, status: "running" });
    const [first, second] = rows(fixture);

    expect(second?.getAttribute("aria-current")).toBe("step");
    expect(second?.getAttribute("data-step")).toBe("active");
    expect(
      [...host(fixture).querySelectorAll(".ui-plc__sr")].some((element) =>
        element.textContent?.includes(", In progress"),
      ),
    ).toBe(true);
    expect(first?.getAttribute("data-step")).toBe("done");
    expect(second?.hasAttribute("tabindex")).toBe(false);
  });

  it("shows the error and offers Retry from here on a failed step", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const fixture = create({
      status: "running",
      onRetry,
      steps: [
        { id: "a", title: "Snapshot the schema", status: "done", duration: 2100 },
        {
          id: "b",
          title: "Apply migration 0042",
          status: "failed",
          error: "duplicate column name: stripe_id",
        },
        { id: "c", title: "Verify", status: "pending" },
      ],
    });

    expect(host(fixture).querySelector(".ui-plc__error")?.textContent).toBe(
      "duplicate column name: stripe_id",
    );
    await user.click(host(fixture).querySelector<HTMLButtonElement>("button.ui-plc__retry")!);
    expect(onRetry).toHaveBeenCalledWith("b");
  });

  it("offers Run again once the plan is done", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    const fixture = create({
      status: "done",
      onRun,
      steps: [
        { id: "a", title: "Snapshot", status: "done", duration: 2100 },
        { id: "b", title: "Apply", status: "done", duration: 900 },
      ],
    });

    expect(host(fixture).querySelector(".ui-plc__status-label")?.textContent).toBe("Done in 3s");
    await user.click(host(fixture).querySelector<HTMLButtonElement>("button.ui-plc__again")!);
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("does not edit while the plan is running", async () => {
    const user = userEvent.setup();
    const fixture = create({ steps: running, status: "running" });

    rows(fixture)[0]!.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(host(fixture).querySelector('input[aria-label="Step title"]')).toBeNull();
  });

  it("stops at the failed step and hides the run clock", () => {
    const fixture = create({
      status: "running",
      steps: [
        { id: "a", title: "Snapshot", status: "done", duration: 1200 },
        { id: "b", title: "Apply", status: "failed", error: "Connection reset" },
        { id: "c", title: "Verify", status: "pending" },
      ],
    });

    expect(host(fixture).querySelector(".ui-plc__status-label")?.textContent).toBe(
      "Stopped · step 2 failed",
    );
    expect(host(fixture).querySelector(".ui-plc__elapsed")).toBeNull();
  });

  it("keeps tenths in a step's own span and marks finished time as took", () => {
    const fixture = create({
      status: "done",
      steps: [{ id: "a", title: "Map the routes", status: "done", duration: 1300 }],
    });

    expect(host(fixture).querySelector(".ui-plc__time--done")?.textContent).toContain("1.3s");
    expect(host(fixture).querySelector(".ui-plc__time--done .ui-plc__sr")?.textContent).toBe(
      "took ",
    );
  });

  it("measures a step that finishes without a duration", async () => {
    const fixture = create({
      status: "running",
      steps: [{ id: "a", title: "Map the routes", status: "active" }],
    });
    await new Promise((resolve) => setTimeout(resolve, 120));

    fixture.componentRef.setInput("steps", [{ id: "a", title: "Map the routes", status: "done" }]);
    fixture.detectChanges();

    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(host(fixture).querySelector(".ui-plc__time--done")?.textContent).toMatch(
          /^took \d+\.\d+s$/,
        );
      },
      { interval: 5 },
    );
  });

  it("hides the estimate once the plan runs", () => {
    const fixture = create({ estimate: "~2 min" });
    expect(host(fixture).querySelector(".ui-plc__estimate")?.textContent).toContain("~2 min");

    fixture.componentRef.setInput("status", "running");
    fixture.detectChanges();
    expect(host(fixture).querySelector(".ui-plc__estimate")).toBeNull();
  });

  it("announces the run starting, each settled step and the finished plan", async () => {
    const pending: PlanStep[] = [
      { id: "a", title: "Map the routes", status: "pending" },
      { id: "b", title: "Write migrations", status: "pending" },
    ];
    const fixture = create({ steps: pending });

    fixture.componentRef.setInput("status", "running");
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(status(fixture).textContent).toBe("Running plan");
      },
      { interval: 5 },
    );

    fixture.componentRef.setInput("steps", [
      { id: "a", title: "Map the routes", status: "done", duration: 1200 },
      { id: "b", title: "Write migrations", status: "active" },
    ]);
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(status(fixture).textContent).toBe("Step 1 done: Map the routes");
      },
      { interval: 5 },
    );

    fixture.componentRef.setInput("steps", [
      { id: "a", title: "Map the routes", status: "done", duration: 1200 },
      { id: "b", title: "Write migrations", status: "failed", error: "Connection reset" },
    ]);
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(status(fixture).textContent).toBe(
          "Step 2 failed: Write migrations. Connection reset",
        );
      },
      { interval: 5 },
    );

    fixture.componentRef.setInput("status", "done");
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(status(fixture).textContent).toContain("Plan done in");
      },
      { interval: 5 },
    );
  });
});
