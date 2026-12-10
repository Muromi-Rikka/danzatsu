import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { planLoad, RateLimitPlanner, runLoad, type PlannedRun } from "./rate-limit-planner";

const runs: PlannedRun[] = [
  { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: "research", name: "Lead research", at: 11 * 60, peak: 82_000, rise: 60, halfLife: 90 },
];

function mount(overrides: Record<string, unknown> = {}, controlled = false) {
  const fixture = TestBed.createComponent(RateLimitPlanner);
  fixture.componentRef.setInput(controlled ? "runs" : "defaultRuns", runs);
  fixture.componentRef.setInput("limit", 120_000);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

const host = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement;

const sliders = (fixture: { nativeElement: HTMLElement }) =>
  [...fixture.nativeElement.querySelectorAll("[role='slider']")] as HTMLButtonElement[];

const slider = (fixture: { nativeElement: HTMLElement }, name: string) =>
  fixture.nativeElement.querySelector(`[role='slider'][aria-label='${name}']`) as HTMLButtonElement;

const button = (fixture: { nativeElement: HTMLElement }, needle: RegExp) =>
  [...fixture.nativeElement.querySelectorAll("button")].find((entry) =>
    needle.test(entry.getAttribute("aria-label") ?? entry.textContent ?? ""),
  ) as HTMLButtonElement | undefined;

const field = (fixture: { nativeElement: HTMLElement }, name: string) => {
  const label = [...fixture.nativeElement.querySelectorAll("label")].find((entry) =>
    (entry.textContent ?? "").trim().startsWith(name),
  );
  return label?.querySelector("input") as HTMLInputElement | undefined;
};

const content = (fixture: { nativeElement: HTMLElement }) =>
  fixture.nativeElement.textContent ?? "";

describe("runLoad", () => {
  it("climbs smoothly to the peak, then decays on the 28-minute tail curve", () => {
    const run: PlannedRun = { id: "a", name: "A", at: 600, peak: 100_000, rise: 40, halfLife: 50 };
    expect(runLoad(run, 599)).toBe(0);
    expect(runLoad(run, 620)).toBeCloseTo(50_000, 0);
    expect(runLoad(run, 640)).toBeCloseTo(100_000, 0);
    expect(runLoad(run, 690)).toBeCloseTo(66_613, -1);
    expect(runLoad(run, 740)).toBeCloseTo(34_943, -1);
  });

  it("falls back to safe numbers for broken input", () => {
    const run = {
      id: "b",
      name: "B",
      at: Number.NaN,
      peak: Number.NaN,
      rise: 0,
      halfLife: Number.NaN,
    };
    expect(Number.isFinite(runLoad(run, 800))).toBe(true);
    expect(runLoad(run, 800)).toBeGreaterThanOrEqual(0);
  });

  it("reads the peak of overlapping runs", () => {
    const load = planLoad(runs, 6);
    expect(load.peak).toBeGreaterThan(82_000);
    expect(load.peakAt).toBeGreaterThan(11 * 60);
  });
});

describe("RateLimitPlanner", () => {
  it("mounts one slider per run, the badge and a polite verdict", () => {
    const fixture = mount({}, true);
    expect(slider(fixture, "Inbox triage")).not.toBeNull();
    expect(slider(fixture, "Lead research")).not.toBeNull();
    expect(content(fixture)).toMatch(/Under limit · peak \d+%/);
    const result = fixture.nativeElement.querySelector(".ui-rlpc__verdict") as HTMLElement;
    expect(result.textContent?.trim()).toBe("Stays under the limit all day");
    expect(result.getAttribute("aria-live")).toBe("polite");
  });

  it("moves a bar 15 minutes with arrows and an hour with shift or page keys", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onRunsChange.subscribe(onRunsChange);
    const bar = slider(fixture, "Inbox triage");
    bar.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 15);
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    fixture.detectChanges();
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 75);
    await user.keyboard("{PageUp}");
    fixture.detectChanges();
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 135);
    await user.keyboard("{PageDown}");
    fixture.detectChanges();
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 75);
    await user.keyboard("{End}");
    fixture.detectChanges();
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(300);
  });

  it("locks runs that already started", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    const fixture = mount({ now: 10 * 60 });
    fixture.componentInstance.onRunsChange.subscribe(onRunsChange);
    const started = slider(fixture, "Inbox triage");
    expect(started.getAttribute("aria-disabled")).toBe("true");
    expect(started.getAttribute("aria-valuetext")).toContain("already started");
    expect(button(fixture, /^Edit Inbox triage$/)).toBeUndefined();
    started.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(onRunsChange).not.toHaveBeenCalled();
    slider(fixture, "Lead research").focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(onRunsChange.mock.lastCall?.[0][1].at).toBe(11 * 60 + 15);
  });

  it("opens the settings dialog from the edit button and returns focus on escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const edit = button(fixture, /^Edit Inbox triage$/)!;
    await user.click(edit);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    expect(dialog.getAttribute("aria-label")).toBe("Edit Inbox triage");
    const name = field(fixture, "Name")!;
    expect(dialog.contains(name)).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(name));
    await user.keyboard("{Escape}");
    await vi.waitFor(() =>
      expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull(),
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(edit));
  });

  it("writes edited fields back to the run", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onRunsChange.subscribe(onRunsChange);
    await user.click(button(fixture, /^Edit Inbox triage$/)!);
    fixture.detectChanges();
    const name = field(fixture, "Name")!;
    await user.clear(name);
    await user.type(name, "Triage prime");
    fixture.detectChanges();
    await user.click(button(fixture, /^Done$/)!);
    fixture.detectChanges();
    const saved = onRunsChange.mock.lastCall?.[0][0];
    expect(saved.name).toBe("Triage prime");
    expect(slider(fixture, "Triage prime")).not.toBeNull();
  });

  it("removes a run with Delete and hands focus to its neighbour", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onRunsChange.subscribe(onRunsChange);
    slider(fixture, "Inbox triage").focus();
    await user.keyboard("{Delete}");
    fixture.detectChanges();
    await vi.waitFor(
      () =>
        expect(onRunsChange.mock.lastCall?.[0].map((run: PlannedRun) => run.id)).toEqual([
          "research",
        ]),
      { timeout: 1000 },
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(slider(fixture, "Lead research")), {
      timeout: 1000,
    });
  });

  it("spreads overlapping runs apart", async () => {
    const user = userEvent.setup();
    const stacked: PlannedRun[] = [
      { id: "a", name: "A", at: 10 * 60, peak: 70_000 },
      { id: "b", name: "B", at: 10 * 60, peak: 70_000 },
    ];
    const onRunsChange = vi.fn();
    const fixture = mount({ defaultRuns: stacked });
    fixture.componentInstance.onRunsChange.subscribe(onRunsChange);
    expect(content(fixture)).toMatch(/Over limit/);
    await user.click(button(fixture, /Spread out/)!);
    fixture.detectChanges();
    const next: PlannedRun[] = onRunsChange.mock.lastCall?.[0];
    expect(next[0]!.at).not.toBe(next[1]!.at);
  });

  it("adds a fresh run", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(button(fixture, /Add run/)!);
    fixture.detectChanges();
    expect(sliders(fixture)).toHaveLength(3);
  });

  it("offers a fix when only the selected run pushes the day over", async () => {
    const user = userEvent.setup();
    const pair: PlannedRun[] = [
      { id: "a", name: "Morning sync", at: 10 * 60, peak: 70_000, rise: 30, halfLife: 60 },
      { id: "b", name: "Index rebuild", at: 11 * 60, peak: 75_000, rise: 30, halfLife: 60 },
    ];
    const fixture = mount({ defaultRuns: pair, limit: 100_000 });
    expect(content(fixture)).toMatch(/Over limit/);
    await user.click(button(fixture, /Move to/)!);
    fixture.detectChanges();
    expect(content(fixture)).not.toMatch(/Over limit/);
  });

  it("renders the empty state without bars", () => {
    const fixture = mount({ defaultRuns: [] });
    expect(content(fixture)).toContain("No runs planned for today yet");
    expect(sliders(fixture)).toHaveLength(0);
  });

  it("hides runs that do not belong to the selected day type", () => {
    const week: PlannedRun[] = [
      ...runs,
      { id: "weekly", name: "Weekly dig", at: 20 * 60, peak: 20_000, days: "weekend" },
    ];
    const fixture = mount({ defaultRuns: week, today: "weekdays" });
    expect(slider(fixture, "Weekly dig")).toBeNull();
    expect(slider(fixture, "Inbox triage")).not.toBeNull();
    fixture.destroy();
    const weekend = mount({ defaultRuns: week, today: "weekend" });
    expect(slider(weekend, "Weekly dig")).not.toBeNull();
  });
});
