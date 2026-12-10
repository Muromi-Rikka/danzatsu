import { ChangeDetectionStrategy, Component, effect, signal } from "@angular/core";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-angular/thinking-loader";
import "../../../packages/site/src/pages/thinking-loader.css";

const PHASES = [
  "Thinking",
  "Searching the web",
  "Reading 12 sources",
  "Comparing pricing",
  "Writing response",
];
const INTERVAL = 2000;
const SETTLE = 2600;

@Component({
  selector: "dz-page",
  imports: [ThinkingLoader],
  template: `
    <div [attr.class]="bare ? undefined : 'tl-demo tl-demo--clean'">
      <div [attr.class]="bare ? undefined : 'tl-demo__chat'">
        <p [attr.class]="bare ? undefined : 'tl-demo__you'">
          Which CRM fits a 10-person sales team best?
        </p>
        @if (bare) {
          <dz-thinking-loader [phases]="phases" [interval]="interval" [phase]="0" />
        } @else {
          <dz-thinking-loader [phases]="phases" [interval]="interval" [done]="done()" />
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly phases = PHASES;
  protected readonly interval = INTERVAL;
  protected readonly done = signal(false);
  private readonly round = signal(0);

  constructor() {
    effect((onCleanup) => {
      this.round();
      if (this.bare) return;
      const settle = window.setTimeout(() => this.done.set(true), PHASES.length * INTERVAL);
      const reset = window.setTimeout(
        () => {
          this.done.set(false);
          this.round.update((value) => value + 1);
        },
        PHASES.length * INTERVAL + SETTLE,
      );
      onCleanup(() => {
        window.clearTimeout(settle);
        window.clearTimeout(reset);
      });
    });
  }
}
