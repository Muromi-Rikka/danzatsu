import { defineComponent, h, shallowRef } from "vue";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-vue/decision-card";

function ChecklistTile() {
  return h(
    "svg",
    {
      width: "96",
      height: "64",
      viewBox: "0 0 96 64",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "aria-hidden": "true",
    },
    [
      h("rect", { x: "5", y: "5", width: "86", height: "54", rx: "7" }),
      h("path", { d: "M14 21h14M14 31h36M14 41h26" }),
      h("rect", { x: "60", y: "17", width: "20", height: "11", rx: "2.5" }),
    ],
  );
}

const PICK: Decision = {
  id: "empty",
  kind: "pick",
  task: "Client dashboard",
  question: "Which empty state for the dashboard?",
  options: [
    { id: "list", title: "Setup checklist", recommended: true, preview: ChecklistTile() },
    { id: "chart", title: "Sample data", blocks: ["title", "bar", "bar", "chart"] },
    { id: "figure", title: "Illustration", blocks: ["figure", "line", "button"] },
  ],
};

function picked(answer: DecisionAnswer): string {
  if (typeof answer === "object") {
    if ("option" in answer) return `${answer.option.title} – building it now.`;
    return `“${answer.text}” – building it now.`;
  }
  return answer === "approve" ? "Approved." : "Declined.";
}

export default defineComponent({
  name: "Example",
  setup() {
    const line = shallowRef("Three ways to fill the first screen.");

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h("span", null, line.value),
        h(DecisionCard, {
          decisions: [PICK],
          onDecide: (_id: string, answer: DecisionAnswer) => {
            line.value = picked(answer);
          },
        }),
      ]);
  },
});
