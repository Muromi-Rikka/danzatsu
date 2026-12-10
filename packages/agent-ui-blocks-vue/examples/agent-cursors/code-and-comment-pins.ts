import { defineComponent, h, onMounted, onScopeDispose, shallowRef, type VNode } from "vue";
import {
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorComment,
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
  { id: "why", text: "Teams lose about 40% of their week to status updates." },
  {
    id: "config",
    kind: "code",
    text: 'const rollout = {\n  waitlist: "Nov 3",\n  everyone: "second week of November",\n};',
  },
];

const NOTE = "Q3 survey of 1,240 teams: 38%, not 40%.";

export default defineComponent({
  name: "Example",
  setup() {
    const text = shallowRef("");
    const comments = shallowRef<CursorComment[]>([
      { id: "n1", agent: "research", block: "why", x: 0.62, y: 102, text: "", open: true },
    ]);
    let timer: number | undefined;

    onMounted(() => {
      let index = 0;
      timer = window.setInterval(() => {
        index += 1;
        text.value = NOTE.slice(0, index);
        if (index >= NOTE.length) window.clearInterval(timer);
      }, 40);
    });

    onScopeDispose(() => {
      window.clearInterval(timer);
    });

    return () => {
      const typing = text.value.length < NOTE.length;
      const shown = comments.value.map((comment) =>
        comment.id === "n1" ? Object.assign({}, comment, { text: text.value }) : comment,
      );

      return h(AgentCursors, {
        title: "Product / Launches",
        agents: AGENTS,
        blocks: BLOCKS,
        comments: shown,
        cursors: {
          research: { block: "n1", at: text.value.length, doing: "Adding the source", typing },
        },
        onResolveComment: (comment: CursorComment) => {
          comments.value = comments.value.filter((entry) => entry.id !== comment.id);
        },
        onReply: (comment: CursorComment, reply: string) => {
          comments.value = comments.value.map((entry) =>
            entry.id === comment.id ? { ...entry, text: reply, open: false } : entry,
          );
        },
      });
    };
  },
});
