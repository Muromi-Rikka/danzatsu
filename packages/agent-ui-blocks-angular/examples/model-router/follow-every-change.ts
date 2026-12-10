import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { ModelRouter } from "@danzatsu/agent-ui-blocks-angular/model-router";
import type {
  RouterModel,
  RouterPolicy,
  RouterStrategy,
} from "@danzatsu/agent-ui-blocks-angular/model-router";

const TONES: Record<string, number> = {
  opus: 3,
  gpt: 2,
  flash: 1,
  grok: 0,
  deepseek: 5,
  qwen: 4,
  kimi: 3,
  llama: 2,
  mistral: 1,
  glm: 0,
};

const MODELS: RouterModel[] = [
  { id: "opus", name: "Claude Opus 5.5", provider: "Anthropic", p95: 2.16, cost: 0.0126 },
  { id: "gpt", name: "GPT-5.5", provider: "OpenAI", p95: 1.34, cost: 0.0048 },
  { id: "flash", name: "Gemini 3.8 Flash", provider: "Google", p95: 0.64, cost: 0.0007 },
  { id: "grok", name: "Grok 5 Fast", provider: "xAI", p95: 1.09, cost: 0.0019 },
  { id: "deepseek", name: "DeepSeek V4", provider: "DeepSeek", p95: 1.9, cost: 0.0054 },
  { id: "qwen", name: "Qwen 4 Max", provider: "Alibaba Cloud", p95: 2.1, cost: 0.0061 },
  { id: "kimi", name: "Kimi K3", provider: "Moonshot", p95: 1.7, cost: 0.0052 },
  { id: "llama", name: "Llama 5 405B", provider: "Self-hosted", p95: 1.2, cost: 0.0011 },
  { id: "mistral", name: "Mistral Large 3", provider: "Mistral", p95: 1.5, cost: 0.0038 },
  { id: "glm", name: "GLM-5", provider: "Zhipu", p95: 1.4, cost: 0.0029 },
];

const STRATEGIES: RouterStrategy[] = [
  {
    id: "cost",
    label: "Cost",
    shares: {
      opus: 3,
      gpt: 9,
      flash: 26,
      grok: 8,
      deepseek: 9,
      qwen: 6,
      kimi: 5,
      llama: 20,
      mistral: 9,
      glm: 5,
    },
  },
  {
    id: "balanced",
    label: "Balanced",
    shares: {
      opus: 12,
      gpt: 16,
      flash: 18,
      grok: 7,
      deepseek: 11,
      qwen: 8,
      kimi: 6,
      llama: 8,
      mistral: 8,
      glm: 6,
    },
  },
  {
    id: "quality",
    label: "Quality",
    shares: {
      opus: 30,
      gpt: 18,
      flash: 5,
      grok: 7,
      deepseek: 14,
      qwen: 8,
      kimi: 7,
      llama: 4,
      mistral: 4,
      glm: 3,
    },
  },
];

const LIVE: RouterPolicy = {
  strategy: "balanced",
  fallback: { enabled: true, from: "opus", to: "gpt" },
};

@Component({
  selector: "dz-example",
  imports: [ModelRouter],
  template: `
    <div style="display: grid; gap: 10px; width: 660px; max-width: 100%">
      <dz-model-router
        [models]="models()"
        [strategies]="strategies"
        [live]="live"
        [version]="14"
        environment="chat-prod"
        (onChange)="draft.set($event)"
      />
      <p style="margin: 0; padding: 0 4px">
        {{
          "Draft: " +
            draft().strategy +
            " · fallback " +
            (draft().fallback.enabled ? "on" : "off") +
            " " +
            draft().fallback.from +
            "→" +
            draft().fallback.to
        }}
      </p>
    </div>
    <ng-template #g0
      ><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.4" /></svg
    ></ng-template>
    <ng-template #g1
      ><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1.4" /></svg
    ></ng-template>
    <ng-template #g2
      ><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.4" /></svg
    ></ng-template>
    <ng-template #g3
      ><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.4" /></svg
    ></ng-template>
    <ng-template #g4
      ><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.4" /></svg
    ></ng-template>
    <ng-template #g5
      ><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4" /></svg
    ></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly strategies = STRATEGIES;
  protected readonly live = LIVE;
  protected readonly draft = signal<RouterPolicy>(LIVE);

  private readonly g0 = viewChild<TemplateRef<unknown>>("g0");
  private readonly g1 = viewChild<TemplateRef<unknown>>("g1");
  private readonly g2 = viewChild<TemplateRef<unknown>>("g2");
  private readonly g3 = viewChild<TemplateRef<unknown>>("g3");
  private readonly g4 = viewChild<TemplateRef<unknown>>("g4");
  private readonly g5 = viewChild<TemplateRef<unknown>>("g5");

  protected readonly models = computed<RouterModel[]>(() =>
    MODELS.map((model) => ({
      ...model,
      logo: [this.g0(), this.g1(), this.g2(), this.g3(), this.g4(), this.g5()][
        TONES[model.id] ?? 0
      ],
    })),
  );
}
