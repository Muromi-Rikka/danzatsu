import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ReviewCenter } from "@danzatsu/agent-ui-blocks-angular/review-center";
import type { ReviewItem, ReviewResult } from "@danzatsu/agent-ui-blocks-angular/review-center";

const NOW = Date.now();

const ITEMS: ReviewItem[] = [
  {
    id: "refund-4821",
    title: "Refund order #4821 for Maya Chen",
    agent: "Support agent",
    model: "Claude Sonnet 5.5",
    type: "Refund",
    risk: "medium",
    confidence: 0.62,
    createdAt: NOW - 9 * 60_000,
    reasoning: "The blender arrived cracked – damaged items are covered within 30 days.",
    fields: [
      { label: "Amount", value: [{ text: "$184.00", note: "Includes express shipping." }] },
      { label: "Order", value: "#4821" },
    ],
    bodyLabel: "Reply to Maya",
    body: "Hi Maya, I'm sorry your blender arrived cracked. A full refund is on its way.",
  },
  {
    id: "redline-72",
    title: "Redline §7.2 Limitation of liability",
    agent: "Legal agent",
    model: "Claude Opus 5",
    type: "Contract clause",
    risk: "high",
    confidence: 0.58,
    createdAt: NOW - 18 * 60_000,
    reasoning: "The liability cap moved from 12 to 24 months of fees – worth a second read.",
    fields: [
      { label: "Counterparty", value: "Northwind Logistics" },
      { label: "Change", value: [{ text: "24 months of fees", note: "Twice the previous cap." }] },
    ],
    bodyLabel: "Proposed language",
    body: "Each party's aggregate liability shall not exceed the fees paid in the preceding twenty-four months.",
  },
];

const REASONS = ["Wrong amount", "Wrong tone", "Against policy", "Other"];

function said(item: ReviewItem, result: ReviewResult): string {
  const verb = result.decision === "approved" ? "Approved" : "Rejected";
  return result.reason ? `${verb} ${item.title} – ${result.reason}.` : `${verb} ${item.title}.`;
}

@Component({
  selector: "dz-example",
  imports: [ReviewCenter],
  template: `
    <div style="display: grid; gap: 12px">
      <span>{{ line() }}</span>
      <dz-review-center
        [items]="items"
        [reasons]="reasons"
        (onDecide)="line.set(said($event.item, $event.result))"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly items = ITEMS;
  protected readonly reasons = REASONS;
  protected readonly line = signal("Two items wait for your call.");
  protected readonly said = said;
}
