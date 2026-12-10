import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@danzatsu/agent-ui-angular/collapsible";

@Component({
  selector: "dz-page",
  imports: [Collapsible, CollapsibleTrigger, CollapsibleContent],
  template: `
    <div style="width: 100%; max-width: 400px">
      <dz-collapsible [defaultOpen]="true">
        <dz-collapsible-trigger>Show run details</dz-collapsible-trigger>
        <dz-collapsible-content>
          <div style="display: grid; gap: 8px; padding-top: 12px">
            <span>Tool calls: 14</span>
            <span>Approvals: 1</span>
            <span>Cached prompt: 82 percent</span>
          </div>
        </dz-collapsible-content>
      </dz-collapsible>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
