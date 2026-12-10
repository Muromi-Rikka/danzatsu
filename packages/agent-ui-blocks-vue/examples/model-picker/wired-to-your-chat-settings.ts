import { defineComponent, h, shallowRef } from "vue";
import { ModelPicker, type PickerModel } from "@danzatsu/agent-ui-blocks-vue/model-picker";

const MODELS: PickerModel[] = [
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
];

interface Settings {
  model: string;
  thinking: boolean;
  effort: "low" | "medium" | "high";
  web: boolean;
}

export default defineComponent({
  name: "Example",
  setup() {
    const settings = shallowRef<Settings>({
      model: "sonnet",
      thinking: false,
      effort: "medium",
      web: true,
    });

    return () => {
      const active = MODELS.find((model) => model.id === settings.value.model);

      return h(
        "div",
        { style: { display: "grid", gap: "10px", width: "100%", maxWidth: "420px" } },
        [
          h("div", { style: { display: "grid", gap: "8px" } }, [
            h("p", { style: { display: "block" } }, "Ask anything…"),
            h(ModelPicker, {
              models: MODELS,
              value: settings.value.model,
              onChange: (model: string) => {
                settings.value = { ...settings.value, model };
              },
              thinking: settings.value.thinking,
              onThinkingChange: (thinking: boolean) => {
                settings.value = { ...settings.value, thinking };
              },
              effort: settings.value.effort,
              onEffortChange: (effort: "low" | "medium" | "high") => {
                settings.value = { ...settings.value, effort };
              },
              webSearch: settings.value.web,
              onWebSearchChange: (web: boolean) => {
                settings.value = { ...settings.value, web };
              },
            }),
          ]),
          h(
            "p",
            {},
            `${active?.name ?? settings.value.model} · thinking ${
              settings.value.thinking ? "on" : "off"
            } · effort ${settings.value.effort} · web ${settings.value.web ? "on" : "off"}`,
          ),
        ],
      );
    };
  },
});
