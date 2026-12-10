import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { ModelPicker } from "@danzatsu/agent-ui-blocks-angular/model-picker";
import type { PickerModel } from "@danzatsu/agent-ui-blocks-angular/model-picker";

@Component({
  selector: "dz-example",
  imports: [ModelPicker, NgTemplateOutlet],
  template: `
    <div style="display: grid; gap: 8px; width: 100%; max-width: 400px; min-height: 240px">
      <div style="display: grid; gap: 8px; align-items: end; align-content: end; height: 100%">
        <p style="display: block">Ask anything…</p>
        <dz-model-picker side="top" align="end" [models]="models()" defaultValue="auto" />
      </div>
    </div>
    <ng-template #sparkle>
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M6 1.5 7.1 4.9 10.5 6 7.1 7.1 6 10.5 4.9 7.1 1.5 6 4.9 4.9Z" fill="currentColor" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly sparkle = viewChild<TemplateRef<unknown>>("sparkle");

  protected readonly models = computed<PickerModel[]>(() => [
    {
      id: "auto",
      name: "Auto",
      description: "Picks a model per message",
      icon: this.sparkle(),
    },
    {
      id: "opus",
      name: "Claude Opus 5.5",
      description: "Hardest problems",
      speed: 2,
      quality: 5,
      cost: 5,
      latencyMs: 2100,
      pricePerM: 25,
    },
    {
      id: "sonnet",
      name: "Claude Sonnet 5.5",
      description: "Everyday work",
      speed: 4,
      quality: 4,
      cost: 3,
      latencyMs: 900,
      pricePerM: 15,
    },
    {
      id: "haiku",
      name: "Claude Haiku 5.5",
      description: "Quick and light",
      speed: 5,
      quality: 3,
      cost: 1,
      latencyMs: 400,
      pricePerM: 4,
    },
    {
      id: "gpt",
      name: "GPT-6 Sol",
      description: "Balanced default",
      speed: 4,
      quality: 5,
      cost: 4,
      latencyMs: 1100,
      pricePerM: 14,
    },
    {
      id: "flash",
      name: "Gemini 3.8 Flash",
      description: "Quick lookups",
      speed: 5,
      quality: 3,
      cost: 1,
      latencyMs: 380,
      pricePerM: 1,
    },
    {
      id: "grok",
      name: "Grok 5",
      description: "Contrarian takes",
      speed: 3,
      quality: 4,
      cost: 2,
      latencyMs: 1300,
      pricePerM: 7,
    },
    {
      id: "deepseek",
      name: "DeepSeek V4",
      description: "Long reasoning",
      speed: 3,
      quality: 5,
      cost: 4,
      latencyMs: 1400,
      pricePerM: 12,
    },
    {
      id: "qwen",
      name: "Qwen 4 Max",
      description: "Multilingual work",
      speed: 3,
      quality: 4,
      cost: 3,
      latencyMs: 1600,
      pricePerM: 11,
    },
    {
      id: "kimi",
      name: "Kimi K3",
      description: "Long context",
      speed: 3,
      quality: 4,
      cost: 3,
      latencyMs: 1500,
      pricePerM: 12,
    },
    {
      id: "llama",
      name: "Llama 5 405B",
      description: "Self-hosted",
      speed: 4,
      quality: 4,
      cost: 1,
      latencyMs: 850,
      pricePerM: 2,
    },
    {
      id: "mistral",
      name: "Mistral Large 3",
      description: "EU-hosted",
      speed: 4,
      quality: 4,
      cost: 3,
      latencyMs: 1000,
      pricePerM: 9,
    },
    {
      id: "glm",
      name: "GLM-5",
      description: "Cheap reasoning",
      speed: 4,
      quality: 4,
      cost: 2,
      latencyMs: 950,
      pricePerM: 5,
    },
  ]);
}
