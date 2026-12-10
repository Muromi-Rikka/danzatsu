import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { ResponseStream } from "@danzatsu/agent-ui-blocks-angular/response-stream";
import type { ResponseStatus } from "@danzatsu/agent-ui-blocks-angular/response-stream";

const FIRST =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment.";
const REST =
  " Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. I'll draft the rollout checklist next.";
const FULL = FIRST + REST;
const WORDS = FULL.match(/\S+\s*/g) ?? [];
const START = (FIRST.match(/\S+\s*/g) ?? []).length;
const ERROR = "Rate limit – the model is busy. Retrying picks up from here.";

@Component({
  selector: "dz-example",
  imports: [ResponseStream],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 100%; max-width: 560px">
      <dz-response-stream
        [text]="text()"
        [status]="status()"
        [error]="status() === 'failed' ? error : undefined"
        [agent]="agent"
        [meta]="meta"
        (onRetry)="status.set('streaming')"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly error = ERROR;
  protected readonly agent = { id: "atlas", name: "Atlas" };
  protected readonly meta = { tokens: 182, ms: 6400 };
  protected readonly words = signal(START);
  protected readonly status = signal<ResponseStatus>("failed");
  protected readonly text = computed(() => WORDS.slice(0, this.words()).join(""));

  constructor() {
    effect((onCleanup) => {
      const status = this.status();
      const words = this.words();
      if (status !== "streaming") return;
      const timer = window.setTimeout(() => {
        const next = Math.min(WORDS.length, words + 2);
        this.words.set(next);
        if (next >= WORDS.length) this.status.set("done");
      }, 70);
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
