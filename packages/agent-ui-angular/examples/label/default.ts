import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Label } from "@danzatsu/agent-ui-angular/label";

@Component({
  selector: "dz-example",
  imports: [Label],
  template: `<dz-label for="run-name">Run name</dz-label>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
