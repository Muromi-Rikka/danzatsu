import { useEffect, useState } from "react";
import {
  AgentSteering,
  type SteerNote,
  type SteerStatus,
  type SteerStep,
} from "@danzatsu/agent-ui-blocks/agent-steering";

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations", status: "done", duration: 1400 },
  { id: "draft", title: "Plan the split into accounts and profiles", status: "active" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
  { id: "pr", title: "Open a pull request for review" },
];

export default function Example() {
  const [steps, setSteps] = useState<SteerStep[]>(PLAN);
  const [queue, setQueue] = useState<SteerNote[]>([]);
  const [status, setStatus] = useState<SteerStatus>("running");

  // Finish the active step, then move on to the next one.
  useEffect(() => {
    let index = 1;
    let timer = 0;
    const advance = () => {
      index += 1;
      if (index >= PLAN.length) {
        setSteps((current) =>
          current.map((step) =>
            step.status === "done" ? step : { ...step, status: "done", duration: 2400 },
          ),
        );
        setStatus("done");
        return;
      }
      setSteps((current) =>
        current.map((step, at) =>
          at < index
            ? { ...step, status: "done", duration: 2400 }
            : at === index
              ? { ...step, status: "active", startedAt: Date.now() }
              : step,
        ),
      );
      timer = window.setTimeout(advance, 3000);
    };
    timer = window.setTimeout(advance, 3000);
    return () => window.clearTimeout(timer);
  }, []);

  const interrupt = (text: string, queuedId?: string) => {
    if (queuedId) setQueue((current) => current.filter((note) => note.id !== queuedId));
    const id = queuedId ?? `n${Date.now()}`;
    if (!steps.some((step) => step.status === "active")) {
      setQueue((current) => [...current, { id, text }]);
      return;
    }
    setSteps((current) =>
      current.map((step) =>
        step.status === "active"
          ? {
              ...step,
              startedAt: Date.now(),
              notes: [...(step.notes ?? []), { id, text, picked: "now" as const }],
            }
          : step,
      ),
    );
  };

  return (
    <div style={{ width: "100%", maxWidth: 480 }}>
      <AgentSteering
        title="Migrate users table"
        agent="Claude Opus 5.5"
        steps={steps}
        queue={queue}
        status={status}
        onQueue={(text) => setQueue((current) => [...current, { id: `n${Date.now()}`, text }])}
        onInterrupt={interrupt}
        onRemove={(id) => setQueue((current) => current.filter((note) => note.id !== id))}
      />
    </div>
  );
}
