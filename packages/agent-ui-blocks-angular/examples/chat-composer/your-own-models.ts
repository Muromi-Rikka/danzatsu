import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-angular/chat-composer";
import type { ComposerModel } from "@danzatsu/agent-ui-blocks-angular/chat-composer";

const MODELS: ComposerModel[] = [
  { id: "fast", name: "Fast" },
  { id: "deep", name: "Deep" },
];

@Component({
  selector: "dz-example",
  imports: [ChatComposer],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 640px">
      <dz-chat-composer
        [models]="models"
        (onModelChange)="model.set($event.id)"
        (onSend)="sent.set($event.text)"
      />
      <p>
        @if (sent()) {
          Sent with {{ model() }}: “{{ sent() }}”
        } @else {
          Model: {{ model() }}. Open the model menu to switch.
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly models = MODELS;
  protected readonly model = signal("fast");
  protected readonly sent = signal<string | null>(null);
}
