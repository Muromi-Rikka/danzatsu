import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { AgentSteering } from "@danzatsu/agent-ui-blocks-angular/agent-steering";
import type { SteerNote, SteerStep } from "@danzatsu/agent-ui-blocks-angular/agent-steering";

const TITLE_AFTER: Record<string, string> = {
  write: "Write migration 0042 for Postgres 16",
};

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations", status: "done", duration: 1400 },
  { id: "draft", title: "Plan the split into accounts and profiles", status: "active" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
];

let counter = 0;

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
        status="running"
        (onQueue)="note($event)"
        [onInterrupt]="note"
        [onRemove]="remove"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly steps = signal<SteerStep[]>(PLAN);
  protected readonly queue = signal<SteerNote[]>([]);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const timer = window.setTimeout(() => {
      const picked = this.queue();
      this.queue.set([]);
      this.steps.update((current) =>
        current.map((step, at): SteerStep => {
          if (at === 1) return { ...step, status: "done", duration: 2600 };
          if (at === 2) {
            return {
              ...step,
              title: TITLE_AFTER[step.id] ?? step.title,
              status: "active",
              startedAt: Date.now(),
              notes: picked.map((note) => ({ ...note, picked: "next" as const })),
            };
          }
          return step;
        }),
      );
    }, 2600);
    this.destroyRef.onDestroy(() => window.clearTimeout(timer));
  }

  protected readonly note = (text: string) => {
    counter += 1;
    this.queue.update((current) => [...current, { id: `n${counter}`, text }]);
  };

  protected readonly remove = (id: string) => {
    this.queue.update((current) => current.filter((item) => item.id !== id));
  };
}
