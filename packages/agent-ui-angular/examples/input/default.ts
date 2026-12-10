import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Input } from "@danzatsu/agent-ui-angular/input";

@Component({
  selector: "dz-example",
  imports: [Input],
  template: `
    <dz-input
      style="max-width: 320px"
      aria-label="Search runs"
      placeholder="Search runs by name or agent"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
