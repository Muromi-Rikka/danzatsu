import { createSignal, onSettled } from "solid-js";
import {
  DelegateBoard,
  type DelegateAgent,
  type DelegateMode,
  type DelegateSuggestion,
  type DelegateTask,
} from "@danzatsu/agent-ui-blocks-solid/delegate-board";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";

const NOW = new Date(2026, 0, 1, 22, 22).getTime();

const AGENTS: DelegateAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    current: 6,
    rate: 0.08,
    avatar: slot(() => <ModelMark vendor="claude" />),
  },
  {
    id: "writer",
    name: "Writer",
    model: "DeepSeek V4",
    rate: 0.03,
    avatar: slot(() => <ModelMark vendor="deepseek" />),
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    current: 14,
    rate: 0.06,
    avatar: slot(() => <ModelMark vendor="openai" />),
  },
  {
    id: "ops",
    name: "Ops",
    model: "Gemini 3.8 Flash",
    rate: 0.01,
    avatar: slot(() => <ModelMark vendor="gemini" />),
  },
];

const INITIAL_TASKS: DelegateTask[] = [
  { id: "scan", title: "Competitor scan", estimate: 10, agentId: "research", tools: ["notion"] },
  {
    id: "auth",
    title: "Refactor auth",
    estimate: 20,
    agentId: "coder",
    tools: ["github"],
  },
  {
    id: "sdk",
    title: "Upgrade Stripe SDK",
    estimate: 8,
    agentId: "coder",
    tools: ["stripe", "github"],
  },
  { id: "notes", title: "Write release notes", estimate: 12, tools: ["notion", "github"] },
  { id: "flaky", title: "Fix flaky checkout test", estimate: 20, tools: ["github"] },
  { id: "churn", title: "Summarize churn calls", estimate: 15, tools: ["slack", "notion"] },
  { id: "pricing", title: "Update pricing page", estimate: 10, tools: ["figma"] },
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

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [tasks, setTasks] = createSignal<DelegateTask[]>(INITIAL_TASKS);
  const [suggestion, setSuggestion] = createSignal<DelegateSuggestion | null>(null);
  const [mode, setMode] = createSignal<DelegateMode>("manual");
  let stopped = false;
  let timers: number[] = [];

  const assign = (taskId: string, agentId: string | null) => {
    setTasks((previous) => withOwner(previous, taskId, agentId));
  };

  onSettled(() => {
    const clear = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers = [];
    };
    if (bare) return clear;
    const after = (run: () => void, delay: number) => {
      timers.push(window.setTimeout(run, delay));
    };
    const propose = (taskId: string, agentId: string, delay: number) => {
      after(() => setSuggestion({ taskId, agentId }), delay);
      after(() => {
        setSuggestion(null);
        setTasks((previous) => withOwner(previous, taskId, agentId));
      }, delay + 1100);
    };
    const restart = () => {
      clear();
      setTasks(INITIAL_TASKS);
      setSuggestion(null);
      setMode("manual");
      if (stopped) return;
      propose("notes", "writer", 1200);
      propose("flaky", "coder", 3200);
      propose("sdk", "ops", 5200);
      after(() => setMode("auto"), 7200);
      after(restart, 13500);
    };
    restart();
    return clear;
  });

  const stop = (trusted: boolean) => {
    if (!trusted || stopped) return;
    stopped = true;
    for (const timer of timers) window.clearTimeout(timer);
    timers = [];
    setSuggestion(null);
  };

  return (
    <div
      onPointerDown={(event) => stop(event.isTrusted)}
      onKeyDown={(event) => stop(event.isTrusted)}
    >
      <DelegateBoard
        agents={AGENTS}
        tasks={tasks()}
        mode={mode()}
        onModeChange={setMode}
        suggestion={suggestion()}
        onAssign={assign}
        now={NOW}
      />
    </div>
  );
}
