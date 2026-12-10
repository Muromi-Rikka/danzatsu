import { defineComponent, h, shallowRef } from "vue";
import { ParallelAttempts, type Attempt } from "@danzatsu/agent-ui-blocks-vue/parallel-attempts";

const ICON = () =>
  h("svg", { width: "16", height: "16", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", {
      cx: "12",
      cy: "12",
      r: "9",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
  ]);

const ATTEMPTS: Attempt[] = [
  {
    id: "a",
    name: "Claude Opus 5.5",
    approach: "Read the test, patch the timer mock",
    icon: h(ICON),
    status: "done",
    score: 94,
    note: "Passes 20/20, tightest diff",
    took: 74_000,
    cost: 0.021,
  },
  {
    id: "b",
    name: "GPT-6 Sol",
    approach: "Rewrite the suite around fake timers",
    icon: h(ICON),
    status: "done",
    score: 88,
    note: "Passes 20/20, larger diff",
    took: 61_000,
    cost: 0.014,
  },
  {
    id: "c",
    name: "Gemini 3.8 Pro",
    approach: "Retry the flaky assertion",
    icon: h(ICON),
    status: "failed",
    note: "Still flaky on CI",
    took: 22_000,
    cost: 0.004,
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const picked = shallowRef<string | null>("a");
    return () =>
      h("div", { style: { width: "620px", maxWidth: "100%" } }, [
        h(ParallelAttempts, {
          attempts: ATTEMPTS,
          picked: picked.value,
          onPick: (attempt: Attempt) => {
            picked.value = attempt.id;
          },
          title: "Best of 3",
          task: "Fix the flaky checkout test",
        }),
      ]);
  },
});
