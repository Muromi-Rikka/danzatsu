import { defineComponent, h } from "vue";
import {
  CollaborationStream,
  type StreamAgent,
  type StreamMessage,
} from "@danzatsu/agent-ui-blocks-vue/collaboration-stream";

const GLYPH = h("svg", { width: "14", height: "14", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
  h("circle", {
    cx: "12",
    cy: "12",
    r: "9",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.4",
  }),
]);

const AGENTS: StreamAgent[] = [
  { id: "orch", name: "Orchestrator", model: "Gemini 3.8 Pro" },
  { id: "research", name: "Researcher", model: "Gemini 3.8 Flash" },
  { id: "writer", name: "Writer", model: "DeepSeek V4" },
  { id: "coder", name: "Coder", model: "Claude Opus 5.5" },
];

const MESSAGES: StreamMessage[] = [
  {
    id: "m1",
    from: "you",
    to: "orch",
    kind: "ask",
    text: "Launch the new pricing page by Friday – per-seat plans, keep a free tier.",
    at: "14:02",
  },
  {
    id: "m4",
    from: "research",
    to: "orch",
    kind: "share",
    text: "Linear $10, Notion $12, Figma $15 per seat. All three keep a free tier.",
    at: "14:04",
    replyTo: "m1",
    details: {
      facts: [
        { label: "Model", value: "Gemini 3.8 Flash" },
        { label: "Tokens", value: "41.2k" },
        { label: "Cost", value: "$0.02" },
        { label: "Took", value: "1m 48s" },
      ],
      items: [
        { label: "web_search", detail: "6 searches – per-seat pricing 2026", icon: GLYPH },
        { label: "notion.com/pricing", detail: "Plus $12 · Business $18 per seat", icon: GLYPH },
        { label: "linear.app/pricing", detail: "Basic $10 per user", icon: GLYPH },
      ],
    },
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "560px", maxWidth: "100%" } }, [
        h(CollaborationStream, {
          agents: AGENTS,
          messages: MESSAGES,
          task: "Launch the new pricing page",
          maxHeight: 400,
        }),
      ]);
  },
});
