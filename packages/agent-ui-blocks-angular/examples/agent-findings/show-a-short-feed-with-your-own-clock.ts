import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewChild,
  effect,
  signal,
} from "@angular/core";
import { AgentFindings } from "@danzatsu/agent-ui-blocks-angular/agent-findings";
import type { Finding, FindingAgent } from "@danzatsu/agent-ui-blocks-angular/agent-findings";

const SECOND = 1000;
const BASE = Date.now();

@Component({
  selector: "dz-example",
  imports: [AgentFindings],
  template: `
    <dz-agent-findings [agents]="agents" [findings]="findings" [rows]="2" [now]="now()" />

    <ng-template #auditor>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#D97757" />
      </svg>
    </ng-template>
    <ng-template #gas>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#7c3aed" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("auditor", { read: TemplateRef }) protected auditor!: TemplateRef<unknown>;
  @ViewChild("gas", { read: TemplateRef }) protected gas!: TemplateRef<unknown>;

  protected readonly now = signal(BASE);

  protected get agents(): FindingAgent[] {
    return [
      {
        id: "auditor",
        name: "Auditor",
        model: "Claude Opus 5.5",
        avatar: this.auditor,
        step: "Checking access control on mint",
        done: 21,
        total: 24,
        status: "running",
      },
      {
        id: "gas",
        name: "Gas review",
        model: "DeepSeek V4",
        avatar: this.gas,
        step: "Profiling storage reads",
        done: 8,
        total: 10,
        status: "running",
      },
    ];
  }

  protected readonly findings: Finding[] = [
    {
      id: "f1",
      agentId: "auditor",
      severity: "critical",
      title: "Reentrancy in withdraw()",
      location: "Vault.sol:142",
      at: BASE - 34 * SECOND,
    },
    {
      id: "f2",
      agentId: "gas",
      severity: "note",
      title: "Constant could be immutable",
      location: "Pool.sol:12",
      at: BASE - 18 * SECOND,
    },
    {
      id: "f3",
      agentId: "auditor",
      severity: "warning",
      title: "Owner can mint without a cap",
      location: "Token.sol:31",
      at: BASE - 7 * SECOND,
    },
    {
      id: "f4",
      agentId: "gas",
      severity: "note",
      title: "Loop reads storage on every pass",
      location: "Pool.sol:61",
      at: BASE - 2 * SECOND,
    },
  ];

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(() => this.now.set(Date.now()), 1000);
      onCleanup(() => window.clearInterval(timer));
    });
  }
}
