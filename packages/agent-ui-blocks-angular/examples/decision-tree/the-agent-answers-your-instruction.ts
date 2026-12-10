import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { DecisionTree } from "@danzatsu/agent-ui-blocks-angular/decision-tree";
import type { Decision, DecisionChoice } from "@danzatsu/agent-ui-blocks-angular/decision-tree";

type DecisionChoose = (decision: Decision, choice: DecisionChoice) => string | void;

@Component({
  selector: "dz-example",
  imports: [DecisionTree],
  template: `
    <dz-decision-tree [decisions]="decisions()" [onChoose]="answer" />

    <ng-template #spark>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" fill="currentColor" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly spark = viewChild<TemplateRef<unknown>>("spark");

  protected readonly answer: DecisionChoose = (_decision, choice) =>
    "other" in choice ? "Got it – re-running with only EU customers" : undefined;

  protected readonly decisions = computed<Decision[]>(() => {
    const icon = this.spark();
    return [
      {
        id: "deploy",
        question: "Checkout errors jumped to 18% after deploy #482 – what should I do?",
        context: "2,140 errors in 12 minutes · about $3.2k in orders an hour at risk.",
        agent: "Incident agent",
        model: "Claude Opus 5.5",
        icon,
        risk: "high",
        options: [
          {
            label: "Roll back to #481",
            pick: true,
            effects: ["#482 off · #481 takes over"],
          },
          {
            label: "Ship a hotfix",
            effects: ["Errors keep coming until the fix lands"],
          },
          {
            label: "Turn the flag off",
            effects: ["New checkout off for 30%", "The old one takes over"],
          },
        ],
      },
      {
        id: "renewal",
        question: "Acme wants 25% off their $84k renewal or they'll switch – how should I respond?",
        context: "Renewal in 9 days · 212 seats · they asked twice on yesterday's call.",
        agent: "Sales agent",
        model: "GPT-6 Sol",
        icon,
        risk: "medium",
        options: [
          {
            label: "Offer 15% instead",
            pick: true,
            effects: ["$71.4k a year until 2028"],
          },
          {
            label: "Ask the VP",
            effects: ["Waits on a decision"],
          },
          {
            label: "Accept 25%",
            effects: ["$63k a year · needs sign-off"],
          },
        ],
      },
    ];
  });
}
