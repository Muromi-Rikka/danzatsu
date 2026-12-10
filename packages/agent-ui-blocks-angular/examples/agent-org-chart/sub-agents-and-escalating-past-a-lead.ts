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
      title="Engineering"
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
    <ng-template #test>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 4h14M8 4v9a4 4 0 0 0 8 0V4M4 20h16"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly model = viewChild<TemplateRef<void>>("model");
  readonly code = viewChild<TemplateRef<void>>("code");
  readonly test = viewChild<TemplateRef<void>>("test");

  readonly statuses = signal<Record<string, OrgStatus>>({
    review: "working",
    tests: "waiting",
    docs: "idle",
  });
  readonly escalations = signal<OrgEscalation[]>([
    { id: "e2", from: "tests", to: "lena", label: "Release blocked" },
  ]);

  readonly nodes = computed<OrgNode[]>(() => {
    const model = this.model() ?? null;
    const code = this.code() ?? null;
    const test = this.test() ?? null;
    const base: OrgNode[] = [
      {
        id: "lena",
        kind: "person",
        name: "Lena Hoffmann",
        role: "Operations lead",
        avatar: avatar("E8DCCB"),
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
          { name: "Tests", logo: test },
        ],
      },
      {
        id: "tests",
        kind: "agent",
        name: "Test runner",
        model: "Gemini 3.8 Pro",
        parent: "review",
        task: "Running 214 tests on PR #482",
        tools: [{ name: "Tests", logo: test }],
      },
      {
        id: "docs",
        kind: "agent",
        name: "Docs writer",
        model: "Kimi K2.5",
        logo: model,
        parent: "review",
        task: "Changelog for v2.4",
        tools: [{ name: "Code", logo: code }],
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
