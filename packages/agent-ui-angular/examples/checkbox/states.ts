import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Checkbox } from "@danzatsu/agent-ui-angular/checkbox";

@Component({
  selector: "dz-example",
  imports: [Checkbox],
  template: `
    <div style="display: grid; gap: 10px; width: 320px">
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox checked="indeterminate" aria-label="Select all tasks in this run" />
        <span>Select all tasks in this run</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox
          [defaultChecked]="true"
          [disabled]="true"
          aria-label="Locked by workspace policy"
        />
        <span>Locked by workspace policy</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox [disabled]="true" aria-label="Available on Enterprise only" />
        <span>Available on Enterprise only</span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
