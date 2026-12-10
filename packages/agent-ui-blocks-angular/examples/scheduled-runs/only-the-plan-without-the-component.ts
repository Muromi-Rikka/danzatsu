import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { planWeek } from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";
import type { ScheduledTask } from "@danzatsu/agent-ui-blocks-angular/scheduled-runs";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const SESSIONS = ["07:00", "12:00", "17:00"];

const TASKS: ScheduledTask[] = [
  { id: "prs", title: "Review open PRs", usage: 45, at: { day: 1, session: 0 } },
  { id: "metrics", title: "Weekly metrics", usage: 60, at: { day: 1, session: 1 } },
  { id: "oauth", title: "Migrate auth", usage: 60 },
  { id: "flaky", title: "Fix flaky tests", usage: 35 },
  { id: "support", title: "Cluster tickets", usage: 40 },
  { id: "changelog", title: "November changelog", usage: 25 },
];

/** `planWeek` returns the plan itself, so you can render it however you like. */
@Component({
  selector: "dz-example",
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 560px">
      <div style="display: flex; flex-wrap: wrap; gap: 12px">
        <label style="display: grid; gap: 4px">
          <span>Start day</span>
          <select [value]="day()" (change)="setDay($event)">
            @for (name of days; track $index; let index = $index) {
              <option [value]="index">{{ name }}</option>
            }
          </select>
        </label>
        <label style="display: grid; gap: 4px">
          <span>Start session</span>
          <select [value]="session()" (change)="setSession($event)">
            @for (name of sessions; track $index; let index = $index) {
              <option [value]="index">{{ name }}</option>
            }
          </select>
        </label>
      </div>
      <div style="display: grid; gap: 8px">
        @for (
          part of plan().parts;
          track part.task.id + "-" + part.day + "-" + part.session + "-" + part.part
        ) {
          <div style="display: grid; grid-template-columns: 1fr auto; gap: 12px">
            <span>
              {{ part.task.title }}
              @if (part.parts > 1) {
                · part {{ part.part + 1 }}/{{ part.parts }}
              }
            </span>
            <span>{{ days[part.day] ?? "" }} · {{ sessions[part.session] ?? "" }}</span>
          </div>
        }
      </div>
      <p>{{ plan().parts.length }} blocks placed · {{ plan().stack.length }} unplaced</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly days = DAYS;
  protected readonly sessions = SESSIONS;
  protected readonly day = signal(1);
  protected readonly session = signal(0);

  protected readonly plan = computed(() =>
    planWeek(TASKS, {
      days: DAYS.length,
      sessions: SESSIONS.length,
      now: { day: this.day(), session: this.session() },
      limit: 100,
      minPiece: 15,
    }),
  );

  protected setDay(event: Event): void {
    this.day.set(Number((event.target as HTMLSelectElement).value));
  }

  protected setSession(event: Event): void {
    this.session.set(Number((event.target as HTMLSelectElement).value));
  }
}
