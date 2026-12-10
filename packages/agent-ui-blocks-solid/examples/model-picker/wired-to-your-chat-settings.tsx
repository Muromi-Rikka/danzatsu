import { createSignal } from "solid-js";
import {
  ModelPicker,
  type PickerEffort,
  type PickerModel,
} from "@danzatsu/agent-ui-blocks-solid/model-picker";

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
  effort: PickerEffort;
  web: boolean;
}

export default function Example() {
  const [settings, setSettings] = createSignal<Settings>({
    model: "sonnet",
    thinking: false,
    effort: "medium",
    web: true,
  });
  const active = (): PickerModel | undefined =>
    MODELS.find((model) => model.id === settings().model);

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "420px" }}>
      <div style={{ display: "grid", gap: "8px" }}>
        <p style={{ display: "block" }}>Ask anything…</p>
        <ModelPicker
          models={MODELS}
          value={settings().model}
          onChange={(model) => setSettings((s) => ({ ...s, model }))}
          thinking={settings().thinking}
          onThinkingChange={(thinking) => setSettings((s) => ({ ...s, thinking }))}
          effort={settings().effort}
          onEffortChange={(effort) => setSettings((s) => ({ ...s, effort }))}
          webSearch={settings().web}
          onWebSearchChange={(web) => setSettings((s) => ({ ...s, web }))}
        />
      </div>
      <p>
        {active()?.name ?? settings().model} · thinking {settings().thinking ? "on" : "off"} ·
        effort {settings().effort} · web {settings().web ? "on" : "off"}
      </p>
    </div>
  );
}
