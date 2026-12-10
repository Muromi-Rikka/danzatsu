import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  ConflictRadar,
  type WatchAgent,
  type WatchEdit,
  type WatchFile,
} from "@danzatsu/agent-ui-blocks-vue/conflict-radar";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const agents: WatchAgent[] = [
  {
    id: "fix",
    name: "Checkout",
    model: "Opus 5.5 · fix/flaky-checkout",
    avatar: h(ModelMark, { vendor: "claude" }),
  },
  {
    id: "stripe",
    name: "Stripe v2",
    model: "GPT-5 · chore/stripe-v2",
    avatar: h(ModelMark, { vendor: "openai" }),
  },
  {
    id: "retry",
    name: "Retries",
    model: "Grok 4 · feat/payment-retry",
    avatar: h(ModelMark, { vendor: "grok" }),
  },
];

interface Beat {
  path: string;
  agentId: string;
  lines: [number, number];
  from: number;
  to: number;
  summary?: string;
}

const BEATS: Beat[] = [
  { path: "src/lib/stripe.ts", agentId: "stripe", lines: [1, 120], from: 0.6, to: 5 },
  { path: "src/checkout/receipt.tsx", agentId: "fix", lines: [12, 30], from: 1, to: 3.5 },
  { path: "src/lib/retry.ts", agentId: "retry", lines: [1, 48], from: 1.5, to: 6 },
  { path: "package.json", agentId: "stripe", lines: [18, 18], from: 2, to: 2.8 },
  {
    path: "src/checkout/payment.ts",
    agentId: "fix",
    lines: [40, 68],
    from: 3,
    to: 7,
    summary: "Waits for the charge to settle before the receipt renders",
  },
  {
    path: "src/checkout/payment.ts",
    agentId: "stripe",
    lines: [52, 80],
    from: 5.5,
    to: 11,
    summary: "Moves to PaymentIntents.confirm with an idempotency key",
  },
  {
    path: "tests/checkout.spec.ts",
    agentId: "fix",
    lines: [20, 44],
    from: 6.5,
    to: 10,
    summary: "Waits for the payment before it looks for the receipt",
  },
  {
    path: "src/checkout/payment.ts",
    agentId: "retry",
    lines: [44, 58],
    from: 7.5,
    to: 12,
    summary: "Wraps the charge in three retries with backoff",
  },
  {
    path: "tests/checkout.spec.ts",
    agentId: "retry",
    lines: [30, 52],
    from: 9,
    to: 13,
    summary: "Adds a case where the first two charges fail",
  },
  { path: "src/checkout/receipt.tsx", agentId: "retry", lines: [90, 104], from: 12, to: 13.5 },
];

const FILE_ORDER = [
  "src/checkout/payment.ts",
  "src/checkout/receipt.tsx",
  "tests/checkout.spec.ts",
  "src/lib/stripe.ts",
  "src/lib/retry.ts",
  "package.json",
];

const DONE_AT: Record<string, number> = { fix: 10.5, stripe: 11.5, retry: 14 };

const AUTO_PICKS: Array<[number, string, string]> = [
  [16.5, "src/checkout/payment.ts", "stripe"],
  [19.5, "tests/checkout.spec.ts", "retry"],
];

const LOOP_AT = 26;
const TICK = 200;

function buildFiles(elapsed: number): WatchFile[] {
  const out: WatchFile[] = [];
  for (const path of FILE_ORDER) {
    const edits: WatchEdit[] = [];
    for (const beat of BEATS) {
      if (beat.path !== path || elapsed < beat.from) continue;
      edits.push({
        agentId: beat.agentId,
        lines: beat.lines,
        summary: beat.summary,
        active: elapsed < beat.to,
      });
    }
    out.push({ path, edits });
  }
  return out;
}

function autoPicks(elapsed: number): Record<string, string> {
  const picks: Record<string, string> = {};
  for (const [at, path, agentId] of AUTO_PICKS) if (elapsed >= at) picks[path] = agentId;
  return picks;
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const elapsed = shallowRef(0);
    const picked = shallowRef<Record<string, string> | null>(null);
    const clock = shallowRef(0);
    let stopped = false;
    let timer: number | undefined;

    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    if (!bare) {
      let origin = performance.now();
      const tick = () => {
        if (stopped) return;
        const seconds = (performance.now() - origin) / 1000;
        if (seconds > LOOP_AT) {
          origin = performance.now();
          clock.value = 0;
          elapsed.value = 0;
          picked.value = null;
          return;
        }
        clock.value = seconds;
        elapsed.value = seconds;
      };
      timer = window.setInterval(tick, TICK);
    }

    onUnmounted(() => {
      stopped = true;
      if (timer !== undefined) window.clearInterval(timer);
    });

    const freeze = (): void => {
      stopped = true;
    };

    return () => {
      const roster: WatchAgent[] = [];
      for (const agent of agents) {
        roster.push({
          id: agent.id,
          name: agent.name,
          model: agent.model,
          avatar: agent.avatar,
          status:
            elapsed.value >= (DONE_AT[agent.id] ?? Number.POSITIVE_INFINITY) ? "done" : "running",
        });
      }

      const resolved = picked.value ?? autoPicks(elapsed.value);

      return h(
        "div",
        {
          class: "gallery-stack",
          onPointerDownCapture: freeze,
          onPointerCancelCapture: freeze,
          onKeyDownCapture: freeze,
        },
        [
          h(ConflictRadar, {
            agents: roster,
            files: buildFiles(elapsed.value),
            resolved,
            onResolve: (path: string, agentId: string) => {
              picked.value = { ...autoPicks(clock.value), [path]: agentId };
            },
          }),
        ],
      );
    };
  },
});
