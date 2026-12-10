import { defineComponent, h, shallowRef } from "vue";
import { AgentTrail, type TrackStep } from "@danzatsu/agent-ui-blocks-vue/agent-trail";

const Mark = () =>
  h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", {
      d: "M3 8.5 6.5 12 13 4.5",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
      "stroke-linecap": "round",
    }),
  ]);

const STEPS: TrackStep[] = [
  {
    id: "read",
    title: "Read the bug report",
    state: "done",
    duration: 6200,
    tool: { name: "Linear", logo: h(Mark) },
  },
  {
    id: "repro",
    title: "Reproduce the crash",
    state: "done",
    duration: 28_000,
    tool: { name: "Vercel", logo: h(Mark) },
  },
  {
    id: "patch",
    title: "Patch the checkout form",
    state: "running",
    status: "Editing",
    startedAt: Date.now() - 21_000,
    tool: { name: "GitHub", logo: h(Mark) },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", state: "running", detail: "+18 −3" },
    ],
  },
  {
    id: "notes",
    title: "Write the release note",
    state: "pending",
    tool: { name: "Notion", logo: h(Mark) },
  },
  {
    id: "pr",
    title: "Open a pull request",
    state: "waiting",
    gate: true,
    tool: { name: "GitHub", logo: h(Mark) },
  },
];

const ALL = STEPS.map((step) => step.id);

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<TrackStep[]>(STEPS);
    const expanded = shallowRef<string[]>(ALL);

    const settle = (id: string, state: TrackStep["state"]) => {
      steps.value = steps.value.map((step) => (step.id === id ? { ...step, state } : step));
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "460px" } }, [
        h(AgentTrail, {
          steps: steps.value,
          expanded: expanded.value,
          onExpandedChange: (ids: string[]) => {
            expanded.value = ids;
          },
          onApprove: (step: TrackStep) => settle(step.id, "done"),
          onDecline: (step: TrackStep) => settle(step.id, "declined"),
        }),
      ]);
  },
});
