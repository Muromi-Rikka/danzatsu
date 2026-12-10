import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Tooltip, TooltipContent, TooltipTrigger } from "@danzatsu/agent-ui-angular/tooltip";

@Component({
  selector: "dz-example",
  imports: [Tooltip, TooltipTrigger, TooltipContent],
  template: `
    <dz-tooltip>
      <dz-tooltip-trigger>Show shortcut</dz-tooltip-trigger>
      <dz-tooltip-content side="bottom" align="start">
        Press Command K to open the command bar
      </dz-tooltip-content>
    </dz-tooltip>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
