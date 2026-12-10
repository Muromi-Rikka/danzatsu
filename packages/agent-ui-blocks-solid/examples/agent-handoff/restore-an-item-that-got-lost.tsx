import { createSignal } from "solid-js";
import {
  AgentHandoff,
  type Relay,
  type RelayAgent,
  type RelayItem,
  type RelayTask,
} from "@danzatsu/agent-ui-blocks-solid/agent-handoff";

const AGENTS: RelayAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    description: "Finds the sources and the angle.",
    cost: 1.24,
  },
  {
    id: "writer",
    name: "Writer",
    model: "GPT-5",
    description: "Turns the brief into a first draft.",
    cost: 0.57,
  },
];

const ITEMS: RelayItem[] = [
  { id: "good", label: "50 good replies", kind: "source" },
  { id: "pol", label: "refund-policy.md", kind: "file" },
  {
    id: "edge",
    label: "2 edge cases",
    kind: "note",
    lost: true,
    why: "Cut when the replies were summarized – they were in the long tail.",
  },
  { id: "spec", label: "endpoints.yaml", kind: "file" },
  {
    id: "quotes",
    label: "3 user quotes",
    kind: "note",
    lost: true,
    why: "Over the Writer's 32k context budget – summarized away before the handoff.",
  },
];

const RELAYS: Relay[] = [
  {
    id: "macro-0",
    from: "research",
    to: "writer",
    task: "Support macro for refunds",
    items: ["good", "pol", "edge"],
  },
  {
    id: "api-0",
    from: "research",
    to: "writer",
    task: "API release notes",
    items: ["spec", "quotes"],
  },
];

const TASKS: RelayTask[] = [
  {
    id: "macro",
    title: "Support macro for refunds",
    status: "done",
    agent: "writer",
    note: "2 items lost",
  },
  {
    id: "api",
    title: "API release notes",
    status: "warning",
    agent: "writer",
    note: "1 item lost",
  },
];

export default function Example() {
  const [items, setItems] = createSignal<RelayItem[]>(ITEMS);
  const [tasks, setTasks] = createSignal<RelayTask[]>(TASKS);

  return (
    <AgentHandoff
      agents={AGENTS}
      relays={RELAYS}
      items={items()}
      tasks={tasks()}
      onRestore={(_relay, item) => {
        setItems((list) =>
          list.map((entry) =>
            entry.id === item.id ? { ...entry, lost: false, why: undefined } : entry,
          ),
        );
        setTasks((list) =>
          list.map((task) =>
            task.status === "warning"
              ? { ...task, status: "done" as const, note: "Looks good" }
              : task,
          ),
        );
      }}
    />
  );
}
