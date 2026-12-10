import { defineComponent, h, onScopeDispose, shallowRef, watch } from "vue";
import {
  AgentPlan,
  type PlanStatus,
  type PlanStep,
  type PlanStepStatus,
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

export default defineComponent({
  name: "DzPage",
  setup() {
    const status = shallowRef<PlanStatus>("draft");
    const steps = shallowRef<PlanStep[]>(BASE);
    const round = shallowRef(0);
    let stopped = false;
    const timers: number[] = [];
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

    onScopeDispose(() => {
      for (const timer of timers) window.clearTimeout(timer);
    });

    const later = (run: () => void, ms: number) => {
      timers.push(window.setTimeout(run, ms));
    };

    const startRun = () => {
      status.value = "running";
      steps.value = steps.value.map((step) => ({ ...stripped(step), status: "pending" }));
      later(() => (steps.value = settled(steps.value, 0, "active")), 300);
      later(() => (steps.value = settled(steps.value, 0, "done")), 1600);
      later(() => (steps.value = settled(steps.value, 1, "done")), 2700);
      later(() => (steps.value = settled(steps.value, 2, "done")), 4000);
      later(() => {
        steps.value = steps.value.map((step) =>
          step.status === "active" ? { ...step, status: "failed", error: FAILURE } : step,
        );
      }, 5400);
      later(() => {
        steps.value = steps.value.map((step) =>
          step.status === "failed" ? { ...step, status: "active" } : step,
        );
      }, 7600);
      later(() => (steps.value = settled(steps.value, 3, "done")), 9000);
      later(() => {
        steps.value = settled(steps.value, 4, "done");
        status.value = "done";
      }, 9900);
    };

    const retryFrom = (id: string) => {
      const index = steps.value.findIndex((step) => step.id === id);
      if (index < 0) return;
      const current = steps.value;
      steps.value = current.map((step, at) =>
        at < index ? step : { ...stripped(step), status: at === index ? "active" : "pending" },
      );
      status.value = "running";
      let clock = 0;
      for (const [offset, step] of current.slice(index).entries()) {
        clock += DURATION[step.id] ?? 0;
        const settledIndex = index + offset;
        later(() => (steps.value = settled(steps.value, settledIndex, "done")), clock);
      }
      later(() => (status.value = "done"), clock);
    };

    const swap = () => {
      const byId = new Map(steps.value.map((step) => [step.id, step]));
      const next = ["revenue", "launches", "memo", "slides", "send"]
        .map((id) => byId.get(id))
        .filter((step): step is PlanStep => step !== undefined);
      if (next.length === steps.value.length) steps.value = next;
    };

    watch(
      round,
      () => {
        if (stopped || bare) return;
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
          steps.value = BASE;
          status.value = "draft";
          round.value += 1;
        }, 16_000);
        return () => {
          window.clearTimeout(pending);
          window.clearTimeout(reset);
        };
      },
      { immediate: true, flush: "post" },
    );

    const stop = (event: Event) => {
      if (event.isTrusted) stopped = true;
    };

    return () =>
      h("div", { onPointerdownCapture: stop, onPointercancelCapture: stop }, [
        h(AgentPlan, {
          title: "Prepare the Q3 board update",
          estimate: "~2 min",
          steps: steps.value,
          status: status.value,
          onChange: (next: PlanStep[]) => {
            steps.value = next;
          },
          onRun: startRun,
          onCancel: () => {},
          onRetry: retryFrom,
        }),
      ]);
  },
});
