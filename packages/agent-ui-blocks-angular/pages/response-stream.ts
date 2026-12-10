import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
} from "@angular/core";
import { ResponseStream } from "@danzatsu/agent-ui-blocks-angular/response-stream";
import type {
  ResponseBend,
  ResponseStatus,
  ResponseSteer,
} from "@danzatsu/agent-ui-blocks-angular/response-stream";

const FIRST =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment. Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. ";
const REST =
  "In short: flag it for the team, then 10 % of new sign-ups, then everyone once conversion holds for a full week. I'll draft the rollout checklist next.";
const ASK = "How should we roll out the new billing page?";
const ERROR = "Rate limit – the model is busy. Retrying picks up from here.";
const BEND_AT = 274;
const BEND_NOTE = "Keep it shorter";
const QUEUED: ResponseSteer = {
  id: "q1",
  text: "Then draft the email to the finance team",
  kind: "queued",
};
const STEER: ResponseSteer = { id: "s1", text: BEND_NOTE, kind: "steer" };

const WORDS = (FIRST + REST).match(/\S+\s*/g) ?? [];
const FIRST_WORDS = FIRST.match(/\S+\s*/g) ?? [];
const STOP_AT = Math.round(WORDS.length * 0.4);
const STEER_AT = Math.round(FIRST_WORDS.length * 0.78);
const ENQUEUE_AT = FIRST_WORDS.length + 6;
const FAIL_AT = Math.round(WORDS.length * 0.86);

interface Seen {
  stop?: boolean;
  steer?: boolean;
  bend?: boolean;
  queue?: boolean;
  fail?: boolean;
}

interface Story {
  pos: number;
  status: ResponseStatus;
  error?: string;
  steer: ResponseSteer[];
  bends: ResponseBend[];
  hidden: boolean;
  seen: Seen;
}

function initial(pos = 0): Story {
  return { pos, status: "streaming", steer: [], bends: [], hidden: false, seen: {} };
}

@Component({
  selector: "dz-page",
  imports: [ResponseStream],
  styles: [":host { display: contents; }"],
  template: `
    <div class="rstr-demo" (pointerdown)="stopAutoplay($event)" (keydown)="stopAutoplay($event)">
      <p class="rstr-demo__ask" dir="auto">{{ ask }}</p>
      @if (story().hidden) {
        <p class="rstr-demo__gone">Answer dismissed</p>
      } @else {
        <dz-response-stream
          [text]="text()"
          [status]="story().status"
          [error]="story().error"
          [steer]="story().steer"
          [bends]="story().bends"
          [agent]="agent"
          [meta]="meta"
          (onStop)="patch({ status: 'stopped' })"
          (onContinue)="patch({ status: 'streaming' })"
          (onRetry)="patch({ status: 'streaming', error: undefined })"
          (onDismiss)="patch({ hidden: true })"
          (onRemoveSteer)="removeSteer($event)"
          (onRegenerate)="regenerate()"
        />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly ask = ASK;
  protected readonly agent = { id: "atlas", name: "Atlas" };
  protected readonly meta = { tokens: 182, ms: 6400 };
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly story = signal<Story>(initial(this.bare ? 2 : 0));
  protected readonly text = signal("");

  private readonly timers: number[] = [];
  private auto = true;
  private storyNow = this.story();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });

    effect((onCleanup) => {
      const current = this.story();
      this.storyNow = current;
      this.text.set(WORDS.slice(0, current.pos).join(""));
      if (this.bare || !this.auto || current.status !== "streaming" || current.hidden) return;
      const timer = window.setTimeout(
        () => {
          if (!this.auto) return;
          const prev = this.storyNow;
          if (prev.status !== "streaming" || prev.hidden) return;
          const pos = Math.min(WORDS.length, prev.pos + 1);
          const seen = { ...prev.seen };
          let next: Story = { ...prev, pos, seen };

          if (pos >= STOP_AT && !seen.stop) {
            seen.stop = true;
            next = { ...prev, pos, seen: { ...seen }, status: "stopped" };
            this.later(() => {
              if (!this.auto) return;
              const now = this.storyNow;
              if (now.status !== "stopped" || now.hidden) return;
              this.publish({ ...now, status: "streaming" });
            }, 1900);
          } else if (pos >= STEER_AT && !seen.steer) {
            seen.steer = true;
            next = { ...prev, pos, seen: { ...seen }, steer: [...prev.steer, STEER] };
            this.later(() => {
              if (!this.auto) return;
              const now = this.storyNow;
              this.publish({ ...now, steer: now.steer.filter((chip) => chip.id !== STEER.id) });
            }, 900);
          } else if (pos >= FIRST_WORDS.length && !seen.bend) {
            seen.bend = true;
            next = { ...prev, pos, seen: { ...seen }, bends: [{ at: BEND_AT, text: BEND_NOTE }] };
          } else if (pos >= ENQUEUE_AT && !seen.queue) {
            seen.queue = true;
            next = { ...prev, pos, seen: { ...seen }, steer: [...prev.steer, QUEUED] };
          } else if (pos >= FAIL_AT && !seen.fail) {
            seen.fail = true;
            next = { ...prev, pos, seen: { ...seen }, status: "failed", error: ERROR };
            this.later(() => {
              if (!this.auto) return;
              const now = this.storyNow;
              if (now.status !== "failed") return;
              this.publish({ ...now, status: "streaming", error: undefined });
            }, 2600);
          } else if (pos >= WORDS.length) {
            next = { ...prev, pos, seen, status: "done" };
            this.later(() => {
              if (!this.auto) return;
              this.publish(initial(0));
            }, 5200);
          }

          this.publish(next);
        },
        70 + Math.random() * 40,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  private publish(next: Story): void {
    this.storyNow = next;
    this.story.set(next);
  }

  private later(run: () => void, ms: number): void {
    this.timers.push(window.setTimeout(run, ms));
  }

  protected stopAutoplay(event: Event): void {
    if (!this.auto || !event.isTrusted) return;
    this.auto = false;
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.length = 0;
  }

  protected patch(value: Partial<Story>): void {
    this.publish({ ...this.storyNow, ...value });
  }

  protected removeSteer(id: string): void {
    this.patch({ steer: this.storyNow.steer.filter((chip) => chip.id !== id) });
  }

  protected regenerate(): void {
    this.publish(initial(0));
  }
}
