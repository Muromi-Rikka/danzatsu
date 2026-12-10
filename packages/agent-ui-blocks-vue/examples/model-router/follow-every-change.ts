import { defineComponent, h, shallowRef } from "vue";
import {
  ModelRouter,
  type RouterModel,
  type RouterPolicy,
  type RouterStrategy,
} from "@danzatsu/agent-ui-blocks-vue/model-router";

const Glyph = (tone: number) =>
  h("svg", { width: "14", height: "14", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    h("circle", {
      cx: "12",
      cy: "12",
      r: String(5 + tone),
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
    }),
  ]);

const MODELS: RouterModel[] = [
  {
    id: "opus",
    name: "Claude Opus 5.5",
    provider: "Anthropic",
    logo: Glyph(3),
    p95: 2.16,
    cost: 0.0126,
  },
  {
    id: "gpt",
    name: "GPT-5.5",
    provider: "OpenAI",
    logo: Glyph(2),
    p95: 1.34,
    cost: 0.0048,
  },
  {
    id: "flash",
    name: "Gemini 3.8 Flash",
    provider: "Google",
    logo: Glyph(1),
    p95: 0.64,
    cost: 0.0007,
  },
  {
    id: "grok",
    name: "Grok 5 Fast",
    provider: "xAI",
    logo: Glyph(0),
    p95: 1.09,
    cost: 0.0019,
  },
  {
    id: "deepseek",
    name: "DeepSeek V4",
    provider: "DeepSeek",
    logo: Glyph(5),
    p95: 1.9,
    cost: 0.0054,
  },
  {
    id: "qwen",
    name: "Qwen 4 Max",
    provider: "Alibaba Cloud",
    logo: Glyph(4),
    p95: 2.1,
    cost: 0.0061,
  },
  {
    id: "kimi",
    name: "Kimi K3",
    provider: "Moonshot",
    logo: Glyph(3),
    p95: 1.7,
    cost: 0.0052,
  },
  {
    id: "llama",
    name: "Llama 5 405B",
    provider: "Self-hosted",
    logo: Glyph(2),
    p95: 1.2,
    cost: 0.0011,
  },
  {
    id: "mistral",
    name: "Mistral Large 3",
    provider: "Mistral",
    logo: Glyph(1),
    p95: 1.5,
    cost: 0.0038,
  },
  {
    id: "glm",
    name: "GLM-5",
    provider: "Zhipu",
    logo: Glyph(0),
    p95: 1.4,
    cost: 0.0029,
  },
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

export default defineComponent({
  name: "Example",
  setup() {
    const draft = shallowRef<RouterPolicy>(LIVE);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "660px", maxWidth: "100%" } }, [
        h(ModelRouter, {
          models: MODELS,
          strategies: STRATEGIES,
          live: LIVE,
          version: 14,
          environment: "chat-prod",
          onChange: (next: RouterPolicy) => {
            draft.value = next;
          },
        }),
        h(
          "p",
          { style: { margin: "0", padding: "0 4px" } },
          `Draft: ${draft.value.strategy} · fallback ${
            draft.value.fallback.enabled ? "on" : "off"
          } ${draft.value.fallback.from}→${draft.value.fallback.to}`,
        ),
      ]);
  },
});
