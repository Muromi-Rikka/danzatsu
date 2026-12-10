import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";
import { ParallelAttempts } from "@danzatsu/agent-ui-blocks-angular/parallel-attempts";
import type { Attempt } from "@danzatsu/agent-ui-blocks-angular/parallel-attempts";

interface Run {
  id: string;
  name: string;
  approach: string;
  ends: number;
  fails?: number;
  score?: number;
  steps: [number, string][];
  note: string;
  cost: number;
}

const RUNS: Run[] = [
  {
    id: "a",
    name: "Claude Opus 5.5",
    approach: "Add a retry with backoff",
    ends: 9.2,
    score: 78,
    steps: [
      [0, "Reading checkout.spec.ts"],
      [2, "Writing the retry"],
      [4.4, "Running tests"],
    ],
    note: "20/20 runs green · adds 1.4s per test",
    cost: 0.31,
  },
  {
    id: "b",
    name: "GPT-6 Sol",
    approach: "Mock the payment API",
    ends: 7.4,
    score: 94,
    steps: [
      [0, "Reading payment.ts"],
      [1.6, "Writing the mock"],
      [3.6, "Running tests"],
    ],
    note: "20/20 runs green · suite 30% faster",
    cost: 0.27,
  },
  {
    id: "c",
    name: "Gemini 3.8 Pro",
    approach: "Wait for the network to settle",
    ends: 6.1,
    fails: 6.1,
    steps: [
      [0, "Reading checkout.spec.ts"],
      [1.8, "Adding the waits"],
      [3.4, "Running tests"],
    ],
    note: "Still flaky – 3 of 20 runs failed",
    cost: 0.18,
  },
];

const SEED = 424;
const LOOP = 15_000;

@Component({
  selector: "dz-page",
  imports: [ParallelAttempts, ModelMark],
  template: `
    <div (pointerdown)="stopped.set(true)" (keydown)="stopped.set(true)">
      <dz-parallel-attempts
        [attempts]="attempts()"
        [picked]="null"
        title="Best of 3"
        task="Fix the flaky checkout test"
      />
    </div>
    <ng-template #claude><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly stopped = signal(false);
  private readonly elapsed = signal(SEED);
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");

  protected readonly attempts = computed<Attempt[]>(() => {
    const e = this.elapsed() / 1000;
    return RUNS.map((run) => {
      const icon = run.id === "a" ? this.claude() : run.id === "b" ? this.openai() : this.gemini();
      const base: Attempt = {
        id: run.id,
        name: run.name,
        approach: run.approach,
        icon,
        status: "running",
      };
      if (e < run.ends) {
        const at =
          [...run.steps].toReversed().find(([start]) => e >= start)?.[1] ?? run.steps[0]?.[1] ?? "";
        const tests = at === "Running tests";
        const last = run.steps[run.steps.length - 1]?.[0] ?? 0;
        const done = Math.min(
          20,
          Math.max(1, Math.floor(((e - last) / (run.ends - last)) * 20) + 1),
        );
        return {
          ...base,
          progress: e / (run.fails ? run.ends / 0.62 : run.ends),
          step: tests ? `Running tests ${done}/20` : at,
          cost: run.cost * (e / run.ends),
        };
      }
      if (run.fails) {
        return {
          ...base,
          status: "failed",
          progress: 0.62,
          note: run.note,
          took: run.ends * 17_000,
          cost: run.cost,
        };
      }
      return {
        ...base,
        status: "done",
        score: run.score,
        note: run.note,
        took: run.ends * 17_000,
        cost: run.cost,
      };
    });
  });

  constructor() {
    effect((onCleanup) => {
      if (this.stopped() || new URLSearchParams(location.search).get("bare") === "1") return;
      const id = window.setInterval(() => {
        this.elapsed.update((value) => (value >= LOOP ? 0 : value + 100));
      }, 100);
      onCleanup(() => window.clearInterval(id));
    });
  }
}
