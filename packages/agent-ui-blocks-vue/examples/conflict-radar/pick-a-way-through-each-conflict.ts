import { defineComponent, h, shallowRef } from "vue";
import {
  ConflictRadar,
  type WatchAgent,
  type WatchFile,
} from "@danzatsu/agent-ui-blocks-vue/conflict-radar";

const AGENTS: WatchAgent[] = [
  { id: "fix", name: "Checkout", model: "Opus 5.5 · fix/flaky-checkout", status: "running" },
  { id: "stripe", name: "Stripe v2", model: "GPT-5 · chore/stripe-v2", status: "running" },
  { id: "retry", name: "Retries", model: "Grok 4 · feat/payment-retry", status: "running" },
];

const FILES: WatchFile[] = [
  {
    path: "src/checkout/payment.ts",
    edits: [
      {
        agentId: "fix",
        lines: [52, 68],
        summary: "Waits for the charge to settle before the receipt renders",
        active: true,
      },
      {
        agentId: "stripe",
        lines: [52, 80],
        summary: "Moves to PaymentIntents.confirm with an idempotency key",
        active: true,
      },
      {
        agentId: "retry",
        lines: [44, 58],
        summary: "Wraps the charge in three retries with backoff",
      },
    ],
  },
  {
    path: "tests/checkout.spec.ts",
    edits: [
      {
        agentId: "fix",
        lines: [20, 44],
        summary: "Waits for the payment before it looks for the receipt",
      },
      {
        agentId: "retry",
        lines: [30, 52],
        summary: "Adds a case where the first two charges fail",
        active: true,
      },
    ],
  },
  {
    path: "src/lib/stripe.ts",
    edits: [{ agentId: "stripe", lines: [1, 120], summary: "New Stripe SDK client", active: true }],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const resolved = shallowRef<Record<string, string>>({});

    return () =>
      h("div", { style: { display: "grid", gap: "10px" } }, [
        h(ConflictRadar, {
          agents: AGENTS,
          files: FILES,
          resolved: resolved.value,
          onResolve: (path: string, agentId: string) => {
            resolved.value = { ...resolved.value, [path]: agentId };
          },
        }),
        h(
          "p",
          { style: { margin: "0" } },
          `${Object.keys(resolved.value).length} of ${
            FILES.filter((file) => file.edits.length > 1).length
          } overlapping files resolved by hand.`,
        ),
      ]);
  },
});
