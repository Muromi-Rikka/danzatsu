import { useState } from "react";
import {
  CollaborationStream,
  type StreamAgent,
  type StreamMessage,
} from "@danzatsu/agent-ui-blocks/collaboration-stream";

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
    id: "m2",
    from: "coder",
    to: "you",
    kind: "question",
    replyTo: "m1",
    text: "The brief says $12, the table suggests $15. Which one do I ship?",
    at: "14:11",
  },
];

const ANSWER: StreamMessage = {
  id: "m3",
  from: "coder",
  to: "you",
  kind: "reply",
  text: "Understood – shipping the Team plan at $12 per seat.",
  at: "14:12",
  replyTo: "m2",
};

export default function Example() {
  const [answered, setAnswered] = useState(false);
  const messages = answered ? [...MESSAGES, ANSWER] : MESSAGES;
  return (
    <div style={{ width: 560, maxWidth: "100%" }}>
      <CollaborationStream
        agents={AGENTS}
        messages={messages}
        task="Launch the new pricing page"
        maxHeight={380}
        onSend={() => setAnswered(true)}
      />
    </div>
  );
}
