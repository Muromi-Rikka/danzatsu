import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from "@angular/core";
import type { Signal } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { DomSanitizer } from "@angular/platform-browser";
import type { SafeHtml } from "@angular/platform-browser";
import { Button } from "@danzatsu/agent-ui-angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import "@danzatsu/agent-ui-core/css/tool-call-card/tool-call-card.css";

export type ToolCallStatus = "running" | "success" | "error";

export interface ToolCallCardProps {
  name: string;
  status: ToolCallStatus;
  summary?: TemplateRef<unknown> | string;
  icon?: TemplateRef<unknown> | null;
  args?: unknown;
  result?: unknown;
  error?: string;
  startedAt?: number;
  duration?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  openOnError?: boolean;
  onRetry?: () => void;
  maxCodeHeight?: number;
  className?: string;
}

export interface ToolCallGroupProps {
  children?: unknown;
  label?: string;
  runningLabel?: string;
  duration?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

const OPEN_MAX = 640;
let nextId = 0;

/** 0.4s, 12.3s, 2m 05s – the live timer shows tenths below a minute. */
function formatElapsed(ms: number, live: boolean): string {
  if (!live && ms < 1000) return `${Math.max(1, Math.round(ms))}ms`;
  if (ms < 60_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)}s`;
  return formatDuration(ms);
}

/** Live ms while running, the final value after. accumulate adds up several running stretches. */
function useStopwatch(
  running: () => boolean,
  startedAt: () => number | undefined,
  accumulate = false,
): Signal<number | null> {
  const ms = signal<number | null>(null);
  let start: number | null = null;
  let base = 0;

  effect((onCleanup) => {
    if (!running()) {
      if (start !== null) {
        base += Date.now() - start;
        start = null;
        ms.set(base);
      }
      return;
    }
    if (!accumulate) base = 0;
    start = startedAt() ?? Date.now();
    const tick = () => ms.set(base + Date.now() - (start ?? Date.now()));
    tick();
    const timer = window.setInterval(tick, 100);
    onCleanup(() => window.clearInterval(timer));
  });

  return ms;
}

function toText(value: unknown): { text: string; json: boolean } {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return { text: JSON.stringify(JSON.parse(trimmed), null, 2), json: true };
      } catch {
        // not JSON – shown as plain text
      }
    }
    return { text: value, json: false };
  }
  try {
    const text = JSON.stringify(value, null, 2);
    return text === undefined ? { text: String(value), json: false } : { text, json: true };
  } catch {
    return { text: String(value), json: false };
  }
}

const TOKEN =
  /("(?:[^"\\]|\\.)*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

interface Token {
  text: string;
  kind: "key" | "str" | "lit" | "num" | null;
}

const KIND_CLASS = {
  key: "ui-tclc__t-key",
  str: "ui-tclc__t-str",
  lit: "ui-tclc__t-lit",
  num: "ui-tclc__t-num",
} as const;

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Strings (keys when followed by a colon), literals and numbers – everything else stays punctuation. */
function highlight(text: string): Token[] {
  const out: Token[] = [];
  const re = new RegExp(TOKEN.source, "g");
  let last = 0;
  let match = re.exec(text);
  while (match) {
    if (match.index > last) out.push({ text: text.slice(last, match.index), kind: null });
    if (match[1] && match[2]) {
      out.push({ text: match[1], kind: "key" }, { text: match[2], kind: null });
    } else {
      const kind = match[1] ? "str" : /^[tfn]/.test(match[0]) ? "lit" : "num";
      out.push({ text: match[0], kind });
    }
    last = match.index + match[0].length;
    match = re.exec(text);
  }
  if (last < text.length) out.push({ text: text.slice(last), kind: null });
  return out;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and non-secure contexts
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    area.remove();
    return ok;
  }
}

@Component({
  selector: "dz-tclc-copy",
  imports: [Button],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <dz-button
      [unstyled]="true"
      type="button"
      className="ui-tclc__copy"
      [dataCopied]="copied() ? '' : undefined"
      [ariaLabel]="copied() ? 'Copied' : 'Copy ' + label()"
      [title]="copied() ? 'Copied' : 'Copy ' + label()"
      (onAction)="copy()"
    >
      <svg class="ui-tclc__copy-icon" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="2" />
        <path
          d="M10.5 3.75v-.25A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h.25"
        />
      </svg>
      <svg class="ui-tclc__copy-done" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength="1" />
      </svg>
    </dz-button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CopyButton {
  readonly text = input.required<string>();
  readonly label = input.required<string>();
  protected readonly copied = signal(false);

  constructor() {
    effect((onCleanup) => {
      if (!this.copied()) return;
      const timer = window.setTimeout(() => this.copied.set(false), 1400);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected async copy(): Promise<void> {
    if (await copyText(this.text())) this.copied.set(true);
  }
}

@Component({
  selector: "dz-tclc-code",
  imports: [CopyButton],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div class="ui-tclc__section">
      <div class="ui-tclc__section-head">
        <span class="ui-tclc__label">{{ label() }}</span>
        <dz-tclc-copy [text]="content().text" [label]="labelLower()" />
      </div>
      <pre
        #pre
        class="ui-tclc__code"
        [attr.data-capped]="capped() && !full() ? 'true' : null"
        [attr.data-scroll]="capped() && full() && height() > openMax ? 'true' : null"
        [attr.style]="maxHeightText()"
      ><code [innerHTML]="trusted()"></code></pre>
      @if (capped()) {
        <button
          type="button"
          class="ui-tclc__more"
          [attr.aria-expanded]="full() ? 'true' : 'false'"
          (click)="full.set(!full())"
        >
          {{ full() ? "Show less" : "Show all" }}
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CodeSection {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly preRef = viewChild<ElementRef<HTMLPreElement>>("pre");

  readonly label = input.required<string>();
  readonly value = input.required<unknown>();
  readonly cap = input.required<number>();
  protected readonly openMax = OPEN_MAX;
  protected readonly full = signal(false);
  protected readonly height = signal(0);

  protected readonly content = computed(() => toText(this.value()));
  protected readonly tokens = computed(() =>
    this.content().json ? highlight(this.content().text) : [],
  );
  protected readonly labelLower = computed(() => this.label().toLowerCase());
  protected readonly capped = computed(() => this.height() > this.cap() + 24);
  protected readonly trusted = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(
      this.tokens()
        .map((token) =>
          token.kind
            ? `<span class="${KIND_CLASS[token.kind]}">${escapeHtml(token.text)}</span>`
            : escapeHtml(token.text),
        )
        .join("") || escapeHtml(this.content().text),
    ),
  );
  protected readonly maxHeightText = computed(() => {
    if (!this.capped()) return null;
    const height = this.full() ? Math.min(this.height(), OPEN_MAX) : this.cap();
    return `max-height: ${height}px;`;
  });

  constructor() {
    effect((onCleanup) => {
      const element = this.preRef()?.nativeElement;
      const inner = element?.firstElementChild as HTMLElement | null | undefined;
      if (!element || !inner) return;
      const measure = () => this.height.set(element.scrollHeight);
      measure();
      if (typeof ResizeObserver !== "function") return;
      const observer = new ResizeObserver(measure);
      observer.observe(inner);
      onCleanup(() => observer.disconnect());
    });
  }
}

@Component({
  selector: "dz-tool-call-card",
  imports: [CodeSection, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-status]="status()"
      [attr.data-open]="shown() ? 'true' : null"
    >
      <span class="ui-tclc-sr" role="status" aria-live="polite">{{ announce() }}</span>

      <button
        type="button"
        class="ui-tclc__head"
        [attr.aria-expanded]="shown() ? 'true' : 'false'"
        [attr.aria-controls]="id + '-body'"
        (click)="toggle()"
      >
        <span class="ui-tclc__icon" aria-hidden="true">
          @if (icon(); as iconTemplate) {
            <ng-container *ngTemplateOutlet="iconTemplate" />
          } @else {
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M10.2 2.4a3.5 3.5 0 0 0-4.3 4.6L2.6 10.3a1.4 1.4 0 0 0 2 2L7.9 9a3.5 3.5 0 0 0 4.6-4.3l-2 2-1.6-.4-.4-1.6 1.7-2.3Z"
              />
            </svg>
          }
        </span>
        <span class="ui-tclc__main">
          <code class="ui-tclc__name" [attr.title]="name()">{{ name() }}</code>
          @if (summaryTemplate(); as summaryRef) {
            <span class="ui-tclc__summary" dir="auto">
              <ng-container *ngTemplateOutlet="summaryRef" />
            </span>
          } @else if (summaryText() !== null) {
            <span class="ui-tclc__summary" dir="auto" [attr.title]="summaryText()">
              {{ summaryText() }}
            </span>
          }
        </span>
        @for (state of [status()]; track state) {
          <span class="ui-tclc__status">
            @if (state === "running") {
              <svg class="ui-tclc__spinner" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="6" />
                <path d="M8 2a6 6 0 0 1 6 6" />
              </svg>
            } @else if (state === "success") {
              <svg class="ui-tclc__ok" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="7" />
                <path d="M5.1 8.2 7.1 10.1 10.9 6" pathLength="1" />
              </svg>
            } @else {
              <svg class="ui-tclc__err" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="7" />
                <path d="M8 4.9v3.5M8 10.9v.1" />
              </svg>
            }
            <span class="ui-tclc__time">
              @if (state === "error") {
                Failed
              } @else if (ms() !== null) {
                {{ elapsed() }}
              }
            </span>
          </span>
        }
        <svg class="ui-tclc__chevron" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3.5 5.25 6 7.75l2.5-2.5" />
        </svg>
      </button>

      <div class="ui-tclc__body" [id]="id + '-body'" [attr.inert]="shown() ? null : ''">
        <div class="ui-tclc__clip">
          <div class="ui-tclc__sections">
            @if (status() === "error") {
              <div class="ui-tclc__error">
                <svg class="ui-tclc__err" viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="8" cy="8" r="7" />
                  <path d="M8 4.9v3.5M8 10.9v.1" />
                </svg>
                <p class="ui-tclc__error-text" dir="auto">
                  {{ error() ?? "The tool call failed." }}
                </p>
                @if (hasRetry()) {
                  <button type="button" class="ui-tclc__retry" (click)="onRetry.emit()">
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M2.75 8a5.25 5.25 0 1 0 1.6-3.77" />
                      <path d="M2.5 2.5v2.75h2.75" />
                    </svg>
                    Retry
                  </button>
                }
              </div>
            }
            @if (args() !== undefined) {
              <dz-tclc-code label="Arguments" [value]="args()" [cap]="maxCodeHeight()" />
            }
            @if (result() !== undefined) {
              <dz-tclc-code label="Result" [value]="result()" [cap]="maxCodeHeight()" />
            } @else if (status() === "running") {
              <div class="ui-tclc__section">
                <div class="ui-tclc__section-head">
                  <span class="ui-tclc__label">Result</span>
                </div>
                <p class="ui-tclc__pending">Waiting for result…</p>
              </div>
            }
            @if (args() === undefined && result() === undefined && status() === "success") {
              <p class="ui-tclc__pending">No arguments or result.</p>
            }
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolCallCard {
  readonly name = input.required<string>();
  readonly status = input.required<ToolCallStatus>();
  readonly summary = input<TemplateRef<unknown> | string>();
  readonly icon = input<TemplateRef<unknown> | null>(null);
  readonly args = input<any>();
  readonly result = input<any>();
  readonly error = input<string>();
  readonly startedAt = input<number>();
  readonly duration = input<number>();
  readonly defaultOpen = input(false);
  readonly open = input<boolean>();
  readonly openOnError = input(true);
  readonly maxCodeHeight = input(220);
  readonly className = input("");
  readonly onOpenChange = output<boolean>();
  readonly onRetry = output<void>();

  protected readonly id = `dz-tclc-${++nextId}`;
  private readonly localOpen = signal<boolean | null>(null);
  private prevStatus: ToolCallStatus | undefined;
  private autoOpened = false;

  private readonly measured = useStopwatch(
    () => this.status() === "running",
    () => this.startedAt(),
  );

  protected readonly shown = computed(() => {
    const controlled = this.open();
    if (controlled !== undefined) return controlled;
    const local = this.localOpen();
    if (local !== null) return local;
    return this.defaultOpen() || (this.openOnError() && this.status() === "error");
  });

  protected readonly ms = computed(() =>
    this.status() === "running" ? (this.measured() ?? 0) : (this.duration() ?? this.measured()),
  );
  protected readonly elapsed = computed(() =>
    this.ms() === null ? "" : formatElapsed(this.ms() ?? 0, this.status() === "running"),
  );
  protected readonly announce = computed(() => {
    const name = this.name();
    return this.status() === "running"
      ? `${name} running`
      : this.status() === "success"
        ? `${name} finished`
        : `${name} failed${this.error() ? `: ${this.error()}` : ""}`;
  });
  protected readonly rootClass = computed(() => cn("ui-tclc", this.className()));
  protected readonly summaryTemplate = computed(() =>
    this.summary() instanceof TemplateRef ? (this.summary() as TemplateRef<unknown>) : null,
  );
  protected readonly summaryText = computed(() =>
    typeof this.summary() === "string" ? (this.summary() as string) : null,
  );

  constructor() {
    // Open on failure, close again on the next run – only while nobody toggled it by hand
    effect(() => {
      const status = this.status();
      if (this.prevStatus === undefined) {
        this.prevStatus = status;
        this.autoOpened = this.open() === undefined && this.openOnError() && status === "error";
        return;
      }
      if (status === this.prevStatus) return;
      const previous = this.prevStatus;
      this.prevStatus = status;
      if (this.open() === undefined && this.openOnError()) {
        if (status === "error" && !untracked(() => this.shown())) {
          this.localOpen.set(true);
          this.autoOpened = true;
        } else if (previous === "error" && this.autoOpened) {
          this.localOpen.set(false);
          this.autoOpened = false;
        }
      }
    });
  }

  protected toggle(): void {
    this.autoOpened = false;
    this.setOpen(!this.shown());
  }

  protected hasRetry(): boolean {
    // Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here.
    const emitter = this.onRetry as unknown as { listeners: unknown[] | null };
    return (emitter.listeners?.length ?? 0) > 0;
  }

  private setOpen(next: boolean): void {
    if (this.open() === undefined) this.localOpen.set(next);
    this.onOpenChange.emit(next);
  }
}

@Component({
  selector: "dz-tool-call-group",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-running]="running() ? 'true' : null"
      [attr.data-open]="expanded() ? 'true' : null"
    >
      <span class="ui-tclc-sr" role="status" aria-live="polite">{{ announce() }}</span>

      <button
        type="button"
        class="ui-tclc-group__head"
        [attr.aria-expanded]="expanded() ? 'true' : 'false'"
        [attr.aria-controls]="id + '-list'"
        (click)="toggle()"
      >
        <span class="ui-tclc-group__stack" aria-hidden="true">
          @for (card of icons(); track $index) {
            <span class="ui-tclc__icon">
              @if (card.icon(); as iconTemplate) {
                <ng-container *ngTemplateOutlet="iconTemplate" />
              } @else {
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M10.2 2.4a3.5 3.5 0 0 0-4.3 4.6L2.6 10.3a1.4 1.4 0 0 0 2 2L7.9 9a3.5 3.5 0 0 0 4.6-4.3l-2 2-1.6-.4-.4-1.6 1.7-2.3Z"
                  />
                </svg>
              }
            </span>
          }
        </span>
        @for (state of [running() ? "busy" : "done"]; track state) {
          <span class="ui-tclc-group__title">
            <span
              [attr.class]="
                state === 'busy' ? 'ui-tclc-group__label ui-tclc__shine' : 'ui-tclc-group__label'
              "
              [attr.data-text]="title()"
            >
              {{ title() }}
            </span>
            @if (state === "done" && failed() > 0) {
              <span class="ui-tclc-group__failed">{{ "· " + failed() + " failed" }}</span>
            }
            @if (ms() !== null) {
              <span class="ui-tclc-group__time">{{ "· " + elapsed() }}</span>
            }
          </span>
        }
        <svg class="ui-tclc__chevron" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3.5 5.25 6 7.75l2.5-2.5" />
        </svg>
      </button>

      <div class="ui-tclc__body" [id]="id + '-list'" [attr.inert]="expanded() ? null : ''">
        <div class="ui-tclc__clip">
          <div class="ui-tclc-group__list"><ng-content /></div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolCallGroup {
  readonly label = input<string>();
  readonly runningLabel = input("Using tools…");
  readonly duration = input<number>();
  readonly defaultOpen = input(false);
  readonly open = input<boolean>();
  readonly className = input("");
  readonly onOpenChange = output<boolean>();

  protected readonly id = `dz-tclc-group-${++nextId}`;
  private readonly cards = contentChildren(ToolCallCard);
  private readonly localExpanded = signal<boolean | null>(null);
  private seeded = false;
  private initial = false;

  private readonly running = signal(false);
  private readonly failed = signal(0);
  private readonly since = signal<number | undefined>(undefined);
  private readonly measured = useStopwatch(
    () => this.running(),
    () => this.since(),
    true,
  );

  constructor() {
    // Content children receive their required inputs during the first render; reading
    // them from a computed during the parent's own CD throws NG0950. Track them after.
    afterRenderEffect(() => {
      const cards = this.cards();
      this.running.set(cards.some((card) => card.status() === "running"));
      this.failed.set(cards.filter((card) => card.status() === "error").length);
      let earliest: number | undefined;
      for (const card of cards) {
        const startedAt = card.startedAt();
        if (card.status() === "running" && startedAt !== null && startedAt !== undefined) {
          if (earliest === undefined || startedAt < earliest) earliest = startedAt;
        }
      }
      this.since.set(earliest);
    });
  }
  private readonly sum = computed(() => {
    const cards = this.cards();
    if (cards.length === 0) return null;
    let total = 0;
    for (const card of cards) {
      const duration = card.duration();
      if (duration === undefined) return null;
      total += duration;
    }
    return total;
  });

  protected readonly expanded = computed(() => {
    const controlled = this.open();
    if (controlled !== undefined) return controlled;
    const local = this.localExpanded();
    if (local !== null) return local;
    if (!this.seeded) {
      this.seeded = true;
      this.initial = this.defaultOpen();
    }
    return this.initial;
  });
  protected readonly ms = computed(() =>
    this.running() ? this.measured() : (this.duration() ?? this.sum() ?? this.measured()),
  );
  protected readonly elapsed = computed(() =>
    this.ms() === null ? "" : formatElapsed(this.ms() ?? 0, this.running()),
  );
  protected readonly count = computed(() => {
    const length = this.cards().length;
    return `Used ${formatCount(length)} ${length === 1 ? "tool" : "tools"}`;
  });
  protected readonly title = computed(() =>
    this.running() ? this.runningLabel() : (this.label() ?? this.count()),
  );
  protected readonly announce = computed(() => {
    const failed = this.failed();
    return this.running()
      ? this.runningLabel()
      : `${this.count()}${failed ? `, ${failed} failed` : ""}`;
  });
  protected readonly icons = computed(() => this.cards().slice(-3));
  protected readonly rootClass = computed(() => cn("ui-tclc-group", this.className()));

  protected toggle(): void {
    const next = !this.expanded();
    if (this.open() === undefined) this.localExpanded.set(next);
    this.onOpenChange.emit(next);
  }
}
