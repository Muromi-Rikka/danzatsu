import { createSignal } from "solid-js";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-solid/decision-card";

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

export default function Example() {
  const [line, setLine] = createSignal("One decision waits on you.");

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <span>{line()}</span>
      <DecisionCard decisions={[APPROVAL]} onDecide={(_id, answer) => setLine(lineFor(answer))} />
    </div>
  );
}
