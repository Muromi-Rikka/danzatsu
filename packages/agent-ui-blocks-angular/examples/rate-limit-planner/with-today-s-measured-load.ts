import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { planLoad, RateLimitPlanner } from "@danzatsu/agent-ui-blocks-angular/rate-limit-planner";
import type { PlannedRun } from "@danzatsu/agent-ui-blocks-angular/rate-limit-planner";

const START_HOUR = 6;
const NOW = 10 * 60 + 30;

const RUNS: PlannedRun[] = [
  { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: "research", name: "Lead research", at: 11 * 60, peak: 82_000, rise: 60, halfLife: 90 },
  { id: "report", name: "Report writer", at: 15 * 60 + 30, peak: 74_000, rise: 55, halfLife: 100 },
  { id: "review", name: "Code review", at: 18 * 60 + 30, peak: 36_000, rise: 30, halfLife: 60 },
  {
    id: "digest",
    name: "Weekly digest",
    at: 19 * 60 + 30,
    peak: 40_000,
    rise: 40,
    halfLife: 80,
    days: "weekend",
  },
];

/** Measured tokens per minute since 06:00, drifting a little above the plan. */
const ACTUAL = (() => {
  const plan = planLoad(RUNS, START_HOUR);
  return Array.from(
    { length: NOW - START_HOUR * 60 },
    (_, minute) => (plan.values[minute] ?? 0) * (1.12 + 0.04 * Math.sin(minute / 7)),
  );
})();

/** The plan and the measurements share one chart; drag a run to move it. */

@Component({
  selector: "dz-example",
  imports: [RateLimitPlanner],
  template: `
    <dz-rate-limit-planner
      [runs]="runs()"
      (onRunsChange)="runs.set($event)"
      [selected]="selected()"
      (onSelectedChange)="selected.set($event)"
      [limit]="120000"
      [startHour]="6"
      [now]="630"
      [actual]="actual"
      [checkpoint]="checkpoint"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly runs = signal<PlannedRun[]>(RUNS);
  protected readonly selected = signal("research");
  protected readonly actual = ACTUAL;
  protected readonly checkpoint = { at: 23 * 60, label: "Nightly batch" };
}
