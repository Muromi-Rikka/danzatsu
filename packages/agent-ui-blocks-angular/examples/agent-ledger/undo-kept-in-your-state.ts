import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentLedger } from "@danzatsu/agent-ui-blocks-angular/agent-ledger";
import type { RecordEntry } from "@danzatsu/agent-ui-blocks-angular/agent-ledger";

const SECOND = 1000;
const BASE = Date.now();

const ENTRIES: RecordEntry[] = [
  {
    id: "pr",
    action: "Merged PR #482",
    target: "Pricing page v2",
    system: "GitHub",
    at: BASE - 11 * SECOND,
    change: ["pricing-v2", "main"],
  },
  {
    id: "deploy",
    action: "Deployed",
    target: "danzatsu.dev",
    system: "Vercel",
    at: BASE - 9 * SECOND,
    change: ["#481", "#483 in production"],
    dependsOn: ["pr"],
  },
  {
    id: "price",
    action: "Changed price",
    target: "Pro plan",
    system: "Stripe",
    at: BASE - 7 * SECOND,
    change: ["$29 / month", "$34 / month"],
  },
  {
    id: "coupon",
    action: "Created coupon",
    target: "LAUNCH20",
    system: "Stripe",
    at: BASE - 5 * SECOND,
    detail: "20% off the first year · ends in 7 days",
  },
  {
    id: "faq",
    action: "Updated page",
    target: "Pricing FAQ",
    system: "Notion",
    at: BASE - 3 * SECOND,
    change: ["3 answers", "3 answers rewritten"],
  },
  {
    id: "deals",
    action: "Updated 212 deals",
    target: "Renewals in Q4",
    system: "HubSpot",
    at: BASE - 1 * SECOND,
    change: ["$29 per seat", "$34 per seat"],
    dependsOn: ["price"],
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentLedger],
  template: `
    <dz-agent-ledger
      [entries]="entries"
      agent="Launch agent"
      [now]="now"
      [reverted]="reverted()"
      (onUndo)="undo($event)"
      (onRedo)="redo($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly entries = ENTRIES;
  protected readonly now = BASE;
  protected readonly reverted = signal<string[]>([]);

  protected undo(ids: string[]): void {
    this.reverted.update((current) => [...current, ...ids.filter((id) => !current.includes(id))]);
  }

  protected redo(ids: string[]): void {
    this.reverted.update((current) => current.filter((id) => !ids.includes(id)));
  }
}
