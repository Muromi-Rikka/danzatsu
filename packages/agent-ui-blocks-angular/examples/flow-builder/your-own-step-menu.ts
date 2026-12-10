import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { FlowBuilder } from "@danzatsu/agent-ui-blocks-angular/flow-builder";
import type { FlowStep, FlowTemplate } from "@danzatsu/agent-ui-blocks-angular/flow-builder";

const START: FlowStep[] = [
  { id: "t", kind: "trigger", icon: "schedule", title: "Every Monday", detail: "9:00" },
];

const TEMPLATES: FlowTemplate[] = [
  { kind: "agent", title: "Summarize the week", detail: "Agent" },
  { kind: "action", icon: "slack", title: "Post to #team", detail: "Slack" },
  { kind: "branch", title: "Anything urgent?", paths: ["Urgent", "Quiet week"] },
];

@Component({
  selector: "dz-example",
  imports: [FlowBuilder],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 560px; max-width: 100%">
      <dz-flow-builder
        name="Weekly digest"
        [steps]="steps()"
        [templates]="templates"
        (onStepsChange)="steps.set($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly steps = signal<FlowStep[]>(START);
  protected readonly templates = TEMPLATES;
}
