import { defineComponent, h, onScopeDispose, shallowRef } from "vue";
import {
  AgentPlan,
  type PlanStatus,
  type PlanStep,
} from "@danzatsu/agent-ui-blocks-vue/agent-plan";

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

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<PlanStep[]>(
      BASE.map((step, index) => ({ ...step, status: index === 0 ? "active" : "pending" })),
    );
    const status = shallowRef<PlanStatus>("running");

    const timers: number[] = [];
    BASE.forEach((_, index) => {
      timers.push(
        window.setTimeout(
          () => {
            steps.value = steps.value.map((step, at) =>
              at === index
                ? { ...step, status: "done", duration: STEP_MS }
                : at === index + 1
                  ? { ...step, status: "active" }
                  : step,
            );
            if (index === BASE.length - 1) status.value = "done";
          },
          (index + 1) * STEP_MS,
        ),
      );
    });
    onScopeDispose(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });

    return () =>
      h("div", { style: { width: "100%", maxWidth: "520px" } }, [
        h(AgentPlan, {
          title: "Prepare the Q3 board update",
          estimate: "~2 min",
          steps: steps.value,
          status: status.value,
        }),
      ]);
  },
});
