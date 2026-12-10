import { createMemo, createSignal, onSettled } from "solid-js";
import {
  ReasoningSummary,
  type ReasonModel,
  type ReasonStep,
} from "@danzatsu/agent-ui-blocks-solid/reasoning-summary";

function Mark(props: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill={props.color} />
    </svg>
  );
}

const STEPS: ReasonStep[] = [
  { id: "s1", kind: "search", label: "Searched the docs for rate limits", model: "opus", ms: 1800 },
  {
    id: "s2",
    kind: "search",
    label: "Searched GitHub issues for 429 errors",
    model: "qwen",
    ms: 1500,
  },
  {
    id: "s3",
    kind: "analyze",
    label: "Compared the limits across three plans",
    model: "kimi",
    ms: 2200,
  },
  { id: "s4", kind: "code", label: "Wrote a retry with backoff", model: "gpt", ms: 1600 },
  { id: "s5", kind: "test", label: "Ran it against the sandbox", model: "gpt", ms: 2600 },
  { id: "s6", kind: "test", label: "Checked it stays under the limit", model: "gpt", ms: 1100 },
];

export default function Example() {
  const [visible, setVisible] = createSignal(2);

  onSettled(() => {
    const timer = window.setInterval(
      () => setVisible((value) => (value >= STEPS.length ? 2 : value + 1)),
      2400,
    );
    return () => window.clearInterval(timer);
  });

  const models = createMemo<ReasonModel[]>(() => [
    {
      id: "opus",
      name: "Claude Opus 5.5",
      logo: <Mark color="#D97757" />,
      effort: "medium",
      role: "Researching",
      provider: "Anthropic",
      tokens: { input: 18_400, output: 2100 },
      cost: 0.06,
      note: "Picked for long docs and issue threads",
    },
    {
      id: "qwen",
      name: "Qwen 4 Max",
      logo: <Mark color="#623AE7" />,
      effort: "medium",
      role: "Researching",
      provider: "Alibaba Cloud",
      tokens: { input: 12_800, output: 1_600 },
      cost: 0.04,
      note: "Reads the issue threads in Chinese and English",
    },
    {
      id: "kimi",
      name: "Kimi K3",
      logo: <Mark color="#16161A" />,
      effort: "high",
      role: "Analyzing",
      provider: "Moonshot",
      tokens: { input: 9_600, output: 1_200 },
      cost: 0.03,
      note: "Picked for comparing numbers across sources",
    },
    {
      id: "gpt",
      name: "GPT-5.5",
      logo: <Mark color="#10A37F" />,
      effort: "max",
      role: "Solving",
      provider: "OpenAI",
      tokens: { input: 24_100, output: 3900 },
      cost: 0.09,
      note: "Picked for writing and running code",
    },
  ]);

  const shown = createMemo<ReasonStep[]>(() => {
    const count = visible();
    return STEPS.slice(0, count).map((step, index) => {
      const next: ReasonStep = { id: step.id, kind: step.kind, label: step.label };
      if (step.model !== undefined) next.model = step.model;
      if (index === count - 1) next.running = true;
      else if (step.ms !== undefined) next.ms = step.ms;
      return next;
    });
  });

  return <ReasoningSummary running estimate={11_000} steps={shown()} models={models()} />;
}
