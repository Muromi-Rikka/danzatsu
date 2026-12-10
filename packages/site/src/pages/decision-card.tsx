import { useEffect, useState } from "react";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks/decision-card";
import "./decision-card.css";

const INITIAL_LINE = "Three tasks wait on you – everything else keeps running.";

const DOTS = [
  { id: "a", on: true },
  { id: "b", on: false },
  { id: "c", on: true },
  { id: "d", on: false },
  { id: "e", on: true },
  { id: "f", on: false },
  { id: "g", on: true },
  { id: "h", on: false },
  { id: "i", on: true },
];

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
        summary: "A durable log – a day of events to replay after a bad deploy",
        recommended: true,
      },
      { id: "sqs", title: "SQS", summary: "Managed, nothing to run – but no replay" },
      {
        id: "pg",
        title: "Postgres queue",
        summary: "The database you already have – won't keep up with the bursts",
      },
      { id: "nats", title: "NATS JetStream", summary: "Light, with replay – a smaller community" },
    ],
  },
  {
    id: "empty-state",
    kind: "pick",
    task: "Client dashboard",
    question: "Which empty state for the dashboard?",
    options: [
      { id: "illustration", title: "Illustration", blocks: ["figure", "line", "line", "button"] },
      {
        id: "checklist",
        title: "Setup checklist",
        recommended: true,
        blocks: ["title", "bar", "bar", "box", "box", "box", "box", "box", "box"],
      },
      {
        id: "sample",
        title: "Sample data",
        blocks: ["a", "b", "c", "d", "e", "f", "chart"],
      },
    ],
  },
  {
    id: "weekly",
    kind: "approval",
    task: "Weekly update",
    question: "Send the weekly update to Northwind?",
    facts: [
      { label: "To", value: "Dana Reyes, Northwind" },
      { label: "Subject", value: "Week 45: ingest is live, dashboard in review" },
      {
        label: "Body",
        value: "Ingest runs on staging and took Tuesday's spike without losing an event…",
      },
    ],
  },
];

const FIRST_ANSWER: Record<string, string> = {
  queue: "Kafka – on it.",
  "empty-state": "Setup checklist – on it.",
  weekly: "Approved – on it.",
};

function lineFor(id: string, answer: DecisionAnswer): string {
  if (answer === "approve") return "Approved – on it.";
  if (answer === "decline") return "Declined – on it.";
  if ("text" in answer) return `“${answer.text}” – on it.`;
  const title = DECISIONS.find((decision) => decision.id === id)?.options?.find(
    (option) => option.id === answer.option.id,
  )?.title;
  return `${title ?? answer.option.id} – on it.`;
}

export default function Page() {
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(DECISIONS);
  const [line, setLine] = useState(INITIAL_LINE);
  const [stopped, setStopped] = useState(bare);

  useEffect(() => {
    if (bare || stopped) return undefined;
    const timer = window.setTimeout(
      () => {
        if (!open.length) {
          setOpen(DECISIONS);
          setLine(INITIAL_LINE);
          setRound((value) => value + 1);
          return;
        }
        const first = open[0];
        if (!first) return;
        setLine(FIRST_ANSWER[first.id] ?? "");
        setOpen((list) => list.slice(1));
      },
      open.length ? 3400 : 2600,
    );
    return () => window.clearTimeout(timer);
  }, [bare, open, stopped]);

  const stop = (event: { nativeEvent: Event }) => {
    if (!event.nativeEvent.isTrusted) return;
    setStopped(true);
  };

  return (
    <div
      className={bare ? undefined : "dc-demo dc-demo--clean"}
      onPointerDownCapture={stop}
      onKeyDownCapture={stop}
    >
      <p className="dc-demo__line" aria-live="off">
        <span className="dc-demo__mark" aria-hidden="true">
          {DOTS.map((dot) => (
            <i key={dot.id} style={dot.on ? undefined : { opacity: 0.25 }} />
          ))}
        </span>
        <span className="dc-demo__text">{line}</span>
      </p>
      <DecisionCard
        key={round}
        decisions={open}
        onDecide={(id, answer) => {
          setStopped(true);
          setLine(lineFor(id, answer));
          setOpen((list) => list.filter((decision) => decision.id !== id));
        }}
        onLater={() => setStopped(true)}
      />
    </div>
  );
}
