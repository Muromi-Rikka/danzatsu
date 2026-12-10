import { createSignal, onSettled } from "solid-js";
import { AgentTrail, type TrackStep } from "@danzatsu/agent-ui-blocks-solid/agent-trail";

function Mark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="4.5" fill="none" stroke="currentColor" stroke-width="1.2" />
    </svg>
  );
}

const BASE: Array<Omit<TrackStep, "state">> = [
  { id: "read", title: "Read the bug report", tool: { name: "Linear", logo: <Mark /> } },
  { id: "repro", title: "Reproduce the crash", tool: { name: "Vercel", logo: <Mark /> } },
  {
    id: "patch",
    title: "Patch the checkout form",
    tool: { name: "GitHub", logo: <Mark /> },
    substeps: [
      { title: "Found the empty-cart case", detail: "cart.ts:142" },
      { title: "Added a guard and 2 tests", detail: "+18 −3" },
    ],
  },
  { id: "notes", title: "Write the release note", tool: { name: "Notion", logo: <Mark /> } },
  { id: "pr", title: "Open a pull request", gate: true, tool: { name: "GitHub", logo: <Mark /> } },
];

export default function Example() {
  const [steps, setSteps] = createSignal<TrackStep[]>(
    BASE.map((step, index) =>
      index === 0
        ? { ...step, state: "running", status: "Starting", startedAt: Date.now() }
        : { ...step, state: "pending" },
    ),
  );

  onSettled(() => {
    let index = 0;
    let timer = 0;
    const advance = () => {
      index += 1;
      if (index >= BASE.length) {
        setSteps((current) =>
          current.map((step) =>
            step.state === "done" ? step : { ...step, state: "done", duration: 1200 },
          ),
        );
        return;
      }
      const startedAt = Date.now();
      setSteps((current) =>
        current.map((step, at) =>
          at < index
            ? { ...step, state: "done", duration: 1200 }
            : at === index
              ? { ...step, state: "running", status: "Working", startedAt }
              : step,
        ),
      );
      timer = window.setTimeout(advance, 1300);
    };
    timer = window.setTimeout(advance, 1200);
    return () => window.clearTimeout(timer);
  });

  return (
    <div style={{ width: "100%", "max-width": "460px" }}>
      <AgentTrail title="Fix the checkout crash" steps={steps()} />
    </div>
  );
}
