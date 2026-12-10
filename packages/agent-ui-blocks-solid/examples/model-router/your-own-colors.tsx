/* oxlint-disable oxc/no-map-spread */

import {
  ModelRouter,
  type RouterModel,
  type RouterPolicy,
  type RouterStrategy,
} from "@danzatsu/agent-ui-blocks-solid/model-router";

function Glyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <rect
        x="5"
        y="5"
        width="14"
        height="14"
        rx="3"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
      />
    </svg>
  );
}

const MODELS: RouterModel[] = [
  { id: "opus", name: "Claude Opus 5.5", provider: "Anthropic", p95: 2.16, cost: 0.0126 },
  { id: "gpt", name: "GPT-5.5", provider: "OpenAI", p95: 1.34, cost: 0.0048 },
  {
    id: "local",
    name: "Qwen 3 32B",
    provider: "Self-hosted",
    color: "#7c5cff",
    p95: 1.09,
    cost: 0.0019,
  },
];

const STRATEGIES: RouterStrategy[] = [
  { id: "cost", label: "Cost", shares: { opus: 4, gpt: 18, local: 78 } },
  { id: "balanced", label: "Balanced", shares: { opus: 15, gpt: 35, local: 50 } },
  { id: "quality", label: "Quality", shares: { opus: 52, gpt: 32, local: 16 } },
];

const LIVE: RouterPolicy = {
  strategy: "balanced",
  fallback: { enabled: true, from: "opus", to: "local" },
};

export default function Example() {
  const models = MODELS.map((model) => (model.color ? model : { ...model, logo: <Glyph /> }));
  return (
    <div style={{ width: "660px", "max-width": "100%" }}>
      <ModelRouter
        models={models}
        strategies={STRATEGIES}
        live={LIVE}
        version={3}
        environment="edge-prod"
      />
    </div>
  );
}
