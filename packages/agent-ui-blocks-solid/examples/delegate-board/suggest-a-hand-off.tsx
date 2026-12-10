import { createSignal, onSettled } from "solid-js";
import {
  DelegateBoard,
  type DelegateAgent,
  type DelegateSuggestion,
  type DelegateTask,
} from "@danzatsu/agent-ui-blocks-solid/delegate-board";

const NOW = new Date(2026, 0, 1, 22, 22).getTime();

function Avatar(props: { letter: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4" />
      <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">
        {props.letter}
      </text>
    </svg>
  );
}

const AGENTS: DelegateAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    current: 6,
    rate: 0.08,
    avatar: <Avatar letter="R" />,
  },
  { id: "writer", name: "Writer", model: "DeepSeek V4", rate: 0.03, avatar: <Avatar letter="W" /> },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    current: 14,
    rate: 0.06,
    avatar: <Avatar letter="C" />,
  },
  { id: "ops", name: "Ops", model: "Gemini 3.8 Flash", rate: 0.01, avatar: <Avatar letter="O" /> },
];

const INITIAL_TASKS: DelegateTask[] = [
  { id: "scan", title: "Competitor scan", estimate: 10, agentId: "research", tools: ["notion"] },
  { id: "auth", title: "Refactor auth", estimate: 20, agentId: "coder", tools: ["github"] },
  { id: "notes", title: "Write release notes", estimate: 12, tools: ["notion", "github"] },
  { id: "flaky", title: "Fix flaky checkout test", estimate: 20, tools: ["github"] },
  { id: "crm", title: "Clean up CRM duplicates", estimate: 18, tools: ["hubspot"] },
];

function withOwner(tasks: DelegateTask[], taskId: string, agentId: string | null): DelegateTask[] {
  const task = tasks.find((candidate) => candidate.id === taskId);
  if (!task) return tasks;
  return [
    ...tasks.filter((candidate) => candidate.id !== taskId),
    { ...task, agentId: agentId ?? undefined },
  ];
}

export default function Example() {
  const [tasks, setTasks] = createSignal<DelegateTask[]>(INITIAL_TASKS);
  const [suggestion, setSuggestion] = createSignal<DelegateSuggestion | null>(null);

  onSettled(() => {
    const timer = window.setTimeout(() => {
      setSuggestion(() => ({ taskId: "notes", agentId: "writer" }));
    }, 1000);
    return () => window.clearTimeout(timer);
  });

  return (
    <DelegateBoard
      agents={AGENTS}
      tasks={tasks()}
      now={NOW}
      suggestion={suggestion()}
      onAssign={(taskId, agentId) => {
        setTasks((current) => withOwner(current, taskId, agentId));
        setSuggestion(() => null);
      }}
    />
  );
}
