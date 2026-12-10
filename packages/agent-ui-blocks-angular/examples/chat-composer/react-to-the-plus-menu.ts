import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-angular/chat-composer";

@Component({
  selector: "dz-example",
  imports: [ChatComposer],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 640px">
      <dz-chat-composer (onAttach)="attached.set($event)" />
      <p>
        @if (attached()) {
          Plus menu picked “{{ attached() }}” – here you would openFilePicker().
        } @else {
          Open the plus menu next to the composer.
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly attached = signal<string | null>(null);
}
