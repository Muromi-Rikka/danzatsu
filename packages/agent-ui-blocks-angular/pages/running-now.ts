import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { RunningNow } from "@danzatsu/agent-ui-blocks-angular/running-now";
import type { RunningTask } from "@danzatsu/agent-ui-blocks-angular/running-now";

const initial: RunningTask[] = [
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
    id: "report",
    title: "Weekly report",
    step: "Drafting the summary",
    done: 1,
    total: 5,
    state: "running",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Paused · Running 212 tests",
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
];

@Component({
  selector: "dz-page",
  imports: [RunningNow],
  template: `
    <div style="display: flex; justify-content: center; width: 100%">
      <div [attr.style]="sceneStyle()">
        <dz-running-now
          [tasks]="tasks()"
          [open]="open()"
          (onOpenChange)="open.set($event)"
          align="start"
          (onPause)="patch($event, 'paused')"
          (onResume)="patch($event, 'running')"
          (onOpen)="noop()"
          [onOpenAll]="noop"
        />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly tasks = signal<RunningTask[]>(initial);
  protected readonly open = signal(true);
  protected readonly sceneStyle = () =>
    this.open()
      ? "flex: none; width: min(340px, calc(100vw - 32px)); min-height: 420px"
      : "flex: none; width: min(340px, calc(100vw - 32px))";
  protected readonly noop = () => {};

  protected patch(id: string, state: RunningTask["state"]): void {
    this.tasks.update((current) =>
      current.map((task) => (task.id === id ? { ...task, state } : task)),
    );
  }
}
