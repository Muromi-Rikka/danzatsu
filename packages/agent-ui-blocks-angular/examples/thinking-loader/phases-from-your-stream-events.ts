import { ChangeDetectionStrategy, Component, effect, signal } from "@angular/core";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-angular/thinking-loader";

const PHASES = ["Thinking", "Searching the web", "Reading 12 sources", "Writing response"];

@Component({
  selector: "dz-example",
  imports: [ThinkingLoader],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 420px">
      <dz-thinking-loader
        [phases]="phases"
        [phase]="phase()"
        [done]="done()"
        doneLabel="Thought for 6s"
      />
      <p>
        {{
          done()
            ? "Stream finished — the pill settles on the total."
            : "Stream event: phase " + phase() + "."
        }}
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly phases = PHASES;
  protected readonly phase = signal(0);
  protected readonly done = signal(false);

  constructor() {
    effect((onCleanup) => {
      if (this.done()) {
        const reset = window.setTimeout(() => {
          this.phase.set(0);
          this.done.set(false);
        }, 3200);
        onCleanup(() => window.clearTimeout(reset));
        return;
      }
      const next = window.setTimeout(() => {
        if (this.phase() < this.phases.length - 1) this.phase.update((value) => value + 1);
        else this.done.set(true);
      }, 1400);
      onCleanup(() => window.clearTimeout(next));
    });
  }
}
