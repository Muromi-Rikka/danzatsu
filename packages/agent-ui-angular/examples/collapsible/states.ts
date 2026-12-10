import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@danzatsu/agent-ui-angular/collapsible";

@Component({
  selector: "dz-example",
  imports: [Collapsible, CollapsibleTrigger, CollapsibleContent],
  template: `
    <dz-collapsible [defaultOpen]="true">
      <dz-collapsible-trigger>Show run details</dz-collapsible-trigger>
      <dz-collapsible-content>
        Fourteen tool calls, one approval and a cached prompt of 82 percent.
      </dz-collapsible-content>
    </dz-collapsible>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
