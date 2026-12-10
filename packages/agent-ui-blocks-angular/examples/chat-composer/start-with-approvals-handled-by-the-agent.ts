import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-angular/chat-composer";

@Component({
  selector: "dz-example",
  imports: [ChatComposer],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 640px">
      <dz-chat-composer approval="auto" (onApprovalChange)="mode.set($event)" />
      <p>Approval mode: {{ mode() }}. Open the approval chip to change it.</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly mode = signal("auto");
}
