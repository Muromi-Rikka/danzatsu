import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ReviewCenter } from "@danzatsu/agent-ui-blocks-angular/review-center";
import type { ReviewItem, ReviewResult } from "@danzatsu/agent-ui-blocks-angular/review-center";

const NOW = Date.now();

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
    files: [{ path: "src/webhooks/deliver.ts", added: 4, removed: 3, start: 38 }],
  },
  {
    id: "tag-billing",
    title: "Tag 14 tickets as Billing",
    agent: "Triage agent",
    type: "Triage",
    risk: "low",
    confidence: 0.97,
    createdAt: NOW - 6 * 60_000,
    reasoning: "All fourteen mention invoices or charges.",
  },
];

@Component({
  selector: "dz-example",
  imports: [ReviewCenter],
  template: `
    <div style="display: grid; gap: 12px">
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        <button type="button" (click)="center.approve()">Approve next</button>
        <button type="button" (click)="center.reject('Not allowed')">Reject as not allowed</button>
        <button type="button" (click)="center.next()">Skip to next</button>
      </div>
      <span>{{ line() }}</span>
      <dz-review-center
        #center="dzReviewCenter"
        [items]="items"
        (onDecide)="decided($event.item, $event.result)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly items = ITEMS;
  protected readonly line = signal("Drive the center from your own shortcuts.");

  protected decided(item: ReviewItem, result: ReviewResult): void {
    this.line.set(
      result.decision === "approved"
        ? `Approved from outside: ${item.title}.`
        : `Rejected from outside: ${item.title}${result.reason ? ` – ${result.reason}` : ""}.`,
    );
  }
}
