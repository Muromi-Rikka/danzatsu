import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Tooltip, TooltipContent, TooltipTrigger } from "@danzatsu/agent-ui-angular/tooltip";

@Component({
  selector: "dz-example",
  imports: [Tooltip, TooltipTrigger, TooltipContent],
  template: `
    <dz-tooltip>
      <dz-tooltip-trigger>Hover me</dz-tooltip-trigger>
      <dz-tooltip-content>Saved two minutes ago</dz-tooltip-content>
    </dz-tooltip>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
