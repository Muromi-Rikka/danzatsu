import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Input } from "@danzatsu/agent-ui-angular/input";

@Component({
  selector: "dz-page",
  imports: [Input],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 420px">
      <dz-input aria-label="Search runs" placeholder="Search runs by name or agent" />
      <dz-input aria-label="Search models" placeholder="Search models" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
