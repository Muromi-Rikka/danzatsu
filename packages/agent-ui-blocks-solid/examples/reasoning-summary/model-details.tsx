import { createMemo } from "solid-js";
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
  {
    id: "s1",
    kind: "analyze",
    label: "Compared the limits across three plans",
    model: "gpt",
    ms: 2200,
  },
  { id: "s2", kind: "code", label: "Wrote a retry with backoff", model: "gpt", ms: 1600 },
  { id: "s3", kind: "test", label: "Ran it against the sandbox", model: "gpt", ms: 2600 },
  { id: "s4", kind: "check", label: "Checked it stays under the limit", model: "gpt", ms: 1100 },
];

export default function Example() {
  const models = createMemo<ReasonModel[]>(() => [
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
  ]);

  return <ReasoningSummary steps={STEPS} models={models()} />;
}
