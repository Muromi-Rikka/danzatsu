import { defineComponent, h, shallowRef } from "vue";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-vue/decision-card";

const APPROVAL: Decision = {
  id: "weekly",
  kind: "approval",
  task: "Weekly update",
  question: "Send the weekly update to Northwind?",
  facts: [
    { label: "To", value: "Dana Reyes, Northwind" },
    { label: "Subject", value: "Week 45: ingest is live" },
    {
      label: "Body",
      value: "Ingest runs on staging and took Tuesday's spike without losing an event…",
    },
  ],
};

function lineFor(answer: DecisionAnswer): string {
  if (answer === "approve") return "Approved – sending now.";
  if (answer === "decline") return "Declined – nothing was sent.";
  return "Your own answer was sent.";
}

export default defineComponent({
  name: "Example",
  setup() {
    const line = shallowRef("One decision waits on you.");

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h("span", null, line.value),
        h(DecisionCard, {
          decisions: [APPROVAL],
          onDecide: (_id: string, answer: DecisionAnswer) => {
            line.value = lineFor(answer);
          },
        }),
      ]);
  },
});
