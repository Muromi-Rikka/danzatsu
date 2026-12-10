import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-angular/alert";

@Component({
  selector: "dz-page",
  imports: [Alert, AlertTitle, AlertDescription],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 520px">
      <dz-alert>
        <dz-alert-title>Heads up</dz-alert-title>
        <dz-alert-description>
          Two runs are queued behind this one. Pausing the queue keeps both in place.
        </dz-alert-description>
      </dz-alert>
      <dz-alert variant="destructive">
        <dz-alert-title>Run failed</dz-alert-title>
        <dz-alert-description>
          The merge stopped after 1,312 duplicates because the API rate limit was reached. Retry
          with a slower pace to finish the remaining 96 contacts.
        </dz-alert-description>
      </dz-alert>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
