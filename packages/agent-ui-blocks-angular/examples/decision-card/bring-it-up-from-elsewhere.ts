import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { DecisionCard } from "@danzatsu/agent-ui-blocks-angular/decision-card";
import type { Decision, DecisionAnswer } from "@danzatsu/agent-ui-blocks-angular/decision-card";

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

@Component({
  selector: "dz-example",
  imports: [DecisionCard],
  template: `
    <div style="display: grid; gap: 12px">
      <div style="display: flex; gap: 8px; align-items: center">
        <button type="button" (click)="showIt()">Show it</button>
        <span>{{ line() }}</span>
      </div>
      <dz-decision-card
        [decisions]="open()"
        [reveal]="reveal()"
        [defaultFolded]="true"
        (onDecide)="decided($event)"
        (onLater)="leftForLater()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly reveal = signal(0);
  protected readonly open = signal<Decision[]>(DECISIONS);
  protected readonly line = signal("Two questions wait further up the thread.");

  protected showIt(): void {
    this.reveal.update((count) => count + 1);
  }

  protected decided(event: { id: string; answer: DecisionAnswer }): void {
    this.line.set(answerLine(event.answer));
    this.open.update((list) => list.filter((decision) => decision.id !== event.id));
  }

  protected leftForLater(): void {
    this.line.set("Left for later – still waiting in the thread.");
  }
}
