import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Toggle } from "@danzatsu/agent-ui-angular/toggle";

@Component({
  selector: "dz-example",
  imports: [Toggle],
  template: `
    <div style="display: flex; gap: 8px">
      <dz-toggle [defaultPressed]="true">Bold</dz-toggle>
      <dz-toggle>Italic</dz-toggle>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
