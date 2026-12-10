import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { AgentOrgChart } from "@danzatsu/agent-ui-blocks-angular/agent-org-chart";
import type {
  OrgEscalation,
  OrgNode,
  OrgStatus,
} from "@danzatsu/agent-ui-blocks-angular/agent-org-chart";

const avatar = (fill: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23${fill}'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E`;

@Component({
  selector: "dz-example",
  imports: [AgentOrgChart],
  template: `
    <dz-agent-org-chart
      title="Operations"
      [nodes]="nodes()"
      [escalations]="escalations()"
      (onApprove)="resolve($event)"
      (onReply)="resolve($event)"
    />
    <ng-template #model>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #ticket>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 9a2 2 0 0 0 0 6v3h16v-3a2 2 0 0 0 0-6V6H4z"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
    </ng-template>
    <ng-template #cardLogo>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" stroke-width="2" />
        <path d="M3 10h18M7 15h4" stroke="currentColor" stroke-width="2" />
      </svg>
    </ng-template>
    <ng-template #code>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 6 4 12l5 6M15 6l5 6-5 6"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly model = viewChild<TemplateRef<void>>("model");
  readonly ticket = viewChild<TemplateRef<void>>("ticket");
  readonly cardLogo = viewChild<TemplateRef<void>>("cardLogo");
  readonly code = viewChild<TemplateRef<void>>("code");

  readonly statuses = signal<Record<string, OrgStatus>>({
    triage: "working",
    refunds: "waiting",
    review: "working",
    docs: "idle",
  });
  readonly escalations = signal<OrgEscalation[]>([
    { id: "e1", from: "refunds", label: "Refund €640 for order #48213?" },
  ]);

  readonly nodes = computed<OrgNode[]>(() => {
    const model = this.model() ?? null;
    const ticket = this.ticket() ?? null;
    const card = this.cardLogo() ?? null;
    const code = this.code() ?? null;
    const base: OrgNode[] = [
      {
        id: "lena",
        kind: "person",
        name: "Lena Hoffmann",
        role: "Operations lead",
        avatar: avatar("E8DCCB"),
      },
      {
        id: "noah",
        kind: "person",
        name: "Noah Bennett",
        role: "Support lead",
        avatar: avatar("CBD9E8"),
        parent: "lena",
      },
      {
        id: "triage",
        kind: "agent",
        name: "Triage",
        model: "Mistral Small 3.2",
        logo: model,
        parent: "noah",
        task: "Sorting 38 new tickets by urgency",
        tools: [
          { name: "Tickets", logo: ticket },
          { name: "Billing", logo: card },
        ],
      },
      {
        id: "refunds",
        kind: "agent",
        name: "Refunds",
        model: "Kimi K2.5",
        logo: model,
        parent: "noah",
        task: "Order #48213 – charged twice",
        tools: [
          { name: "Billing", logo: card },
          { name: "Code", logo: code },
        ],
      },
      {
        id: "mara",
        kind: "person",
        name: "Mara Lindqvist",
        role: "Engineering lead",
        avatar: avatar("E3CBD9"),
        parent: "lena",
      },
      {
        id: "review",
        kind: "agent",
        name: "Code review",
        model: "GPT-5",
        logo: model,
        parent: "mara",
        task: "Reviewing PR #482 – checkout rounding",
        tools: [
          { name: "Code", logo: code },
          { name: "Tickets", logo: ticket },
        ],
      },
      {
        id: "docs",
        kind: "agent",
        name: "Docs writer",
        model: "Kimi K2.5",
        logo: model,
        parent: "mara",
        task: "Changelog for v2.4",
        tools: [{ name: "Tickets", logo: ticket }],
      },
    ];
    return base.map((node) =>
      node.kind === "agent" ? { ...node, status: this.statuses()[node.id] ?? "idle" } : node,
    );
  });

  resolve(escalation: OrgEscalation): void {
    this.escalations.update((list) => list.filter((item) => item.id !== escalation.id));
    this.statuses.update((state) => ({ ...state, [escalation.from]: "working" }));
  }
}
