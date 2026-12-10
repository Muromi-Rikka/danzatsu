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
      d: "M12 2.8a5 5 0 0 1 4.3 2.4l3.2 1.9a5 5 0 0 1 .1 5.1 5 5 0 0 1-1.6 6.4l-3.7.1a5 5 0 0 1-4.3 2.5l-3.2-1.9a5 5 0 0 1-.1-5.1 5 5 0 0 1 1.6-6.4l3.7-.1z",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
  ]);

const AGENTS: CursorAgent[] = [{ id: "research", name: "Researcher", avatar: Mark() }];

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "why",
    text: "Teams lose about 40% of their week to status updates.",
  },
];

const SUGGESTION: CursorSuggestion = {
  id: "s2",
  agent: "research",
  block: "why",
  at: 11,
  remove: 9,
  insert: "38%",
  note: "Q3 survey of 1,240 teams",
};

export default defineComponent({
  name: "Example",
  setup() {
    const blocks = shallowRef<CursorBlock[]>(BLOCKS);
    const suggestions = shallowRef<CursorSuggestion[]>([SUGGESTION]);

    return () =>
      h(AgentCursors, {
        title: "Product / Launches",
        agents: AGENTS,
        blocks: blocks.value,
        suggestions: suggestions.value,
        cursors: { research: { block: "why", at: 16, select: 9, doing: "Fixing the number" } },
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
