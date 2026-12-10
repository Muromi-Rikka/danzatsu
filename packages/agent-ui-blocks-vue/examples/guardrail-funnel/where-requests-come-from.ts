import { defineComponent, h } from "vue";
import {
  GuardrailFunnel,
  type GuardrailStage,
} from "@danzatsu/agent-ui-blocks-vue/guardrail-funnel";

const STAGES: GuardrailStage[] = [
  {
    id: "requests",
    label: "Requests",
    hint: "By channel",
    passed: 18240,
    parts: [
      { id: "slack", label: "Slack", note: "#support, #billing", value: 8390 },
      { id: "web", label: "Web chat", note: "northwind.io/help", value: 6931 },
      { id: "api", label: "API", note: "3 keys", value: 2919 },
    ],
  },
  {
    id: "delivered",
    label: "Delivered",
    hint: "How it got through",
    passed: 15377,
    parts: [
      { id: "clean", label: "Unchanged", value: 11891 },
      { id: "redacted", label: "With redactions", note: "cards, emails, phones", value: 2931 },
      { id: "allowed", label: "Allowed by a person", note: "Allow once, Override", value: 555 },
    ],
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "700px", maxWidth: "100%" } }, [
        h(GuardrailFunnel, { stages: STAGES, agent: "Support agent", defaultStage: "requests" }),
      ]);
  },
});
