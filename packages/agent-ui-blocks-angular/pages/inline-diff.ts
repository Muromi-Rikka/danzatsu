import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { InlineDiff } from "@danzatsu/agent-ui-blocks-angular/inline-diff";

const ORIGINAL =
  "Hi everyone, we are very excited to announce that the new dashboard is now available for all users. It loads a lot faster than before, and you can now export any report to CSV with just a single click. Let us know what you think!";
const SUGGESTED =
  "Hi everyone, the new dashboard is now live for all users. It loads twice as fast, and you can now export any report to CSV in one click. Let us know what you think!";

const DECISIONS: Array<"accept" | "reject"> = ["accept", "reject", "accept", "accept"];
const LEAD_IN = 900;
const STEP = 1200;
const SETTLE = 450;
const HOLD = 2800;
const LOOP = 900;

@Component({
  selector: "dz-page",
  imports: [InlineDiff],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-inline-diff
        label="Suggested by AI · Make it shorter"
        [original]="original"
        [suggested]="suggested"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly original = ORIGINAL;
  protected readonly suggested = SUGGESTED;
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly diff = viewChild(InlineDiff);
  private readonly stopped = signal(false);
  private timers: number[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  ngAfterViewInit(): void {
    this.plan();
  }

  protected stop(event: Event): void {
    if (!event.isTrusted) return;
    this.stopped.set(true);
    this.diff()?.highlight(null);
    this.clear();
  }

  private clear(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers = [];
  }

  private plan(): void {
    const diff = this.diff();
    if (this.bare || this.stopped() || !diff) return;
    this.clear();
    let at = LEAD_IN;
    for (const [index, decision] of DECISIONS.entries()) {
      this.timers.push(window.setTimeout(() => diff.highlight(index), at));
      at += STEP;
      this.timers.push(
        window.setTimeout(() => {
          if (decision === "accept") diff.accept(index);
          else diff.reject(index);
        }, at),
      );
      at += SETTLE;
    }
    at += HOLD;
    this.timers.push(window.setTimeout(() => diff.reset(), at));
    at += LOOP;
    this.timers.push(window.setTimeout(() => this.plan(), at));
  }
}
