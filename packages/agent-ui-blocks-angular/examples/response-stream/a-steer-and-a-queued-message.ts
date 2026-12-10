import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { ResponseStream } from "@danzatsu/agent-ui-blocks-angular/response-stream";
import type {
  ResponseStatus,
  ResponseSteer,
} from "@danzatsu/agent-ui-blocks-angular/response-stream";

const FULL =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment. Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. In short: flag it for the team, then 10 % of new sign-ups, then everyone once conversion holds for a full week.";

const WORDS = FULL.match(/\S+\s*/g) ?? [];

const STEER: ResponseSteer[] = [
  { id: "a", text: "Keep it shorter", kind: "steer" },
  { id: "b", text: "Then draft the email", kind: "queued" },
];

const BENDS = [{ at: 214, text: "Keep it shorter" }];

@Component({
  selector: "dz-example",
  imports: [ResponseStream],
  styles: [":host { display: contents; }"],
  template: `
    <div style="width: 100%; max-width: 560px">
      <dz-response-stream
        [text]="text()"
        [status]="status()"
        [steer]="steer()"
        [bends]="bends"
        [agent]="agent"
        (onRemoveSteer)="removeSteer($event)"
        (onStop)="status.set('stopped')"
        (onContinue)="status.set('streaming')"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly bends = BENDS;
  protected readonly agent = { id: "atlas", name: "Atlas" };
  protected readonly words = signal(0);
  protected readonly status = signal<ResponseStatus>("streaming");
  protected readonly steer = signal<ResponseSteer[]>(STEER);
  protected readonly text = computed(() => WORDS.slice(0, this.words()).join(""));

  constructor() {
    effect((onCleanup) => {
      const status = this.status();
      const words = this.words();
      if (status !== "streaming") return;
      const timer = window.setTimeout(() => {
        const next = Math.min(WORDS.length, words + 3);
        this.words.set(next);
        if (next >= WORDS.length) this.status.set("done");
      }, 80);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected removeSteer(id: string): void {
    this.steer.update((current) => current.filter((chip) => chip.id !== id));
  }
}
