import { defineComponent, h, shallowRef } from "vue";
import { AgentInbox, type AgentTask } from "@danzatsu/agent-ui-blocks-vue/agent-inbox";

const MINUTE = 60_000;

function makeTasks(): AgentTask[] {
  const now = Date.now();
  return [
    {
      id: "migrate",
      title: "Migrate users table",
      description: "Dry run on staging passed. It wants to run the split on production.",
      agent: "Claude Opus 5.5",
      status: "waiting",
      startedAt: now - 6 * MINUTE,
      tools: 14,
      sources: 9,
      steps: [
        { label: "Read schema and 14 migrations", time: "6m ago" },
        { label: "Dry run on staging – no errors", time: "2m ago" },
        { label: "Wants to run it on production", time: "1m ago" },
      ],
    },
    {
      id: "crm",
      title: "Clean up CRM contacts",
      description: "The merge hit the API rate limit after 1,312 duplicates.",
      agent: "Llama 5 8B",
      status: "failed",
      elapsed: 161_000,
      tools: 6,
      sources: 2,
      steps: [
        { label: "Loaded 18,240 contacts", time: "9m ago" },
        { label: "Merge stopped – API rate limit (429)", time: "7m ago" },
      ],
    },
    {
      id: "review",
      title: "Review PR #482",
      description: "Reading the billing webhook diff and writing review comments.",
      agent: "DeepSeek V4",
      status: "running",
      startedAt: now - 3 * MINUTE,
      tools: 21,
      sources: 12,
      steps: [
        { label: "Read 12 changed files", time: "2m ago" },
        { label: "Ran the test suite – 214 passed", time: "1m ago" },
      ],
    },
    {
      id: "digest",
      title: "Weekly metrics digest",
      description: "Pulled numbers from three dashboards and posted to #metrics.",
      agent: "Llama 5 8B",
      status: "done",
      elapsed: 252_000,
      tools: 8,
      sources: 3,
      steps: [
        { label: "Pulled numbers from 3 dashboards", time: "22m ago" },
        { label: "Posted to #metrics", time: "18m ago" },
      ],
    },
  ];
}

export default defineComponent({
  name: "Example",
  setup() {
    const tasks = shallowRef<AgentTask[]>(makeTasks());
    const opened = shallowRef<string | undefined>(undefined);

    const patch = (id: string, next: Partial<AgentTask>) => {
      tasks.value = tasks.value.map((task) => (task.id === id ? { ...task, ...next } : task));
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "720px" } }, [
        h(AgentInbox, {
          tasks: tasks.value,
          title: "Background tasks",
          highlight: opened.value,
          onApprove: (task: AgentTask) => patch(task.id, { status: "done", elapsed: 252_000 }),
          onReject: (task: AgentTask) =>
            patch(task.id, { status: "failed", elapsed: task.elapsed ?? 161_000 }),
          onRetry: (task: AgentTask) =>
            patch(task.id, { status: "running", startedAt: Date.now() - 40_000 }),
          onOpen: (task: AgentTask) => {
            opened.value = opened.value === task.id ? undefined : task.id;
          },
        }),
      ]);
  },
});
