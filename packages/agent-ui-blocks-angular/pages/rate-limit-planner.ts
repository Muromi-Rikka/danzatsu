import { ChangeDetectionStrategy, Component, effect, signal } from "@angular/core";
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

const ACTUAL = (() => {
  const plan = planLoad(RUNS, START_HOUR);
  const length = NOW - START_HOUR * 60;
  return Array.from(
    { length },
    (_, minute) =>
      plan.values[minute]! * (1.12 + 0.05 * Math.sin(minute / 7) + 0.03 * Math.sin(minute / 2.3)),
  );
})();

const FROM = 11 * 60;
const TO = 14 * 60 + 50;
const STEP = 5;
const TICK = 110;

@Component({
  selector: "dz-page",
  imports: [RateLimitPlanner],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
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
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly runs = signal<PlannedRun[]>(RUNS);
  protected readonly selected = signal("research");
  protected readonly actual = ACTUAL;
  protected readonly checkpoint = { at: 23 * 60, label: "Nightly batch" };
  private stopped = false;

  constructor() {
    effect((onCleanup) => {
      if (
        this.stopped ||
        new URLSearchParams(location.search).get("bare") === "1" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      let at = FROM;
      let direction = 1;
      let hold = 6;
      const timer = window.setInterval(() => {
        if (this.stopped) return;
        if (hold > 0) {
          hold -= 1;
          return;
        }
        at += direction * STEP;
        if (at >= TO || at <= FROM) {
          at = Math.min(TO, Math.max(FROM, at));
          direction = -direction;
          hold = 14;
        }
        this.runs.update((current) =>
          current.map((run) => (run.id === "research" ? { ...run, at } : run)),
        );
      }, TICK);
      onCleanup(() => window.clearInterval(timer));
    });
  }

  protected stop(event: Event): void {
    if (event.isTrusted) this.stopped = true;
  }
}
