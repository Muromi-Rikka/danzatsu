import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AgentCheckpoints } from "@danzatsu/agent-ui-blocks-angular/agent-checkpoints";
import type { Checkpoint } from "@danzatsu/agent-ui-blocks-angular/agent-checkpoints";

const HISTORY: Checkpoint[] = [
  {
    id: "c1",
    title: "Read the brief",
    status: "done",
    at: 9_000,
    cost: 0.02,
  },
  {
    id: "c2",
    parent: "c1",
    title: "Scaffolded the pricing page",
    files: 4,
    status: "done",
    at: 30_000,
    cost: 0.06,
  },
  {
    id: "c3",
    parent: "c2",
    title: "Wrote the plan copy",
    files: 1,
    status: "done",
    at: 47_000,
    cost: 0.05,
  },
  {
    id: "c4",
    parent: "c3",
    title: "Built the pricing table",
    files: 3,
    status: "done",
    at: 81_000,
    cost: 0.11,
  },
  {
    id: "c5",
    parent: "c4",
    title: "Added the checkout",
    files: 5,
    status: "failed",
    at: 122_000,
    cost: 0.14,
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentCheckpoints],
  template: `
    <dz-agent-checkpoints task="Ship the pricing page" [checkpoints]="history" head="c5" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly history = HISTORY;
}
