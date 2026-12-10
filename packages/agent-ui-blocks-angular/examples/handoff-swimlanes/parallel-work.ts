import { ChangeDetectionStrategy, Component } from "@angular/core";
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
  {
    id: "plan",
    lane: "planner",
    title: "Split into tasks",
    status: "done",
    duration: "14s",
    detail: "A rounding fix and a changelog entry for it.",
  },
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
    detail: "PR #482 and the changelog go out together.",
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

/** Two tasks after the same one run side by side; the gate waits for both. */
@Component({
  selector: "dz-example",
  imports: [HandoffSwimlanes],
  template: `<dz-handoff-swimlanes title="Ship the billing fix" [lanes]="lanes" [tasks]="tasks" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly lanes = LANES;
  protected readonly tasks = TASKS;
}
