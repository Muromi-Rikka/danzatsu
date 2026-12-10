import { useCallback, useEffect, useRef, useState } from "react";
import {
  AgentPlan,
  type PlanStatus,
  type PlanStep,
  type PlanStepStatus,
} from "@danzatsu/agent-ui-blocks/agent-plan";

const BASE: PlanStep[] = [
  {
    id: "revenue",
    title: "Pull Q3 revenue and ARR",
    detail: "Monthly revenue, ARR and net retention",
    tool: "stripe.query",
  },
  {
    id: "launches",
    title: "Summarize product launches",
    detail: "Shipped projects and adoption",
    tool: "linear.search",
  },
  {
    id: "slides",
    title: "Build the KPI slides",
    detail: "Six charts in the board template",
    tool: "slides.create",
  },
  {
    id: "memo",
    title: "Draft the board memo",
    detail: "One page, wins, risks and asks",
    tool: "docs.write",
  },
  {
    id: "send",
    title: "Send the draft to Maya for review",
    tool: "gmail.draft",
  },
];

const DURATION: Record<string, number> = {
  revenue: 1300,
  launches: 1100,
  memo: 1300,
  slides: 1400,
  send: 900,
};

const FAILURE = "Slides API timed out after 30s";

const stripped = (step: PlanStep): PlanStep => ({
  id: step.id,
  title: step.title,
  detail: step.detail,
  tool: step.tool,
});

function settled(steps: PlanStep[], index: number, status: PlanStepStatus): PlanStep[] {
  return steps.map((step, at) => {
    if (at === index) {
      return status === "done"
        ? { ...step, status, duration: DURATION[step.id] ?? 0 }
        : { ...step, status };
    }
    if (status === "done" && at === index + 1) return { ...step, status: "active" };
    return step;
  });
}

export default function Page() {
  const [status, setStatus] = useState<PlanStatus>("draft");
  const [steps, setSteps] = useState<PlanStep[]>(BASE);
  const [round, setRound] = useState(0);
  const stopped = useRef(false);
  const timers = useRef<number[]>([]);

  const later = useCallback((run: () => void, ms: number) => {
    timers.current.push(window.setTimeout(run, ms));
  }, []);

  const startRun = useCallback(() => {
    setStatus("running");
    setSteps((current) => current.map((step) => ({ ...stripped(step), status: "pending" })));
    later(() => setSteps((current) => settled(current, 0, "active")), 300);
    later(() => setSteps((current) => settled(current, 0, "done")), 1600);
    later(() => setSteps((current) => settled(current, 1, "done")), 2700);
    later(() => setSteps((current) => settled(current, 2, "done")), 4000);
    later(
      () =>
        setSteps((current) =>
          current.map((step) =>
            step.status === "active" ? { ...step, status: "failed", error: FAILURE } : step,
          ),
        ),
      5400,
    );
    later(
      () =>
        setSteps((current) =>
          current.map((step) => (step.status === "failed" ? { ...step, status: "active" } : step)),
        ),
      7600,
    );
    later(() => setSteps((current) => settled(current, 3, "done")), 9000);
    later(() => {
      setSteps((current) => settled(current, 4, "done"));
      setStatus("done");
    }, 9900);
  }, [later]);

  function retryFrom(id: string) {
    const index = steps.findIndex((step) => step.id === id);
    if (index < 0) return;
    setSteps((current) =>
      current.map((step, at) =>
        at < index ? step : { ...stripped(step), status: at === index ? "active" : "pending" },
      ),
    );
    setStatus("running");
    let clock = 0;
    for (const [offset, step] of steps.slice(index).entries()) {
      clock += DURATION[step.id] ?? 0;
      const settledIndex = index + offset;
      later(() => setSteps((current) => settled(current, settledIndex, "done")), clock);
    }
    later(() => setStatus("done"), clock);
  }

  const swap = useCallback(
    () =>
      setSteps((current) => {
        const byId = new Map(current.map((step) => [step.id, step]));
        const next = ["revenue", "launches", "memo", "slides", "send"]
          .map((id) => byId.get(id))
          .filter((step): step is PlanStep => step !== undefined);
        return next.length === current.length ? next : current;
      }),
    [],
  );

  useEffect(() => {
    if (stopped.current || new URLSearchParams(location.search).get("bare") === "1") return;
    let pending = 0;
    let step = 0;
    const actions: Array<[number, () => void]> = [
      [1200, swap],
      [1400, startRun],
    ];
    const next = () => {
      if (stopped.current || step >= actions.length) return;
      const [delay, action] = actions[step]!;
      pending = window.setTimeout(() => {
        if (stopped.current) return;
        action();
        step += 1;
        next();
      }, delay);
    };
    next();
    const reset = window.setTimeout(() => {
      if (stopped.current) return;
      setSteps(BASE);
      setStatus("draft");
      setRound((value) => value + 1);
    }, 16_000);
    return () => {
      window.clearTimeout(pending);
      window.clearTimeout(reset);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the storyboard restarts on round, not on the handlers it schedules
  }, [round, swap, startRun]);

  useEffect(() => {
    const current = timers.current;
    return () => {
      for (const timer of current) window.clearTimeout(timer);
    };
  }, []);

  const stop = () => {
    stopped.current = true;
  };

  return (
    <div onPointerDownCapture={stop} onPointerCancelCapture={stop}>
      <AgentPlan
        title="Prepare the Q3 board update"
        estimate="~2 min"
        steps={steps}
        status={status}
        onChange={setSteps}
        onRun={startRun}
        onCancel={() => {}}
        onRetry={retryFrom}
      />
    </div>
  );
}
