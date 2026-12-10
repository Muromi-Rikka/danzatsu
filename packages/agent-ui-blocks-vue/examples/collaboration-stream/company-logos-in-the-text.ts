import { defineComponent, h } from "vue";
import {
  CollaborationStream,
  type StreamAgent,
  type StreamMessage,
} from "@danzatsu/agent-ui-blocks-vue/collaboration-stream";

const NotionLogo = () =>
  h(
    "svg",
    {
      width: "14",
      height: "14",
      viewBox: "0 0 24 24",
      fill: "currentColor",
      "aria-hidden": "true",
    },
    [
      h("rect", {
        x: "3",
        y: "3",
        width: "18",
        height: "18",
        rx: "3",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.4",
      }),
      h("path", { d: "M8 8h8v2H8zM8 12h8v2H8z", fill: "currentColor" }),
    ],
  );

const StripeLogo = () =>
  h("svg", { width: "14", height: "14", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("rect", {
      x: "3",
      y: "3",
      width: "18",
      height: "18",
      rx: "4",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
    h("path", {
      d: "M7 15c2.5-4 5-6 7-6",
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
  },
  {
    id: "m7",
    from: "writer",
    to: "orch",
    kind: "share",
    text: "Copy for the three plans is ready in Notion – Free says “no seat limit”.",
    at: "14:06",
    replyTo: "m1",
  },
  {
    id: "m8",
    from: "coder",
    to: "orch",
    kind: "share",
    text: "Stripe prices are wired into the checkout behind the new plans.",
    at: "14:10",
    replyTo: "m1",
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
          logos: { Notion: NotionLogo(), Stripe: StripeLogo() },
        }),
      ]);
  },
});
