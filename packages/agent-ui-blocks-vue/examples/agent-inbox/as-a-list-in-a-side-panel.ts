import { defineComponent, h, shallowRef } from "vue";
import {
  AgentInbox,
  type AgentInboxView,
  type AgentTask,
} from "@danzatsu/agent-ui-blocks-vue/agent-inbox";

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

export default defineComponent({
  name: "Example",
  setup() {
    const tasks = shallowRef<AgentTask[]>(initialTasks());
    const view = shallowRef<AgentInboxView>("list");
    const highlight = shallowRef<string | undefined>(undefined);

    const patch = (id: string, next: Partial<AgentTask>) => {
      tasks.value = tasks.value.map((task) => (task.id === id ? { ...task, ...next } : task));
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "360px" } }, [
        h(AgentInbox, {
          tasks: tasks.value,
          title: "Background tasks",
          highlight: highlight.value,
          view: view.value,
          onViewChange: (next: AgentInboxView) => {
            view.value = next;
          },
          onApprove: (task: AgentTask) => patch(task.id, { status: "done", elapsed: 132_000 }),
          onReject: (task: AgentTask) =>
            patch(task.id, { status: "failed", elapsed: task.elapsed ?? 96_000 }),
          onRetry: (task: AgentTask) =>
            patch(task.id, { status: "running", startedAt: Date.now() - 20_000 }),
          onOpen: (task: AgentTask) => {
            highlight.value = highlight.value === task.id ? undefined : task.id;
          },
        }),
      ]);
  },
});
