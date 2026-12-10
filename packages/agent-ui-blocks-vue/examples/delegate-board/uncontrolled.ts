import { defineComponent, h } from "vue";
import {
  DelegateBoard,
  type DelegateAgent,
  type DelegateTask,
} from "@danzatsu/agent-ui-blocks-vue/delegate-board";

const NOW = new Date(2026, 0, 1, 22, 22).getTime();

const Avatar = (props: { letter: string }) =>
  h("svg", { width: "18", height: "18", viewBox: "0 0 18 18", "aria-hidden": "true" }, [
    h("circle", {
      cx: "9",
      cy: "9",
      r: "7.2",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
    h(
      "text",
      {
        x: "9",
        y: "12.2",
        "text-anchor": "middle",
        "font-size": "8",
        fill: "currentColor",
      },
      props.letter,
    ),
  ]);

const AGENTS: DelegateAgent[] = [
  {
    id: "research",
    name: "Researcher",
    model: "Claude Opus 5.5",
    current: 6,
    rate: 0.08,
    avatar: h(Avatar, { letter: "R" }),
  },
  {
    id: "writer",
    name: "Writer",
    model: "DeepSeek V4",
    rate: 0.03,
    avatar: h(Avatar, { letter: "W" }),
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    current: 14,
    rate: 0.06,
    avatar: h(Avatar, { letter: "C" }),
  },
  {
    id: "ops",
    name: "Ops",
    model: "Gemini 3.8 Flash",
    rate: 0.01,
    avatar: h(Avatar, { letter: "O" }),
  },
];

const TASKS: DelegateTask[] = [
  { id: "scan", title: "Competitor scan", estimate: 10, agentId: "research", tools: ["notion"] },
  { id: "auth", title: "Refactor auth", estimate: 20, agentId: "coder", tools: ["github"] },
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
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(DelegateBoard, {
        agents: AGENTS,
        tasks: TASKS,
        now: NOW,
        title: "Hand-offs",
        defaultMode: "manual",
      });
  },
});
