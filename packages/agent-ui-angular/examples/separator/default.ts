import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Separator } from "@danzatsu/agent-ui-angular/separator";

@Component({
  selector: "dz-example",
  imports: [Separator],
  template: `
    <div style="display: grid; gap: 12px; width: 240px">
      <span>Summary</span>
      <dz-separator />
      <span>Details</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
