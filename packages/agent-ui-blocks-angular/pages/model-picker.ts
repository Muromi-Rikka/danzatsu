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
import { ModelPicker } from "@danzatsu/agent-ui-blocks-angular/model-picker";
import type { PickerModel } from "@danzatsu/agent-ui-blocks-angular/model-picker";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";
import "../../../packages/site/src/pages/model-picker.css";

@Component({
  selector: "dz-page",
  imports: [ModelPicker, ModelMark],
  template: `
    @if (bare) {
      <dz-model-picker [models]="models()" defaultValue="sonnet" />
    } @else {
      <div
        #root
        class="mdp-demo"
        (pointerenter)="stop()"
        (pointerdown)="stop()"
        (keydown)="stop()"
        (focusin)="stop()"
        (click)="onRootClick($event)"
      >
        <div class="mdp-demo__composer">
          <div class="mdp-demo__text">Ask anything…</div>
          <div class="mdp-demo__bar">
            <dz-model-picker
              [models]="models()"
              defaultValue="sonnet"
              [open]="open()"
              (onOpenChange)="open.set($event)"
            />
            <span class="mdp-demo__send" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 14 14" fill="none">
                <path
                  d="M7 11.5v-9M3.2 6.3 7 2.5l3.8 3.8"
                  stroke="currentColor"
                  stroke-width="1.3"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </span>
          </div>
        </div>
      </div>
    }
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
    <ng-template #auto>
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M6 1.5 7.1 4.9 10.5 6 7.1 7.1 6 10.5 4.9 7.1 1.5 6 4.9 4.9Z" fill="currentColor" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly open = signal(false);
  private readonly round = signal(0);
  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");

  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claude");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openai");
  private readonly geminiMark = viewChild<TemplateRef<unknown>>("gemini");
  private readonly grokMark = viewChild<TemplateRef<unknown>>("grok");
  private readonly deepseekMark = viewChild<TemplateRef<unknown>>("deepseek");
  private readonly qwenMark = viewChild<TemplateRef<unknown>>("qwen");
  private readonly kimiMark = viewChild<TemplateRef<unknown>>("kimi");
  private readonly llamaMark = viewChild<TemplateRef<unknown>>("llama");
  private readonly mistralMark = viewChild<TemplateRef<unknown>>("mistral");
  private readonly glmMark = viewChild<TemplateRef<unknown>>("glm");
  private readonly autoMark = viewChild<TemplateRef<unknown>>("auto");

  protected readonly models = computed<PickerModel[]>(() => [
    {
      id: "opus",
      name: "Claude Opus 5.5",
      description: "Hardest problems",
      icon: this.claudeMark(),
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
      icon: this.claudeMark(),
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
      icon: this.claudeMark(),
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
      icon: this.openaiMark(),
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
      icon: this.geminiMark(),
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
      icon: this.grokMark(),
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
      icon: this.deepseekMark(),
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
      icon: this.qwenMark(),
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
      icon: this.kimiMark(),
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
      icon: this.llamaMark(),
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
      icon: this.mistralMark(),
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
      icon: this.glmMark(),
      speed: 4,
      quality: 4,
      cost: 2,
      latencyMs: 950,
      pricePerM: 5,
    },
    {
      id: "auto",
      name: "Auto",
      description: "Picks per message",
      icon: this.autoMark(),
    },
  ]);

  private stopped = false;
  private busy = false;

  constructor() {
    effect((onCleanup) => {
      this.round();
      if (this.bare || this.stopped) return;
      const query = (selector: string): HTMLElement | null =>
        this.root()?.nativeElement.querySelector<HTMLElement>(selector) ?? null;
      const hover = (element: HTMLElement | null, kind: "pointerover" | "pointerout"): void => {
        if (!element) return;
        this.busy = true;
        element.dispatchEvent(
          new PointerEvent(kind, {
            bubbles: true,
            pointerType: "mouse",
            relatedTarget: kind === "pointerout" ? query(".ui-mdpc__settings") : null,
          }),
        );
        this.busy = false;
      };
      const option = (at: number): HTMLElement | null => query(`.ui-mdpc__option:nth-child(${at})`);
      const story: Array<[number, () => void]> = [
        [700, () => this.open.set(true)],
        [800, () => hover(option(1), "pointerover")],
        [2800, () => hover(option(3), "pointerover")],
        [1200, () => hover(option(1), "pointerover")],
        [
          1300,
          () => {
            hover(query(".ui-mdpc__option[data-active]"), "pointerout");
            query(".ui-mdpc__toggle")?.click();
          },
        ],
        [1400, () => query('[data-effort="high"]')?.click()],
        [1400, () => hover(option(1), "pointerover")],
        [1100, () => option(1)?.click()],
        [3200, () => this.round.update((value) => value + 1)],
      ];
      let step = 0;
      let timer = 0;
      const next = (): void => {
        if (this.stopped || step >= story.length) return;
        timer = window.setTimeout(() => {
          if (this.stopped) return;
          story[step]![1]();
          step += 1;
          next();
        }, story[step]![0]);
      };
      next();
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected stop(): void {
    if (!this.busy) this.stopped = true;
  }

  protected onRootClick(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest(".ui-mdpc__pop")) {
      event.stopPropagation();
    }
  }
}
