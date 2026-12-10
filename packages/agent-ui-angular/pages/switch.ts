import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Switch } from "@danzatsu/agent-ui-angular/switch";

const row = "display: flex; align-items: center; justify-content: space-between; gap: 16px;";

@Component({
  selector: "dz-page",
  imports: [Switch],
  template: `
    <div style="display: grid; gap: 14px; width: 100%; max-width: 420px">
      <div style="font-size: 15px; font-weight: 600">Notifications</div>
      <div [attr.style]="row">
        <span>Notify me when a run finishes</span>
        <dz-switch [defaultChecked]="true" aria-label="Notify me when a run finishes" />
      </div>
      <div [attr.style]="row">
        <span>Stream intermediate output</span>
        <dz-switch [defaultChecked]="true" aria-label="Stream intermediate output" />
      </div>
      <div [attr.style]="row">
        <span>Email a weekly digest</span>
        <dz-switch aria-label="Email a weekly digest" />
      </div>
      <div [attr.style]="row">
        <span>Managed by your admin</span>
        <dz-switch [defaultChecked]="true" [disabled]="true" aria-label="Managed by your admin" />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly row = row;
}
