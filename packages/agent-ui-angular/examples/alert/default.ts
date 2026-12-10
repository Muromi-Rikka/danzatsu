import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-angular/alert";

@Component({
  selector: "dz-example",
  imports: [Alert, AlertTitle, AlertDescription],
  template: `
    <div style="max-width: 400px">
      <dz-alert>
        <dz-alert-title>Approval needed</dz-alert-title>
        <dz-alert-description>
          This run wants to deploy to production. Nothing changes until you approve it.
        </dz-alert-description>
      </dz-alert>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
