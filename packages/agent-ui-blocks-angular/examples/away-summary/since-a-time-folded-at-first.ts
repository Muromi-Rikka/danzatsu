import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AwaySummary } from "@danzatsu/agent-ui-blocks-angular/away-summary";
import type {
  AwayItem,
  AwaySummaryLabelOverrides,
} from "@danzatsu/agent-ui-blocks-angular/away-summary";

const BASE: AwayItem[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    kind: "needs-you",
    detail: "Waiting on: Kafka or SQS?",
  },
  {
    id: "weekly",
    title: "Weekly report",
    kind: "needs-you",
    detail: "Waiting on: Dana or the team?",
  },
  {
    id: "billing",
    title: "Billing sync",
    kind: "failed",
    detail: "Failed: rate limit after 1,284 invoices",
  },
  { id: "auth", title: "Auth refactor", kind: "done", detail: "Opened PR #482 · on staging" },
  { id: "usage", title: "Usage page", kind: "done", detail: "Shipped to Northwind" },
  { id: "docs", title: "Evalkit docs", kind: "done", detail: "Published 14 pages" },
];

const DONE: Record<string, string> = {
  ingest: "Answered: Kafka · deploying to staging",
  weekly: "Answered: the whole team · sent",
  billing: "Retried · synced all 3,900 invoices",
};

@Component({
  selector: "dz-example",
  imports: [AwaySummary],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 100%; max-width: 420px">
      <dz-away-summary
        [since]="since"
        [items]="items()"
        timeStyle="clock"
        [defaultCollapsed]="true"
        [labels]="labels"
        [onAction]="act"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly since = Date.now() - 8_040_000;
  protected readonly items = signal<AwayItem[]>(BASE);
  protected readonly labels: AwaySummaryLabelOverrides = { showLess: "Fold it back" };

  protected act(id: string): void {
    const detail = DONE[id];
    if (!detail) return;
    this.items.update((current) =>
      current.map((item) => (item.id === id ? { ...item, kind: "done" as const, detail } : item)),
    );
  }
}
