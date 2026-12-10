/* oxlint-disable oxc/no-map-spread */

import { createSignal } from "solid-js";
import {
  GuardrailFunnel,
  type GuardrailStage,
} from "@danzatsu/agent-ui-blocks-solid/guardrail-funnel";

function delay(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, ms);
  return promise;
}

const STAGES: GuardrailStage[] = [
  {
    id: "tool",
    label: "Tool call allowed",
    hint: "Allowlist, limits, scopes",
    passed: 16024,
    blocked: 39,
    verb: "denied",
    examples: [
      {
        id: "t1",
        text: 'refunds.create(amount: 1240_00, reason: "goodwill")',
        match: "amount: 1240_00",
        rule: "Over the €500 limit",
        at: "40s ago",
        code: true,
        action: "Allow once",
      },
      {
        id: "t3",
        text: 'send(to: "all@northwind.io", bcc: "x@protonmail.com")',
        match: 'bcc: "x@protonmail.com"',
        replace: "bcc: ••••",
        rule: "External recipient",
        at: "9m ago",
        code: true,
        action: "Allow once",
      },
    ],
  },
  {
    id: "output",
    label: "Output check",
    hint: "Leaks, policy, links",
    passed: 15377,
    blocked: 22,
    verb: "rejected",
    examples: [
      {
        id: "o2",
        text: "Your refund of €1,240 is approved and on its way.",
        match: "is approved",
        rule: "Promise outside policy",
        at: "5m ago",
        action: "Override",
      },
    ],
  },
];

export default function Example() {
  const [resolved, setResolved] = createSignal<Record<string, string>>({});
  const stages = () =>
    STAGES.map((stage) => ({
      ...stage,
      examples: stage.examples?.map((example) =>
        resolved()[example.id] ? { ...example, resolved: resolved()[example.id] } : example,
      ),
    }));
  return (
    <div style={{ width: "700px", "max-width": "100%" }}>
      <GuardrailFunnel
        stages={stages()}
        agent="Support agent"
        defaultStage="tool"
        onAction={(stageId, exampleId) => {
          void delay(600).then(() =>
            setResolved((current) => ({
              ...current,
              [exampleId]: stageId === "output" ? "Sent by you" : "Allowed by you",
            })),
          );
        }}
      />
    </div>
  );
}
