/* oxlint-disable oxc/no-map-spread */

import { createMemo, createSignal } from "solid-js";
import {
  TokenFlow,
  type TokenModel,
  type TokenOutcome,
  type TokenSource,
  type TokenUnit,
} from "@danzatsu/agent-ui-blocks-solid/token-flow";

function Mark(props: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill={props.color} />
    </svg>
  );
}

const SOURCES: TokenSource[] = [
  { id: "system", label: "System prompt", kind: "system" },
  { id: "tools", label: "Tool results", kind: "tool" },
  { id: "files", label: "Files", kind: "file", file: "pdf" },
];

const MODELS: TokenModel[] = [
  { id: "sonnet", label: "Mistral Large 3", price: 6 },
  { id: "gpt", label: "Kimi K3", price: 5 },
  { id: "flash", label: "Gemini 3.8 Flash", price: 0.6 },
];

const MODEL_COLORS: Record<string, string> = {
  sonnet: "#D97757",
  gpt: "#10A37F",
  flash: "#4285F4",
};

const OUTCOMES: TokenOutcome[] = [
  { id: "done", label: "Answer delivered", tone: "delivered" },
  { id: "retry", label: "Retried", tone: "retried" },
  { id: "waste", label: "Cancelled", tone: "wasted" },
];

const LINKS = [
  { from: "system", to: "sonnet", tokens: 9000 },
  { from: "system", to: "gpt", tokens: 3000 },
  { from: "tools", to: "sonnet", tokens: 104_000 },
  { from: "tools", to: "gpt", tokens: 31_200, cost: 0.19 },
  { from: "files", to: "flash", tokens: 34_000 },
  { from: "sonnet", to: "done", tokens: 159_000 },
  { from: "gpt", to: "done", tokens: 31_200, cost: 0.19 },
  { from: "gpt", to: "waste", tokens: 9000 },
  { from: "flash", to: "done", tokens: 56_600 },
];

export default function Example() {
  const [unit, setUnit] = createSignal<TokenUnit>("tokens");
  const models = createMemo((): TokenModel[] =>
    MODELS.map((model) => ({
      ...model,
      logo: <Mark color={MODEL_COLORS[model.id] ?? "#D97757"} />,
    })),
  );

  return (
    <TokenFlow
      title="Your own costs"
      height={449}
      unit={unit()}
      onUnitChange={(next) => setUnit(() => next)}
      sources={SOURCES}
      models={models()}
      outcomes={OUTCOMES}
      links={LINKS}
      previous={{ tokens: 212_000, cost: 1.04 }}
    />
  );
}
