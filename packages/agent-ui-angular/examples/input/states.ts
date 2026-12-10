import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { Input } from "@danzatsu/agent-ui-angular/input";

@Component({
  selector: "dz-example",
  imports: [Input],
  template: `
    <div style="display: grid; gap: 12px; max-width: 320px">
      <dz-input aria-label="Task" [value]="value()" (onValueChange)="value.set($event)" />
      <dz-input aria-label="Queued task" defaultValue="Queued behind two runs" [disabled]="true" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly value = signal("Review PR #482");
}
