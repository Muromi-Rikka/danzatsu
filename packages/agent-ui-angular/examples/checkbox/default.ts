import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Checkbox } from "@danzatsu/agent-ui-angular/checkbox";

@Component({
  selector: "dz-example",
  imports: [Checkbox],
  template: `
    <div style="display: grid; gap: 10px; width: 320px">
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox [defaultChecked]="true" aria-label="Stream tokens as they arrive" />
        <span>Stream tokens as they arrive</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-checkbox aria-label="Ask before running a tool" />
        <span>Ask before running a tool</span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
