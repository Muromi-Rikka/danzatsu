import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Switch } from "@danzatsu/agent-ui-angular/switch";

@Component({
  selector: "dz-example",
  imports: [Switch],
  template: `
    <div style="display: grid; gap: 12px; width: 320px">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
        <span>Compact size</span>
        <dz-switch size="sm" [defaultChecked]="true" aria-label="Compact size" />
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
        <span>Compact size, off</span>
        <dz-switch size="sm" aria-label="Compact size, off" />
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">
        <span>Managed by your admin</span>
        <dz-switch [defaultChecked]="true" [disabled]="true" aria-label="Managed by your admin" />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
