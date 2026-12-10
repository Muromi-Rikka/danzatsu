import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { PlanVsActual } from "@danzatsu/agent-ui-blocks-angular/plan-vs-actual";
import type { PlanStep } from "@danzatsu/agent-ui-blocks-angular/plan-vs-actual";

/** The seeded moment, in ms into the run. */
const CAPTURED = 2188;
/** The demo plays the run at 10× real time. */
const SPEED = 10;
/** Wall-clock time the finished run holds before it loops. */
const HOLD = 4000;

interface DemoStep {
  id: string;
  title: string;
  plan: number;
  planCost: number;
  deps?: string[];
  took: number;
  spent: number;
}

/** The demo's steps: planned span, planned spend, real span and real spend. */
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

/** The demo's real timeline: every step starts a second after the last dependency ends. */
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

function still(): boolean {
  const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  return query ? query.matches : false;
}

@Component({
  selector: "dz-page",
  imports: [PlanVsActual],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-plan-vs-actual [steps]="steps()" [now]="now()" task="Ship the pricing page" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly frozen = signal(this.bare);
  protected readonly now = signal(this.bare || still() ? CAPTURED : 0);
  private clock = 0;

  constructor() {
    effect((onCleanup) => {
      // The capture gate loads ?bare=1 right after network idle; keep the page quiescent.
      if (this.bare || this.frozen() || still()) return;
      let frame = 0;
      let last = 0;
      this.clock = performance.now();
      const tick = (time: number) => {
        if (time - last >= 32) {
          last = time;
          const elapsed = (time - this.clock) * SPEED;
          if (elapsed > END + HOLD * SPEED) {
            this.clock = time;
            this.now.set(0);
          } else {
            this.now.set(Math.min(END, Math.max(0, elapsed)));
          }
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  // Only a real person freezes the storyboard: pointerenter/focus fire during load.
  protected stop(event: Event): void {
    if (event.isTrusted) this.frozen.set(true);
  }

  protected readonly steps = computed<PlanStep[]>(() =>
    DEMO.map((step, index) => {
      const at = TIMELINE[index]!;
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
