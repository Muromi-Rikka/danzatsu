import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Badge } from "@danzatsu/agent-ui-angular/badge";

@Component({
  selector: "dz-page",
  imports: [Badge],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 420px">
      <div style="display: flex; align-items: center; justify-content: space-between">
        <span style="font-size: 15px; font-weight: 600">Background tasks</span>
        <dz-badge>3 waiting</dz-badge>
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between">
        <span style="font-size: 15px">Billing sync</span>
        <dz-badge variant="destructive">Failed</dz-badge>
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between">
        <span style="font-size: 15px">Usage page</span>
        <dz-badge variant="secondary">Running</dz-badge>
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between">
        <span style="font-size: 15px">Evalkit docs</span>
        <dz-badge variant="outline">Done</dz-badge>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
