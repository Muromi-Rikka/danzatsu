import { createSignal } from "solid-js";
import { AgentTrail, type TrackStep } from "@danzatsu/agent-ui-blocks-solid/agent-trail";

function Mark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3 8.5 6.5 12 13 4.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
      />
    </svg>
  );
}

const STEPS: TrackStep[] = [
  {
    id: "read",
    title: "Read the bug report",
    state: "done",
    duration: 6200,
    tool: { name: "Linear", logo: <Mark /> },
  },
  {
    id: "repro",
    title: "Reproduce the crash",
    state: "done",
    duration: 28_000,
    tool: { name: "Vercel", logo: <Mark /> },
  },
  {
    id: "patch",
    title: "Patch the checkout form",
    state: "running",
    status: "Editing",
    startedAt: Date.now() - 21_000,
    tool: { name: "GitHub", logo: <Mark /> },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", state: "running", detail: "+18 −3" },
    ],
  },
  {
    id: "notes",
    title: "Write the release note",
    state: "pending",
    tool: { name: "Notion", logo: <Mark /> },
  },
  {
    id: "pr",
    title: "Open a pull request",
    state: "waiting",
    gate: true,
    tool: { name: "GitHub", logo: <Mark /> },
  },
];

const ALL = STEPS.map((step) => step.id);

export default function Example() {
  const [steps, setSteps] = createSignal(STEPS);
  const [expanded, setExpanded] = createSignal<string[]>(ALL);

  const settle = (id: string, state: TrackStep["state"]) =>
    setSteps((current) => current.map((step) => (step.id === id ? { ...step, state } : step)));

  return (
    <div style={{ width: "100%", "max-width": "460px" }}>
      <AgentTrail
        steps={steps()}
        expanded={expanded()}
        onExpandedChange={setExpanded}
        onApprove={(step) => settle(step.id, "done")}
        onDecline={(step) => settle(step.id, "declined")}
      />
    </div>
  );
}
