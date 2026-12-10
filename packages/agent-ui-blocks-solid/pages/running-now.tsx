import { createSignal } from "solid-js";
import { RunningNow, type RunningTask } from "@danzatsu/agent-ui-blocks-solid/running-now";

const initial: RunningTask[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    step: "Embedding chunks",
    done: 2,
    total: 4,
    state: "running",
  },
  {
    id: "refund",
    title: "Refund review",
    step: "Approve a $240 refund to Acme",
    done: 1,
    total: 3,
    state: "needs-you",
  },
  {
    id: "report",
    title: "Weekly report",
    step: "Drafting the summary",
    done: 1,
    total: 5,
    state: "running",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Paused · Running 212 tests",
    done: 1,
    total: 4,
    state: "paused",
  },
  {
    id: "leads",
    title: "Lead enrichment",
    step: "Loading 420 leads",
    done: 0,
    total: 6,
    state: "running",
  },
];

export default function Page() {
  const [tasks, setTasks] = createSignal<RunningTask[]>(initial);
  const [open, setOpen] = createSignal(true);
  const patch = (id: string, state: RunningTask["state"]) =>
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, state } : task)));

  return (
    <div style={{ display: "flex", "justify-content": "center", width: "100%" }}>
      <div
        style={{
          flex: "none",
          width: "min(340px, calc(100vw - 32px))",
          "min-height": open() ? "420px" : undefined,
        }}
      >
        <RunningNow
          tasks={tasks()}
          open={open()}
          onOpenChange={setOpen}
          align="start"
          onPause={(id) => patch(id, "paused")}
          onResume={(id) => patch(id, "running")}
          onOpen={() => {}}
          onOpenAll={() => {}}
        />
      </div>
    </div>
  );
}
