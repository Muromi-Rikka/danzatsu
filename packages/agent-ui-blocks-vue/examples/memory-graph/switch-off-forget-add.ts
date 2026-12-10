import { defineComponent, h, shallowRef } from "vue";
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

const CATALOG: MemoryTool[] = [
  {
    id: "slack",
    name: "Slack",
    logo: h(Mark, { color: "#611f69" }),
    access: "Read",
    scope: "#redesign",
    note: "Just connected",
  },
  {
    id: "gmail",
    name: "Gmail",
    logo: h(Mark, { color: "#c5221f" }),
    access: "Read",
    scope: "Inbox",
    note: "Just connected",
  },
  {
    id: "drive",
    name: "Google Drive",
    logo: h(Mark, { color: "#1a73e8" }),
    access: "Read",
    scope: "Lumen",
    note: "Just connected",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const memories = shallowRef<Memory[]>(MEMORIES);
    const tools = shallowRef<MemoryTool[]>(TOOLS);

    return () =>
      h(MemoryGraph, {
        title: "What Assistant knows and can reach",
        agent: AGENT,
        memories: memories.value,
        tools: tools.value,
        onToggle: (kind: "memory" | "tool", id: string, enabled: boolean) => {
          if (kind === "memory") {
            memories.value = memories.value.map((entry) =>
              entry.id === id ? { ...entry, disabled: !enabled } : entry,
            );
            return;
          }
          tools.value = tools.value.map((entry) =>
            entry.id === id ? { ...entry, disabled: !enabled } : entry,
          );
        },
        onForget: (memory: Memory) => {
          memories.value = memories.value.filter((entry) => entry.id !== memory.id);
        },
        catalog: CATALOG,
        onAddTool: (tool: MemoryTool) => {
          tools.value = tools.value.some((entry) => entry.id === tool.id)
            ? tools.value
            : [...tools.value, tool];
        },
        onAddFiles: (files: File[]) => {
          memories.value = [
            ...memories.value,
            ...files.map((file, index) => ({
              id: `file-${Date.now()}-${index}`,
              tag: "File",
              text: file.name.replace(/\.[^.]+/, "").replace(/[-_]+/g, " "),
              artifact: { name: file.name },
              source: "You added it just now",
              learned: Date.now(),
              uses: 0,
            })),
          ];
        },
        now: NOW,
      });
  },
});
