import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Toggle } from "@danzatsu/agent-ui-angular/toggle";

@Component({
  selector: "dz-example",
  imports: [Toggle],
  template: `
    <div style="display: flex; align-items: center; gap: 8px">
      <dz-toggle variant="outline" size="sm" [defaultPressed]="true">Small</dz-toggle>
      <dz-toggle variant="outline" size="lg">Large</dz-toggle>
      <dz-toggle variant="outline" [disabled]="true">Disabled</dz-toggle>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
