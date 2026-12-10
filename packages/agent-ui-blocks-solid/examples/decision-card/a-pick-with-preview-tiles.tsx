import { createMemo, createSignal } from "solid-js";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-solid/decision-card";

function ChecklistTile() {
  return (
    <svg
      width="96"
      height="64"
      viewBox="0 0 96 64"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <rect x="5" y="5" width="86" height="54" rx="7" />
      <path d="M14 21h14M14 31h36M14 41h26" />
      <rect x="60" y="17" width="20" height="11" rx="2.5" />
    </svg>
  );
}

function picked(answer: DecisionAnswer): string {
  if (typeof answer === "object") {
    if ("option" in answer) return `${answer.option.title} – building it now.`;
    return `“${answer.text}” – building it now.`;
  }
  return answer === "approve" ? "Approved." : "Declined.";
}

export default function Example() {
  const [line, setLine] = createSignal("Three ways to fill the first screen.");
  const pick = createMemo<Decision>(() => ({
    id: "empty",
    kind: "pick",
    task: "Client dashboard",
    question: "Which empty state for the dashboard?",
    options: [
      { id: "list", title: "Setup checklist", recommended: true, preview: <ChecklistTile /> },
      { id: "chart", title: "Sample data", blocks: ["title", "bar", "bar", "chart"] },
      { id: "figure", title: "Illustration", blocks: ["figure", "line", "button"] },
    ],
  }));

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <span>{line()}</span>
      <DecisionCard decisions={[pick()]} onDecide={(_id, answer) => setLine(picked(answer))} />
    </div>
  );
}
