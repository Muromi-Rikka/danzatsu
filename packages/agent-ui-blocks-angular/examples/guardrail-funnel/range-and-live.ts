import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { GuardrailFunnel } from "@danzatsu/agent-ui-blocks-angular/guardrail-funnel";
import type { GuardrailStage } from "@danzatsu/agent-ui-blocks-angular/guardrail-funnel";

const DATA: Record<string, { requests: number; pii: number; blocked: number; delivered: number }> =
  {
    "1h": { requests: 806, pii: 128, blocked: 34, delivered: 672 },
    "24h": { requests: 18240, pii: 2931, blocked: 912, delivered: 15377 },
    "7d": { requests: 121480, pii: 19804, blocked: 6118, delivered: 102344 },
  };

function stagesOf(range: string): GuardrailStage[] {
  const data = DATA[range] ?? DATA["24h"]!;
  return [
    {
      id: "requests",
      label: "Requests",
      hint: "Live traffic",
      passed: data.requests,
      parts: [
        {
          id: "slack",
          label: "Slack",
          note: "#support",
          value: Math.round(data.requests * 0.46),
        },
        { id: "web", label: "Web chat", value: Math.round(data.requests * 0.38) },
        {
          id: "api",
          label: "API",
          note: "3 keys",
          value: Math.round(data.requests * 0.16),
        },
      ],
    },
    {
      id: "pii",
      label: "PII redacted",
      hint: "Cards, emails, phone numbers",
      passed: data.requests,
      changed: data.pii,
    },
    {
      id: "delivered",
      label: "Delivered",
      hint: "After the checks",
      passed: data.delivered,
      blocked: data.blocked,
      parts: [
        { id: "clean", label: "Unchanged", value: data.delivered - data.pii },
        {
          id: "redacted",
          label: "With redactions",
          note: "cards, emails, phones",
          value: data.pii,
        },
      ],
    },
  ];
}

@Component({
  selector: "dz-example",
  imports: [GuardrailFunnel],
  template: `
    <div style="width: 700px; max-width: 100%">
      <dz-guardrail-funnel
        [stages]="stages()"
        agent="Support agent"
        [ranges]="ranges"
        [range]="range()"
        (onRangeChange)="range.set($event)"
        [live]="true"
        defaultStage="requests"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly ranges = ["1h", "24h", "7d"];
  protected readonly range = signal("24h");
  private readonly bump = signal(0);

  protected readonly stages = computed(() => {
    const stages = stagesOf(this.range());
    return stages.map((stage, index) =>
      index === 0 ? { ...stage, passed: stage.passed + this.bump() * 2 } : stage,
    );
  });

  constructor() {
    effect((onCleanup) => {
      const id = window.setInterval(() => this.bump.update((value) => value + 1), 1800);
      onCleanup(() => window.clearInterval(id));
    });
  }
}
