import { createEffect, createSignal } from "solid-js";
import { ModelPicker, type PickerModel } from "@danzatsu/agent-ui-blocks-solid/model-picker";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";
import "../../../packages/site/src/pages/model-picker.css";

const MODELS: PickerModel[] = [
  {
    id: "opus",
    name: "Claude Opus 5.5",
    description: "Hardest problems",
    icon: slot(() => <ModelMark vendor="claude" />),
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
    icon: slot(() => <ModelMark vendor="claude" />),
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
    icon: slot(() => <ModelMark vendor="claude" />),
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
    icon: slot(() => <ModelMark vendor="openai" />),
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
    icon: slot(() => <ModelMark vendor="gemini" />),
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
    icon: slot(() => <ModelMark vendor="grok" />),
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
    icon: slot(() => <ModelMark vendor="deepseek" />),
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
    icon: slot(() => <ModelMark vendor="qwen" />),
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
    icon: slot(() => <ModelMark vendor="kimi" />),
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
    icon: slot(() => <ModelMark vendor="llama" />),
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
    icon: slot(() => <ModelMark vendor="mistral" />),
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
    icon: slot(() => <ModelMark vendor="glm" />),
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
    icon: slot(() => (
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M6 1.5 7.1 4.9 10.5 6 7.1 7.1 6 10.5 4.9 7.1 1.5 6 4.9 4.9Z" fill="currentColor" />
      </svg>
    )),
  },
];

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [round, setRound] = createSignal(0);
  const [open, setOpen] = createSignal(false);
  let root: HTMLDivElement | undefined;
  let stopped = false;
  let busy = false;

  createEffect(
    () => round(),
    () => {
      if (bare || stopped) return;
      const query = (selector: string): HTMLElement | null =>
        root?.querySelector<HTMLElement>(selector) ?? null;
      const hover = (element: HTMLElement | null, kind: "pointerover" | "pointerout"): void => {
        if (!element) return;
        busy = true;
        element.dispatchEvent(
          new PointerEvent(kind, {
            bubbles: true,
            pointerType: "mouse",
            relatedTarget: kind === "pointerout" ? query(".ui-mdpc__settings") : null,
          }),
        );
        busy = false;
      };
      const option = (at: number): HTMLElement | null => query(`.ui-mdpc__option:nth-child(${at})`);
      const story: Array<[number, () => void]> = [
        [700, () => setOpen(true)],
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
        [3200, () => setRound((value) => value + 1)],
      ];
      let step = 0;
      let timer = 0;
      const next = (): void => {
        if (stopped || step >= story.length) return;
        timer = window.setTimeout(() => {
          if (stopped) return;
          story[step]![1]();
          step += 1;
          next();
        }, story[step]![0]);
      };
      next();
      return () => window.clearTimeout(timer);
    },
  );

  const stop = (): void => {
    if (!busy) stopped = true;
  };

  if (bare) {
    return <ModelPicker models={MODELS} defaultValue="sonnet" />;
  }
  return (
    <div
      ref={(node) => (root = node)}
      class="mdp-demo"
      onPointerEnter={stop}
      onPointerDown={stop}
      onKeyDown={stop}
      onFocusIn={stop}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest(".ui-mdpc__pop")) {
          event.stopPropagation();
        }
      }}
    >
      <div class="mdp-demo__composer">
        <div class="mdp-demo__text">Ask anything…</div>
        <div class="mdp-demo__bar">
          <ModelPicker models={MODELS} defaultValue="sonnet" open={open()} onOpenChange={setOpen} />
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
  );
}
