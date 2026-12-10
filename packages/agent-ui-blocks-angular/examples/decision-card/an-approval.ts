import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { DecisionCard } from "@danzatsu/agent-ui-blocks-angular/decision-card";
import type { Decision, DecisionAnswer } from "@danzatsu/agent-ui-blocks-angular/decision-card";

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

@Component({
  selector: "dz-example",
  imports: [DecisionCard],
  template: `
    <div style="display: grid; gap: 12px">
      <span>{{ line() }}</span>
      <dz-decision-card [decisions]="decisions" (onDecide)="decided($event)" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly decisions = [APPROVAL];
  protected readonly line = signal("One decision waits on you.");

  protected decided(event: { id: string; answer: DecisionAnswer }): void {
    this.line.set(lineFor(event.answer));
  }
}

function lineFor(answer: DecisionAnswer): string {
  if (answer === "approve") return "Approved – sending now.";
  if (answer === "decline") return "Declined – nothing was sent.";
  return "Your own answer was sent.";
}
