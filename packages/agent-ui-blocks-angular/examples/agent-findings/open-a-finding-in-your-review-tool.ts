import { ChangeDetectionStrategy, Component, TemplateRef, ViewChild, signal } from "@angular/core";
import { AgentFindings } from "@danzatsu/agent-ui-blocks-angular/agent-findings";
import type { Finding, FindingAgent } from "@danzatsu/agent-ui-blocks-angular/agent-findings";

const SECOND = 1000;
const BASE = Date.now();

@Component({
  selector: "dz-example",
  imports: [AgentFindings],
  template: `
    <div style="display: grid; gap: 8px; width: 100%; max-width: 620px">
      <dz-agent-findings
        title="Security audit"
        [agents]="agents"
        [findings]="findings"
        [now]="base"
        (onOpen)="open($event)"
      />
      <p style="display: flex; gap: 6px; padding: 0 2px">{{ status() }}</p>
    </div>

    <ng-template #auditor>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#D97757" />
      </svg>
    </ng-template>
    <ng-template #fuzzer>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#10A37F" />
      </svg>
    </ng-template>
    <ng-template #prover>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#4285F4" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("auditor", { read: TemplateRef }) protected auditor!: TemplateRef<unknown>;
  @ViewChild("fuzzer", { read: TemplateRef }) protected fuzzer!: TemplateRef<unknown>;
  @ViewChild("prover", { read: TemplateRef }) protected prover!: TemplateRef<unknown>;

  protected readonly base = BASE;
  protected readonly selected = signal<Finding | null>(null);

  protected get agents(): FindingAgent[] {
    return [
      {
        id: "auditor",
        name: "Auditor",
        model: "Claude Opus 5.5",
        avatar: this.auditor,
        step: "Tracing calls in Vault.withdraw",
        done: 18,
        total: 24,
        status: "running",
      },
      {
        id: "fuzzer",
        name: "Fuzzer",
        model: "GPT-6 Sol",
        avatar: this.fuzzer,
        step: "Fuzzing transfer with 10k inputs",
        done: 11,
        total: 18,
        status: "running",
      },
      {
        id: "prover",
        name: "Prover",
        model: "Gemini 3.8 Pro",
        avatar: this.prover,
        step: "Proving totalSupply invariant",
        done: 7,
        total: 12,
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
      at: BASE - 40 * SECOND,
    },
    {
      id: "f2",
      agentId: "fuzzer",
      severity: "warning",
      title: "Return value of transfer not checked",
      location: "Token.sol:88",
      at: BASE - 24 * SECOND,
    },
    {
      id: "f3",
      agentId: "prover",
      severity: "critical",
      title: "totalSupply can differ from the sum of balances",
      location: "Token.sol:204",
      at: BASE - 9 * SECOND,
    },
  ];

  protected open(finding: Finding): void {
    this.selected.set(finding);
  }

  protected status(): string {
    const finding = this.selected();
    return finding
      ? `Open in review: ${finding.title} · ${finding.location ?? "no location"}`
      : "Click a finding to open it in your review tool";
  }
}
