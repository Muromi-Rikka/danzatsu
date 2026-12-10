import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Separator } from "@danzatsu/agent-ui-angular/separator";

@Component({
  selector: "dz-example",
  imports: [Separator],
  template: `
    <div style="display: grid; gap: 12px; width: 280px">
      <div style="display: flex; align-items: center; gap: 12px; min-height: 48px">
        <span>Runs</span>
        <dz-separator orientation="vertical" [decorative]="false" />
        <span>Costs</span>
      </div>
      <dz-separator />
      <span>Sources</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
