import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { HandoffSwimlanes } from "@danzatsu/agent-ui-blocks-angular/handoff-swimlanes";
import type { SwimLane, SwimTask } from "@danzatsu/agent-ui-blocks-angular/handoff-swimlanes";

const LANES: SwimLane[] = [
  { id: "you", name: "You", kind: "person", role: "Owner" },
  { id: "planner", name: "Planner", role: "Splits the work" },
  { id: "coder", name: "Coder", role: "Writes code" },
  { id: "writer", name: "Writer", role: "Docs & changelog" },
  { id: "reviewer", name: "Reviewer", role: "Reviews PRs" },
  { id: "vercel", name: "Vercel", kind: "tool", role: "Deploys" },
];

const BASE: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start", status: "done" },
  { id: "plan", lane: "planner", title: "Split into tasks", status: "done", duration: "14s" },
  {
    id: "fix",
    lane: "coder",
    title: "Fix invoice rounding",
    status: "done",
    after: ["plan"],
    duration: "2m 40s",
  },
  {
    id: "notes",
    lane: "writer",
    title: "Draft the changelog",
    status: "done",
    after: ["plan"],
    duration: "38s",
  },
  {
    id: "review",
    lane: "reviewer",
    title: "Review PR #482",
    status: "done",
    after: ["fix"],
    duration: "1m 05s",
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    status: "waiting",
    after: ["notes", "review"],
    detail: "PR #482 and the changelog are ready to go out together.",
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

/** A waiting gate shows Approve and Reject in its card; either closes it. */
@Component({
  selector: "dz-example",
  imports: [HandoffSwimlanes],
  template: `
    <div style="display: grid; gap: 10px; width: 100%">
      <dz-handoff-swimlanes
        title="Ship the billing fix"
        [lanes]="lanes"
        [tasks]="tasks()"
        (onApprove)="decision.set('allowed')"
        (onReject)="decision.set('rejected')"
      />
      <p style="display: grid; gap: 4px; padding: 0 4px">
        @if (decision() === "waiting") {
          The gate is waiting for you – open it to approve or reject.
        } @else if (decision() === "allowed") {
          Approved – deploy is running.
        } @else {
          Rejected – deploy was skipped.
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly lanes = LANES;
  protected readonly decision = signal<"waiting" | "allowed" | "rejected">("waiting");
  protected readonly tasks = computed(() =>
    BASE.map((task): SwimTask => {
      if (task.id === "approve") {
        const status =
          this.decision() === "allowed"
            ? "done"
            : this.decision() === "rejected"
              ? "failed"
              : "waiting";
        return Object.assign({}, task, { status });
      }
      if (task.id === "deploy") {
        const status =
          this.decision() === "allowed"
            ? "active"
            : this.decision() === "rejected"
              ? "skipped"
              : "queued";
        return Object.assign({}, task, { status });
      }
      return task;
    }),
  );
}
