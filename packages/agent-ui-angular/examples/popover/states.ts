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
      <dz-popover-trigger>Show portal popover</dz-popover-trigger>
      <dz-popover-content [inline]="false">
        <dz-popover-header>
          <dz-popover-title>Queue status</dz-popover-title>
          <dz-popover-description>
            Three runs are waiting and one is in progress.
          </dz-popover-description>
        </dz-popover-header>
      </dz-popover-content>
    </dz-popover>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
