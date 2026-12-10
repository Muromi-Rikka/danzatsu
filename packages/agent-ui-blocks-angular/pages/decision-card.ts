import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { DecisionCard } from "@danzatsu/agent-ui-blocks-angular/decision-card";
import type { Decision, DecisionAnswer } from "@danzatsu/agent-ui-blocks-angular/decision-card";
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

@Component({
  selector: "dz-page",
  imports: [DecisionCard],
  template: `
    <div
      [attr.class]="bare ? '' : 'dc-demo dc-demo--clean'"
      (pointerdown)="stop($event)"
      (keydown)="stop($event)"
    >
      <p class="dc-demo__line" aria-live="off">
        <span class="dc-demo__mark" aria-hidden="true">
          @for (dot of dots; track dot.id) {
            <i [style.opacity]="dot.on ? null : '0.25'"></i>
          }
        </span>
        <span class="dc-demo__text">{{ line() }}</span>
      </p>
      @for (r of [round()]; track r) {
        <dz-decision-card [decisions]="open()" (onDecide)="decided($event)" (onLater)="later()" />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly dots = DOTS;
  protected readonly open = signal<Decision[]>(DECISIONS);
  protected readonly line = signal(INITIAL_LINE);
  protected readonly stopped = signal(this.bare);
  protected readonly round = signal(0);

  constructor() {
    effect((onCleanup) => {
      if (this.bare || this.stopped()) return;
      const list = this.open();
      const timer = window.setTimeout(
        () => {
          if (!list.length) {
            this.open.set(DECISIONS);
            this.line.set(INITIAL_LINE);
            this.round.update((value) => value + 1);
            return;
          }
          const first = list[0];
          if (!first) return;
          this.line.set(FIRST_ANSWER[first.id] ?? "");
          this.open.update((items) => items.slice(1));
        },
        list.length ? 3400 : 2600,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected decided(event: { id: string; answer: DecisionAnswer }): void {
    this.stopped.set(true);
    this.line.set(lineFor(event.id, event.answer));
    this.open.update((items) => items.filter((decision) => decision.id !== event.id));
  }

  protected later(): void {
    this.stopped.set(true);
  }

  protected stop(event: Event): void {
    if (!event.isTrusted) return;
    this.stopped.set(true);
  }
}
