import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ConflictRadar } from "@danzatsu/agent-ui-blocks-angular/conflict-radar";
import type { WatchAgent, WatchFile } from "@danzatsu/agent-ui-blocks-angular/conflict-radar";

const AGENTS: WatchAgent[] = [
  { id: "fix", name: "Checkout", model: "Opus 5.5 · fix/flaky-checkout", status: "done" },
  { id: "stripe", name: "Stripe v2", model: "GPT-5 · chore/stripe-v2", status: "done" },
  { id: "retry", name: "Retries", model: "Grok 4 · feat/payment-retry", status: "done" },
];

const FILES: WatchFile[] = [
  {
    path: "src/checkout/payment.ts",
    edits: [
      {
        agentId: "fix",
        lines: [52, 68],
        summary: "Waits for the charge to settle before the receipt renders",
      },
      {
        agentId: "stripe",
        lines: [52, 80],
        summary: "Moves to PaymentIntents.confirm with an idempotency key",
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
      },
    ],
  },
  {
    path: "src/checkout/receipt.tsx",
    edits: [{ agentId: "fix", lines: [12, 30], summary: "Renders the receipt after settlement" }],
  },
];

const SETTLED: Record<string, string> = {
  "src/checkout/payment.ts": "stripe",
  "tests/checkout.spec.ts": "retry",
};

@Component({
  selector: "dz-example",
  imports: [ConflictRadar],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-conflict-radar
        [agents]="agents"
        [files]="files"
        [resolved]="settled"
        title="Merge checkout branches"
        (onMerge)="merged.set(true)"
      />
      <p style="margin: 0">{{ mergedText() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  protected readonly files = FILES;
  protected readonly settled = SETTLED;
  protected readonly merged = signal(false);

  protected mergedText(): string {
    return this.merged()
      ? "Merged: payment.ts kept Stripe v2, checkout.spec.ts kept Retries, receipt.tsx kept Checkout."
      : "Every conflict has a pick – merge them into one branch.";
  }
}
