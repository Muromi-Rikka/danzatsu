import { createSignal, onSettled } from "solid-js";
import {
  AgentSteering,
  type SteerNote,
  type SteerStep,
} from "@danzatsu/agent-ui-blocks-solid/agent-steering";

const TITLE_AFTER: Record<string, string> = {
  write: "Write migration 0042 for Postgres 16",
};

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations", status: "done", duration: 1400 },
  { id: "draft", title: "Plan the split into accounts and profiles", status: "active" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
];

let counter = 0;

export default function Example() {
  const [steps, setSteps] = createSignal<SteerStep[]>(PLAN);
  const [queue, setQueue] = createSignal<SteerNote[]>([]);

  // The queued notes move into the next step, and that step is renamed in the same update.
  onSettled(() => {
    const timer = window.setTimeout(() => {
      const picked = queue();
      setQueue(() => []);
      setSteps((current) =>
        current.map((step, at): SteerStep => {
          if (at === 1) return { ...step, status: "done", duration: 2600 };
          if (at === 2) {
            return Object.assign({}, step, {
              title: TITLE_AFTER[step.id] ?? step.title,
              status: "active",
              startedAt: Date.now(),
              notes: picked.map((note) => Object.assign({}, note, { picked: "next" as const })),
            });
          }
          return step;
        }),
      );
    }, 2600);
    return () => window.clearTimeout(timer);
  });

  const note = (text: string) => {
    counter += 1;
    setQueue((current) => [...current, { id: `n${counter}`, text }]);
  };

  return (
    <div style={{ width: "100%", "max-width": "480px" }}>
      <AgentSteering
        title="Migrate users table"
        agent="Claude Opus 5.5"
        steps={steps()}
        queue={queue()}
        status="running"
        onQueue={note}
        onInterrupt={note}
        onRemove={(id) => setQueue((current) => current.filter((item) => item.id !== id))}
      />
    </div>
  );
}
