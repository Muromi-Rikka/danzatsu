import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { FlowBuilder } from "@danzatsu/agent-ui-blocks-angular/flow-builder";
import type { FlowStep, FlowTemplate } from "@danzatsu/agent-ui-blocks-angular/flow-builder";

const TRIGGERS: FlowTemplate[] = [
  { kind: "trigger", icon: "schedule", title: "On a schedule", detail: "Repeats" },
  { kind: "trigger", icon: "form", title: "New form entry", detail: "Signup" },
  { kind: "trigger", icon: "mail", title: "Email arrives", detail: "Inbox" },
];

const TEMPLATES: FlowTemplate[] = [
  { kind: "agent", title: "Summarize with an agent", detail: "Agent" },
  { kind: "action", icon: "mail", title: "Send an email", detail: "Gmail" },
  { kind: "wait", title: "Wait a day", detail: "1 day" },
];

@Component({
  selector: "dz-example",
  imports: [FlowBuilder],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 560px; max-width: 100%">
      <dz-flow-builder
        name="New workflow"
        [steps]="steps()"
        [triggers]="triggers"
        [templates]="templates"
        (onStepsChange)="steps.set($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly steps = signal<FlowStep[]>([]);
  protected readonly triggers = TRIGGERS;
  protected readonly templates = TEMPLATES;
}
