import { defineComponent, h, shallowRef } from "vue";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-vue/decision-card";

const DECISIONS: Decision[] = [
  {
    id: "queue",
    kind: "decision",
    task: "Ingest pipeline",
    question: "Which queue should the ingest service use?",
    options: [
      {
        id: "kafka",
        title: "Kafka",
        summary: "A durable log – replay after a bad deploy",
        recommended: true,
      },
      { id: "sqs", title: "SQS", summary: "Managed, nothing to run – but no replay" },
      { id: "pg", title: "Postgres queue", summary: "Won't keep up with the bursts" },
    ],
  },
  {
    id: "weekly",
    kind: "approval",
    task: "Weekly update",
    question: "Send the weekly update to Northwind?",
    facts: [{ label: "To", value: "Dana Reyes, Northwind" }],
  },
];

function answerLine(answer: DecisionAnswer): string {
  if (answer === "approve") return "Approved – on it.";
  if (answer === "decline") return "Declined – on it.";
  if ("text" in answer) return `“${answer.text}” – on it.`;
  return `${answer.option.title} – on it.`;
}

export default defineComponent({
  name: "Example",
  setup() {
    const reveal = shallowRef(0);
    const open = shallowRef(DECISIONS);
    const line = shallowRef("Two questions wait further up the thread.");

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h("div", { style: { display: "flex", gap: "8px", alignItems: "center" } }, [
          h(
            "button",
            { type: "button", onClick: () => (reveal.value = reveal.value + 1) },
            "Show it",
          ),
          h("span", null, line.value),
        ]),
        h(DecisionCard, {
          decisions: open.value,
          reveal: reveal.value,
          defaultFolded: true,
          onDecide: (id: string, answer: DecisionAnswer) => {
            line.value = answerLine(answer);
            open.value = open.value.filter((decision) => decision.id !== id);
          },
          onLater: () => {
            line.value = "Left for later – still waiting in the thread.";
          },
        }),
      ]);
  },
});
