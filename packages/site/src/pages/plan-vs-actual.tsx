import { useEffect, useRef, useState } from "react";
import { PlanVsActual, type PlanStep } from "@danzatsu/agent-ui-blocks/plan-vs-actual";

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

export default function Page() {
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const [frozen, setFrozen] = useState(bare);
  const [now, setNow] = useState(() => (bare || still() ? CAPTURED : 0));
  const clock = useRef(0);

  useEffect(() => {
    // The capture gate loads ?bare=1 right after network idle; keep the page quiescent.
    if (bare || frozen || still()) return undefined;
    let frame = 0;
    let last = 0;
    clock.current = performance.now();
    const tick = (time: number) => {
      if (time - last >= 32) {
        last = time;
        const elapsed = (time - clock.current) * SPEED;
        if (elapsed > END + HOLD * SPEED) {
          clock.current = time;
          setNow(0);
        } else {
          setNow(Math.min(END, Math.max(0, elapsed)));
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [bare, frozen]);

  // Only a real person freezes the storyboard: pointerenter/focus fire during load.
  const stop = (event: { nativeEvent: Event }) => {
    if (event.nativeEvent.isTrusted) setFrozen(true);
  };

  const steps: PlanStep[] = DEMO.map((step, index) => {
    const at = TIMELINE[index]!;
    const started = at.start <= now;
    return {
      id: step.id,
      title: step.title,
      plan: step.plan,
      deps: step.deps,
      planCost: step.planCost,
      start: started ? at.start : undefined,
      end: at.end <= now ? at.end : undefined,
      cost: started ? step.spent * Math.min(1, (now - at.start) / step.took) : undefined,
    };
  });

  return (
    <div onPointerDownCapture={stop} onKeyDownCapture={stop}>
      <PlanVsActual steps={steps} now={now} task="Ship the pricing page" />
    </div>
  );
}
