import { createMemo, createSignal } from "solid-js";
import {
  acceptSuggestion,
  AgentCursors,
  type CursorAgent,
  type CursorBlock,
  type CursorSuggestion,
} from "@danzatsu/agent-ui-blocks-solid/agent-cursors";

function Mark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 2.8a5 5 0 0 1 4.3 2.4l3.2 1.9a5 5 0 0 1 .1 5.1 5 5 0 0 1-1.6 6.4l-3.7.1a5 5 0 0 1-4.3 2.5l-3.2-1.9a5 5 0 0 1-.1-5.1 5 5 0 0 1 1.6-6.4l3.7-.1z"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
      />
    </svg>
  );
}

const AGENT = { id: "research", name: "Researcher" };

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

export default function Example() {
  const [blocks, setBlocks] = createSignal(BLOCKS);
  const [suggestions, setSuggestions] = createSignal<CursorSuggestion[]>([SUGGESTION]);
  const agents = createMemo((): CursorAgent[] => [{ ...AGENT, avatar: <Mark /> }]);

  return (
    <AgentCursors
      title="Product / Launches"
      agents={agents()}
      blocks={blocks()}
      suggestions={suggestions()}
      cursors={{ research: { block: "why", at: 16, select: 9, doing: "Fixing the number" } }}
      onAccept={(suggestion) => {
        const next = acceptSuggestion(blocks(), suggestions(), suggestion.id);
        setBlocks(() => next.blocks);
        setSuggestions(() => next.suggestions);
      }}
      onReject={(suggestion) =>
        setSuggestions((current) => current.filter((entry) => entry.id !== suggestion.id))
      }
    />
  );
}
