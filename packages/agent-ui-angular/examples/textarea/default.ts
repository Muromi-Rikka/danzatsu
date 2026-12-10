import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Textarea } from "@danzatsu/agent-ui-angular/textarea";

@Component({
  selector: "dz-example",
  imports: [Textarea],
  template: `<dz-textarea
    ariaLabel="Task instructions"
    placeholder="What should the agent do next?"
    [rows]="4"
    [style]="{ 'max-width': '360px' }"
  />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
