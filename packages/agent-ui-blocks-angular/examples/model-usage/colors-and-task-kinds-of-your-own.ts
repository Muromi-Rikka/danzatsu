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
  UsageKind,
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
      <dz-model-usage [companies]="companies()" [kinds]="kinds()" title="November" />
      <ng-template #claudeMark>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 22 20H2Z" fill="#d97757" /></svg>
      </ng-template>
      <ng-template #openaiMark>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="12" cy="12" r="3.2" fill="currentColor" />
        </svg>
      </ng-template>
      <ng-template #globeIcon>
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 3 2.5 15 0 18" />
        </svg>
      </ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claudeMark");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");
  private readonly globeIcon = viewChild<TemplateRef<unknown>>("globeIcon");

  protected readonly companies = computed<UsageCompany[]>(() => [
    {
      id: "anthropic",
      name: "Anthropic",
      color: "#d97757",
      logo: this.claudeMark(),
      models: [
        model("opus", "Claude Opus 5.5", 1_240_000, 15, { browse: 0.3, code: 0.4, analyze: 0.3 }),
        model("sonnet", "Claude Sonnet 5.5", 2_180_000, 3, { browse: 0.5, code: 0.3, test: 0.2 }),
      ],
    },
    {
      id: "openai",
      name: "OpenAI",
      logo: this.openaiMark(),
      models: [model("gpt", "GPT-5.5", 1_520_000, 10, { browse: 0.35, code: 0.35, search: 0.3 })],
    },
    {
      id: "moonshot",
      name: "Moonshot",
      color: "#16161A",
      models: [
        model("k3", "Kimi K3", 640_000, 12, { browse: 0.45, code: 0.35, analyze: 0.2 }),
        model("k25", "Kimi K2.5", 480_000, 4, { code: 0.4, test: 0.3, analyze: 0.3 }),
      ],
    },
  ]);

  protected readonly kinds = computed<Record<string, UsageKind>>(() => ({
    browse: { label: "Browse", color: "var(--dz-teal, #13b3a0)", icon: this.globeIcon() },
  }));
}
