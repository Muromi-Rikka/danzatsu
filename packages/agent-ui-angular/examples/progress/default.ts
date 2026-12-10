import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-angular/progress";

@Component({
  selector: "dz-example",
  imports: [Progress, ProgressTrack, ProgressIndicator],
  template: `
    <div style="width: 340px">
      <dz-progress [value]="42" [max]="100" ariaLabel="Indexing documents">
        <dz-progress-track>
          <dz-progress-indicator />
        </dz-progress-track>
      </dz-progress>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
