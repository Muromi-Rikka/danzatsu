/* oxlint-disable oxc/no-map-spread */

import { createEffect, createMemo, createSignal } from "solid-js";
import {
  TokenFlow,
  type TokenLink,
  type TokenModel,
  type TokenOutcome,
  type TokenSource,
} from "@danzatsu/agent-ui-blocks-solid/token-flow";

function Mark(props: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill={props.color} />
    </svg>
  );
}

const AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23c98f6b'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E";

const TOOL_APPS = [
  { name: "GitHub", color: "#24292f" },
  { name: "Linear", color: "#5E6AD2" },
  { name: "Notion", color: "#111" },
];

const SOURCES: TokenSource[] = [
  { id: "system", label: "System prompt", kind: "system" },
  { id: "user", label: "You", kind: "user", avatar: AVATAR },
  { id: "agent", label: "Agent turns", kind: "agent" },
  { id: "tools", label: "Tool results", kind: "tool", total: 9 },
  { id: "files", label: "Files", kind: "file", file: "pdf" },
  { id: "memory", label: "Memory", kind: "memory" },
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

interface DemoLink extends TokenLink {
  from0: number;
  to0: number;
}

const LINKS: DemoLink[] = [
  { from: "system", to: "sonnet", tokens: 9000, from0: 0, to0: 0.08 },
  { from: "system", to: "gpt", tokens: 3000, from0: 0.1, to0: 0.16 },
  { from: "system", to: "flash", tokens: 2000, from0: 0.18, to0: 0.22 },
  { from: "user", to: "sonnet", tokens: 4200, from0: 0, to0: 0.06 },
  { from: "user", to: "gpt", tokens: 1200, from0: 0.1, to0: 0.14 },
  { from: "user", to: "flash", tokens: 600, from0: 0.18, to0: 0.2 },
  { from: "tools", to: "sonnet", tokens: 104_000, from0: 0.08, to0: 0.9 },
  { from: "tools", to: "gpt", tokens: 46_000, from0: 0.16, to0: 0.75 },
  { from: "tools", to: "flash", tokens: 32_000, from0: 0.22, to0: 0.7 },
  { from: "files", to: "sonnet", tokens: 62_000, from0: 0.05, to0: 0.6 },
  { from: "files", to: "flash", tokens: 34_000, from0: 0.2, to0: 0.55 },
  { from: "agent", to: "sonnet", tokens: 11_000, from0: 0.1, to0: 0.95 },
  { from: "agent", to: "flash", tokens: 4000, from0: 0.3, to0: 0.7 },
  { from: "memory", to: "sonnet", tokens: 14_000, from0: 0.02, to0: 0.3 },
  { from: "memory", to: "gpt", tokens: 8000, from0: 0.12, to0: 0.35 },
  { from: "sonnet", to: "done", tokens: 159_000, from0: 0.3, to0: 1 },
  { from: "sonnet", to: "retry", tokens: 33_200, from0: 0.15, to0: 0.55 },
  { from: "sonnet", to: "waste", tokens: 12_000, from0: 0.6, to0: 0.8 },
  { from: "gpt", to: "done", tokens: 31_200, from0: 0.4, to0: 0.95 },
  { from: "gpt", to: "retry", tokens: 18_000, from0: 0.2, to0: 0.6 },
  { from: "gpt", to: "waste", tokens: 9000, from0: 0.65, to0: 0.85 },
  { from: "flash", to: "done", tokens: 56_600, from0: 0.35, to0: 0.9 },
  { from: "flash", to: "retry", tokens: 6000, from0: 0.3, to0: 0.5 },
  { from: "flash", to: "waste", tokens: 10_000, from0: 0.7, to0: 0.88 },
];

const STEPS = 22;

const interpolated = (progress: number): TokenLink[] =>
  LINKS.map((link) => {
    const ratio = Math.min(1, Math.max(0, (progress - link.from0) / (link.to0 - link.from0)));
    return {
      from: link.from,
      to: link.to,
      tokens: Math.round(link.tokens * (1 - (1 - ratio) ** 2)),
    };
  });

export default function Example() {
  const [step, setStep] = createSignal(0);

  createEffect(
    () => step(),
    (value) => {
      const delay = value === 0 ? 700 : value >= STEPS ? 4200 : 700;
      const timer = window.setTimeout(
        () => setStep((current) => (current >= STEPS ? 0 : current + 1)),
        delay,
      );
      return () => window.clearTimeout(timer);
    },
  );

  const sources = createMemo((): TokenSource[] =>
    SOURCES.map((source) =>
      source.id === "tools"
        ? {
            ...source,
            apps: TOOL_APPS.map((app) => ({
              name: app.name,
              icon: <Mark color={app.color} />,
            })),
          }
        : source,
    ),
  );
  const models = createMemo((): TokenModel[] =>
    MODELS.map((model) => ({
      ...model,
      logo: <Mark color={MODEL_COLORS[model.id] ?? "#D97757"} />,
    })),
  );

  return (
    <TokenFlow
      title="Answer a refund question"
      streaming={step() < STEPS}
      height={449}
      sources={sources()}
      models={models()}
      outcomes={OUTCOMES}
      links={interpolated(step() / STEPS)}
      previous={{ tokens: 381_000, cost: 1.82 }}
    />
  );
}
