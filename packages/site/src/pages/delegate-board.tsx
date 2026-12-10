import { useEffect, useRef, useState } from "react";
import {
  DelegateBoard,
  type DelegateAgent,
  type DelegateMode,
  type DelegateSuggestion,
  type DelegateTask,
} from "@danzatsu/agent-ui-blocks/delegate-board";
import { ModelMark } from "@danzatsu/agent-ui-blocks/marks";

const NOW = new Date(2026, 0, 1, 22, 22).getTime();

const AGENTS: DelegateAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    current: 6,
    rate: 0.08,
    avatar: <ModelMark vendor="claude" />,
  },
  {
    id: "writer",
    name: "Writer",
    model: "DeepSeek V4",
    rate: 0.03,
    avatar: <ModelMark vendor="deepseek" />,
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    current: 14,
    rate: 0.06,
    avatar: <ModelMark vendor="openai" />,
  },
  {
    id: "ops",
    name: "Ops",
    model: "Gemini 3.8 Flash",
    rate: 0.01,
    avatar: <ModelMark vendor="gemini" />,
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
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const [tasks, setTasks] = useState<DelegateTask[]>(INITIAL_TASKS);
  const [suggestion, setSuggestion] = useState<DelegateSuggestion | null>(null);
  const [mode, setMode] = useState<DelegateMode>("manual");
  const stopped = useRef(false);
  const timers = useRef<number[]>([]);

  const assign = (taskId: string, agentId: string | null) => {
    setTasks((previous) => withOwner(previous, taskId, agentId));
  };

  // react-doctor-disable-next-line effect-needs-cleanup -- `restart` tracks every timeout in `timers` and the returned `clear` cleanup removes all of them; the doctor cannot follow the recursive schedule.
  useEffect(() => {
    const clear = () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    };
    if (bare) return clear;
    const after = (run: () => void, delay: number) => {
      timers.current.push(window.setTimeout(run, delay));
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
      if (stopped.current) return;
      propose("notes", "writer", 1200);
      propose("flaky", "coder", 3200);
      propose("sdk", "ops", 5200);
      after(() => setMode("auto"), 7200);
      after(restart, 13500);
    };
    restart();
    return clear;
  }, [bare]);

  const stop = (trusted: boolean) => {
    if (!trusted || stopped.current) return;
    stopped.current = true;
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    setSuggestion(null);
  };

  return (
    <div
      onPointerDownCapture={(event) => stop(event.nativeEvent.isTrusted)}
      onKeyDownCapture={(event) => stop(event.nativeEvent.isTrusted)}
    >
      <DelegateBoard
        agents={AGENTS}
        tasks={tasks}
        mode={mode}
        onModeChange={setMode}
        suggestion={suggestion}
        onAssign={assign}
        now={NOW}
      />
    </div>
  );
}
