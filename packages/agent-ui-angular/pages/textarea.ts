import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Textarea } from "@danzatsu/agent-ui-angular/textarea";

@Component({
  selector: "dz-page",
  imports: [Textarea],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 480px">
      <dz-textarea
        aria-label="Task instructions"
        placeholder="What should the agent do next?"
        [rows]="5"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
