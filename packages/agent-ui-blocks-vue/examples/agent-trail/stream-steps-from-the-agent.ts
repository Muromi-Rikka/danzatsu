import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import { AgentTrail, type TrackStep } from "@danzatsu/agent-ui-blocks-vue/agent-trail";

const Mark = () =>
  h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("circle", {
      cx: "8",
      cy: "8",
      r: "4.5",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
    }),
  ]);

const BASE: Array<Omit<TrackStep, "state">> = [
  { id: "read", title: "Read the bug report", tool: { name: "Linear", logo: h(Mark) } },
  { id: "repro", title: "Reproduce the crash", tool: { name: "Vercel", logo: h(Mark) } },
  {
    id: "patch",
    title: "Patch the checkout form",
    tool: { name: "GitHub", logo: h(Mark) },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", detail: "+18 −3" },
    ],
  },
  { id: "notes", title: "Write the release note", tool: { name: "Notion", logo: h(Mark) } },
  { id: "pr", title: "Open a pull request", gate: true, tool: { name: "GitHub", logo: h(Mark) } },
];

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<TrackStep[]>(
      BASE.map((step, index) =>
        index === 0
          ? { ...step, state: "running", status: "Starting", startedAt: Date.now() }
          : { ...step, state: "pending" },
      ) as TrackStep[],
    );

    let index = 0;
    let timer = 0;
    const advance = () => {
      index += 1;
      if (index >= BASE.length) {
        steps.value = steps.value.map((step) =>
          step.state === "done" ? step : { ...step, state: "done", duration: 1200 },
        );
        return;
      }
      const startedAt = Date.now();
      steps.value = steps.value.map((step, at) =>
        at < index
          ? { ...step, state: "done", duration: 1200 }
          : at === index
            ? { ...step, state: "running", status: "Working", startedAt }
            : step,
      );
      timer = window.setTimeout(advance, 1300);
    };
    timer = window.setTimeout(advance, 1200);
    onUnmounted(() => window.clearTimeout(timer));

    return () =>
      h("div", { style: { width: "100%", maxWidth: "460px" } }, [
        h(AgentTrail, { title: "Fix the checkout crash", steps: steps.value }),
      ]);
  },
});
