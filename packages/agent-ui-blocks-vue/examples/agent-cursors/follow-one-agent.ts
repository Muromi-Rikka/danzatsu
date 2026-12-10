import { defineComponent, h, shallowRef, type VNode } from "vue";
import {
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
} from "@danzatsu/agent-ui-blocks-vue/agent-cursors";

const WriterMark = (): VNode =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", {
      d: "M12 2.8a5 5 0 0 1 4.3 2.4l3.2 1.9a5 5 0 0 1 .1 5.1 5 5 0 0 1-1.6 6.4l-3.7.1a5 5 0 0 1-4.3 2.5l-3.2-1.9a5 5 0 0 1-.1-5.1 5 5 0 0 1 1.6-6.4l3.7-.1z",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
  ]);

const ResearchMark = (): VNode =>
  h("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("path", {
      d: "M12 2.6 13.9 8l5.5-1.9-3.4 4.4 4.4 3.4-5.5 1.9.1 5.7-3.9-4.1-4 4 .3-5.7L2.4 14l4.3-3.5L3.4 6l5.5 2z",
      fill: "currentColor",
    }),
  ]);

const AGENTS: CursorAgent[] = [
  { id: "writer", name: "Writer", avatar: WriterMark() },
  { id: "research", name: "Researcher", avatar: ResearchMark() },
];

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "why",
    text: "Teams lose about 40% of their week to status updates. Pulse turns that work into a short daily brief.",
  },
  {
    id: "roll",
    text: "Launch week starts with a short post, a demo video and an email to the waitlist.",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const following = shallowRef<string | null>("writer");

    return () =>
      h(AgentCursors, {
        title: "Product / Launches",
        agents: AGENTS,
        blocks: BLOCKS,
        cursors: {
          writer: { block: "why", at: 12, select: 7, doing: "Tightening the sentence" },
          research: { block: "roll", at: 22, doing: "Checking the dates" },
        },
        following: following.value,
        onFollowingChange: (next: string | null) => {
          following.value = next;
        },
      });
  },
});
