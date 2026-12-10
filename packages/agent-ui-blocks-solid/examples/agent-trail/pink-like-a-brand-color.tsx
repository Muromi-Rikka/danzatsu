import { createSignal } from "solid-js";
import type { JSX } from "@solidjs/web";
import { AgentTrail, type TrackStep } from "@danzatsu/agent-ui-blocks-solid/agent-trail";

function Mark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect
        x="3.5"
        y="3.5"
        width="9"
        height="9"
        rx="2"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
      />
    </svg>
  );
}

const STEPS: TrackStep[] = [
  {
    id: "read",
    title: "Read the bug report",
    state: "done",
    duration: 8000,
    tool: { name: "Linear", logo: <Mark /> },
  },
  {
    id: "repro",
    title: "Reproduce the crash",
    state: "done",
    duration: 34_000,
    tool: { name: "Vercel", logo: <Mark /> },
  },
  {
    id: "patch",
    title: "Patch the checkout form",
    state: "done",
    duration: 41_000,
    tool: { name: "GitHub", logo: <Mark /> },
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
    tool: { name: "GitHub", logo: <Mark /> },
  },
];

type PinkStyle = JSX.CSSProperties & { "--dz-blue": string };

const pink: PinkStyle = {
  "--dz-blue": "#ee3e9e",
};

export default function Example() {
  const [steps, setSteps] = createSignal(STEPS);

  const settle = (id: string, state: TrackStep["state"]) =>
    setSteps((current) => current.map((step) => (step.id === id ? { ...step, state } : step)));

  return (
    <div style={{ width: "100%", "max-width": "460px" }}>
      <div style={pink}>
        <AgentTrail
          title="Fix the checkout crash"
          steps={steps()}
          onApprove={(step) => settle(step.id, "done")}
          onDecline={(step) => settle(step.id, "declined")}
        />
      </div>
    </div>
  );
}
