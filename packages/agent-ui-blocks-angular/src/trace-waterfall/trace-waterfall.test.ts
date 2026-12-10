import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TraceWaterfall, type TraceSpan } from "./trace-waterfall";

const run: TraceSpan = {
  id: "run",
  name: "Orchestrator",
  kind: "agent",
  status: "running",
  start: 0,
  input: "Launch the new pricing page by Friday",
  children: [
    {
      id: "plan",
      name: "Plan the launch",
      kind: "llm",
      status: "running",
      start: 900,
      model: "Opus 5.5",
      detail: "Opus 5.5",
      tokensIn: 2420,
      tokensOut: 880,
      cost: 0.03,
    },
  ],
};

const done: TraceSpan = {
  id: "run",
  name: "Orchestrator",
  kind: "agent",
  status: "done",
  start: 0,
  end: 9000,
  cost: 0.04,
  children: [
    {
      id: "plan",
      name: "Plan the launch",
      kind: "llm",
      status: "done",
      start: 100,
      end: 1200,
      cost: 0.01,
    },
    {
      id: "search",
      name: "web_search",
      kind: "tool",
      status: "done",
      start: 1300,
      end: 6000,
      cost: 0.02,
    },
  ],
};

const broken: TraceSpan = {
  id: "run",
  name: "Orchestrator",
  kind: "agent",
  status: "failed",
  start: 0,
  end: 4000,
  children: [
    {
      id: "lint",
      name: "check_tone",
      kind: "tool",
      status: "failed",
      start: 500,
      end: 3000,
      error: "The tone checker could not reach the glossary",
    },
  ],
};

function mount(
  rootSpan: TraceSpan,
  overrides: Record<string, unknown> = {},
): ComponentFixture<TraceWaterfall> {
  const fixture = TestBed.createComponent(TraceWaterfall);
  fixture.componentRef.setInput("root", rootSpan);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function rootOf(fixture: ComponentFixture<TraceWaterfall>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function items(fixture: ComponentFixture<TraceWaterfall>): HTMLElement[] {
  return [...rootOf(fixture).querySelectorAll<HTMLElement>('[role="treeitem"]')].filter(
    (row) => row.getAttribute("aria-hidden") !== "true",
  );
}

function item(fixture: ComponentFixture<TraceWaterfall>, name: RegExp | string): HTMLElement {
  const match = items(fixture).find((row) => {
    const label = row.getAttribute("aria-label") ?? "";
    return typeof name === "string" ? label === name : name.test(label);
  });
  expect(match, `tree row ${String(name)}`).toBeDefined();
  return match!;
}

function at(fixture: ComponentFixture<TraceWaterfall>, index: number): HTMLElement {
  const row = items(fixture)[index];
  if (!row) throw new Error(`No tree row at ${index}`);
  return row;
}

describe("TraceWaterfall", () => {
  it("renders one tree row per span with the run summary", () => {
    const fixture = mount(run, { now: 1269 });
    expect(rootOf(fixture).querySelector('[role="tree"][aria-label="Trace"]')).not.toBeNull();
    expect(items(fixture)).toHaveLength(2);
    expect(rootOf(fixture).textContent).toContain("$0.03");
    expect(rootOf(fixture).textContent).toContain("3.3k");
    expect(rootOf(fixture).textContent).toContain("1.3s");
    expect(rootOf(fixture).textContent).toContain("Live");
    const first = item(fixture, "Orchestrator, Agent run, Running, 1.3s · $0.03");
    expect(first.getAttribute("aria-expanded")).toBe("true");
    expect(at(fixture, 1).getAttribute("aria-level")).toBe("2");
  });

  it("keeps one row in the tab order and moves focus with the arrow keys", async () => {
    const user = userEvent.setup();
    const fixture = mount(run, { now: 1269 });
    const first = at(fixture, 0);
    const second = at(fixture, 1);
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(-1);

    await user.tab();
    expect(document.activeElement).toBe(first);

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(second);
    expect(second.tabIndex).toBe(0);
    expect(first.tabIndex).toBe(-1);

    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(first);

    await user.keyboard("{End}");
    expect(document.activeElement).toBe(second);
  });

  it("folds a span with ArrowLeft and shows its children again with ArrowRight", async () => {
    const user = userEvent.setup();
    const fixture = mount(run, { now: 1269 });

    await user.tab();
    expect(document.activeElement).toBe(at(fixture, 0));
    await user.keyboard("{ArrowLeft}");
    fixture.detectChanges();
    expect(items(fixture)).toHaveLength(1);
    const folded = item(fixture, /Orchestrator/);
    expect(folded.hasAttribute("data-folded")).toBe(true);
    expect(folded.getAttribute("aria-expanded")).toBe("false");
    expect(rootOf(fixture).textContent).toContain("+1");

    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(items(fixture)).toHaveLength(2);
    expect(item(fixture, /Orchestrator/).getAttribute("aria-expanded")).toBe("true");
  });

  it("reports the fold through onCollapsedChange", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    const fixture = mount(run, { now: 1269 });
    fixture.componentInstance.onCollapsedChange.subscribe(onCollapsedChange);

    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(onCollapsedChange).toHaveBeenCalledWith(["run"]);
  });

  it("opens the details on Enter and closes them on Escape, back on the row", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const fixture = mount(run, { now: 1269 });

    await user.tab();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const dialog = rootOf(fixture).querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.getAttribute("aria-label")).toBe("Orchestrator details");
    expect(dialog?.textContent).toContain("Agent run");
    expect(document.activeElement).toBe(at(fixture, 0));

    await user.keyboard("{Escape}");
    vi.advanceTimersByTime(220);
    fixture.detectChanges();
    expect(rootOf(fixture).querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(at(fixture, 0));
    vi.useRealTimers();
  });

  it("marks the slowest finished call", () => {
    const fixture = mount(done, { now: 9000 });
    expect(rootOf(fixture).textContent).toContain("Slowest");
    expect(item(fixture, /web_search, Tool call, Done/).getAttribute("data-kind")).toBe("tool");
  });

  it("shows the failure and its error inside the details window", async () => {
    const user = userEvent.setup();
    const fixture = mount(broken, { now: 4000 });

    const failed = item(fixture, /check_tone/);
    expect(failed.getAttribute("data-status")).toBe("failed");

    await user.click(failed);
    fixture.detectChanges();
    const dialog = rootOf(fixture).querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.getAttribute("aria-label")).toBe("check_tone details");
    expect(dialog?.textContent).toContain("The tone checker could not reach the glossary");
    expect(
      rootOf(fixture).querySelectorAll('.ui-trwc__pill[data-status="failed"]').length,
    ).toBeGreaterThan(1);
  });

  it("falls back to a colour swatch when a span has no icon", () => {
    const fixture = mount(run, { now: 1269 });
    expect(rootOf(fixture).querySelectorAll(".ui-trwc__swatch")).toHaveLength(2);
    expect(rootOf(fixture).querySelectorAll(".ui-trwc__bar")).toHaveLength(2);
  });

  it("closes the details with the close button", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const fixture = mount(run, { now: 1269 });

    await user.click(at(fixture, 0));
    fixture.detectChanges();
    expect(rootOf(fixture).querySelector('[role="dialog"]')).not.toBeNull();

    await user.click(rootOf(fixture).querySelector<HTMLElement>('[aria-label="Close details"]')!);
    vi.advanceTimersByTime(220);
    fixture.detectChanges();
    expect(rootOf(fixture).querySelector('[role="dialog"]')).toBeNull();
    vi.useRealTimers();
  });
});
