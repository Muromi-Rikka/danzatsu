import { createSignal, onSettled } from "solid-js";
import {
  JudgeBracket,
  type Candidate,
  type JudgeResult,
} from "@danzatsu/agent-ui-blocks-solid/judge-bracket";

function Glyph(props: { letter: string }) {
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
  {
    id: "c1",
    name: "Idempotency key",
    icon: <Glyph letter="A" />,
    meta: "Sonnet · +18 −4 · 42/42 tests",
    output: "One idempotency key per checkout.",
  },
  {
    id: "o1",
    name: "Retry guard",
    icon: <Glyph letter="O" />,
    meta: "GPT-5 · +9 −1 · 41/42 tests",
    output: "Skips the retry while the first is pending.",
  },
  {
    id: "g1",
    name: "Row lock",
    icon: <Glyph letter="G" />,
    meta: "Gemini · +31 −6 · 42/42 tests",
    output: "Locks the order before charging.",
  },
  {
    id: "x1",
    name: "No retries",
    icon: <Glyph letter="X" />,
    meta: "Grok · +2 −14 · 39/42 tests",
    output: "Turns off automatic retries.",
  },
  {
    id: "c2",
    name: "Webhook dedupe",
    icon: <Glyph letter="A" />,
    meta: "Sonnet · +24 −3 · 42/42 tests",
    output: "Stores handled event ids.",
  },
  {
    id: "o2",
    name: "State machine",
    icon: <Glyph letter="O" />,
    meta: "GPT-5 · +112 −40 · 42/42 tests",
    output: "Charges only from pending.",
  },
  {
    id: "g2",
    name: "Button debounce",
    icon: <Glyph letter="G" />,
    meta: "Gemini · +6 −0 · 40/42 tests",
    output: "Disables the button for 3s.",
  },
  {
    id: "x2",
    name: "Refund later",
    icon: <Glyph letter="X" />,
    meta: "Grok · +38 −0 · 42/42 tests",
    output: "Refunds the second charge overnight.",
  },
];

const RESULTS: Array<[string, JudgeResult]> = [
  ["0:0", { winner: "c1", scores: [9.1, 6.2], reason: "The key fixes the cause at the source." }],
  ["0:1", { winner: "g1", scores: [8.3, 4.1], reason: "The lock keeps retries working." }],
  ["0:2", { winner: "c2", scores: [8.7, 7.2], reason: "Same safety in 2 files instead of 7." }],
  [
    "0:3",
    {
      winner: "x2",
      scores: [3.8, 5.1],
      reason: "Neither stops the double charge; refunding helps.",
    },
  ],
  ["1:0", { winner: "c1", scores: [9.2, 8], reason: "The key needs no lock and no extra query." }],
  ["1:1", { winner: "c2", scores: [8.8, 4.6], reason: "Deduping stops the second fulfilment." }],
  [
    "2:0",
    {
      winner: "c1",
      scores: [9.4, 8.6],
      reason: "Ship the key – and keep the dedupe as a follow-up.",
    },
  ],
];

export default function Example() {
  const [shown, setShown] = createSignal(1);
  const [line, setLine] = createSignal("The judge is working through the bracket.");

  onSettled(() => {
    const timer = window.setInterval(() => {
      setShown((count) => (count >= RESULTS.length ? 1 : count + 1));
    }, 1400);
    return () => window.clearInterval(timer);
  });

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <span>{line()}</span>
      <JudgeBracket
        candidates={CANDIDATES}
        results={Object.fromEntries(RESULTS.slice(0, shown()))}
        comparing={shown() < RESULTS.length ? RESULTS.at(shown())?.[0] : undefined}
        judge="Claude Opus"
        task="Fix: customers charged twice when a payment is retried"
        onPick={(winner) => setLine(`Picked ${winner.name} for the fix.`)}
      />
    </div>
  );
}
