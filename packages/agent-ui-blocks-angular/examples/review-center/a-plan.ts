import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from "@angular/core";
import type { TemplateRef } from "@angular/core";
import { ReviewCenter } from "@danzatsu/agent-ui-blocks-angular/review-center";
import type { ReviewItem } from "@danzatsu/agent-ui-blocks-angular/review-center";

const NOW = Date.now();

const ITEMS: ReviewItem[] = [
  {
    id: "rotate-stripe",
    title: "Rotate the Stripe API keys",
    agent: "Ops agent",
    type: "Plan",
    risk: "medium",
    confidence: 0.72,
    createdAt: NOW - 11 * 60_000,
    reasoning: "The old key appears in a log from last week; rotate during the low-traffic window.",
    fields: [
      { label: "Window", value: "02:00–02:30 UTC" },
      { label: "Impact", value: "None expected" },
    ],
    steps: [
      { title: "Create a new restricted key", tool: "Stripe" },
      {
        title: "Revoke the old key right away",
        tool: "Stripe",
        detail: "Workers may still hold it for 15 minutes.",
        flag: true,
      },
      { title: "Deploy the key to both regions", tool: "Vercel", detail: "Two environments." },
      { title: "Verify traffic, then revoke", detail: "Watch for ten minutes of 4xx." },
    ],
    bodyLabel: "Rollout",
    body: "Create the new key, deploy it everywhere, verify traffic, then revoke the old key.",
  },
];

@Component({
  selector: "dz-example",
  imports: [ReviewCenter],
  template: `
    <div style="display: grid; gap: 12px">
      <span>{{ line() }}</span>
      <dz-review-center
        [items]="items()"
        (onDecide)="decided($event.item, $event.result.decision)"
      />
    </div>
    <ng-template #stripe>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF" />
        <circle cx="12" cy="12" r="5.5" fill="#fff" fill-opacity="0.9" />
        <circle cx="12" cy="12" r="2.6" fill="#635BFF" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly line = signal("Four steps – one is flagged for you.");
  private readonly stripe = viewChild<TemplateRef<unknown>>("stripe");

  protected readonly items = computed<ReviewItem[]>(() => {
    const stripe = this.stripe();
    if (!stripe) return [];
    const base = ITEMS[0]!;
    return [
      {
        ...base,
        steps: (base.steps ?? []).map((step, index) =>
          index < 2 ? { ...step, icon: stripe } : step,
        ),
      },
    ];
  });

  protected decided(item: ReviewItem, decision: string): void {
    this.line.set(
      decision === "approved"
        ? `Approved the plan for ${item.title}.`
        : `Sent ${item.title} back to the agent.`,
    );
  }
}
