import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { DecisionCard } from "@danzatsu/agent-ui-blocks-angular/decision-card";
import type { Decision, DecisionAnswer } from "@danzatsu/agent-ui-blocks-angular/decision-card";

function picked(answer: DecisionAnswer): string {
  if (typeof answer === "object") {
    if ("option" in answer) return `${answer.option.title} – building it now.`;
    return `“${answer.text}” – building it now.`;
  }
  return answer === "approve" ? "Approved." : "Declined.";
}

@Component({
  selector: "dz-example",
  imports: [DecisionCard],
  template: `
    <div style="display: grid; gap: 12px">
      <span>{{ line() }}</span>
      <dz-decision-card [decisions]="decisions()" (onDecide)="decided($event)" />
    </div>

    <ng-template #checklistTile>
      <svg
        width="96"
        height="64"
        viewBox="0 0 96 64"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <rect x="5" y="5" width="86" height="54" rx="7"></rect>
        <path d="M14 21h14M14 31h36M14 41h26"></path>
        <rect x="60" y="17" width="20" height="11" rx="2.5"></rect>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly checklistTile = viewChild<TemplateRef<unknown>>("checklistTile");
  protected readonly line = signal("Three ways to fill the first screen.");

  protected readonly decisions = computed<Decision[]>(() => [
    {
      id: "empty",
      kind: "pick",
      task: "Client dashboard",
      question: "Which empty state for the dashboard?",
      options: [
        {
          id: "list",
          title: "Setup checklist",
          recommended: true,
          preview: this.checklistTile(),
        },
        { id: "chart", title: "Sample data", blocks: ["title", "bar", "bar", "chart"] },
        { id: "figure", title: "Illustration", blocks: ["figure", "line", "button"] },
      ],
    },
  ]);

  protected decided(event: { id: string; answer: DecisionAnswer }): void {
    this.line.set(picked(event.answer));
  }
}
