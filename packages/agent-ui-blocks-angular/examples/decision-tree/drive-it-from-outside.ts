import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { DecisionTree } from "@danzatsu/agent-ui-blocks-angular/decision-tree";
import type { Decision } from "@danzatsu/agent-ui-blocks-angular/decision-tree";

@Component({
  selector: "dz-example",
  imports: [DecisionTree],
  template: `
    @for (round of rounds(); track round) {
      <dz-decision-tree [decisions]="decisions()" />
    }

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
  private readonly tree = viewChild(DecisionTree);
  private readonly round = signal(0);

  protected readonly rounds = computed(() => [this.round()]);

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
            next: {
              question: "Tell customers about it?",
              options: [
                {
                  label: "Post on the status page",
                  pick: true,
                  effects: ["Public · updates every 15 min"],
                },
                {
                  label: "Only tell the team",
                  effects: ["#incidents only · nothing public"],
                },
              ],
            },
          },
          {
            label: "Ship a hotfix",
            next: {
              question: "Wait for the test run?",
              options: [
                {
                  label: "Ship right away",
                  effects: [
                    [
                      {
                        text: "Skips 1,284 tests",
                        note: "The last hotfix that skipped the tests broke refunds for two hours.",
                        source: "GitHub · PR #455",
                      },
                    ],
                  ],
                },
                {
                  label: "After the tests",
                  effects: ["14 min · errors keep coming"],
                },
              ],
            },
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

  constructor() {
    // Your own shortcut: pick the first branch, then start the card over.
    effect((onCleanup) => {
      this.round();
      const pick = window.setTimeout(() => this.tree()?.choose(0), 1200);
      const restart = window.setTimeout(() => this.round.update((value) => value + 1), 8000);
      onCleanup(() => {
        window.clearTimeout(pick);
        window.clearTimeout(restart);
      });
    });
  }
}
