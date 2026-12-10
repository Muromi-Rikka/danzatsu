import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/message-actions/message-actions.css";

export type MessageActionKey = "copy" | "regenerate" | "feedback" | "speak";
export type FeedbackKind = "up" | "down";

export interface MessageActionsProps {
  text?: string;
  actions?: MessageActionKey[];
  versions?: number | string[];
  version?: number;
  defaultVersion?: number;
  onVersionChange?: (index: number) => void;
  onCopy?: (text?: string) => void;
  onRegenerate?: () => void;
  regenerating?: boolean;
  onFeedback?: (kind: FeedbackKind | null, reason?: string) => void;
  reasons?: string[];
  onSpeak?: (playing: boolean) => void;
  speaking?: boolean;
  speakDuration?: number;
  quiet?: boolean;
  label?: string;
  className?: string;
}

export interface MessageTextProps {
  version: number;
  className?: string;
}

const DEFAULT_ACTIONS: MessageActionKey[] = ["copy", "regenerate", "feedback", "speak"];
const DEFAULT_REASONS = ["Not accurate", "Too long", "Didn't follow instructions", "Other"];

const GLYPHS = {
  copy: "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z",
  check:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  tick: "M3.5 8.5 6.5 11.5 12.5 4.5",
  redo: "M13 8a5 5 0 1 1-1.46-3.54M13 2.5v2.5h-2.5",
  thumb:
    "M4.5 7v6.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.5Zm1 6.5h5.95a1.5 1.5 0 0 0 1.47-1.2l.86-4.3A1.5 1.5 0 0 0 12.31 6.2H9.5l.42-2.08A1.4 1.4 0 0 0 7.3 3.1L5.5 6.8v6.7Z",
  next: "M10.85 7.65a.5.5 0 0 1 0 .7L7.2 12a.5.5 0 0 1-.7-.7L9.79 8 6.5 4.7a.5.5 0 1 1 .7-.7l3.65 3.65Z",
  close: "m4.5 4.5 7 7m0-7-7 7",
};

const HOST = ":where(:host) { display: contents; }";

let uid = 0;

function clampIndex(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

@Component({
  selector: "dz-mac-swap",
  styles: [HOST],
  template: `
    <span [attr.class]="rootClass()">
      <span
        #out
        class="ui-mac__swap-item"
        [attr.data-out]="outId() ? '' : null"
        [attr.aria-hidden]="outId() ? 'true' : null"
      ></span>
      <span #item class="ui-mac__swap-item"><ng-content /></span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MacSwap {
  readonly id = input.required<string>();
  readonly className = input("");
  protected readonly rootClass = computed(() => cn("ui-mac__swap", this.className()));
  protected readonly outId = signal<string | null>(null);

  private readonly item = viewChild<ElementRef<HTMLElement>>("item");
  private readonly out = viewChild<ElementRef<HTMLElement>>("out");
  private readonly destroyRef = inject(DestroyRef);
  private shownId = "";
  private last: HTMLElement | null = null;
  private timer = 0;

  constructor() {
    afterRenderEffect(() => {
      const item = this.item()?.nativeElement;
      const id = this.id();
      if (!item) return;
      if (this.shownId !== "" && this.shownId !== id && this.last) {
        const out = this.out()?.nativeElement;
        if (out) {
          out.replaceChildren(
            ...Array.from(this.last.childNodes).map((node) => node.cloneNode(true)),
          );
          this.outId.set(id);
          window.clearTimeout(this.timer);
          this.timer = window.setTimeout(() => {
            this.outId.set(null);
            this.out()?.nativeElement.replaceChildren();
          }, 300);
        }
      }
      this.shownId = id;
      this.last = item.cloneNode(true) as HTMLElement;
    });
    this.destroyRef.onDestroy(() => window.clearTimeout(this.timer));
  }
}

@Component({
  selector: "dz-mac-glyph",
  styles: [HOST],
  template: `
    <svg
      viewBox="0 0 16 16"
      class="ui-mac__glyph"
      [attr.data-solid]="solid() ? 'true' : null"
      aria-hidden="true"
    >
      <path [attr.d]="d()" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MacGlyph {
  readonly d = input.required<string>();
  readonly solid = input(false);
}

@Component({
  selector: "dz-mac-item",
  imports: [MacSwap],
  styles: [HOST],
  template: `
    <span class="ui-mac__item" [attr.data-flash]="flash() ? '' : null">
      <button
        type="button"
        [attr.class]="buttonClass()"
        [attr.aria-label]="labelText()"
        [attr.aria-pressed]="pressedAttr()"
        [attr.aria-expanded]="expandedAttr()"
        [attr.aria-controls]="controls() ?? null"
        [attr.data-done]="done() ? '' : null"
        [attr.data-busy]="busy() ? '' : null"
        (click)="onClick.emit()"
      >
        <ng-content />
      </button>
      <span class="ui-mac__tip" aria-hidden="true">
        <dz-mac-swap [id]="tip()">{{ tip() }}</dz-mac-swap>
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MacItem {
  readonly keyName = input.required<string>();
  readonly tip = input.required<string>();
  readonly labelText = input.required<string>();
  readonly pressed = input<boolean | undefined>();
  readonly expanded = input<boolean | undefined>();
  readonly controls = input<string>();
  readonly flash = input(false);
  readonly done = input(false);
  readonly busy = input(false);
  readonly onClick = output<void>();

  protected readonly buttonClass = computed(() => `ui-mac__btn ui-mac__btn--${this.keyName()}`);
  protected readonly pressedAttr = computed(() =>
    this.pressed() === undefined ? null : String(this.pressed()),
  );
  protected readonly expandedAttr = computed(() =>
    this.expanded() === undefined ? null : String(this.expanded()),
  );
}

/** The message text, crossfaded between versions while its height eases along. */
@Component({
  selector: "dz-message-text",
  imports: [MacSwap],
  styles: [HOST],
  template: `
    <div [attr.class]="rootClass()" [attr.style]="styleText()">
      <div #inner class="ui-mac-text__inner" dir="auto">
        <dz-mac-swap [id]="version().toString()" className="ui-mac-text__swap">
          <ng-content />
        </dz-mac-swap>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageText {
  readonly version = input.required<number>();
  readonly className = input("");

  private readonly inner = viewChild<ElementRef<HTMLDivElement>>("inner");
  protected readonly height = signal<number | undefined>(undefined);
  protected readonly rootClass = computed(() => cn("ui-mac-text", this.className()));
  protected readonly styleText = computed(() =>
    this.height() === undefined ? null : cssText({ height: `${this.height()}px` }),
  );

  constructor() {
    effect((onCleanup) => {
      const element = this.inner()?.nativeElement;
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.height.set(element.offsetHeight));
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }
}

@Component({
  selector: "dz-message-actions",
  imports: [MacGlyph, MacItem, MacSwap],
  styles: [HOST],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-quiet]="quiet() ? '' : null"
      [attr.data-active]="active() ? '' : null"
    >
      <div class="ui-mac__bar" role="group" [attr.aria-label]="label()">
        @for (key of keys(); track key) {
          @if (key === "copy") {
            <dz-mac-item
              keyName="copy"
              [tip]="copiedAt() ? 'Copied' : 'Copy'"
              [labelText]="copiedAt() ? 'Copied' : 'Copy message'"
              [flash]="!!copiedAt()"
              [done]="!!copiedAt()"
              (onClick)="copy()"
            >
              <span class="ui-mac__icon ui-mac__morph">
                <span class="ui-mac__layer" [attr.data-on]="copiedAt() ? null : ''">
                  <dz-mac-glyph [d]="glyphs.copy" [solid]="true" />
                </span>
                <span
                  class="ui-mac__layer ui-mac__layer--check"
                  [attr.data-on]="copiedAt() ? '' : null"
                >
                  <dz-mac-glyph [d]="glyphs.check" [solid]="true" />
                </span>
              </span>
            </dz-mac-item>
          } @else if (key === "regenerate") {
            <span class="ui-mac__regen">
              <dz-mac-item
                keyName="regenerate"
                [tip]="regenerating() ? 'Writing…' : 'Regenerate'"
                labelText="Regenerate response"
                [busy]="regenerating()"
                (onClick)="regenerate()"
              >
                <span class="ui-mac__icon">
                  <span class="ui-mac__spin" [attr.data-spin]="spins() ? '' : null">
                    <dz-mac-glyph [d]="glyphs.redo" />
                  </span>
                </span>
              </dz-mac-item>
              <span
                class="ui-mac__versions"
                [attr.data-open]="count() > 1 ? '' : null"
                [attr.inert]="count() < 2 ? '' : null"
              >
                <span class="ui-mac__versions-clip" role="group" aria-label="Versions">
                  <button
                    type="button"
                    class="ui-mac__step"
                    data-dir="prev"
                    aria-label="Previous version"
                    [disabled]="current() === 0"
                    (click)="pick(current() - 1)"
                  >
                    <dz-mac-glyph [d]="glyphs.next" [solid]="true" />
                  </button>
                  <span class="ui-mac__count" [attr.aria-label]="countLabel()">
                    <dz-mac-swap [id]="current().toString()" className="ui-mac__count-now">
                      {{ countText() }}
                    </dz-mac-swap>
                    <span aria-hidden="true">/</span>
                    <dz-mac-swap [id]="count().toString()">{{ totalText() }}</dz-mac-swap>
                  </span>
                  <button
                    type="button"
                    class="ui-mac__step"
                    data-dir="next"
                    aria-label="Next version"
                    [disabled]="current() >= count() - 1"
                    (click)="pick(current() + 1)"
                  >
                    <dz-mac-glyph [d]="glyphs.next" [solid]="true" />
                  </button>
                </span>
              </span>
            </span>
          } @else if (key === "feedback") {
            <dz-mac-item
              keyName="up"
              [tip]="vote() === 'up' ? 'Thanks!' : 'Good response'"
              labelText="Good response"
              [pressed]="vote() === 'up'"
              (onClick)="good()"
            >
              <span class="ui-mac__icon ui-mac__thumb">
                <dz-mac-glyph [d]="glyphs.thumb" [solid]="true" />
              </span>
            </dz-mac-item>
            <dz-mac-item
              keyName="down"
              tip="Bad response"
              labelText="Bad response"
              [pressed]="vote() === 'down'"
              [expanded]="open()"
              [controls]="feedbackId"
              (onClick)="bad()"
            >
              <span class="ui-mac__icon ui-mac__thumb">
                <dz-mac-glyph [d]="glyphs.thumb" [solid]="true" />
              </span>
            </dz-mac-item>
          } @else {
            <dz-mac-item
              keyName="speak"
              [tip]="playing() ? 'Stop' : 'Read aloud'"
              [labelText]="playing() ? 'Stop reading' : 'Read aloud'"
              [pressed]="playing()"
              (onClick)="toggleSpeak()"
            >
              <span class="ui-mac__icon ui-mac__morph">
                <span class="ui-mac__layer" [attr.data-on]="playing() ? null : ''">
                  <svg viewBox="0 0 16 16" class="ui-mac__glyph" aria-hidden="true">
                    <path
                      class="ui-mac__fill"
                      d="M7.4 3.2a.6.6 0 0 1 1 .46v8.68a.6.6 0 0 1-1 .46L4.6 10.5H3A1.5 1.5 0 0 1 1.5 9V7A1.5 1.5 0 0 1 3 5.5h1.6l2.8-2.3Z"
                    />
                    <path d="M10.6 6.2a2.6 2.6 0 0 1 0 3.6M12.4 4.4a5.2 5.2 0 0 1 0 7.2" />
                  </svg>
                </span>
                <span class="ui-mac__layer ui-mac__eq" [attr.data-on]="playing() ? '' : null">
                  <i></i>
                  <i></i>
                  <i></i>
                  <i></i>
                </span>
              </span>
            </dz-mac-item>
          }
        }
      </div>
      @if (keys().includes("feedback")) {
        <div
          [id]="feedbackId"
          class="ui-mac__fold"
          [attr.data-open]="open() ? '' : null"
          [attr.inert]="open() ? null : ''"
        >
          <div class="ui-mac__clip">
            <div
              class="ui-mac__panel"
              role="group"
              [attr.aria-labelledby]="askId"
              (keydown)="onPanelKeydown($event)"
            >
              <div class="ui-mac__panel-head">
                <span [id]="askId" class="ui-mac__ask">What went wrong?</span>
                <button
                  type="button"
                  class="ui-mac__close"
                  aria-label="Close feedback"
                  (click)="closeFeedback()"
                >
                  <dz-mac-glyph [d]="glyphs.close" />
                </button>
              </div>
              <div class="ui-mac__chips">
                @for (entry of reasons(); track $index) {
                  <button
                    type="button"
                    class="ui-mac__chip"
                    [attr.aria-pressed]="reason() === entry ? 'true' : 'false'"
                    [disabled]="sent()"
                    [title]="entry"
                    dir="auto"
                    (click)="toggleReason(entry)"
                  >
                    {{ entry }}
                  </button>
                }
                <button
                  type="button"
                  class="ui-mac__send"
                  [attr.data-sent]="sent() ? '' : null"
                  [disabled]="!reason()"
                  [attr.aria-disabled]="sent() ? 'true' : null"
                  (click)="submitFeedback()"
                >
                  <dz-mac-swap [id]="sent() ? 'sent' : 'send'">
                    @if (sent()) {
                      <dz-mac-glyph [d]="glyphs.tick" />
                      Thanks!
                    } @else {
                      Send
                    }
                  </dz-mac-swap>
                </button>
              </div>
              @if (reasons().includes("Other")) {
                <div
                  class="ui-mac__fold"
                  [attr.data-open]="reason() === 'Other' && !sent() ? '' : null"
                  [attr.inert]="reason() !== 'Other' || sent() ? '' : null"
                >
                  <div class="ui-mac__clip">
                    <input
                      class="ui-mac__input"
                      [value]="other()"
                      placeholder="Tell us more (optional)"
                      dir="auto"
                      aria-label="What went wrong, in your words"
                      (input)="other.set($any($event.target).value)"
                      (keydown)="onOtherKeydown($event)"
                    />
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      }
      <span class="ui-mac__sr" aria-live="polite">{{ announce() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageActions {
  private readonly elementRef: ElementRef<HTMLElement>;

  readonly text = input<string>();
  readonly actions = input<MessageActionKey[]>(DEFAULT_ACTIONS);
  readonly versions = input<number | string[]>();
  readonly version = input<number>();
  readonly defaultVersion = input<number>();
  readonly regenerating = input(false);
  readonly reasons = input<string[]>(DEFAULT_REASONS);
  readonly speaking = input<boolean>();
  readonly speakDuration = input<number>();
  readonly quiet = input(true);
  readonly label = input("Message actions");
  readonly className = input("");

  readonly onVersionChange = output<number>();
  readonly onCopy = output<string | undefined>();
  readonly onRegenerate = output<void>();
  readonly onFeedback = output<{ kind: FeedbackKind | null; reason?: string }>();
  readonly onSpeak = output<boolean>();

  protected readonly glyphs = GLYPHS;
  private readonly sequence = (uid += 1);
  protected readonly feedbackId = `dz-mac-${this.sequence}-feedback`;
  protected readonly askId = `dz-mac-${this.sequence}-ask`;

  protected readonly keys = computed<MessageActionKey[]>(() => {
    const list = this.actions();
    return Array.isArray(list)
      ? [...new Set(list)].filter((key) => DEFAULT_ACTIONS.includes(key))
      : DEFAULT_ACTIONS;
  });

  protected readonly count = computed(() => {
    const versions = this.versions();
    const raw =
      typeof versions === "number" ? versions : Array.isArray(versions) ? versions.length : 1;
    return Math.max(1, clampIndex(raw, 1));
  });

  protected readonly internal = signal(0);
  protected readonly known = signal<number | null>(null);
  protected readonly vote = signal<FeedbackKind | null>(null);
  protected readonly open = signal(false);
  protected readonly reason = signal<string | null>(null);
  protected readonly other = signal("");
  protected readonly sent = signal(false);
  protected readonly announce = signal("");
  protected readonly copiedAt = signal(0);
  protected readonly spins = signal(0);
  protected readonly playingSelf = signal(false);

  protected readonly current = computed(() =>
    Math.min(this.count() - 1, Math.max(0, clampIndex(this.version(), this.internal()))),
  );
  protected readonly playing = computed(() => this.speaking() ?? this.playingSelf());
  protected readonly active = computed(
    () => !!this.copiedAt() || this.open() || this.playing() || this.regenerating(),
  );
  protected readonly countText = computed(() => formatCount(this.current() + 1));
  protected readonly totalText = computed(() => formatCount(this.count()));
  protected readonly countLabel = computed(
    () => `Version ${formatCount(this.current() + 1)} of ${formatCount(this.count())}`,
  );
  protected readonly rootClass = computed(() => cn("ui-mac", this.className()));

  private readonly words = computed(() => {
    const text = this.text();
    return text ? text.trim().split(/\s+/).length : 0;
  });
  private readonly duration = computed(() => {
    const given = this.speakDuration();
    return typeof given === "number" && given > 0 ? given : Math.max(2600, this.words() * 380);
  });

  constructor() {
    this.elementRef = inject(ElementRef);

    effect(() => {
      const next = this.count();
      const previous = this.known();
      if (previous === null) {
        this.internal.set(
          Math.min(next - 1, Math.max(0, clampIndex(this.defaultVersion(), next - 1))),
        );
        this.known.set(next);
        return;
      }
      if (next === previous) return;
      if (next > previous) {
        this.internal.set(next - 1);
        this.vote.set(null);
        this.open.set(false);
      }
      this.known.set(next);
    });

    effect((onCleanup) => {
      if (!this.copiedAt()) return;
      const timer = window.setTimeout(() => this.copiedAt.set(0), 1600);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      if (!this.sent()) return;
      const timer = window.setTimeout(() => this.open.set(false), reducedMotion() ? 1200 : 1500);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const speaking = this.speaking();
      if (speaking !== undefined || !this.playingSelf()) return;
      const timer = window.setTimeout(() => {
        this.playingSelf.set(false);
        this.onSpeak.emit(false);
        this.say("Finished reading");
      }, this.duration());
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected say(message: string): void {
    this.announce.update((value) => (value === message ? `${message} ` : message));
  }

  protected copy(): void {
    const text = this.text();
    try {
      if (text !== undefined) navigator.clipboard?.writeText(text).catch(() => {});
    } catch {
      // clipboard unavailable
    }
    this.onCopy.emit(text);
    this.copiedAt.set(Date.now());
    this.say("Copied");
  }

  protected regenerate(): void {
    this.spins.update((value) => value + 1);
    this.onRegenerate.emit();
    this.say("Regenerating");
  }

  protected good(): void {
    if (this.vote() === "up") {
      this.vote.set(null);
      this.onFeedback.emit({ kind: null });
      return;
    }
    this.vote.set("up");
    this.open.set(false);
    this.onFeedback.emit({ kind: "up" });
    this.say("Marked as good response");
  }

  protected bad(): void {
    if (this.vote() === "down") {
      this.vote.set(null);
      this.open.set(false);
      this.onFeedback.emit({ kind: null });
      return;
    }
    this.vote.set("down");
    this.open.set(true);
    this.sent.set(false);
    this.reason.set(null);
    this.other.set("");
    this.onFeedback.emit({ kind: "down" });
    this.say("Marked as bad response. Tell us what went wrong below");
  }

  protected submitFeedback(): void {
    const picked = this.reason();
    if (!picked || this.sent()) return;
    this.onFeedback.emit({
      kind: "down",
      reason: picked === "Other" ? this.other().trim() || "Other" : picked,
    });
    this.sent.set(true);
    this.say("Thanks for the feedback");
  }

  protected toggleReason(entry: string): void {
    this.reason.update((current) => (current === entry ? null : entry));
  }

  protected closeFeedback(): void {
    this.open.set(false);
    const root = this.elementRef.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>(".ui-mac__btn--down")?.focus();
  }

  protected onPanelKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.stopPropagation();
      this.closeFeedback();
    }
  }

  protected onOtherKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter") this.submitFeedback();
  }

  protected toggleSpeak(): void {
    const next = !this.playing();
    if (this.speaking() === undefined) this.playingSelf.set(next);
    this.onSpeak.emit(next);
    this.say(next ? "Reading aloud" : "Stopped reading");
  }

  protected pick(index: number): void {
    const next = Math.min(this.count() - 1, Math.max(0, index));
    if (next === this.current()) return;
    if (this.version() === undefined) this.internal.set(next);
    this.onVersionChange.emit(next);
    this.say(`Version ${formatCount(next + 1)} of ${formatCount(this.count())}`);
  }
}
