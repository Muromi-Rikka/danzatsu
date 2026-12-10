import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Switch } from "@danzatsu/agent-ui-angular/switch";

@Component({
  selector: "dz-example",
  imports: [Switch],
  template: `
    <div style="display: grid; gap: 12px; width: 320px">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
        <span>Notify me when a run finishes</span>
        <dz-switch [defaultChecked]="true" aria-label="Notify me when a run finishes" />
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
        <span>Stream intermediate output</span>
        <dz-switch aria-label="Stream intermediate output" />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
