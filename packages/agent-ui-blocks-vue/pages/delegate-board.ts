import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  DelegateBoard,
  type DelegateAgent,
  type DelegateMode,
  type DelegateSuggestion,
  type DelegateTask,
} from "@danzatsu/agent-ui-blocks-vue/delegate-board";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const NOW = new Date(2026, 0, 1, 22, 22).getTime();

const AGENTS: DelegateAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    current: 6,
    rate: 0.08,
    avatar: h(ModelMark, { vendor: "claude" }),
  },
  {
    id: "writer",
    name: "Writer",
    model: "DeepSeek V4",
    rate: 0.03,
    avatar: h(ModelMark, { vendor: "deepseek" }),
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    current: 14,
    rate: 0.06,
    avatar: h(ModelMark, { vendor: "openai" }),
  },
  {
    id: "ops",
    name: "Ops",
    model: "Gemini 3.8 Flash",
    rate: 0.01,
    avatar: h(ModelMark, { vendor: "gemini" }),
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

export default defineComponent({
  name: "DzPage",
  setup() {
    const tasks = shallowRef<DelegateTask[]>(INITIAL_TASKS);
    const suggestion = shallowRef<DelegateSuggestion | null>(null);
    const mode = shallowRef<DelegateMode>("manual");
    let stopped = false;
    const timers: number[] = [];

    const clear = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const assign = (taskId: string, agentId: string | null) => {
      tasks.value = withOwner(tasks.value, taskId, agentId);
    };

    const after = (run: () => void, delay: number) => {
      timers.push(window.setTimeout(run, delay));
    };

    const propose = (taskId: string, agentId: string, delay: number) => {
      after(() => {
        suggestion.value = { taskId, agentId };
      }, delay);
      after(() => {
        suggestion.value = null;
        tasks.value = withOwner(tasks.value, taskId, agentId);
      }, delay + 1100);
    };

    const restart = () => {
      clear();
      tasks.value = INITIAL_TASKS;
      suggestion.value = null;
      mode.value = "manual";
      if (stopped) return;
      propose("notes", "writer", 1200);
      propose("flaky", "coder", 3200);
      propose("sdk", "ops", 5200);
      after(() => {
        mode.value = "auto";
      }, 7200);
      after(restart, 13500);
    };

    restart();
    onUnmounted(() => {
      stopped = true;
      clear();
    });

    const stop = (trusted: boolean) => {
      if (!trusted || stopped) return;
      stopped = true;
      clear();
      suggestion.value = null;
    };

    return () =>
      h(
        "div",
        {
          onPointerdownCapture: (event: Event) => stop(event.isTrusted),
          onKeydownCapture: (event: Event) => stop(event.isTrusted),
        },
        [
          h(DelegateBoard, {
            agents: AGENTS,
            tasks: tasks.value,
            mode: mode.value,
            onModeChange: (next: DelegateMode) => {
              mode.value = next;
            },
            suggestion: suggestion.value,
            onAssign: assign,
            now: NOW,
          }),
        ],
      );
  },
});
