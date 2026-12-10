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
  selector: "dz-example",
  imports: [
    Popover,
    PopoverTrigger,
    PopoverContent,
    PopoverHeader,
    PopoverTitle,
    PopoverDescription,
  ],
  template: `
    <dz-popover>
      <dz-popover-trigger>Show details</dz-popover-trigger>
      <dz-popover-content>
        <dz-popover-header>
          <dz-popover-title>Run 142</dz-popover-title>
          <dz-popover-description>Started 4 minutes ago by Mira.</dz-popover-description>
        </dz-popover-header>
      </dz-popover-content>
    </dz-popover>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
