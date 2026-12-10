import { createSignal } from "solid-js";
import {
  AgentInbox,
  type AgentInboxView,
  type AgentTask,
} from "@danzatsu/agent-ui-blocks-solid/agent-inbox";

function initialTasks(): AgentTask[] {
  const now = Date.now();
  return [
    {
      id: "billing",
      title: "Billing sync",
      description: "Rate limit on Stripe after 1,284 invoices.",
      agent: "Llama 5 8B",
      status: "failed",
      elapsed: 96_000,
      tools: 4,
      steps: [{ label: "Invoices 1,001–1,284 synced", time: "8m ago" }],
    },
    {
      id: "ingest",
      title: "Ingest pipeline",
      description: "Waiting on: which queue, Kafka or SQS?",
      agent: "Claude Opus 5.5",
      status: "waiting",
      startedAt: now - 4 * 60_000,
      tools: 9,
      steps: [
        { label: "Read 3 config files", time: "4m ago" },
        { label: "Asking which queue to use", time: "1m ago" },
      ],
    },
    {
      id: "usage",
      title: "Usage page",
      description: "Shipped to Northwind and is watching the error rate.",
      agent: "DeepSeek V4",
      status: "running",
      startedAt: now - 90_000,
      tools: 5,
      steps: [{ label: "Deployed to production", time: "1m ago" }],
    },
    {
      id: "docs",
      title: "Evalkit docs",
      description: "Published 14 pages and linked them from the index.",
      agent: "Llama 5 8B",
      status: "done",
      elapsed: 188_000,
      tools: 3,
      steps: [{ label: "Published 14 pages", time: "12m ago" }],
    },
  ];
}

export default function Example() {
  const [tasks, setTasks] = createSignal<AgentTask[]>(initialTasks());
  const [view, setView] = createSignal<AgentInboxView>("list");
  const [highlight, setHighlight] = createSignal<string | undefined>(undefined);

  const patch = (id: string, next: Partial<AgentTask>) =>
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, ...next } : task)));

  return (
    <div style={{ width: "100%", "max-width": "360px" }}>
      <AgentInbox
        tasks={tasks()}
        title="Background tasks"
        highlight={highlight()}
        view={view()}
        onViewChange={setView}
        onApprove={(task) => patch(task.id, { status: "done", elapsed: 132_000 })}
        onReject={(task) => patch(task.id, { status: "failed", elapsed: task.elapsed ?? 96_000 })}
        onRetry={(task) => patch(task.id, { status: "running", startedAt: Date.now() - 20_000 })}
        onOpen={(task) => setHighlight((current) => (current === task.id ? undefined : task.id))}
      />
    </div>
  );
}
