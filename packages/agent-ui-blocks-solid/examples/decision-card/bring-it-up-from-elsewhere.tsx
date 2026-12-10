import { createSignal } from "solid-js";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-solid/decision-card";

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

export default function Example() {
  const [reveal, setReveal] = createSignal(0);
  const [open, setOpen] = createSignal(DECISIONS);
  const [line, setLine] = createSignal("Two questions wait further up the thread.");

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
        <button type="button" onClick={() => setReveal((count) => count + 1)}>
          Show it
        </button>
        <span>{line()}</span>
      </div>
      <DecisionCard
        decisions={open()}
        reveal={reveal()}
        defaultFolded
        onDecide={(id, answer) => {
          setLine(answerLine(answer));
          setOpen((list) => list.filter((decision) => decision.id !== id));
        }}
        onLater={() => setLine("Left for later – still waiting in the thread.")}
      />
    </div>
  );
}
