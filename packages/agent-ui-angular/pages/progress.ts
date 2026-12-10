import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-angular/progress";

@Component({
  selector: "dz-page",
  imports: [Progress, ProgressTrack, ProgressIndicator],
  template: `
    <div style="display: grid; gap: 22px; width: 100%; max-width: 420px">
      <div style="display: grid; gap: 8px">
        <div style="display: flex; justify-content: space-between">
          <span style="font-size: 14px; font-weight: 600">Indexing documents</span>
          <span style="font-size: 13px; opacity: 0.6">42%</span>
        </div>
        <dz-progress [value]="42" [max]="100" ariaLabel="Indexing documents">
          <dz-progress-track>
            <dz-progress-indicator />
          </dz-progress-track>
        </dz-progress>
      </div>
      <div style="display: grid; gap: 8px">
        <div style="display: flex; justify-content: space-between">
          <span style="font-size: 14px; font-weight: 600">Uploading fixtures</span>
          <span style="font-size: 13px; opacity: 0.6">100%</span>
        </div>
        <dz-progress [value]="100" [max]="100" ariaLabel="Uploading fixtures">
          <dz-progress-track>
            <dz-progress-indicator />
          </dz-progress-track>
        </dz-progress>
      </div>
      <div style="display: grid; gap: 8px">
        <div style="display: flex; justify-content: space-between">
          <span style="font-size: 14px; font-weight: 600">Waiting for the first byte</span>
          <span style="font-size: 13px; opacity: 0.6">calculating</span>
        </div>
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
export default class Page {}
