import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-angular/progress";

@Component({
  selector: "dz-example",
  imports: [Progress, ProgressTrack, ProgressIndicator],
  template: `
    <div style="display: grid; gap: 20px; width: 340px">
      <div style="display: grid; gap: 8px">
        <span>Completed</span>
        <dz-progress [value]="100" [max]="100" ariaLabel="Completed">
          <dz-progress-track>
            <dz-progress-indicator />
          </dz-progress-track>
        </dz-progress>
      </div>
      <div style="display: grid; gap: 8px">
        <span>Waiting for the first byte</span>
        <dz-progress ariaLabel="Waiting for the first byte">
          <dz-progress-track>
            <dz-progress-indicator />
          </dz-progress-track>
        </dz-progress>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
