import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { ModelUsage } from "@danzatsu/agent-ui-blocks-angular/model-usage";
import type { UsageCompany } from "@danzatsu/agent-ui-blocks-angular/model-usage";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";
import "../../../packages/site/src/pages/model-usage.css";

const RATE: Record<string, number> = {
  opus: 15,
  sonnet: 3,
  haiku: 0.8,
  gpt: 10,
  mini: 0.6,
  pro: 30,
  gpro: 7,
  flash: 0.4,
  grok: 6,
  fast: 0.5,
  ds4: 12,
  dsflash: 3,
  qwmax: 11,
  qwflash: 2,
  k3: 12,
  k25: 4,
  llama405: 1,
  llama8: 0.2,
};

const usage = (id: string, tokens: number) => ({
  tokens,
  cost: (tokens / 1e6) * RATE[id]!,
  requests: Math.round(tokens / 2600),
});

const model = (id: string, name: string, tokens: number, shares: Record<string, number>) => ({
  id,
  name,
  usage: usage(id, tokens),
  tasks: Object.fromEntries(
    Object.entries(shares).map(([kind, share]) => [kind, usage(id, Math.round(tokens * share))]),
  ),
});

const PREVIOUS = { tokens: 7050000, cost: 61.2, requests: 2810 };
const CYCLE = 14000;

@Component({
  selector: "dz-page",
  imports: [ModelUsage, ModelMark],
  template: `
    @if (bare) {
      <dz-model-usage [companies]="companies()" [previous]="previous" />
    } @else {
      <div
        #root
        class="mu-demo"
        [attr.data-fading]="fading() ? '' : null"
        (pointerenter)="hovered = true"
        (pointerleave)="hovered = false"
      >
        @for (turn of roundKeys(); track turn) {
          <dz-model-usage [companies]="companies()" [previous]="previous" />
        }
      </div>
    }
    <ng-template #claudeMark><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #openaiMark><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #geminiMark><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #grokMark><dz-model-mark vendor="grok" /></ng-template>
    <ng-template #deepseekMark><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #qwenMark><dz-model-mark vendor="qwen" /></ng-template>
    <ng-template #kimiMark><dz-model-mark vendor="kimi" /></ng-template>
    <ng-template #llamaMark><dz-model-mark vendor="llama" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly previous = PREVIOUS;
  protected readonly fading = signal(false);
  protected hovered = false;

  private readonly round = signal(0);
  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");
  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claudeMark");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");
  private readonly geminiMark = viewChild<TemplateRef<unknown>>("geminiMark");
  private readonly grokMark = viewChild<TemplateRef<unknown>>("grokMark");
  private readonly deepseekMark = viewChild<TemplateRef<unknown>>("deepseekMark");
  private readonly qwenMark = viewChild<TemplateRef<unknown>>("qwenMark");
  private readonly kimiMark = viewChild<TemplateRef<unknown>>("kimiMark");
  private readonly llamaMark = viewChild<TemplateRef<unknown>>("llamaMark");

  protected readonly roundKeys = computed(() => [this.round()]);

  protected readonly companies = computed<UsageCompany[]>(() => [
    {
      id: "anthropic",
      name: "Anthropic",
      logo: this.claudeMark(),
      models: [
        model("opus", "Claude Opus 5.5", 1240000, {
          analyze: 0.3,
          code: 0.4,
          test: 0.15,
          search: 0.15,
        }),
        model("sonnet", "Claude Sonnet 5.5", 2180000, {
          code: 0.5,
          test: 0.2,
          search: 0.2,
          analyze: 0.1,
        }),
        model("haiku", "Claude Haiku 5.5", 640000, { search: 0.6, analyze: 0.4 }),
      ],
    },
    {
      id: "openai",
      name: "OpenAI",
      logo: this.openaiMark(),
      models: [
        model("gpt", "GPT-5.5", 1520000, { code: 0.35, analyze: 0.35, search: 0.3 }),
        model("mini", "GPT-5.5 mini", 930000, { search: 0.7, test: 0.3 }),
        model("pro", "GPT-5.5 Pro", 310000, { analyze: 0.7, code: 0.3 }),
      ],
    },
    {
      id: "google",
      name: "Google",
      logo: this.geminiMark(),
      models: [
        model("gpro", "Gemini 3 Pro", 820000, { analyze: 0.6, search: 0.4 }),
        model("flash", "Gemini 3.8 Flash", 1160000, { search: 0.8, test: 0.2 }),
      ],
    },
    {
      id: "xai",
      name: "xAI",
      logo: this.grokMark(),
      models: [
        model("grok", "Grok 5", 540000, { analyze: 0.5, search: 0.5 }),
        model("fast", "Grok 5 Fast", 420000, { search: 0.6, test: 0.4 }),
      ],
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      logo: this.deepseekMark(),
      models: [
        model("ds4", "DeepSeek V4", 860000, { analyze: 0.4, code: 0.35, test: 0.15, search: 0.1 }),
        model("dsflash", "DeepSeek V4 Flash", 1240000, { code: 0.3, test: 0.3, search: 0.4 }),
      ],
    },
    {
      id: "alibaba",
      name: "Alibaba Cloud",
      logo: this.qwenMark(),
      models: [
        model("qwmax", "Qwen 4 Max", 720000, { analyze: 0.35, code: 0.4, search: 0.25 }),
        model("qwflash", "Qwen 4 Flash", 1050000, { search: 0.5, test: 0.3, code: 0.2 }),
      ],
    },
    {
      id: "moonshot",
      name: "Moonshot",
      logo: this.kimiMark(),
      models: [
        model("k3", "Kimi K3", 640000, { analyze: 0.45, search: 0.35, code: 0.2 }),
        model("k25", "Kimi K2.5", 480000, { code: 0.4, test: 0.3, analyze: 0.3 }),
      ],
    },
    {
      id: "meta",
      name: "Meta",
      logo: this.llamaMark(),
      models: [
        model("llama405", "Llama 5 405B", 420000, { analyze: 0.4, code: 0.3, test: 0.3 }),
        model("llama8", "Llama 5 8B", 780000, { search: 0.6, test: 0.4 }),
      ],
    },
  ]);

  constructor() {
    effect((onCleanup) => {
      this.round();
      if (this.bare) return;
      const timers: number[] = [];
      const schedule = (): void => {
        if (this.hovered || this.root()?.nativeElement.contains(document.activeElement)) {
          timers.push(window.setTimeout(schedule, 500));
          return;
        }
        this.fading.set(true);
        timers.push(
          window.setTimeout(() => {
            this.fading.set(false);
            this.round.update((value) => value + 1);
          }, 400),
        );
      };
      timers.push(window.setTimeout(schedule, CYCLE));
      onCleanup(() => {
        for (const timer of timers) window.clearTimeout(timer);
      });
    });
  }
}
