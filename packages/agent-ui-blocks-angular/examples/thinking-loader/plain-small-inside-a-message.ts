import { ChangeDetectionStrategy, Component, effect, signal } from "@angular/core";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-angular/thinking-loader";

@Component({
  selector: "dz-example",
  imports: [ThinkingLoader],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 360px">
      <div style="display: grid; gap: 8px">
        <p style="display: block">Quill</p>
        <dz-thinking-loader
          variant="plain"
          size="sm"
          [phases]="phases"
          doneLabel="Done"
          [done]="done()"
        />
        <p>
          {{ done() ? "The message is ready to read." : "Work in progress inside the message." }}
        </p>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly phases = ["Thinking"];
  protected readonly done = signal(false);

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(() => this.done.update((value) => !value), 2400);
      onCleanup(() => window.clearInterval(timer));
    });
  }
}
