import {
  ModelRouter,
  type RouterModel,
  type RouterStrategy,
} from "@danzatsu/agent-ui-blocks-solid/model-router";
import { ModelMark } from "@danzatsu/agent-ui-blocks-solid/marks";
import { slot } from "./slot";

const models: RouterModel[] = [
  {
    id: "opus",
    name: "Claude Opus 5.5",
    provider: "Anthropic",
    logo: slot(() => <ModelMark vendor="claude" />),
    p95: 2.16,
    cost: 0.0126,
  },
  {
    id: "gpt",
    name: "GPT-5.5",
    provider: "OpenAI",
    logo: slot(() => <ModelMark vendor="openai" />),
    p95: 1.34,
    cost: 0.0048,
  },
  {
    id: "flash",
    name: "Gemini 3.8 Flash",
    provider: "Google",
    logo: slot(() => <ModelMark vendor="gemini" />),
    p95: 0.64,
    cost: 0.0007,
  },
  {
    id: "grok",
    name: "Grok 5 Fast",
    provider: "xAI",
    logo: slot(() => <ModelMark vendor="grok" />),
    p95: 1.09,
    cost: 0.0019,
  },
  {
    id: "deepseek",
    name: "DeepSeek V4",
    provider: "DeepSeek",
    logo: slot(() => <ModelMark vendor="deepseek" />),
    p95: 1.9,
    cost: 0.0054,
  },
  {
    id: "qwen",
    name: "Qwen 4 Max",
    provider: "Alibaba Cloud",
    logo: slot(() => <ModelMark vendor="qwen" />),
    p95: 2.1,
    cost: 0.0061,
  },
  {
    id: "kimi",
    name: "Kimi K3",
    provider: "Moonshot",
    logo: slot(() => <ModelMark vendor="kimi" />),
    p95: 1.7,
    cost: 0.0052,
  },
  {
    id: "llama",
    name: "Llama 5 405B",
    provider: "Self-hosted",
    logo: slot(() => <ModelMark vendor="llama" />),
    p95: 1.2,
    cost: 0.0011,
  },
  {
    id: "mistral",
    name: "Mistral Large 3",
    provider: "Mistral",
    logo: slot(() => <ModelMark vendor="mistral" />),
    p95: 1.5,
    cost: 0.0038,
  },
  {
    id: "glm",
    name: "GLM-5",
    provider: "Zhipu",
    logo: slot(() => <ModelMark vendor="glm" />),
    p95: 1.4,
    cost: 0.0029,
  },
];

const strategies: RouterStrategy[] = [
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

export default function Page() {
  return (
    <ModelRouter
      models={models}
      strategies={strategies}
      live={{ strategy: "balanced", fallback: { enabled: true, from: "opus", to: "gpt" } }}
      version={14}
      environment="chat-prod"
    />
  );
}
