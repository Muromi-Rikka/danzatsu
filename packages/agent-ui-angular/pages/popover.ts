import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@danzatsu/agent-ui-angular/popover";

@Component({
  selector: "dz-page",
  imports: [
    Popover,
    PopoverTrigger,
    PopoverContent,
    PopoverHeader,
    PopoverTitle,
    PopoverDescription,
  ],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid var(--dz-border, rgba(0, 0, 0, 0.12)); border-radius: 12px; padding: 20px; display: grid; gap: 14px"
      >
        <div style="display: flex; align-items: center; justify-content: space-between">
          <div>
            <div style="font-size: 15px; font-weight: 600">Run 142</div>
            <div style="font-size: 13px; opacity: 0.6">checkout agent · 4m 12s</div>
          </div>
          <dz-popover>
            <dz-popover-trigger>Show details</dz-popover-trigger>
            <dz-popover-content>
              <dz-popover-header>
                <dz-popover-title>Run 142</dz-popover-title>
                <dz-popover-description>
                  Started by Mira from the checkout agent, 4 minutes ago.
                </dz-popover-description>
              </dz-popover-header>
              <div style="display: grid; gap: 6px; font-size: 13px">
                <div style="display: flex; justify-content: space-between">
                  <span>Tokens</span>
                  <span style="opacity: 0.6">18,204</span>
                </div>
                <div style="display: flex; justify-content: space-between">
                  <span>Cost</span>
                  <span style="opacity: 0.6">$0.42</span>
                </div>
                <div style="display: flex; justify-content: space-between">
                  <span>Retries</span>
                  <span style="opacity: 0.6">1</span>
                </div>
              </div>
            </dz-popover-content>
          </dz-popover>
        </div>
        <div style="font-size: 14px; opacity: 0.7">
          Waiting on a review decision before the final handoff.
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
