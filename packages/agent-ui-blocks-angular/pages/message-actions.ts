import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks-angular/message-actions";
import "../../../packages/site/src/pages/message-actions.css";

const VERSIONS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

const STORY: Array<[number, string]> = [
  [700, ".ui-mac__btn--copy"],
  [1000, ".ui-mac__btn--down"],
  [700, ".ui-mac__chip:nth-of-type(2)"],
  [900, ".ui-mac__send"],
  [2600, ".ui-mac__btn--regenerate"],
  [2800, ".ui-mac__step[data-dir='prev']"],
  [2000, ".ui-mac__step[data-dir='next']"],
  [3000, ""],
];

@Component({
  selector: "dz-page",
  imports: [MessageActions, MessageText],
  template: `
    @if (bare) {
      <dz-message-actions [versions]="count()" [version]="version()" />
    } @else {
      <div
        #root
        class="mac-demo"
        (pointerenter)="stop($event)"
        (pointerdown)="stop($event)"
        (keydown)="stop($event)"
        (focusin)="stop($event)"
      >
        <div class="mac-demo__card" data-ui-message>
          <div class="mac-demo__body">
            <p class="mac-demo__ask">Summarize the 2.4 release notes in one sentence.</p>
            <div class="mac-demo__who">
              <span class="mac-demo__dot" aria-hidden="true"></span>
              Sonnet 5.5
            </div>
            <div class="mac-demo__answer" [attr.data-writing]="busy() ? '' : null">
              <dz-message-text [version]="version()">{{ text() }}</dz-message-text>
            </div>
          </div>
          <div class="mac-demo__foot">
            @for (token of rounds(); track token) {
              <dz-message-actions
                [text]="typed() ? text() : undefined"
                [versions]="count()"
                [version]="version()"
                (onVersionChange)="version.set($event)"
                (onRegenerate)="regenerate()"
                [regenerating]="busy()"
              />
            }
          </div>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly versions = VERSIONS;
  protected readonly count = signal(1);
  protected readonly version = signal(0);
  protected readonly busy = signal(false);
  protected readonly round = signal(0);
  protected readonly typed = signal(false);
  protected readonly rounds = computed(() => [this.round()]);
  protected readonly text = computed(() => this.versions[this.version()] ?? "");
  private readonly root = viewChild<ElementRef<HTMLElement>>("root");
  private readonly destroyRef = inject(DestroyRef);
  private stopped = false;
  private timer: number | undefined;

  constructor() {
    if (!this.bare) {
      effect((onCleanup) => {
        this.round();
        if (this.stopped) return;
        const element = this.root()?.nativeElement;
        if (!element) return;
        const scheduled: number[] = [];
        let step = 0;
        let handle = 0;
        const next = () => {
          if (this.stopped || step >= STORY.length) return;
          const [delay, selector] = STORY[step]!;
          handle = window.setTimeout(() => {
            if (this.stopped) return;
            if (selector) element.querySelector<HTMLElement>(selector)?.click();
            else {
              this.count.set(1);
              this.version.set(0);
              this.round.update((value) => value + 1);
            }
            step += 1;
            next();
          }, delay);
        };
        next();
        onCleanup(() => {
          window.clearTimeout(handle);
          for (const timer of scheduled) window.clearTimeout(timer);
        });
      });
    }
    this.destroyRef.onDestroy(() => {
      if (this.timer !== undefined) window.clearTimeout(this.timer);
    });
  }

  protected stop(event: Event): void {
    if (this.bare || !event.isTrusted) return;
    this.stopped = true;
    this.typed.set(true);
  }

  protected regenerate(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.busy.set(false);
      const next = Math.min(this.versions.length, this.count() + 1);
      this.count.set(next);
      this.version.set(next - 1);
    }, 1000);
  }
}
