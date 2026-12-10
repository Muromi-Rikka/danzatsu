import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { RunControls } from "@danzatsu/agent-ui-blocks-angular/run-controls";
import type { RunMode, RunStatus } from "@danzatsu/agent-ui-blocks-angular/run-controls";

const PROMPT = "Summarize the open bug reports in one paragraph.";
const ANSWER =
  "There are four open bug reports. Two are checkout crashes on empty carts, one is a slow invoice export, and one is a broken avatar upload. All four have owners, and the checkout pair shares the same root cause.";

@Component({
  selector: "dz-example",
  imports: [RunControls],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 100%; max-width: 560px">
      <dz-run-controls
        [mode]="mode()"
        (onModeChange)="mode.set($event)"
        [prompt]="prompt()"
        [answer]="text()"
        [status]="status()"
        (onSend)="send($event)"
        (onStop)="status.set('stopped')"
        (onResume)="status.set('running')"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly mode = signal<RunMode>("chat");
  protected readonly prompt = signal(PROMPT);
  protected readonly target = signal(ANSWER);
  protected readonly words = signal(0);
  protected readonly status = signal<RunStatus>("running");
  private readonly tokens = computed(() => this.target().match(/\S+\s*/g) ?? []);
  protected readonly text = computed(() => this.tokens().slice(0, this.words()).join(""));

  constructor() {
    effect((onCleanup) => {
      if (this.status() !== "running") return;
      if (this.words() >= this.tokens().length) {
        const timer = window.setTimeout(() => this.status.set("done"), 0);
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      const timer = window.setTimeout(() => this.words.update((value) => value + 2), 60);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected send(text: string): void {
    this.prompt.set(text);
    this.target.set(
      `Here is the short answer to “${text}”: three tasks are running, one needs your approval, and nothing failed since you last checked.`,
    );
    this.words.set(0);
    this.status.set("running");
  }
}
