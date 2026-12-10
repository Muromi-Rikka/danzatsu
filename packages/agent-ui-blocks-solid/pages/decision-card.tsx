import { Show, createEffect, createSignal } from "solid-js";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-solid/decision-card";
import "../../../packages/site/src/pages/decision-card.css";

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
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [open, setOpen] = createSignal<Decision[]>(DECISIONS);
  const [line, setLine] = createSignal(INITIAL_LINE);
  const [stopped, setStopped] = createSignal(bare);
  const [round, setRound] = createSignal(0);

  createEffect(
    () => (bare || stopped() ? null : open()),
    (list) => {
      if (!list) return;
      const timer = window.setTimeout(
        () => {
          if (!list.length) {
            setOpen(DECISIONS);
            setLine(INITIAL_LINE);
            setRound((value) => value + 1);
            return;
          }
          const first = list[0];
          if (!first) return;
          setLine(FIRST_ANSWER[first.id] ?? "");
          setOpen((items) => items.slice(1));
        },
        list.length ? 3400 : 2600,
      );
      return () => window.clearTimeout(timer);
    },
  );

  const stop = (event: Event) => {
    if (!event.isTrusted) return;
    setStopped(true);
  };

  return (
    <div class={bare ? undefined : "dc-demo dc-demo--clean"} onPointerDown={stop} onKeyDown={stop}>
      <p class="dc-demo__line" aria-live="off">
        <span class="dc-demo__mark" aria-hidden="true">
          {DOTS.map((dot) => (
            <i style={dot.on ? undefined : { opacity: "0.25" }} />
          ))}
        </span>
        <span class="dc-demo__text">{line()}</span>
      </p>
      <Show keyed when={String(round())}>
        <DecisionCard
          decisions={open()}
          onDecide={(id, answer) => {
            setStopped(true);
            setLine(lineFor(id, answer));
            setOpen((items) => items.filter((decision) => decision.id !== id));
          }}
          onLater={() => setStopped(true)}
        />
      </Show>
    </div>
  );
}
