import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { Textarea } from "@danzatsu/agent-ui-angular/textarea";

@Component({
  selector: "dz-example",
  imports: [Textarea],
  template: `
    <div style="display: grid; gap: 12px; max-width: 360px">
      <dz-textarea
        ariaLabel="Instructions"
        [rows]="4"
        [value]="value()"
        (onValueChange)="value.set($event)"
      />
      <dz-textarea
        ariaLabel="Archived instructions"
        [rows]="2"
        defaultValue="Archived: summarize the release notes."
        [disabled]="true"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly value = signal("Read the billing webhook diff and list every changed header.");
}
