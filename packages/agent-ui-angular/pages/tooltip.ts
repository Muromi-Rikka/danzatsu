import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@danzatsu/agent-ui-angular/tooltip";

@Component({
  selector: "dz-page",
  imports: [Tooltip, TooltipTrigger, TooltipContent, TooltipProvider],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid rgba(0,0,0,0.12); border-radius: 12px; padding: 20px; display: grid; gap: 14px"
      >
        <div style="font-size: 15px; font-weight: 600">Run toolbar</div>
        <dz-tooltip-provider [delayDuration]="150">
          <div style="display: flex; gap: 8px; flex-wrap: wrap">
            <dz-tooltip>
              <dz-tooltip-trigger>Rerun</dz-tooltip-trigger>
              <dz-tooltip-content>Queue the same prompt again</dz-tooltip-content>
            </dz-tooltip>
            <dz-tooltip>
              <dz-tooltip-trigger>Copy ID</dz-tooltip-trigger>
              <dz-tooltip-content>Copy the run ID to the clipboard</dz-tooltip-content>
            </dz-tooltip>
            <dz-tooltip>
              <dz-tooltip-trigger>Export</dz-tooltip-trigger>
              <dz-tooltip-content>Download the full trace as JSON</dz-tooltip-content>
            </dz-tooltip>
          </div>
        </dz-tooltip-provider>
        <div style="font-size: 13px; opacity: 0.6">
          Hover a control to see what it does without leaving the run.
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
