import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentPlan } from "@danzatsu/agent-ui-blocks-angular/agent-plan";
import type { PlanStep } from "@danzatsu/agent-ui-blocks-angular/agent-plan";

const DEFAULT_STEPS: PlanStep[] = [
  { id: "dupes", title: "Find duplicate contacts", tool: "crm.search" },
  {
    id: "merge",
    title: "Merge duplicates",
    detail: "Keeps the newest email and phone",
    tool: "crm.merge",
  },
  { id: "report", title: "Post a summary in #sales", tool: "slack.post" },
];

@Component({
  selector: "dz-example",
  imports: [AgentPlan],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 480px">
      <dz-agent-plan title="Clean up the CRM" [defaultSteps]="defaultSteps" [onRun]="run" />
      @if (result() !== null) {
        <p style="margin: 0">{{ result() }}</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly defaultSteps = DEFAULT_STEPS;
  protected readonly result = signal<string | null>(null);

  protected readonly run = (steps: PlanStep[]) => {
    this.result.set(
      `Read back ${steps.length} steps: ${steps.map((step) => step.title).join(" → ")}`,
    );
  };
}
