import { defineComponent, h, shallowRef, type CSSProperties } from "vue";
import { AgentTrail, type TrackStep } from "@danzatsu/agent-ui-blocks-vue/agent-trail";

const Mark = () =>
  h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("rect", {
      x: "3.5",
      y: "3.5",
      width: "9",
      height: "9",
      rx: "2",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
    }),
  ]);

const STEPS: TrackStep[] = [
  {
    id: "read",
    title: "Read the bug report",
    state: "done",
    duration: 8000,
    tool: { name: "Linear", logo: h(Mark) },
  },
  {
    id: "repro",
    title: "Reproduce the crash",
    state: "done",
    duration: 34_000,
    tool: { name: "Vercel", logo: h(Mark) },
  },
  {
    id: "patch",
    title: "Patch the checkout form",
    state: "done",
    duration: 41_000,
    tool: { name: "GitHub", logo: h(Mark) },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", detail: "+18 −3" },
    ],
  },
  {
    id: "pr",
    title: "Open a pull request",
    state: "waiting",
    gate: true,
    tool: { name: "GitHub", logo: h(Mark) },
  },
];

type PinkStyle = CSSProperties & { "--dz-blue": string };

const pink: PinkStyle = {
  "--dz-blue": "#ee3e9e",
};

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<TrackStep[]>(STEPS);

    const settle = (id: string, state: TrackStep["state"]) => {
      steps.value = steps.value.map((step) => (step.id === id ? { ...step, state } : step));
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "460px" } }, [
        h("div", { style: pink }, [
          h(AgentTrail, {
            title: "Fix the checkout crash",
            steps: steps.value,
            onApprove: (step: TrackStep) => settle(step.id, "done"),
            onDecline: (step: TrackStep) => settle(step.id, "declined"),
          }),
        ]),
      ]);
  },
});
