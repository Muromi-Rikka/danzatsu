import { ChangeDetectionStrategy, Component } from "@angular/core";
import { WritingAssistant } from "@danzatsu/agent-ui-blocks-angular/writing-assistant";
import "../../../packages/site/src/pages/writing-assistant.css";

@Component({
  selector: "dz-page",
  imports: [WritingAssistant],
  template: `
    <div class="wac-demo">
      <dz-writing-assistant />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
