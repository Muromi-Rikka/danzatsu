import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { PlanVsActual } from "@danzatsu/agent-ui-blocks-angular/plan-vs-actual";
import type { PlanStep } from "@danzatsu/agent-ui-blocks-angular/plan-vs-actual";

interface DemoStep {
  id: string;
  title: string;
  plan: number;
  planCost: number;
  deps?: string[];
  took: number;
  spent: number;
}

const DEMO: DemoStep[] = [
  { id: "brief", title: "Read the brief", plan: 20_000, planCost: 0.04, took: 16_000, spent: 0.03 },
  {
    id: "copy",
    title: "Draft the copy",
    plan: 40_000,
    planCost: 0.18,
    deps: ["brief"],
    took: 52_000,
    spent: 0.23,
  },
  {
    id: "layout",
    title: "Build the layout",
    plan: 60_000,
    planCost: 0.32,
    deps: ["brief"],
    took: 85_000,
    spent: 0.47,
  },
  {
    id: "tests",
    title: "Write the tests",
    plan: 30_000,
    planCost: 0.1,
    deps: ["copy"],
    took: 28_000,
    spent: 0.09,
  },
  {
    id: "stripe",
    title: "Wire up Stripe",
    plan: 45_000,
    planCost: 0.16,
    deps: ["layout"],
    took: 38_000,
    spent: 0.14,
  },
  {
    id: "run",
    title: "Run tests and fix",
    plan: 35_000,
    planCost: 0.2,
    deps: ["stripe", "tests"],
    took: 55_000,
    spent: 0.31,
  },
  {
    id: "pr",
    title: "Open the pull request",
    plan: 15_000,
    planCost: 0.03,
    deps: ["run"],
    took: 14_000,
    spent: 0.03,
  },
];

const TIMELINE = (() => {
  const ends = new Map<string, number>();
  return DEMO.map((step) => {
    const start = Math.max(0, ...(step.deps ?? []).map((id) => (ends.get(id) ?? 0) + 1000));
    const end = start + step.took;
    ends.set(step.id, end);
    return { start, end };
  });
})();
const END = Math.max(...TIMELINE.map((at) => at.end));

/** The clock ticks every second, moving the run forward ten seconds at a time. */

@Component({
  selector: "dz-example",
  imports: [PlanVsActual],
  template: ` <dz-plan-vs-actual [steps]="steps()" [now]="now()" task="Ship the pricing page" /> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly now = signal(0);

  constructor() {
    effect((onCleanup) => {
      const timer = setInterval(() => {
        this.now.update((clock) => (clock >= END + 30_000 ? 0 : clock + 10_000));
      }, 1000);
      onCleanup(() => clearInterval(timer));
    });
  }

  protected readonly steps = computed<PlanStep[]>(() =>
    DEMO.map((step, index) => {
      const at = TIMELINE[index] ?? { start: 0, end: 0 };
      const started = at.start <= this.now();
      return {
        id: step.id,
        title: step.title,
        plan: step.plan,
        deps: step.deps,
        planCost: step.planCost,
        start: started ? at.start : undefined,
        end: at.end <= this.now() ? at.end : undefined,
        cost: started ? step.spent * Math.min(1, (this.now() - at.start) / step.took) : undefined,
      };
    }),
  );
}
