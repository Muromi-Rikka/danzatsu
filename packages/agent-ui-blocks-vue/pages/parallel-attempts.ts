import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import { ParallelAttempts, type Attempt } from "@danzatsu/agent-ui-blocks-vue/parallel-attempts";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

interface Run {
  id: string;
  name: string;
  approach: string;
  icon: Attempt["icon"];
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
    icon: h(ModelMark, { vendor: "claude" }),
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
    icon: h(ModelMark, { vendor: "openai" }),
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
    icon: h(ModelMark, { vendor: "gemini" }),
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

function attemptsAt(elapsed: number): Attempt[] {
  const e = elapsed / 1000;
  return RUNS.map((run) => {
    const base: Attempt = {
      id: run.id,
      name: run.name,
      approach: run.approach,
      icon: run.icon,
      status: "running",
    };
    if (e < run.ends) {
      const at =
        [...run.steps].toReversed().find(([start]) => e >= start)?.[1] ?? run.steps[0]?.[1] ?? "";
      const tests = at === "Running tests";
      const last = run.steps[run.steps.length - 1]?.[0] ?? 0;
      const done = Math.min(20, Math.max(1, Math.floor(((e - last) / (run.ends - last)) * 20) + 1));
      return Object.assign({}, base, {
        progress: e / (run.fails ? run.ends / 0.62 : run.ends),
        step: tests ? `Running tests ${done}/20` : at,
        cost: run.cost * (e / run.ends),
      });
    }
    if (run.fails) {
      return Object.assign({}, base, {
        status: "failed",
        progress: 0.62,
        note: run.note,
        took: run.ends * 17_000,
        cost: run.cost,
      });
    }
    return Object.assign({}, base, {
      status: "done",
      score: run.score,
      note: run.note,
      took: run.ends * 17_000,
      cost: run.cost,
    });
  });
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const elapsed = shallowRef(SEED);
    let stopped = false;
    let timer: number | undefined;

    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    if (!bare) {
      timer = window.setInterval(() => {
        if (stopped) return;
        elapsed.value = elapsed.value >= LOOP ? 0 : elapsed.value + 100;
      }, 100);
    }
    onUnmounted(() => {
      if (timer !== undefined) window.clearInterval(timer);
    });

    const stop = (): void => {
      stopped = true;
    };

    return () =>
      h("div", { onPointerDownCapture: stop, onKeyDownCapture: stop }, [
        h(ParallelAttempts, {
          attempts: attemptsAt(elapsed.value),
          picked: null,
          title: "Best of 3",
          task: "Fix the flaky checkout test",
        }),
      ]);
  },
});
