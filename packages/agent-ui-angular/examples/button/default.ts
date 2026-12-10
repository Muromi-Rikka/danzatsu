import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Button } from "@danzatsu/agent-ui-angular/button";

@Component({
  selector: "dz-example",
  imports: [Button],
  template: `
    <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">
      <dz-button>Run the task</dz-button>
      <dz-button variant="outline">Review changes</dz-button>
      <dz-button variant="ghost">Cancel</dz-button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
