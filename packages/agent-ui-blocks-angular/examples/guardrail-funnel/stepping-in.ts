import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { GuardrailFunnel } from "@danzatsu/agent-ui-blocks-angular/guardrail-funnel";
import type { GuardrailStage } from "@danzatsu/agent-ui-blocks-angular/guardrail-funnel";

const STAGES: GuardrailStage[] = [
  {
    id: "tool",
    label: "Tool call allowed",
    hint: "Allowlist, limits, scopes",
    passed: 16024,
    blocked: 39,
    verb: "denied",
    examples: [
      {
        id: "t1",
        text: 'refunds.create(amount: 1240_00, reason: "goodwill")',
        match: "amount: 1240_00",
        rule: "Over the €500 limit",
        at: "40s ago",
        code: true,
        action: "Allow once",
      },
      {
        id: "t3",
        text: 'send(to: "all@northwind.io", bcc: "x@protonmail.com")',
        match: 'bcc: "x@protonmail.com"',
        replace: "bcc: ••••",
        rule: "External recipient",
        at: "9m ago",
        code: true,
        action: "Allow once",
      },
    ],
  },
  {
    id: "output",
    label: "Output check",
    hint: "Leaks, policy, links",
    passed: 15377,
    blocked: 22,
    verb: "rejected",
    examples: [
      {
        id: "o2",
        text: "Your refund of €1,240 is approved and on its way.",
        match: "is approved",
        rule: "Promise outside policy",
        at: "5m ago",
        action: "Override",
      },
    ],
  },
];

@Component({
  selector: "dz-example",
  imports: [GuardrailFunnel],
  template: `
    <div style="width: 700px; max-width: 100%">
      <dz-guardrail-funnel
        [stages]="stages()"
        agent="Support agent"
        defaultStage="tool"
        (onAction)="resolve($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly resolved = signal<Record<string, string>>({});

  protected readonly stages = (): GuardrailStage[] =>
    STAGES.map((stage) => ({
      ...stage,
      examples: stage.examples?.map((example) =>
        this.resolved()[example.id]
          ? { ...example, resolved: this.resolved()[example.id] }
          : example,
      ),
    }));

  protected resolve([stageId, exampleId]: [string, string]): void {
    const label = stageId === "output" ? "Sent by you" : "Allowed by you";
    window.setTimeout(() => {
      this.resolved.update((current: Record<string, string>) => ({
        ...current,
        [exampleId]: label,
      }));
    }, 600);
  }
}
