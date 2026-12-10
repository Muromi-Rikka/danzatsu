import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { AgentSteering } from "@danzatsu/agent-ui-blocks-angular/agent-steering";
import type {
  SteerNote,
  SteerStatus,
  SteerStep,
} from "@danzatsu/agent-ui-blocks-angular/agent-steering";

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations", status: "done", duration: 1400 },
  { id: "draft", title: "Plan the split into accounts and profiles", status: "active" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
  { id: "pr", title: "Open a pull request for review" },
];

@Component({
  selector: "dz-example",
  imports: [AgentSteering],
  template: `
    <div style="width: 100%; max-width: 480px">
      <dz-agent-steering
        title="Migrate users table"
        agent="Claude Opus 5.5"
        [steps]="steps()"
        [queue]="queue()"
        [status]="status()"
        (onQueue)="queueNote($event)"
        [onInterrupt]="interrupt"
        [onRemove]="remove"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = signal<SteerStep[]>(PLAN);
  protected readonly queue = signal<SteerNote[]>([]);
  protected readonly status = signal<SteerStatus>("running");
  private readonly destroyRef = inject(DestroyRef);
  private timer = 0;
  private index = 1;

  constructor() {
    this.timer = window.setTimeout(() => this.advance(), 3000);
    this.destroyRef.onDestroy(() => window.clearTimeout(this.timer));
  }

  protected readonly queueNote = (text: string) => {
    this.queue.update((current) => [...current, { id: `n${Date.now()}`, text }]);
  };

  protected readonly remove = (id: string) => {
    this.queue.update((current) => current.filter((item) => item.id !== id));
  };

  protected readonly interrupt = (text: string, queuedId?: string) => {
    if (queuedId) this.queue.update((current) => current.filter((note) => note.id !== queuedId));
    const id = queuedId ?? `n${Date.now()}`;
    if (!this.steps().some((step) => step.status === "active")) {
      this.queue.update((current) => [...current, { id, text }]);
      return;
    }
    const note: SteerNote = { id, text, picked: "now" };
    this.steps.update((current) =>
      current.map((step) =>
        step.status === "active"
          ? { ...step, startedAt: Date.now(), notes: [...(step.notes ?? []), note] }
          : step,
      ),
    );
  };

  private advance(): void {
    this.index += 1;
    if (this.index >= PLAN.length) {
      this.steps.update((current) =>
        current.map((step) =>
          step.status === "done" ? step : { ...step, status: "done", duration: 2400 },
        ),
      );
      this.status.set("done");
      return;
    }
    const index = this.index;
    this.steps.update((current) =>
      current.map((step, at) => {
        if (at < index) return { ...step, status: "done" as const, duration: 2400 };
        if (at === index) return { ...step, status: "active" as const, startedAt: Date.now() };
        return step;
      }),
    );
    this.timer = window.setTimeout(() => this.advance(), 3000);
  }
}
