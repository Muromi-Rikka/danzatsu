import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { RunningNow } from "@danzatsu/agent-ui-blocks-angular/running-now";
import type { RunningTask } from "@danzatsu/agent-ui-blocks-angular/running-now";

const INITIAL: RunningTask[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    step: "Embedding chunks",
    done: 2,
    total: 4,
    state: "running",
  },
  {
    id: "refund",
    title: "Refund review",
    step: "Approve a $240 refund to Acme",
    done: 1,
    total: 3,
    state: "needs-you",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Running 212 tests",
    done: 1,
    total: 4,
    state: "paused",
  },
  {
    id: "leads",
    title: "Lead enrichment",
    step: "Loading 420 leads",
    done: 0,
    total: 6,
    state: "running",
  },
  {
    id: "report",
    title: "Weekly report",
    step: "Drafting the summary",
    done: 1,
    total: 5,
    state: "running",
  },
];

@Component({
  selector: "dz-example",
  imports: [RunningNow],
  template: `
    <div style="display: grid; gap: 8px; width: 100%; max-width: 380px">
      <div [attr.style]="open() ? 'min-height: 420px' : null">
        <dz-running-now
          [tasks]="tasks()"
          [open]="open()"
          (onOpenChange)="open.set($event)"
          align="start"
          (onPause)="patch($event, 'paused')"
          (onResume)="patch($event, 'running')"
          (onOpen)="openTask($event)"
          [onOpenAll]="openAll"
        />
      </div>
      @if (notice() !== null) {
        <p style="margin: 0">{{ notice() }}</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly tasks = signal<RunningTask[]>(INITIAL);
  protected readonly open = signal(true);
  protected readonly notice = signal<string | null>(null);

  protected readonly openAll = () => {
    this.notice.update((current) =>
      current === "Opened all background tasks" ? null : "Opened all background tasks",
    );
  };

  protected patch(id: string, state: RunningTask["state"]): void {
    this.tasks.update((current) =>
      current.map((task) => (task.id === id ? { ...task, state } : task)),
    );
  }

  protected openTask(id: string): void {
    const task = this.tasks().find((item) => item.id === id);
    const next = task ? `Opened “${task.title}”` : null;
    if (next) this.notice.update((current) => (current === next ? null : next));
  }
}
