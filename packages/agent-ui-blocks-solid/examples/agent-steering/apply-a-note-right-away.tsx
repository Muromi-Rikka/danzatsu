import { createSignal, onSettled } from "solid-js";
import {
  AgentSteering,
  type SteerNote,
  type SteerStatus,
  type SteerStep,
} from "@danzatsu/agent-ui-blocks-solid/agent-steering";

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations", status: "done", duration: 1400 },
  { id: "draft", title: "Plan the split into accounts and profiles", status: "active" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
  { id: "pr", title: "Open a pull request for review" },
];

export default function Example() {
  const [steps, setSteps] = createSignal<SteerStep[]>(PLAN);
  const [queue, setQueue] = createSignal<SteerNote[]>([]);
  const [status, setStatus] = createSignal<SteerStatus>("running");

  // Finish the active step, then move on to the next one.
  onSettled(() => {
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
        current.map((step, at) => {
          if (at < index) return { ...step, status: "done" as const, duration: 2400 };
          if (at === index) return { ...step, status: "active" as const, startedAt: Date.now() };
          return step;
        }),
      );
      timer = window.setTimeout(advance, 3000);
    };
    timer = window.setTimeout(advance, 3000);
    return () => window.clearTimeout(timer);
  });

  const interrupt = (text: string, queuedId?: string) => {
    if (queuedId) setQueue((current) => current.filter((note) => note.id !== queuedId));
    const id = queuedId ?? `n${Date.now()}`;
    if (!steps().some((step) => step.status === "active")) {
      const note: SteerNote = { id, text };
      setQueue((current) => [...current, note]);
      return;
    }
    const note: SteerNote = { id, text, picked: "now" };
    setSteps((current) =>
      current.map((step) =>
        step.status === "active"
          ? { ...step, startedAt: Date.now(), notes: [...(step.notes ?? []), note] }
          : step,
      ),
    );
  };

  return (
    <div style={{ width: "100%", "max-width": "480px" }}>
      <AgentSteering
        title="Migrate users table"
        agent="Claude Opus 5.5"
        steps={steps()}
        queue={queue()}
        status={status()}
        onQueue={(text) => setQueue((current) => [...current, { id: `n${Date.now()}`, text }])}
        onInterrupt={interrupt}
        onRemove={(id) => setQueue((current) => current.filter((item) => item.id !== id))}
      />
    </div>
  );
}
