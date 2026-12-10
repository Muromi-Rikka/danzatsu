import { ChangeDetectionStrategy, Component, TemplateRef, ViewChild } from "@angular/core";
import { AgentLedger } from "@danzatsu/agent-ui-blocks-angular/agent-ledger";
import type { RecordEntry } from "@danzatsu/agent-ui-blocks-angular/agent-ledger";

const SECOND = 1000;
const BASE = Date.now();

@Component({
  selector: "dz-example",
  imports: [AgentLedger],
  template: `
    <dz-agent-ledger [entries]="entries" agent="Launch agent" [now]="now" />

    <ng-template #github>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#24292f" />
        <path d="M7.5 8.5l4 3 4-3" stroke="#fff" stroke-width="1.5" fill="none" />
      </svg>
    </ng-template>
    <ng-template #vercel>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l10 18H2z" fill="#111" />
      </svg>
    </ng-template>
    <ng-template #stripe>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="4" fill="#635bff" />
        <path
          d="M9 15c1 1 5 1 5-1.5S9.5 11 9.5 9c0-2 3.5-2.4 4.5-1"
          stroke="#fff"
          stroke-width="1.6"
          fill="none"
        />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="3" fill="#111" />
        <path d="M7 18V6l8 12V6" stroke="#fff" stroke-width="1.7" fill="none" />
      </svg>
    </ng-template>
    <ng-template #hubspot>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#ff7a59" />
        <circle cx="12" cy="12" r="3" fill="#fff" />
      </svg>
    </ng-template>
    <ng-template #slack>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="5" width="6" height="6" rx="3" fill="#36C5F0" />
        <rect x="13" y="5" width="6" height="6" rx="3" fill="#2EB67D" />
        <rect x="5" y="13" width="6" height="6" rx="3" fill="#ECB22E" />
        <rect x="13" y="13" width="6" height="6" rx="3" fill="#E01E5A" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("github", { read: TemplateRef }) protected github!: TemplateRef<unknown>;
  @ViewChild("vercel", { read: TemplateRef }) protected vercel!: TemplateRef<unknown>;
  @ViewChild("stripe", { read: TemplateRef }) protected stripe!: TemplateRef<unknown>;
  @ViewChild("notion", { read: TemplateRef }) protected notion!: TemplateRef<unknown>;
  @ViewChild("hubspot", { read: TemplateRef }) protected hubspot!: TemplateRef<unknown>;
  @ViewChild("slack", { read: TemplateRef }) protected slack!: TemplateRef<unknown>;

  protected readonly now = BASE;

  protected get entries(): RecordEntry[] {
    return [
      {
        id: "pr",
        action: "Merged PR #482",
        target: "Pricing page v2",
        system: "GitHub",
        icon: this.github,
        at: BASE - 13 * SECOND,
        change: ["pricing-v2", "main"],
      },
      {
        id: "deploy",
        action: "Deployed",
        target: "danzatsu.dev",
        system: "Vercel",
        icon: this.vercel,
        at: BASE - 10 * SECOND,
        change: ["#481", "#483 in production"],
        dependsOn: ["pr"],
      },
      {
        id: "price",
        action: "Changed price",
        target: "Pro plan",
        system: "Stripe",
        icon: this.stripe,
        at: BASE - 7 * SECOND,
        change: ["$29 / month", "$34 / month"],
      },
      {
        id: "faq",
        action: "Updated page",
        target: "Pricing FAQ",
        system: "Notion",
        icon: this.notion,
        at: BASE - 5 * SECOND,
        change: ["3 answers", "3 answers rewritten"],
      },
      {
        id: "deals",
        action: "Updated 212 deals",
        target: "Renewals in Q4",
        system: "HubSpot",
        icon: this.hubspot,
        at: BASE - 3 * SECOND,
        change: ["$29 per seat", "$34 per seat"],
        dependsOn: ["price"],
      },
      {
        id: "post",
        action: "Posted in #launch",
        target: "New pricing is live",
        system: "Slack",
        icon: this.slack,
        at: BASE - 1 * SECOND,
        detail: "With a link to the pricing page",
        dependsOn: ["deploy"],
        reversible: false,
      },
    ];
  }
}
