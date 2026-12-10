import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { ParallelAttempts } from "@danzatsu/agent-ui-blocks-angular/parallel-attempts";
import type { Attempt } from "@danzatsu/agent-ui-blocks-angular/parallel-attempts";

const ATTEMPTS: Attempt[] = [
  {
    id: "a",
    name: "Claude Opus 5.5",
    approach: "Read the test, patch the timer mock",
    status: "done",
    score: 94,
    note: "Passes 20/20, tightest diff",
    took: 74_000,
    cost: 0.021,
  },
  {
    id: "b",
    name: "GPT-6 Sol",
    approach: "Rewrite the suite around fake timers",
    status: "done",
    score: 88,
    note: "Passes 20/20, larger diff",
    took: 61_000,
    cost: 0.014,
  },
  {
    id: "c",
    name: "Gemini 3.8 Pro",
    approach: "Retry the flaky assertion",
    status: "failed",
    note: "Still flaky on CI",
    took: 22_000,
    cost: 0.004,
  },
];

@Component({
  selector: "dz-example",
  imports: [ParallelAttempts],
  template: `
    <div style="width: 620px; max-width: 100%">
      <dz-parallel-attempts
        [attempts]="attempts()"
        [picked]="picked()"
        title="Best of 3"
        task="Fix the flaky checkout test"
        (onPick)="picked.set($event.id)"
      />
    </div>
    <ng-template #icon>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly picked = signal<string | null>("a");
  private readonly icon = viewChild<TemplateRef<unknown>>("icon");
  protected readonly attempts = computed<Attempt[]>(() =>
    ATTEMPTS.map((attempt) => ({ ...attempt, icon: this.icon() })),
  );
}
