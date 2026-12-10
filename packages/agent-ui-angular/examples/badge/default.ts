import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Badge } from "@danzatsu/agent-ui-angular/badge";

@Component({
  selector: "dz-example",
  imports: [Badge],
  template: `<dz-badge>3 waiting</dz-badge>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
