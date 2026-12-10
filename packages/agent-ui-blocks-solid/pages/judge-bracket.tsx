import { Show, createMemo, createSignal, onSettled } from "solid-js";
import {
  JudgeBracket,
  type Candidate,
  type JudgeResult,
} from "@danzatsu/agent-ui-blocks-solid/judge-bracket";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";

const CANDIDATES: Candidate[] = [
  {
    id: "c1",
    name: "Idempotency key",
    icon: slot(() => <ModelMark vendor="claude" />),
    meta: "Sonnet · +18 −4 · 3 files · 42/42 tests",
    output:
      "Sends one idempotency key per checkout, so Stripe returns the first charge on a retry instead of making a second.\nstripe.paymentIntents.create(params, { idempotencyKey: checkout.id })",
  },
  {
    id: "o1",
    name: "Retry guard",
    icon: slot(() => <ModelMark vendor="openai" />),
    meta: "GPT-5 · +9 −1 · 1 file · 41/42 tests",
    output:
      "Skips the retry when the first request is still pending.\nif (pending.has(checkout.id)) return pending.get(checkout.id)\nFails: webhook arrives before the client retry",
  },
  {
    id: "g1",
    name: "Row lock",
    icon: slot(() => <ModelMark vendor="deepseek" />),
    meta: "DeepSeek · +31 −6 · 4 files · 42/42 tests",
    output:
      "Takes a row lock on the order before charging, so two requests can't charge the same order.\nSELECT … FROM orders WHERE id = $1 FOR UPDATE",
  },
  {
    id: "x1",
    name: "No retries",
    icon: slot(() => <ModelMark vendor="qwen" />),
    meta: "Qwen · +2 −14 · 2 files · 39/42 tests",
    output:
      "Turns off automatic retries for payment requests.\nmaxNetworkRetries: 0\nFails: 3 tests for flaky networks",
  },
  {
    id: "c2",
    name: "Webhook dedupe",
    icon: slot(() => <ModelMark vendor="claude" />),
    meta: "Sonnet · +24 −3 · 2 files · 42/42 tests",
    output:
      "Stores every Stripe event id it has handled and ignores repeats, so a replayed webhook can't fulfil an order twice.\nif (await seen(event.id)) return 200",
  },
  {
    id: "o2",
    name: "State machine",
    icon: slot(() => <ModelMark vendor="openai" />),
    meta: "GPT-5 · +112 −40 · 7 files · 42/42 tests",
    output:
      "Rewrites checkout as a state machine – pending, charged, fulfilled – and only charges from pending.\nThorough, but touches seven files and the order model.",
  },
  {
    id: "g2",
    name: "Button debounce",
    icon: slot(() => <ModelMark vendor="deepseek" />),
    meta: "DeepSeek · +6 −0 · 1 file · 40/42 tests",
    output:
      "Disables the Pay button for 3 seconds after a click.\nFails: server-side retries still charge twice",
  },
  {
    id: "x2",
    name: "Refund later",
    icon: slot(() => <ModelMark vendor="qwen" />),
    meta: "Qwen · +38 −0 · 2 files · 42/42 tests",
    output:
      "A nightly job finds double charges and refunds the second one.\nCustomers still see two charges until the next morning.",
  },
];

const RESULTS: Array<[string, JudgeResult]> = [
  [
    "0:0",
    {
      winner: "c1",
      scores: [9.1, 6.2],
      reason:
        "The idempotency key fixes the cause at the source; the retry guard misses the case where the webhook arrives before the client retries.",
    },
  ],
  [
    "0:1",
    {
      winner: "g1",
      scores: [8.3, 4.1],
      reason:
        "The lock keeps retries working; turning them off breaks three tests for flaky networks.",
    },
  ],
  [
    "0:2",
    {
      winner: "c2",
      scores: [8.7, 7.2],
      reason:
        "Same safety in 2 files instead of 7 – the state machine is the bigger change for the same result.",
    },
  ],
  [
    "0:3",
    {
      winner: "x2",
      scores: [3.8, 5.1],
      reason:
        "Neither stops the double charge; refunding at least gets the money back, the debounce does nothing for server retries.",
    },
  ],
  [
    "1:0",
    {
      winner: "c1",
      scores: [9.2, 8],
      reason:
        "Both stop the second charge – the key needs no lock and no extra query on every checkout.",
    },
  ],
  [
    "1:1",
    {
      winner: "c2",
      scores: [8.8, 4.6],
      reason:
        "Deduping the webhook prevents the second fulfilment; refunds after the fact still show customers two charges.",
    },
  ],
  [
    "2:0",
    {
      winner: "c1",
      scores: [9.4, 8.6],
      reason:
        "The idempotency key stops the double charge before it happens; webhook dedupe only stops the second fulfilment. Ship the key – and keep the dedupe as a follow-up.",
    },
  ],
];

const TICK = 900;
const FIRST_RESULT_TICK = 2;
const RESULT_STEP = 2;
const LAST_TICK = FIRST_RESULT_TICK + RESULTS.length * RESULT_STEP + 14;

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [clock, setClock] = createSignal({ tick: 0, loop: 0 });
  let stopped = false;
  let timers: number[] = [];

  onSettled(() => {
    if (bare) return;
    const timer = window.setInterval(() => {
      if (stopped) return;
      setClock((value) =>
        value.tick >= LAST_TICK
          ? { tick: 0, loop: value.loop + 1 }
          : { tick: value.tick + 1, loop: value.loop },
      );
    }, TICK);
    timers.push(timer);
    return () => window.clearInterval(timer);
  });

  const stop = (event: Event) => {
    if (!event.isTrusted) return;
    stopped = true;
    for (const timer of timers) window.clearInterval(timer);
    timers = [];
  };

  const tick = createMemo(() => clock().tick);
  const done = createMemo(() =>
    tick() >= FIRST_RESULT_TICK
      ? Math.max(
          0,
          Math.min(RESULTS.length, Math.floor((tick() - FIRST_RESULT_TICK) / RESULT_STEP)),
        )
      : 0,
  );

  return (
    <div onPointerDown={stop} onKeyDown={stop}>
      <Show keyed when={String(clock().loop)}>
        <JudgeBracket
          candidates={CANDIDATES}
          results={Object.fromEntries(RESULTS.slice(0, done()))}
          comparing={
            tick() >= FIRST_RESULT_TICK && done() < RESULTS.length
              ? RESULTS[done()]?.[0]
              : undefined
          }
          judge="Claude Opus"
          task="Fix: customers charged twice when a payment is retried"
          onPick={() => {
            if (stopped) return;
            setClock((value) => ({ tick: 0, loop: value.loop + 1 }));
          }}
        />
      </Show>
    </div>
  );
}
