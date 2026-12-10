import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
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
        title="Best of 3"
        task="Fix the flaky checkout test"
      />
    </div>
    <ng-template #claude>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
        <path d="M7 15c2-4 4-6 5-6s3 2 5 6" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
    <ng-template #openai>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" />
        <circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
    </ng-template>
    <ng-template #gemini>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" fill="currentColor" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");
  protected readonly attempts = computed<Attempt[]>(() =>
    ATTEMPTS.map((attempt) => ({
      ...attempt,
      icon: attempt.id === "a" ? this.claude() : attempt.id === "b" ? this.openai() : this.gemini(),
    })),
  );
}
