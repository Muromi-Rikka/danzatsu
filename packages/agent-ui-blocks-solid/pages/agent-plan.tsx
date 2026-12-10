import { createEffect, createSignal, onCleanup } from "solid-js";
import {
  AgentPlan,
  type PlanStatus,
  type PlanStep,
  type PlanStepStatus,
} from "@danzatsu/agent-ui-blocks-solid/agent-plan";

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

const noop = () => {};

export default function Page() {
  const [status, setStatus] = createSignal<PlanStatus>("draft");
  const [steps, setSteps] = createSignal<PlanStep[]>(BASE);
  const [round, setRound] = createSignal(0);
  let stopped = false;
  const timers: number[] = [];

  const later = (run: () => void, ms: number) => {
    timers.push(window.setTimeout(run, ms));
  };

  const startRun = () => {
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
  };

  function retryFrom(id: string) {
    const index = steps().findIndex((step) => step.id === id);
    if (index < 0) return;
    setSteps((current) =>
      current.map((step, at) =>
        at < index ? step : { ...stripped(step), status: at === index ? "active" : "pending" },
      ),
    );
    setStatus("running");
    let clock = 0;
    for (const [offset, step] of steps().slice(index).entries()) {
      clock += DURATION[step.id] ?? 0;
      const settledIndex = index + offset;
      later(() => setSteps((current) => settled(current, settledIndex, "done")), clock);
    }
    later(() => setStatus("done"), clock);
  }

  const swap = () =>
    setSteps((current) => {
      const byId = new Map(current.map((step) => [step.id, step]));
      const next = ["revenue", "launches", "memo", "slides", "send"]
        .map((id) => byId.get(id))
        .filter((step): step is PlanStep => step !== undefined);
      return next.length === current.length ? next : current;
    });

  createEffect(
    () => round(),
    () => {
      if (stopped || new URLSearchParams(location.search).get("bare") === "1") return;
      let pending = 0;
      let step = 0;
      const actions: Array<[number, () => void]> = [
        [1200, swap],
        [1400, startRun],
      ];
      const next = () => {
        if (stopped || step >= actions.length) return;
        const [delay, action] = actions[step]!;
        pending = window.setTimeout(() => {
          if (stopped) return;
          action();
          step += 1;
          next();
        }, delay);
      };
      next();
      const reset = window.setTimeout(() => {
        if (stopped) return;
        setSteps(BASE);
        setStatus("draft");
        setRound((value) => value + 1);
      }, 16_000);
      return () => {
        window.clearTimeout(pending);
        window.clearTimeout(reset);
      };
    },
  );

  onCleanup(() => {
    for (const timer of timers) window.clearTimeout(timer);
  });

  const stop = () => {
    stopped = true;
  };

  return (
    <div onPointerDown={stop} onPointerCancel={stop}>
      <AgentPlan
        title="Prepare the Q3 board update"
        estimate="~2 min"
        steps={steps()}
        status={status()}
        onChange={setSteps}
        onRun={startRun}
        onCancel={noop}
        onRetry={retryFrom}
      />
    </div>
  );
}
