import { defineComponent, h, shallowRef } from "vue";
import {
  GuardrailFunnel,
  type GuardrailStage,
} from "@danzatsu/agent-ui-blocks-vue/guardrail-funnel";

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

export default defineComponent({
  name: "Example",
  setup() {
    const resolved = shallowRef<Record<string, string>>({});

    return () => {
      const stages = STAGES.map((stage) =>
        Object.assign({}, stage, {
          examples: stage.examples?.map((example) =>
            resolved.value[example.id]
              ? Object.assign({}, example, { resolved: resolved.value[example.id] })
              : example,
          ),
        }),
      );
      return h("div", { style: { width: "700px", maxWidth: "100%" } }, [
        h(GuardrailFunnel, {
          stages,
          agent: "Support agent",
          defaultStage: "tool",
          onAction: (stageId: string, exampleId: string) => {
            void delay(600).then(() => {
              resolved.value = {
                ...resolved.value,
                [exampleId]: stageId === "output" ? "Sent by you" : "Allowed by you",
              };
              return undefined;
            });
          },
        }),
      ]);
    };
  },
});
