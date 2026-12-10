import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { RunningNow } from "@danzatsu/agent-ui-blocks-angular/running-now";
import type { RunningTask } from "@danzatsu/agent-ui-blocks-angular/running-now";

const INITIAL: RunningTask[] = [
  {
    id: "refund",
    title: "Refund review",
    step: "Approve a $240 refund to Acme",
    done: 1,
    total: 3,
    state: "needs-you",
  },
  {
    id: "ingest",
    title: "Ingest pipeline",
    step: "Embedding chunks",
    done: 2,
    total: 4,
    state: "running",
  },
  {
    id: "docs",
    title: "Evalkit docs",
    step: "Published 14 pages",
    done: 3,
    total: 3,
    state: "done",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Running 212 tests",
    done: 1,
    total: 4,
    state: "paused",
  },
];

@Component({
  selector: "dz-example",
  imports: [RunningNow],
  template: `
    <div style="width: 100%; max-width: 380px">
      <div [attr.style]="open() ? 'min-height: 420px' : null">
        <dz-running-now
          [tasks]="tasks()"
          [open]="open()"
          (onOpenChange)="open.set($event)"
          align="start"
          [labels]="labels"
          (onPause)="patch($event, 'paused')"
          (onResume)="patch($event, 'running')"
        />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly tasks = signal<RunningTask[]>(INITIAL);
  protected readonly open = signal(true);
  protected readonly labels = {
    title: "Agents",
    attention: "waiting",
    attentionBadge: "Waiting",
    openAll: "All agents",
  };

  protected patch(id: string, state: RunningTask["state"]): void {
    this.tasks.update((current) =>
      current.map((task) => (task.id === id ? { ...task, state } : task)),
    );
  }
}
