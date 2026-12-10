import { createSignal } from "solid-js";
import { RunningNow, type RunningTask } from "@danzatsu/agent-ui-blocks-solid/running-now";

const INITIAL: RunningTask[] = [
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
    id: "deps",
    title: "Dependency upgrade",
    step: "Running 212 tests",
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
  {
    id: "report",
    title: "Weekly report",
    step: "Drafting the summary",
    done: 1,
    total: 5,
    state: "running",
  },
];

export default function Example() {
  const [tasks, setTasks] = createSignal<RunningTask[]>(INITIAL);
  const [open, setOpen] = createSignal(true);
  const [notice, setNotice] = createSignal<string | null>(null);

  const patch = (id: string, state: RunningTask["state"]) =>
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, state } : task)));

  return (
    <div style={{ display: "grid", gap: "8px", width: "100%", "max-width": "380px" }}>
      <div style={{ "min-height": open() ? "420px" : undefined }}>
        <RunningNow
          tasks={tasks()}
          open={open()}
          onOpenChange={(value) => setOpen(value)}
          align="start"
          onPause={(id) => patch(id, "paused")}
          onResume={(id) => patch(id, "running")}
          onOpen={(id) => {
            const task = tasks().find((item) => item.id === id);
            const next = task ? `Opened “${task.title}”` : null;
            if (next) setNotice((current) => (current === next ? null : next));
          }}
          onOpenAll={() =>
            setNotice((current) =>
              current === "Opened all background tasks" ? null : "Opened all background tasks",
            )
          }
        />
      </div>
      {notice() && <p style={{ margin: "0" }}>{notice()}</p>}
    </div>
  );
}
