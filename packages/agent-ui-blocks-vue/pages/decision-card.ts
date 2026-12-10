import { defineComponent, h, shallowRef, watch } from "vue";
import {
  DecisionCard,
  type Decision,
  type DecisionAnswer,
} from "@danzatsu/agent-ui-blocks-vue/decision-card";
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

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const round = shallowRef(0);
    const open = shallowRef(DECISIONS);
    const line = shallowRef(INITIAL_LINE);
    const stopped = shallowRef(bare);

    watch(
      open,
      (_value, _previous, onCleanup) => {
        if (bare || stopped.value) return;
        const timer = window.setTimeout(
          () => {
            if (!open.value.length) {
              open.value = DECISIONS;
              line.value = INITIAL_LINE;
              round.value = round.value + 1;
              return;
            }
            const first = open.value[0];
            if (!first) return;
            line.value = FIRST_ANSWER[first.id] ?? "";
            open.value = open.value.slice(1);
          },
          open.value.length ? 3400 : 2600,
        );
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true },
    );

    const stop = (event: Event) => {
      if (!event.isTrusted) return;
      stopped.value = true;
    };

    return () =>
      h(
        "div",
        {
          class: bare ? undefined : "dc-demo dc-demo--clean",
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
        },
        [
          h("p", { class: "dc-demo__line", "aria-live": "off" }, [
            h(
              "span",
              { class: "dc-demo__mark", "aria-hidden": "true" },
              DOTS.map((dot) =>
                h("i", { key: dot.id, style: dot.on ? undefined : { opacity: 0.25 } }),
              ),
            ),
            h("span", { class: "dc-demo__text" }, line.value),
          ]),
          h(DecisionCard, {
            key: round.value,
            decisions: open.value,
            onDecide: (id: string, answer: DecisionAnswer) => {
              stopped.value = true;
              line.value = lineFor(id, answer);
              open.value = open.value.filter((decision) => decision.id !== id);
            },
            onLater: () => {
              stopped.value = true;
            },
          }),
        ],
      );
  },
});
