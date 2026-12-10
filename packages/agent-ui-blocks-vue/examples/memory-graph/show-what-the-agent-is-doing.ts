import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  MemoryGraph,
  type Memory,
  type MemoryTool,
} from "@danzatsu/agent-ui-blocks-vue/memory-graph";

const MINUTE = 60_000;
const NOW = Date.now();

const Mark = (props: { color: string }) =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", { cx: "12", cy: "12", r: "9", fill: props.color }),
  ]);

const AGENT = {
  id: "assistant",
  name: "Assistant",
  subtitle: "Personal assistant",
  logo: h(Mark, { color: "#7c3aed" }),
};

const MEMORIES: Memory[] = [
  {
    id: "f1",
    tag: "Preference",
    text: "Prefers short answers",
    artifact: { name: "Chat · Feedback", kind: "chat" },
    source: "You asked for it twice",
    learned: NOW - 9 * MINUTE,
    uses: 63,
  },
  {
    id: "y1",
    tag: "About you",
    text: "Product designer at Lumen",
    artifact: { name: "maya-cv.pdf" },
    source: "From your profile",
    learned: NOW - 12 * MINUTE,
    uses: 41,
  },
  {
    id: "p1",
    tag: "Project",
    text: "Redesign ships Dec 4",
    artifact: { name: "kickoff-notes.docx" },
    via: "notion",
    source: "From the kickoff notes",
    learned: NOW - 6 * MINUTE,
    uses: 17,
  },
  {
    id: "p5",
    tag: "Project",
    text: "Q4 design budget €48k",
    artifact: { name: "budget-q4.xlsx" },
    related: ["p1"],
    source: "From the budget sheet",
    learned: NOW - 2 * MINUTE,
    uses: 5,
  },
];

const TOOLS: MemoryTool[] = [
  {
    id: "github",
    name: "GitHub",
    logo: h(Mark, { color: "#24292f" }),
    access: "Read & write",
    scope: "lumen/web",
    note: "Opened PR #482",
    used: NOW - 42 * MINUTE,
    calls: 318,
  },
  {
    id: "linear",
    name: "Linear",
    logo: h(Mark, { color: "#5E6AD2" }),
    access: "Read",
    scope: "Redesign",
    note: "Listed the redesign issues",
    used: NOW - 180 * MINUTE,
    calls: 96,
  },
  {
    id: "notion",
    name: "Notion",
    logo: h(Mark, { color: "#111" }),
    access: "Read",
    scope: "Design wiki",
    note: "Read the standup notes",
    used: NOW - 1560 * MINUTE,
    calls: 71,
  },
  {
    id: "figma",
    name: "Figma",
    logo: h(Mark, { color: "#0ACF83" }),
    access: "Read",
    scope: "Lumen files",
    note: "Looked at the latest drafts",
    used: NOW - 300 * MINUTE,
    calls: 44,
  },
];

const BEATS: Array<{ using: string[]; recalling: string[] }> = [
  { using: ["github"], recalling: [] },
  { using: ["linear"], recalling: ["f1"] },
  { using: ["figma"], recalling: ["p1"] },
  { using: [], recalling: ["p1", "p5"] },
];

export default defineComponent({
  name: "Example",
  setup() {
    const beat = shallowRef(0);

    const timer = setInterval(() => {
      beat.value = (beat.value + 1) % BEATS.length;
    }, 1400);
    onUnmounted(() => clearInterval(timer));

    return () => {
      const current = BEATS[beat.value] ?? { using: [], recalling: [] };
      return h(MemoryGraph, {
        title: "What Assistant knows and can reach",
        agent: AGENT,
        memories: MEMORIES,
        tools: TOOLS,
        using: current.using,
        recalling: current.recalling,
        now: NOW,
      });
    };
  },
});
