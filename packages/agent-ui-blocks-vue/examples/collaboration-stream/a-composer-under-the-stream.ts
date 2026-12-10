import { defineComponent, h, shallowRef } from "vue";
import {
  CollaborationStream,
  type StreamAgent,
  type StreamMessage,
  type StreamSend,
} from "@danzatsu/agent-ui-blocks-vue/collaboration-stream";

const AGENTS: StreamAgent[] = [
  { id: "orch", name: "Orchestrator", model: "Gemini 3.8 Pro" },
  { id: "research", name: "Researcher", model: "Gemini 3.8 Flash" },
  { id: "writer", name: "Writer", model: "DeepSeek V4" },
  { id: "coder", name: "Coder", model: "Claude Opus 5.5" },
];

const CANNED: Record<string, string> = {
  orch: "Got it – I'll pass that on and keep everyone on it.",
  research: "On it – I'll check that against the competitor pages.",
  writer: "Sure – I'll rework the copy and send it to Coder.",
  coder: "Done – switching it over and rebuilding the preview.",
};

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
    id: "m2",
    from: "orch",
    to: "research",
    kind: "spawn",
    text: "Find out what Linear, Notion and Figma charge per seat.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m3",
    from: "orch",
    to: "writer",
    kind: "spawn",
    text: "Draft the copy for Free, Pro and Team.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m4",
    from: "research",
    to: "orch",
    kind: "share",
    text: "Linear $10, Notion $12, Figma $15 per seat. All three keep a free tier.",
    at: "14:04",
    replyTo: "m2",
  },
  {
    id: "m5",
    from: "writer",
    to: "orch",
    kind: "share",
    text: "Copy for the three plans is ready in Notion.",
    at: "14:06",
    replyTo: "m3",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const sent = shallowRef<StreamMessage[]>([]);
    return () =>
      h("div", { style: { width: "560px", maxWidth: "100%" } }, [
        h(CollaborationStream, {
          agents: AGENTS,
          messages: [...MESSAGES, ...sent.value],
          task: "Launch the new pricing page",
          live: sent.value.length > 0,
          maxHeight: 440,
          onSend: ({ text, to, replyTo }: StreamSend) => {
            const serial = sent.value.length + 1;
            const reply = to[0] === "all" ? "orch" : (to[0] ?? "orch");
            sent.value = [
              ...sent.value,
              {
                id: `you-${serial}`,
                from: "you",
                to,
                kind: "reply",
                text,
                at: "14:08",
                replyTo,
              },
              {
                id: `re-${serial}`,
                from: reply,
                to: "you",
                kind: "reply",
                text: CANNED[reply] ?? "On it.",
                at: "14:08",
                replyTo: `you-${serial}`,
              },
            ];
          },
        }),
      ]);
  },
});
