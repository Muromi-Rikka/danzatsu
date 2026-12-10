import { ChangeDetectionStrategy, Component } from "@angular/core";
import { RateLimitPlanner } from "@danzatsu/agent-ui-blocks-angular/rate-limit-planner";
import type { PlannedRun } from "@danzatsu/agent-ui-blocks-angular/rate-limit-planner";

const RUNS: PlannedRun[] = [
  { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
  { id: "research", name: "Lead research", at: 10 * 60 + 20, peak: 72_000, rise: 60, halfLife: 90 },
  { id: "report", name: "Report writer", at: 14 * 60 + 10, peak: 68_000, rise: 55, halfLife: 100 },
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

/** Uncontrolled: the planner keeps its own runs and warns at 70% of the limit. */

@Component({
  selector: "dz-example",
  imports: [RateLimitPlanner],
  template: ` <dz-rate-limit-planner [defaultRuns]="runs" [limit]="90000" [buffer]="0.7" /> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly runs = RUNS;
}
