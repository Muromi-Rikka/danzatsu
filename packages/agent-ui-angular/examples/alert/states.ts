import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-angular/alert";

@Component({
  selector: "dz-example",
  imports: [Alert, AlertTitle, AlertDescription],
  template: `
    <div style="display: grid; gap: 12px; max-width: 400px">
      <dz-alert>
        <dz-alert-title>Heads up</dz-alert-title>
        <dz-alert-description>Two runs are queued behind this one.</dz-alert-description>
      </dz-alert>
      <dz-alert variant="destructive">
        <dz-alert-title>Run failed</dz-alert-title>
        <dz-alert-description>
          The merge stopped after 1,312 duplicates because the API rate limit was reached.
        </dz-alert-description>
      </dz-alert>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
