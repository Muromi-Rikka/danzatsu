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
      <dz-model-usage [companies]="companies()" [metrics]="metrics" title="November" />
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
  protected readonly metrics: UsageMetric[] = ["tokens", "cost", "requests"];
  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claudeMark");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");

  protected readonly companies = computed<UsageCompany[]>(() => [
    {
      id: "anthropic",
      name: "Anthropic",
      logo: this.claudeMark(),
      models: [
        model("opus", "Claude Opus 5.5", 1_240_000, 15, {
          analyze: 0.3,
          code: 0.4,
          test: 0.15,
          search: 0.15,
        }),
        model("sonnet", "Claude Sonnet 5.5", 2_180_000, 3, {
          code: 0.5,
          test: 0.2,
          search: 0.2,
          analyze: 0.1,
        }),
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
      id: "deepseek",
      name: "DeepSeek",
      color: "#4D6BFE",
      models: [
        model("ds4", "DeepSeek V4", 860_000, 12, {
          analyze: 0.4,
          code: 0.35,
          test: 0.15,
          search: 0.1,
        }),
        model("dsflash", "DeepSeek V4 Flash", 1_240_000, 3, {
          code: 0.3,
          test: 0.3,
          search: 0.4,
        }),
      ],
    },
    {
      id: "moonshot",
      name: "Moonshot",
      color: "#16161A",
      models: [
        model("k3", "Kimi K3", 640_000, 12, { analyze: 0.45, search: 0.35, code: 0.2 }),
        model("k25", "Kimi K2.5", 480_000, 4, { code: 0.4, test: 0.3, analyze: 0.3 }),
      ],
    },
  ]);
}
