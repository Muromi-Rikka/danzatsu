import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { HandoffSwimlanes } from "@danzatsu/agent-ui-blocks-angular/handoff-swimlanes";
import type { SwimLane, SwimTask } from "@danzatsu/agent-ui-blocks-angular/handoff-swimlanes";

const LANES: SwimLane[] = [
  { id: "you", name: "You", kind: "person", role: "Owner" },
  { id: "planner", name: "Planner", role: "Splits the work" },
  { id: "coder", name: "Coder", role: "Writes code" },
  { id: "writer", name: "Writer", role: "Docs & changelog" },
  { id: "vercel", name: "Vercel", kind: "tool", role: "Deploys" },
];

const TASKS: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start", status: "done" },
  { id: "plan", lane: "planner", title: "Split into tasks", status: "done", duration: "14s" },
  {
    id: "fix",
    lane: "coder",
    title: "Fix invoice rounding",
    status: "active",
    after: ["plan"],
    detail: "Rounds once per invoice instead of per line – PR #482.",
  },
  {
    id: "notes",
    lane: "writer",
    title: "Draft the changelog",
    status: "active",
    after: ["plan"],
    detail: "Invoice totals now match your line items to the cent.",
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    status: "queued",
    after: ["fix", "notes"],
  },
  {
    id: "deploy",
    lane: "vercel",
    title: "Deploy to production",
    status: "queued",
    after: ["approve"],
  },
  { id: "end", lane: "you", title: "Shipped", kind: "end", status: "queued" },
];

/** A click or Enter on a box opens its card; `onSelect` reports the task or null. */
@Component({
  selector: "dz-example",
  imports: [HandoffSwimlanes],
  template: `
    <div style="display: grid; gap: 10px; width: 100%">
      <dz-handoff-swimlanes
        title="Ship the billing fix"
        [lanes]="lanes"
        [tasks]="tasks"
        (onSelect)="select($event)"
      />
      <p style="display: grid; gap: 4px; padding: 0 4px">
        @if (opened() === null) {
          Nothing is open yet – pick any box.
        } @else {
          Opened: {{ opened() }}
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly lanes = LANES;
  protected readonly tasks = TASKS;
  protected readonly opened = signal<string | null>(null);

  protected select(task: SwimTask | null): void {
    this.opened.set(task?.title ?? null);
  }
}
