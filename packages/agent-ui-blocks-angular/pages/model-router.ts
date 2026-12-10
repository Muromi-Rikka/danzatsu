import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { ModelRouter } from "@danzatsu/agent-ui-blocks-angular/model-router";
import type {
  RouterModel,
  RouterPolicy,
  RouterStrategy,
} from "@danzatsu/agent-ui-blocks-angular/model-router";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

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
  selector: "dz-page",
  imports: [ModelRouter, ModelMark],
  template: `
    <dz-model-router
      [models]="models()"
      [strategies]="strategies"
      [live]="live"
      [version]="14"
      environment="chat-prod"
    />
    <ng-template #claude><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #grok><dz-model-mark vendor="grok" /></ng-template>
    <ng-template #deepseek><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #qwen><dz-model-mark vendor="qwen" /></ng-template>
    <ng-template #kimi><dz-model-mark vendor="kimi" /></ng-template>
    <ng-template #llama><dz-model-mark vendor="llama" /></ng-template>
    <ng-template #mistral><dz-model-mark vendor="mistral" /></ng-template>
    <ng-template #glm><dz-model-mark vendor="glm" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly strategies = STRATEGIES;
  protected readonly live = LIVE;
  private readonly marks = {
    opus: viewChild<TemplateRef<unknown>>("claude"),
    gpt: viewChild<TemplateRef<unknown>>("openai"),
    flash: viewChild<TemplateRef<unknown>>("gemini"),
    grok: viewChild<TemplateRef<unknown>>("grok"),
    deepseek: viewChild<TemplateRef<unknown>>("deepseek"),
    qwen: viewChild<TemplateRef<unknown>>("qwen"),
    kimi: viewChild<TemplateRef<unknown>>("kimi"),
    llama: viewChild<TemplateRef<unknown>>("llama"),
    mistral: viewChild<TemplateRef<unknown>>("mistral"),
    glm: viewChild<TemplateRef<unknown>>("glm"),
  };
  protected readonly models = computed<RouterModel[]>(() =>
    MODELS.map((model) => ({
      ...model,
      logo: this.marks[model.id as keyof typeof this.marks]?.(),
    })),
  );
}
