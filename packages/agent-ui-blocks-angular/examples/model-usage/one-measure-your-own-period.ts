import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { ModelUsage } from "@danzatsu/agent-ui-blocks-angular/model-usage";
import type {
  UsageCompany,
  UsageMetric,
  UsageModel,
} from "@danzatsu/agent-ui-blocks-angular/model-usage";

const usage = (tokens: number, rate: number) => ({
  tokens,
  cost: (tokens / 1e6) * rate,
  requests: Math.round(tokens / 2600),
});

const model = (
  id: string,
  name: string,
  tokens: number,
  rate: number,
  shares: Record<string, number>,
): UsageModel => ({
  id,
  name,
  usage: usage(tokens, rate),
  tasks: Object.fromEntries(
    Object.entries(shares).map(([kind, share]) => [kind, usage(Math.round(tokens * share), rate)]),
  ),
});

@Component({
  selector: "dz-example",
  imports: [ModelUsage],
  template: `
    <div style="display: grid; width: 100%; max-width: 680px">
      <dz-model-usage
        [companies]="companies()"
        [metrics]="metrics"
        title="November"
        [previous]="previous"
        since="October"
      />
      <ng-template #claudeMark>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 22 20H2Z" fill="#d97757" /></svg>
      </ng-template>
      <ng-template #openaiMark>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="12" cy="12" r="3.2" fill="currentColor" />
        </svg>
      </ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly metrics: UsageMetric[] = ["cost"];
  protected readonly previous = { cost: 61.2 };
  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claudeMark");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");

  protected readonly companies = computed<UsageCompany[]>(() => [
    {
      id: "anthropic",
      name: "Anthropic",
      logo: this.claudeMark(),
      models: [
        model("opus", "Claude Opus 5.5", 1_240_000, 15, { analyze: 0.4, code: 0.4, test: 0.2 }),
        model("sonnet", "Claude Sonnet 5.5", 2_180_000, 3, { code: 0.5, search: 0.3, test: 0.2 }),
      ],
    },
    {
      id: "openai",
      name: "OpenAI",
      logo: this.openaiMark(),
      models: [
        model("gpt", "GPT-5.5", 1_520_000, 10, { code: 0.35, analyze: 0.35, search: 0.3 }),
        model("mini", "GPT-5.5 mini", 930_000, 0.6, { search: 0.7, test: 0.3 }),
      ],
    },
    {
      id: "alibaba",
      name: "Alibaba Cloud",
      color: "#623AE7",
      models: [
        model("qwmax", "Qwen 4 Max", 720_000, 11, { analyze: 0.35, code: 0.4, search: 0.25 }),
        model("qwflash", "Qwen 4 Flash", 1_050_000, 2, { search: 0.5, test: 0.3, code: 0.2 }),
      ],
    },
  ]);
}
