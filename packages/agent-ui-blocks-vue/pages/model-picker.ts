import { defineComponent, h, onUnmounted, shallowRef, watch } from "vue";
import "../../../packages/site/src/pages/model-picker.css";
import { ModelPicker, type PickerModel } from "@danzatsu/agent-ui-blocks-vue/model-picker";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const MODELS: PickerModel[] = [
  {
    id: "opus",
    name: "Claude Opus 5.5",
    description: "Hardest problems",
    icon: h(ModelMark, { vendor: "claude" }),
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
    icon: h(ModelMark, { vendor: "claude" }),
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
    icon: h(ModelMark, { vendor: "claude" }),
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
    icon: h(ModelMark, { vendor: "openai" }),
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
    icon: h(ModelMark, { vendor: "gemini" }),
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
    icon: h(ModelMark, { vendor: "grok" }),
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
    icon: h(ModelMark, { vendor: "deepseek" }),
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
    icon: h(ModelMark, { vendor: "qwen" }),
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
    icon: h(ModelMark, { vendor: "kimi" }),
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
    icon: h(ModelMark, { vendor: "llama" }),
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
    icon: h(ModelMark, { vendor: "mistral" }),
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
    icon: h(ModelMark, { vendor: "glm" }),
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
    icon: h("svg", { viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" }, [
      h("path", {
        d: "M6 1.5 7.1 4.9 10.5 6 7.1 7.1 6 10.5 4.9 7.1 1.5 6 4.9 4.9Z",
        fill: "currentColor",
      }),
    ]),
  },
];

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare = shallowRef(
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1",
    );
    const round = shallowRef(0);
    const open = shallowRef(false);
    const root = shallowRef<HTMLDivElement | null>(null);
    let stopped = false;
    let busy = false;

    const cleanup = watch(
      round,
      (_value, _previous, onCleanup) => {
        if (bare.value || stopped) return;
        const query = (selector: string): HTMLElement | null =>
          (root.value?.querySelector(selector) as HTMLElement | null) ?? null;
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
        const option = (at: number): HTMLElement | null =>
          query(`.ui-mdpc__option:nth-child(${at})`);
        const story: Array<[number, () => void]> = [
          [700, () => (open.value = true)],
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
          [3200, () => (round.value = round.value + 1)],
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
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );
    onUnmounted(cleanup);

    const stop = (): void => {
      if (!busy) stopped = true;
    };

    return () => {
      if (bare.value) {
        return h(ModelPicker, { models: MODELS, defaultValue: "sonnet" });
      }
      return h(
        "div",
        {
          ref: root,
          class: "mdp-demo",
          onPointerenter: stop,
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
          onFocusCapture: stop,
          onClick: (event: MouseEvent) => {
            if (event.target instanceof Element && event.target.closest(".ui-mdpc__pop")) {
              event.stopPropagation();
            }
          },
        },
        [
          h("div", { class: "mdp-demo__composer" }, [
            h("div", { class: "mdp-demo__text" }, "Ask anything…"),
            h("div", { class: "mdp-demo__bar" }, [
              h(ModelPicker, {
                key: round.value,
                models: MODELS,
                defaultValue: "sonnet",
                open: open.value,
                onOpenChange: (next: boolean) => {
                  open.value = next;
                },
              }),
              h("span", { class: "mdp-demo__send", "aria-hidden": "true" }, [
                h("svg", { width: "16", height: "16", viewBox: "0 0 14 14", fill: "none" }, [
                  h("path", {
                    d: "M7 11.5v-9M3.2 6.3 7 2.5l3.8 3.8",
                    stroke: "currentColor",
                    "stroke-width": "1.3",
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                  }),
                ]),
              ]),
            ]),
          ]),
        ],
      );
    };
  },
});
