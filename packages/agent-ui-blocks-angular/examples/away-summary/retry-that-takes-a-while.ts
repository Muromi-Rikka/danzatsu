import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { AwaySummary } from "@danzatsu/agent-ui-blocks-angular/away-summary";
import type { AwayItem } from "@danzatsu/agent-ui-blocks-angular/away-summary";

const BASE: AwayItem[] = [
  {
    id: "billing",
    title: "Billing sync",
    kind: "failed",
    detail: "Failed: rate limit on Stripe after 1,284 invoices",
  },
  {
    id: "ingest",
    title: "Ingest pipeline",
    kind: "needs-you",
    detail: "Waiting on: which queue – Kafka or SQS?",
  },
  {
    id: "weekly",
    title: "Weekly report",
    kind: "needs-you",
    detail: "Waiting on: send it to Dana or the whole team?",
  },
  { id: "auth", title: "Auth refactor", kind: "done", detail: "Opened PR #482 · on staging" },
  { id: "usage", title: "Usage page", kind: "done", detail: "Shipped to Northwind" },
];

const OUTCOME: Record<string, { kind: AwayItem["kind"]; detail: string }> = {
  billing: { kind: "done", detail: "Retried · synced all 3,900 invoices" },
  ingest: { kind: "done", detail: "Answered: Kafka · deploying to staging" },
  weekly: { kind: "done", detail: "Answered: the whole team · sent" },
};

@Component({
  selector: "dz-example",
  imports: [AwaySummary],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 100%; max-width: 420px">
      <dz-away-summary [since]="since" [items]="items()" [onAction]="act" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly since = Date.now() - 8_040_000;
  protected readonly items = signal<AwayItem[]>(BASE);
  private readonly timers: number[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });
  }

  protected readonly act = (id: string, item: AwayItem): void | Promise<void> => {
    if (item.kind !== "failed") {
      this.settle(id);
      return;
    }
    const { promise, resolve } = Promise.withResolvers<void>();
    this.timers.push(
      window.setTimeout(() => {
        this.settle(id);
        resolve();
      }, 1400),
    );
    return promise;
  };

  private settle(id: string): void {
    const outcome = OUTCOME[id];
    if (!outcome) return;
    this.items.update((current) =>
      current.map((item) => (item.id === id ? { ...item, ...outcome } : item)),
    );
  }
}
