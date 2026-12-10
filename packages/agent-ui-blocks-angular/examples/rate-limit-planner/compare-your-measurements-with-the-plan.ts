import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import {
  clockOf,
  planLoad,
  RateLimitPlanner,
} from "@danzatsu/agent-ui-blocks-angular/rate-limit-planner";
import type { PlannedRun } from "@danzatsu/agent-ui-blocks-angular/rate-limit-planner";

const START_HOUR = 6;
const NOW = 10 * 60 + 30;

const RUNS: PlannedRun[] = [
  { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: "research", name: "Lead research", at: 11 * 60, peak: 82_000, rise: 60, halfLife: 90 },
  { id: "report", name: "Report writer", at: 15 * 60 + 30, peak: 74_000, rise: 55, halfLife: 100 },
  { id: "review", name: "Code review", at: 18 * 60 + 30, peak: 36_000, rise: 30, halfLife: 60 },
];

/** `planLoad` returns the plan as tokens per minute, a full day of 1,440 values. */
const PLAN = planLoad(RUNS, START_HOUR);

const MEASURED = Array.from(
  { length: NOW - START_HOUR * 60 },
  (_, minute) => (PLAN.values[minute] ?? 0) * (1.12 + 0.04 * Math.sin(minute / 7)),
);

const MEASURED_PEAK = Math.max(...MEASURED);

@Component({
  selector: "dz-example",
  imports: [RateLimitPlanner],
  template: `
    <div style="display: grid; gap: 10px; width: 100%">
      <dz-rate-limit-planner
        [runs]="runs"
        [selected]="selected()"
        (onSelectedChange)="selected.set($event)"
        [limit]="120000"
        [startHour]="6"
        [now]="630"
        [actual]="measured"
      />
      <p style="display: grid; gap: 4px; padding: 0 4px">{{ summary }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly runs = RUNS;
  protected readonly measured = MEASURED;
  protected readonly selected = signal("research");
  protected readonly summary = `Plan peaks at ${Math.round(PLAN.peak).toLocaleString()} at ${clockOf(PLAN.peakAt)} · measured peaks at ${Math.round(MEASURED_PEAK).toLocaleString()} tokens/min`;
}
