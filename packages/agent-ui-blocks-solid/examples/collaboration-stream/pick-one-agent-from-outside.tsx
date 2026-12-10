import { For, createSignal } from "solid-js";
import {
  CollaborationStream,
  type StreamAgent,
  type StreamMessage,
} from "@danzatsu/agent-ui-blocks-solid/collaboration-stream";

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
  {
    id: "m6",
    from: "coder",
    to: "orch",
    kind: "share",
    text: "Checked out the preview deploy – seat picker works.",
    at: "14:10",
    replyTo: "m1",
  },
];

export default function Example() {
  const [agent, setAgent] = createSignal<string | null>("research");
  return (
    <div style={{ display: "grid", gap: "10px", width: "560px", "max-width": "100%" }}>
      <div style={{ display: "flex", "flex-wrap": "wrap", gap: "8px" }}>
        <For each={AGENTS}>
          {(entry) => (
            <button
              type="button"
              aria-pressed={agent() === entry.id ? "true" : "false"}
              onClick={() => setAgent(agent() === entry.id ? null : entry.id)}
            >
              {entry.name}
            </button>
          )}
        </For>
      </div>
      <CollaborationStream
        agents={AGENTS}
        messages={MESSAGES}
        task="Launch the new pricing page"
        maxHeight={400}
        focusAgent={agent()}
        onFocusAgentChange={setAgent}
      />
    </div>
  );
}
