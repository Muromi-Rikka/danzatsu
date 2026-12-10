import { createSignal, onSettled } from "solid-js";
import {
  AgentPlan,
  type PlanStatus,
  type PlanStep,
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
];

const STEP_MS = 1300;

export default function Example() {
  const [steps, setSteps] = createSignal<PlanStep[]>(
    BASE.map((step, index) => ({ ...step, status: index === 0 ? "active" : "pending" })),
  );
  const [status, setStatus] = createSignal<PlanStatus>("running");

  onSettled(() => {
    const timers: number[] = [];
    BASE.forEach((_, index) => {
      timers.push(
        window.setTimeout(
          () => {
            setSteps((current) =>
              current.map((step, at) =>
                at === index
                  ? { ...step, status: "done", duration: STEP_MS }
                  : at === index + 1
                    ? { ...step, status: "active" }
                    : step,
              ),
            );
            if (index === BASE.length - 1) setStatus(() => "done");
          },
          (index + 1) * STEP_MS,
        ),
      );
    });
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  });

  return (
    <div style={{ width: "100%", "max-width": "520px" }}>
      <AgentPlan
        title="Prepare the Q3 board update"
        estimate="~2 min"
        steps={steps()}
        status={status()}
      />
    </div>
  );
}
