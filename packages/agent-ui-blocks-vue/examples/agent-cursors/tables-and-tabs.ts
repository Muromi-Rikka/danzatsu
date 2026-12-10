import { defineComponent, h, shallowRef, type VNode } from "vue";
import {
  acceptSuggestion,
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorSuggestion,
} from "@danzatsu/agent-ui-blocks-vue/agent-cursors";

const Mark = (): VNode =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", {
      d: "M12 2.6 13.9 8l5.5-1.9-3.4 4.4 4.4 3.4-5.5 1.9.1 5.7-3.9-4.1-4 4 .3-5.7L2.4 14l4.3-3.5L3.4 6l5.5 2z",
      fill: "currentColor",
    }),
  ]);

const AGENTS: CursorAgent[] = [
  { id: "planner", name: "Planner", avatar: Mark() },
  { id: "analyst", name: "Analyst", avatar: Mark() },
];

const ROW = (row: number, cells: Array<string | [string, "gray" | "blue" | "amber"]>) =>
  cells.map((cell, index) =>
    typeof cell === "string"
      ? { id: `t-${row}-${index}`, text: cell }
      : { id: `t-${row}-${index}`, text: cell[0], tone: cell[1] },
  );

const DOC: CursorBlock[] = [
  { id: "t-title", kind: "title", text: "Pulse 2.0 – launch tasks" },
  {
    id: "tasks",
    kind: "table",
    addRow: true,
    rows: [
      ROW(0, ["Task", "Owner", "Due", "Status"]),
      ROW(1, ["Write the launch post", "Writer", "Nov 3", ["Doing", "blue"]]),
      ROW(2, ["Record the demo video", "Designer", "Nov 5", ["To do", "gray"]]),
      ROW(3, ["Email the waitlist", "Ops", "Nov 12", ["To do", "gray"]]),
    ],
  },
];

const TABLE: CursorBlock[] = [
  { id: "t-title", kind: "title", text: "Pulse 2.0 – launch tasks" },
  {
    id: "tasks",
    kind: "table",
    addRow: true,
    rows: [
      ROW(0, ["Task", "Owner", "Due", "Status"]),
      ROW(1, ["Write the launch post", "Writer", "Nov 3", ["Done", "blue"]]),
      ROW(2, ["Record the demo video", "Designer", "Nov 5", ["Doing", "blue"]]),
      ROW(3, ["Email the waitlist", "Ops", "Nov 12", ["To do", "gray"]]),
    ],
  },
];

const SUGGESTIONS: CursorSuggestion[] = [
  {
    id: "t1",
    agent: "analyst",
    block: "t-2-3",
    at: 0,
    remove: 5,
    insert: "Doing",
    note: "Designer started today",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const tab = shallowRef("doc");
    const blocks = shallowRef<CursorBlock[]>(DOC);
    const suggestions = shallowRef<CursorSuggestion[]>([]);

    return () =>
      h(AgentCursors, {
        title: "Product / Launches",
        tabs: [
          { id: "doc", label: "Doc" },
          { id: "table", label: "Table" },
        ],
        tab: tab.value,
        onTabChange: (id: string) => {
          tab.value = id;
          blocks.value = id === "table" ? TABLE : DOC;
          suggestions.value = id === "table" ? SUGGESTIONS : [];
        },
        agents: AGENTS,
        blocks: blocks.value,
        suggestions: suggestions.value,
        cursors: {
          planner: {
            block: tab.value === "table" ? "t-2-3" : "t-1-3",
            at: 0,
            select: 5,
            doing: "Updating the status",
          },
        },
        onAccept: (suggestion: CursorSuggestion) => {
          const next = acceptSuggestion(blocks.value, suggestions.value, suggestion.id);
          blocks.value = next.blocks;
          suggestions.value = next.suggestions;
        },
        onReject: (suggestion: CursorSuggestion) => {
          suggestions.value = suggestions.value.filter((entry) => entry.id !== suggestion.id);
        },
      });
  },
});
