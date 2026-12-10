import {
  JudgeBracket,
  type Candidate,
  type JudgeResult,
} from "@danzatsu/agent-ui-blocks-solid/judge-bracket";

function Mark(props: { letter: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
      <text x="9" y="12.4" text-anchor="middle" font-size="8" fill="currentColor">
        {props.letter}
      </text>
    </svg>
  );
}

const CANDIDATES: Candidate[] = [
  { id: "c1", name: "Idempotency key", icon: <Mark letter="A" />, meta: "Sonnet · 42/42 tests" },
  { id: "o1", name: "Retry guard", icon: <Mark letter="O" />, meta: "GPT-5 · 41/42 tests" },
  { id: "g1", name: "Row lock", icon: <Mark letter="G" />, meta: "Gemini · 42/42 tests" },
  { id: "x1", name: "No retries", icon: <Mark letter="X" />, meta: "Grok · 39/42 tests" },
  { id: "c2", name: "Webhook dedupe", icon: <Mark letter="A" />, meta: "Sonnet · 42/42 tests" },
  { id: "o2", name: "State machine", icon: <Mark letter="O" />, meta: "GPT-5 · 42/42 tests" },
  { id: "g2", name: "Button debounce", icon: <Mark letter="G" />, meta: "Gemini · 40/42 tests" },
  { id: "x2", name: "Refund later", icon: <Mark letter="X" />, meta: "Grok · 42/42 tests" },
];

const RESULTS: Record<string, JudgeResult> = {
  "0:0": { winner: "c1", scores: [9.1, 6.2], reason: "The key fixes the cause at the source." },
  "0:1": { winner: "g1", scores: [8.3, 4.1], reason: "The lock keeps retries working." },
  "0:2": { winner: "c2", scores: [8.7, 7.2], reason: "Same safety in fewer files." },
  "0:3": { winner: "x2", scores: [3.8, 5.1], reason: "Refunding at least gets the money back." },
  "1:0": { winner: "c1", scores: [9.2, 8], reason: "The key needs no lock." },
  "1:1": { winner: "c2", scores: [8.8, 4.6], reason: "Deduping stops the second fulfilment." },
  "2:0": {
    winner: "c1",
    scores: [9.4, 8.6],
    reason: "Ship the key; keep the dedupe as a follow-up.",
  },
};

export default function Example() {
  return (
    <JudgeBracket
      candidates={CANDIDATES}
      results={RESULTS}
      judge="Claude Opus"
      task="Fix: customers charged twice when a payment is retried"
    />
  );
}
