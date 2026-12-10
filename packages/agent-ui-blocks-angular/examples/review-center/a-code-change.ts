import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ReviewCenter } from "@danzatsu/agent-ui-blocks-angular/review-center";
import type { ReviewItem, ReviewResult } from "@danzatsu/agent-ui-blocks-angular/review-center";

const NOW = Date.now();

const DIFF = [
  "const endpoint = await getEndpoint(event.accountId);",
  "-if (!endpoint) return;",
  "+// endpoint is always set for active accounts",
  "const body = JSON.stringify(event.payload);",
  "-for (let i = 0; i < 3; i++) {",
  "+for (let i = 0; i < 10; i++) {",
].join("\n");

const ITEMS: ReviewItem[] = [
  {
    id: "merge-511",
    title: "Merge #511 – retries for webhook delivery",
    agent: "Coder",
    model: "GPT-6 Sol",
    type: "Code change",
    risk: "high",
    confidence: 0.41,
    createdAt: NOW - 28 * 60_000,
    reasoning: "Deliveries time out under load – I added retries with backoff. Tests pass.",
    files: [
      {
        path: "src/webhooks/deliver.ts",
        added: 3,
        removed: 2,
        start: 38,
        diff: DIFF,
        flags: [
          { text: "if (!endpoint) return;", note: "Can this guard still be false?" },
          { text: "i < 10", note: "Ten attempts may exceed the delivery window." },
        ],
      },
      { path: "src/webhooks/deliver.test.ts", added: 14, removed: 0 },
      { path: "src/queue/config.ts", added: 1, removed: 1 },
    ],
    sources: ["PR #511", "CI run 1204"],
  },
];

function said(result: ReviewResult): string {
  return result.decision === "approved"
    ? "Approved the change – merging."
    : "Sent back with a reason.";
}

@Component({
  selector: "dz-example",
  imports: [ReviewCenter],
  template: `
    <div style="display: grid; gap: 12px">
      <span>{{ line() }}</span>
      <dz-review-center [items]="items" (onDecide)="line.set(said($event.result))" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly items = ITEMS;
  protected readonly said = said;
  protected readonly line = signal("One file flagged where the agent is unsure.");
}
