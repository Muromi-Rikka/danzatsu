import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import { planLoad, RateLimitPlanner, runLoad, type PlannedRun } from "./rate-limit-planner";

const runs: PlannedRun[] = [
  { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: "research", name: "Lead research", at: 11 * 60, peak: 82_000, rise: 60, halfLife: 90 },
];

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
    render(RateLimitPlanner, { props: { runs, limit: 120_000 } });
    expect(screen.getByRole("slider", { name: "Inbox triage" })).toBeTruthy();
    expect(screen.getByRole("slider", { name: "Lead research" })).toBeTruthy();
    expect(screen.getByText(/Under limit · peak \d+%/)).toBeTruthy();
    const result = screen.getByText("Stays under the limit all day");
    expect(result.getAttribute("aria-live")).toBe("polite");
  });

  it("moves a bar 15 minutes with arrows and an hour with shift or page keys", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    render(RateLimitPlanner, {
      props: { defaultRuns: runs, limit: 120_000, onRunsChange },
    });
    const bar = screen.getByRole("slider", { name: "Inbox triage" });
    bar.focus();
    await user.keyboard("{ArrowRight}");
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 15);
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 75);
    await user.keyboard("{PageUp}");
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 135);
    await user.keyboard("{PageDown}");
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(8 * 60 + 75);
    await user.keyboard("{End}");
    expect(onRunsChange.mock.lastCall?.[0][0].at).toBe(300);
  });

  it("locks runs that already started", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    render(RateLimitPlanner, {
      props: { defaultRuns: runs, limit: 120_000, now: 10 * 60, onRunsChange },
    });
    const started = screen.getByRole("slider", { name: "Inbox triage" });
    expect(started.getAttribute("aria-disabled")).toBe("true");
    expect(started.getAttribute("aria-valuetext")).toContain("already started");
    expect(screen.queryByRole("button", { name: "Edit Inbox triage" })).toBeNull();
    started.focus();
    await user.keyboard("{ArrowRight}");
    expect(onRunsChange).not.toHaveBeenCalled();
    screen.getByRole("slider", { name: "Lead research" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onRunsChange.mock.lastCall?.[0][1].at).toBe(11 * 60 + 15);
  });

  it("opens the settings dialog from the edit button and returns focus on escape", async () => {
    const user = userEvent.setup();
    render(RateLimitPlanner, { props: { defaultRuns: runs, limit: 120_000 } });
    const edit = screen.getByRole("button", { name: "Edit Inbox triage" });
    await user.click(edit);
    await nextTick();
    const dialog = screen.getByRole("dialog", { name: "Edit Inbox triage" });
    expect(dialog.dataset.slot).toBe("popover-content");
    const name = screen.getByLabelText<HTMLInputElement>("Name");
    await waitFor(() => expect(document.activeElement).toBe(name));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(edit));
  });

  it("writes edited fields back to the run", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    render(RateLimitPlanner, {
      props: { defaultRuns: runs, limit: 120_000, onRunsChange },
    });
    await user.click(screen.getByRole("button", { name: "Edit Inbox triage" }));
    await nextTick();
    const name = screen.getByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Triage prime");
    await user.click(screen.getByRole("button", { name: "Done" }));
    await nextTick();
    expect(screen.queryByRole("dialog")).toBeNull();
    const saved = onRunsChange.mock.lastCall?.[0][0];
    expect(saved.name).toBe("Triage prime");
    expect(screen.getByRole("slider", { name: "Triage prime" })).toBeTruthy();
  });

  it("removes a run with Delete and hands focus to its neighbour", async () => {
    const user = userEvent.setup();
    const onRunsChange = vi.fn();
    render(RateLimitPlanner, {
      props: { defaultRuns: runs, limit: 120_000, onRunsChange },
    });
    screen.getByRole("slider", { name: "Inbox triage" }).focus();
    await user.keyboard("{Delete}");
    await waitFor(() =>
      expect(onRunsChange.mock.lastCall?.[0].map((run: PlannedRun) => run.id)).toEqual([
        "research",
      ]),
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("slider", { name: "Lead research" })),
    );
  });

  it("spreads overlapping runs apart", async () => {
    const user = userEvent.setup();
    const stacked: PlannedRun[] = [
      { id: "a", name: "A", at: 10 * 60, peak: 70_000 },
      { id: "b", name: "B", at: 10 * 60, peak: 70_000 },
    ];
    const onRunsChange = vi.fn();
    render(RateLimitPlanner, {
      props: { defaultRuns: stacked, limit: 120_000, onRunsChange },
    });
    expect(screen.getByText(/Over limit/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Spread out" }));
    const next: PlannedRun[] = onRunsChange.mock.lastCall?.[0];
    expect(next[0]!.at).not.toBe(next[1]!.at);
  });

  it("adds a fresh run", async () => {
    const user = userEvent.setup();
    render(RateLimitPlanner, { props: { defaultRuns: runs, limit: 120_000 } });
    await user.click(screen.getByRole("button", { name: "Add run" }));
    await nextTick();
    expect(screen.getAllByRole("slider")).toHaveLength(3);
  });

  it("offers a fix when only the selected run pushes the day over", async () => {
    const user = userEvent.setup();
    const pair: PlannedRun[] = [
      { id: "a", name: "Morning sync", at: 10 * 60, peak: 70_000, rise: 30, halfLife: 60 },
      { id: "b", name: "Index rebuild", at: 11 * 60, peak: 75_000, rise: 30, halfLife: 60 },
    ];
    render(RateLimitPlanner, { props: { defaultRuns: pair, limit: 100_000 } });
    expect(screen.getByText(/Over limit/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Move to/ }));
    await nextTick();
    expect(screen.queryByText(/Over limit/)).toBeNull();
  });

  it("clips the over-limit curve and pins the flags in pixels", async () => {
    const widthDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
    const heightDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "clientHeight");
    Object.defineProperty(Element.prototype, "clientWidth", {
      configurable: true,
      get: () => 500,
    });
    Object.defineProperty(Element.prototype, "clientHeight", {
      configurable: true,
      get: () => 200,
    });
    try {
      render(RateLimitPlanner, { props: { runs, limit: 120_000, now: 10 * 60 } });
      await nextTick();
      const over = document.querySelector(".ui-rlpc__line[data-over]");
      // Vue writes the attribute verbatim: camelCase `clipPath` never reaches SVG.
      expect(over?.getAttribute("clip-path")).toMatch(/^url\(#/);
      expect(over?.getAttribute("clipPath")).toBeNull();
      const nowFlag = document.querySelector<HTMLElement>(".ui-rlpc__flag[data-now]");
      expect(nowFlag?.style.left).toMatch(/\d+(\.\d+)?px/);
      const peak = document.querySelector<HTMLElement>(".ui-rlpc__peak");
      expect(peak?.style.left).toMatch(/\d+(\.\d+)?px/);
      expect(peak?.style.top).toMatch(/\d+(\.\d+)?px/);
    } finally {
      if (widthDescriptor) Object.defineProperty(Element.prototype, "clientWidth", widthDescriptor);
      if (heightDescriptor)
        Object.defineProperty(Element.prototype, "clientHeight", heightDescriptor);
    }
  });

  it("renders the empty state without bars", () => {
    render(RateLimitPlanner, { props: { defaultRuns: [], limit: 120_000 } });
    expect(screen.getByText("No runs planned for today yet")).toBeTruthy();
    expect(screen.queryAllByRole("slider")).toHaveLength(0);
  });

  it("hides runs that do not belong to the selected day type", () => {
    const week: PlannedRun[] = [
      ...runs,
      { id: "weekly", name: "Weekly dig", at: 20 * 60, peak: 20_000, days: "weekend" },
    ];
    const mounted = render(RateLimitPlanner, {
      props: { defaultRuns: week, limit: 120_000, today: "weekdays" },
    });
    expect(screen.queryByRole("slider", { name: "Weekly dig" })).toBeNull();
    expect(screen.getByRole("slider", { name: "Inbox triage" })).toBeTruthy();
    mounted.unmount();
    render(RateLimitPlanner, {
      props: { defaultRuns: week, limit: 120_000, today: "weekend" },
    });
    expect(screen.getByRole("slider", { name: "Weekly dig" })).toBeTruthy();
  });
});
