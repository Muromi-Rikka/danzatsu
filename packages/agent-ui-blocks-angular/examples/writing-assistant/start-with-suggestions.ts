import { ChangeDetectionStrategy, Component } from "@angular/core";
import { WritingAssistant } from "@danzatsu/agent-ui-blocks-angular/writing-assistant";

@Component({
  selector: "dz-example",
  imports: [WritingAssistant],
  template: `
    <div style="display: grid; width: 100%; max-width: 640px">
      <dz-writing-assistant greeting="What should we write?" [suggestions]="suggestions" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly suggestions = [
    "Shorten this paragraph",
    "Make it friendlier",
    "Translate to German",
  ];
}
