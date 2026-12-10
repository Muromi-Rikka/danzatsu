import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-angular/toggle-group";

@Component({
  selector: "dz-example",
  imports: [ToggleGroup, ToggleGroupItem],
  template: `
    <dz-toggle-group [defaultValue]="['left']" aria-label="Panel position">
      <dz-toggle-group-item value="left">Left</dz-toggle-group-item>
      <dz-toggle-group-item value="center">Center</dz-toggle-group-item>
      <dz-toggle-group-item value="right">Right</dz-toggle-group-item>
    </dz-toggle-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
