import { createSignal } from "solid-js";
import { RunningNow, type RunningTask } from "@danzatsu/agent-ui-blocks-solid/running-now";

const INITIAL: RunningTask[] = [
  {
    id: "refund",
    title: "Refund review",
    step: "Approve a $240 refund to Acme",
    done: 1,
    total: 3,
    state: "needs-you",
  },
  {
    id: "ingest",
    title: "Ingest pipeline",
    step: "Embedding chunks",
    done: 2,
    total: 4,
    state: "running",
  },
  {
    id: "docs",
    title: "Evalkit docs",
    step: "Published 14 pages",
    done: 3,
    total: 3,
    state: "done",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Running 212 tests",
    done: 1,
    total: 4,
    state: "paused",
  },
];

export default function Example() {
  const [tasks, setTasks] = createSignal<RunningTask[]>(INITIAL);
  const [open, setOpen] = createSignal(true);

  const patch = (id: string, state: RunningTask["state"]) =>
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, state } : task)));

  return (
    <div style={{ width: "100%", "max-width": "380px" }}>
      <div style={{ "min-height": open() ? "420px" : undefined }}>
        <RunningNow
          tasks={tasks()}
          open={open()}
          onOpenChange={(value) => setOpen(value)}
          align="start"
          labels={{
            title: "Agents",
            attention: "waiting",
            attentionBadge: "Waiting",
            openAll: "All agents",
          }}
          onPause={(id) => patch(id, "paused")}
          onResume={(id) => patch(id, "running")}
        />
      </div>
    </div>
  );
}
