import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  input,
  output,
  signal,
} from "@angular/core";
import type { OnDestroy } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/context-window/context-window.css";

export interface ContextItem {
  id: string;
  label: string;
  tokens: number;
}

export interface ContextPart {
  id: string;
  label: string;
  tokens?: number;
  items?: ContextItem[];
  locked?: boolean;
  /** Share of the part's tokens the compacted summary keeps, 0..1. Default 0.3. */
  compact?: number;
  color?: string;
}

export interface ContextWindowProps {
  parts: ContextPart[];
  limit: number;
  title?: string;
  model?: string;
  modelIcon?: TemplateRef<unknown>;
  onRemoveItem?: (partId: string, itemId: string) => void;
  onCompact?: (partId: string) => void | Promise<void>;
  action?: { label: string; onClick: () => void };
  warnAt?: number;
  cells?: number;
  columns?: number;
  className?: string;
}

type Tone = "ok" | "warn" | "full";

interface SizedEntry {
  part: ContextPart;
  index: number;
  own: number;
  items: ContextItem[] | undefined;
  tokens: number;
  color: string;
}

interface Cell {
  part: number | null;
  key: string;
}

type PieceKind = "text" | "bold" | "span";

interface CaptionPiece {
  kind: PieceKind;
  text: string;
  className?: string;
  dataText?: string;
  dir?: "auto";
}

interface CaptionContent {
  id: string;
  tone?: Tone;
  pieces: CaptionPiece[];
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(emitter: unknown): boolean {
  if (typeof emitter !== "object" || emitter === null || !("listeners" in emitter)) return false;
  const listeners = emitter.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

const COLORS = [
  "var(--ui-cwc-c1)",
  "var(--ui-cwc-c2)",
  "var(--ui-cwc-c3)",
  "var(--ui-cwc-c4)",
  "var(--ui-cwc-c5)",
  "var(--ui-cwc-c6)",
] as const;

const itemKey = (partId: string, itemId: string) => `${partId}:${itemId}`;

/** Token figure in the chunk's style: 175600 → "175.6K", 200000 → "200.0K". */
function tokenFigure(n: number): string {
  const value = Math.max(0, Number.isFinite(n) ? n : 0);
  if (value >= 999_950_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 999_950) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return `${Math.round(value)}`;
}

/** Same label without the pointless ".0": 200000 → "200K". */
function tokenShort(n: number): string {
  return tokenFigure(n).replace(/\.0(?=[KMB]$)/, "");
}

/** Locale-grouped tokens, for titles: 12800 → "12,800". */
const tokenCount = (n: number) =>
  Math.round(Number.isFinite(n) ? Math.max(0, n) : 0).toLocaleString("en-US");

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function delay(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, ms);
  return promise;
}

function narrowColumns(columns: number): number {
  return Math.max(8, Math.round((columns * 2) / 3));
}

/** Cross-fades one caption for the next, keyed by id (percent changes do not roll). */
@Component({
  selector: "dz-cwc-swap",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-cwc__swap">
      @if (out(); as gone) {
        <span
          class="ui-cwc__swap-item"
          data-out
          [attr.data-tone]="gone.tone ?? null"
          aria-hidden="true"
        >
          @for (piece of gone.pieces; track $index) {
            @switch (piece.kind) {
              @case ("bold") {
                <b [attr.dir]="piece.dir ?? null">{{ piece.text }}</b>
              }
              @case ("span") {
                <span
                  [attr.class]="piece.className ?? null"
                  [attr.data-text]="piece.dataText ?? null"
                  >{{ piece.text }}</span
                >
              }
              @default {
                {{ piece.text }}
              }
            }
          }
        </span>
      }
      <span class="ui-cwc__swap-item" [attr.data-tone]="current().tone ?? null">
        @for (piece of current().pieces; track $index) {
          @switch (piece.kind) {
            @case ("bold") {
              <b [attr.dir]="piece.dir ?? null">{{ piece.text }}</b>
            }
            @case ("span") {
              <span
                [attr.class]="piece.className ?? null"
                [attr.data-text]="piece.dataText ?? null"
                >{{ piece.text }}</span
              >
            }
            @default {
              {{ piece.text }}
            }
          }
        }
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ContextSwapText {
  readonly id = input.required<string>();
  readonly tone = input<Tone>();
  readonly pieces = input<CaptionPiece[]>([]);

  protected readonly current = signal<CaptionContent>({ id: "", pieces: [] });
  protected readonly out = signal<CaptionContent | null>(null);

  constructor() {
    let previous: CaptionContent | undefined;
    effect((onCleanup) => {
      const id = this.id();
      const tone = this.tone();
      const pieces = this.pieces();
      if (previous === undefined) {
        previous = { id, tone, pieces };
        this.current.set(previous);
        return;
      }
      if (previous.id !== id) {
        const gone = previous;
        previous = { id, tone, pieces };
        this.out.set(gone);
        this.current.set(previous);
        const timer = window.setTimeout(() => this.out.set(null), 260);
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      previous = { id, tone, pieces };
      this.current.set(previous);
    });
  }
}

@Component({
  selector: "dz-context-window",
  imports: [NgTemplateOutlet, ContextSwapText],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      [attr.class]="rootClass()"
      role="group"
      [attr.aria-labelledby]="titleId"
      [attr.data-level]="level()"
      (pointerleave)="hot.set(null)"
    >
      <div class="ui-cwc__card">
        <div class="ui-cwc__head">
          <span [attr.id]="titleId" class="ui-cwc__title" [attr.title]="title()" dir="auto">{{
            title()
          }}</span>
          @if (model()) {
            <span class="ui-cwc__model" [attr.title]="model()">
              @if (modelIcon(); as icon) {
                <span class="ui-cwc__model-icon">
                  <ng-container *ngTemplateOutlet="icon" />
                </span>
              }
              <span>{{ model() }}</span>
            </span>
          }
        </div>
        <div class="ui-cwc__figure">
          <span class="ui-cwc__big" aria-hidden="true">{{ figureText() }}</span>
          <span class="ui-cwc__of" aria-hidden="true">
            <dz-cwc-swap
              [id]="ofCaption().id"
              [tone]="ofCaption().tone"
              [pieces]="ofCaption().pieces"
            />
          </span>
          <span class="ui-cwc__pill" aria-hidden="true">{{ percentage() }}</span>
          <span class="ui-cwc__sr">{{ srText() }}</span>
        </div>
        <div
          class="ui-cwc__field"
          aria-hidden="true"
          [attr.data-hot]="hot() ? '' : null"
          [attr.style]="fieldStyle()"
        >
          @for (cell of field(); track cell.key) {
            @let entry = entryAt(cell.part);
            <span
              class="ui-cwc__cell"
              [attr.data-free]="entry ? null : ''"
              [attr.data-on]="entry && hot() === entry.part.id ? '' : null"
              [attr.data-busy]="entry && busy() === entry.part.id ? '' : null"
              [attr.style]="cellStyle(entry, $index)"
              (pointerenter)="pointCell($event, cell.part)"
            ></span>
          }
        </div>
        <ul class="ui-cwc__parts">
          @for (entry of sized(); track entry.part.id) {
            @let foldId = autoId + "-" + entry.part.id;
            @let isOpen = expanded() === entry.part.id;
            @let compacted = isCompacted(entry);
            @let showCompact =
              hasCompact(entry.part) &&
              !entry.part.locked &&
              (!compacted || leaver()?.id === entry.part.id);
            <li
              class="ui-cwc__part"
              [attr.data-hot]="hot() === entry.part.id ? '' : null"
              [attr.data-dim]="hot() && hot() !== entry.part.id ? '' : null"
              (pointerenter)="pointPart($event, entry.part.id)"
            >
              <div class="ui-cwc__row">
                @if (entry.part.items) {
                  <button
                    type="button"
                    class="ui-cwc__main"
                    [attr.aria-expanded]="isOpen"
                    [attr.aria-controls]="foldId"
                    (click)="toggle(entry.part.id)"
                    (focus)="hot.set(entry.part.id)"
                    (blur)="hot.set(null)"
                  >
                    <span
                      class="ui-cwc__swatch"
                      [attr.style]="swatchStyle(entry.color)"
                      aria-hidden="true"
                    ></span>
                    <span class="ui-cwc__label" [attr.title]="entry.part.label">
                      <span class="ui-cwc__label-text" dir="auto">{{ entry.part.label }}</span>
                      <span class="ui-cwc__open" [attr.data-open]="isOpen ? '' : null">
                        <svg
                          class="ui-cwc__chevron"
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="m5 6.75 3 3 3-3"
                            stroke="currentColor"
                            stroke-width="1.1"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                      </span>
                    </span>
                    @if (showCompact) {
                      <button
                        type="button"
                        class="ui-cwc__compact"
                        [attr.aria-label]="
                          compacted
                            ? entry.part.label + ' is compacted'
                            : 'Compact ' + entry.part.label
                        "
                        [attr.data-busy]="busy() === entry.part.id ? '' : null"
                        [attr.data-done]="compacted ? '' : null"
                        [attr.data-leaving]="
                          leaver()?.id === entry.part.id && leaver()!.leaving ? '' : null
                        "
                        [disabled]="busy() !== null || entry.tokens === 0 || compacted"
                        (click)="compact(entry.part)"
                      >
                        <span class="ui-cwc__compact-icon">
                          @if (busy() === entry.part.id) {
                            <span class="ui-cwc__spinner"></span>
                          } @else if (compacted) {
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 12 12"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M2.5 6.25 5 8.75l4.5-5.5"
                                stroke="currentColor"
                                stroke-width="1.1"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                              />
                            </svg>
                          } @else {
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 12 12"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M6 1.5v3m0 0L4.6 3.1M6 4.5l1.4-1.4M6 10.5v-3m0 0L4.6 8.9M6 7.5l1.4 1.4M2 6h8"
                                stroke="currentColor"
                                stroke-width="1.1"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                              />
                            </svg>
                          }
                        </span>
                        <span class="ui-cwc__compact-text">{{
                          compacted ? "Compacted" : "Compact"
                        }}</span>
                      </button>
                    }
                    <span
                      class="ui-cwc__value"
                      [attr.title]="tokenCount(entry.tokens) + ' tokens'"
                      >{{ partFigure(entry) }}</span
                    >
                  </button>
                } @else {
                  <div class="ui-cwc__main">
                    <span
                      class="ui-cwc__swatch"
                      [attr.style]="swatchStyle(entry.color)"
                      aria-hidden="true"
                    ></span>
                    <span class="ui-cwc__label" [attr.title]="entry.part.label">
                      <span class="ui-cwc__label-text" dir="auto">{{ entry.part.label }}</span>
                    </span>
                    @if (showCompact) {
                      <button
                        type="button"
                        class="ui-cwc__compact"
                        [attr.aria-label]="
                          compacted
                            ? entry.part.label + ' is compacted'
                            : 'Compact ' + entry.part.label
                        "
                        [attr.data-busy]="busy() === entry.part.id ? '' : null"
                        [attr.data-done]="compacted ? '' : null"
                        [attr.data-leaving]="
                          leaver()?.id === entry.part.id && leaver()!.leaving ? '' : null
                        "
                        [disabled]="busy() !== null || entry.tokens === 0 || compacted"
                        (click)="compact(entry.part)"
                      >
                        <span class="ui-cwc__compact-icon">
                          @if (busy() === entry.part.id) {
                            <span class="ui-cwc__spinner"></span>
                          } @else if (compacted) {
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 12 12"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M2.5 6.25 5 8.75l4.5-5.5"
                                stroke="currentColor"
                                stroke-width="1.1"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                              />
                            </svg>
                          } @else {
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 12 12"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M6 1.5v3m0 0L4.6 3.1M6 4.5l1.4-1.4M6 10.5v-3m0 0L4.6 8.9M6 7.5l1.4 1.4M2 6h8"
                                stroke="currentColor"
                                stroke-width="1.1"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                              />
                            </svg>
                          }
                        </span>
                        <span class="ui-cwc__compact-text">{{
                          compacted ? "Compacted" : "Compact"
                        }}</span>
                      </button>
                    }
                    <span
                      class="ui-cwc__value"
                      [attr.title]="tokenCount(entry.tokens) + ' tokens'"
                      >{{ partFigure(entry) }}</span
                    >
                  </div>
                }
              </div>
              @if (entry.part.items) {
                <div
                  [attr.id]="foldId"
                  class="ui-cwc__fold"
                  [attr.data-open]="isOpen ? '' : null"
                  [attr.inert]="isOpen ? null : ''"
                >
                  <div class="ui-cwc__clip">
                    <ul class="ui-cwc__items">
                      @if ((entry.items ?? []).length === 0) {
                        <li class="ui-cwc__empty">Nothing attached</li>
                      } @else {
                        @for (item of entry.items ?? []; track item.id) {
                          <li
                            class="ui-cwc__fold ui-cwc__fold--item"
                            [attr.data-open]="
                              leavingItems()[itemKey(entry.part.id, item.id)] ? null : ''
                            "
                          >
                            <div class="ui-cwc__clip">
                              <div class="ui-cwc__item">
                                <span
                                  class="ui-cwc__item-label"
                                  [attr.title]="item.label"
                                  dir="auto"
                                  >{{ item.label }}</span
                                >
                                <span
                                  class="ui-cwc__item-value"
                                  [attr.title]="tokenCount(item.tokens) + ' tokens'"
                                  >{{ tokenFigure(item.tokens) }}</span
                                >
                                <button
                                  type="button"
                                  class="ui-cwc__remove"
                                  [attr.aria-label]="'Remove ' + item.label"
                                  (click)="remove(entry.part.id, item.id)"
                                >
                                  <svg
                                    width="16"
                                    height="16"
                                    viewBox="0 0 16 16"
                                    fill="none"
                                    aria-hidden="true"
                                  >
                                    <path
                                      d="m5 5 6 6m0-6-6 6"
                                      stroke="currentColor"
                                      stroke-width="1.1"
                                      stroke-linecap="round"
                                      stroke-linejoin="round"
                                    />
                                  </svg>
                                </button>
                              </div>
                            </div>
                          </li>
                        }
                      }
                    </ul>
                  </div>
                </div>
              }
            </li>
          }
        </ul>
      </div>
      <div class="ui-cwc__foot">
        <span class="ui-cwc__caption" aria-live="polite">
          <dz-cwc-swap [id]="caption().id" [tone]="caption().tone" [pieces]="caption().pieces" />
        </span>
        @if (action(); as act) {
          <button
            type="button"
            class="ui-cwc__action"
            [attr.title]="act.label"
            (click)="act.onClick()"
          >
            <span class="ui-cwc__action-label">{{ act.label }}</span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3.5 8h9M9 4.5 12.5 8 9 11.5"
                stroke="currentColor"
                stroke-width="1.1"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextWindow implements OnDestroy {
  readonly parts = input<ContextPart[]>([]);
  readonly limit = input(0);
  readonly title = input("Context window");
  readonly model = input<string>();
  readonly modelIcon = input<TemplateRef<unknown> | null>(null);
  readonly action = input<{ label: string; onClick: () => void }>();
  readonly warnAt = input(0.8);
  readonly cells = input(216);
  readonly columns = input(36);
  readonly className = input("");
  readonly onRemoveItem = output<{ partId: string; itemId: string }>();
  readonly onCompact = output<string>();

  private static seq = 0;
  /** Stable per-instance id prefix, the Angular stand-in for React's useId. */
  protected readonly autoId = `dz-cwc-${++ContextWindow.seq}`;
  protected readonly titleId = `${this.autoId}-title`;
  private mounted = true;

  private readonly removed = signal<Record<string, boolean>>({});
  private readonly shrunk = signal<Record<string, number>>({});
  private readonly leavingItems = signal<Record<string, boolean>>({});
  protected readonly busy = signal<string | null>(null);
  protected readonly expanded = signal<string | null>(null);
  protected readonly hot = signal<string | null>(null);
  private readonly note = signal<{ id: number; amount: number } | null>(null);
  private readonly leaver = signal<{ id: string; leaving: boolean } | null>(null);
  private readonly pending = signal<{ id: string; before: number } | null>(null);
  private readonly shown = signal<Record<string, number>>({});
  private latest: Record<string, number> = {};
  private frame = 0;

  protected readonly itemized = computed<Record<string, ContextItem[] | undefined>>(() => {
    const delegate = hasListeners(this.onRemoveItem);
    const removed = this.removed();
    return Object.fromEntries(
      this.parts().map((part) => [
        part.id,
        part.items?.filter((item) => delegate || !removed[itemKey(part.id, item.id)]),
      ]),
    );
  });

  protected readonly sized = computed<SizedEntry[]>(() => {
    const itemized = this.itemized();
    return this.parts().map((part, index) => {
      const items = itemized[part.id];
      const own = items ? items.reduce((sum, item) => sum + item.tokens, 0) : (part.tokens ?? 0);
      const shrunkTo = this.shrunk()[part.id];
      const delegate = hasListeners(this.onCompact);
      const tokens = shrunkTo !== undefined && !delegate ? Math.min(own, shrunkTo) : own;
      return {
        part,
        index,
        own,
        items,
        tokens,
        color: part.color ?? COLORS[index % COLORS.length] ?? COLORS[0],
      };
    });
  });

  protected readonly used = computed(() =>
    this.sized().reduce((sum, entry) => sum + entry.tokens, 0),
  );
  private readonly limitValue = computed(() =>
    Math.max(0, Number.isFinite(this.limit()) ? this.limit() : 0),
  );
  private readonly ratio = computed(() => {
    const limit = this.limitValue();
    return limit > 0 ? this.used() / limit : 0;
  });
  protected readonly level = computed<"ok" | Tone>(() =>
    this.ratio() >= 0.95 ? "full" : this.ratio() >= this.warnAt() ? "warn" : "ok",
  );
  private readonly left = computed(() => Math.max(0, this.limitValue() - this.used()));

  protected readonly field = computed<Cell[]>(() => {
    const cells = this.cells();
    const limit = this.limitValue();
    const sized = this.sized();
    const slots: Cell[] = Array.from({ length: cells }, (_, slot) => ({
      part: null,
      key: `slot-${slot}`,
    }));
    let before = 0;
    let cursor = 0;
    if (limit > 0) {
      sized.forEach((entry, index) => {
        before += entry.tokens;
        const end = Math.min(
          cells,
          Math.max(entry.tokens > 0 ? cursor + 1 : cursor, Math.round(before / (limit / cells))),
        );
        for (let slot = cursor; slot < end; slot += 1) {
          const cell = slots[slot];
          if (cell) cell.part = index;
        }
        cursor = end;
      });
    }
    return slots;
  });

  protected readonly hotEntry = computed<SizedEntry | null>(() => {
    const hot = this.hot();
    return hot ? (this.sized().find((entry) => entry.part.id === hot) ?? null) : null;
  });

  private readonly pendingTokens = computed(() => {
    const pending = this.pending();
    if (!pending) return 0;
    return this.sized().find((entry) => entry.part.id === pending.id)?.tokens ?? 0;
  });

  protected readonly ofCaption = computed<CaptionContent>(() => {
    const hotEntry = this.hotEntry();
    return {
      id: hotEntry ? hotEntry.part.id : "total",
      pieces: [
        {
          kind: "text",
          text: hotEntry ? hotEntry.part.label : `of ${tokenShort(this.limitValue())} tokens`,
        },
      ],
    };
  });

  protected readonly figureTarget = computed<Record<string, number>>(() => {
    const sized = this.sized();
    const hotEntry = this.hotEntry();
    const used = this.used();
    return {
      "#used": used,
      "#figure": hotEntry ? hotEntry.tokens : used,
      ...Object.fromEntries(sized.map((entry) => [entry.part.id, entry.tokens])),
    };
  });

  protected readonly caption = computed<CaptionContent>(() => {
    const busy = this.busy();
    const hotEntry = this.hotEntry();
    const note = this.note();
    const level = this.level();
    const limit = this.limitValue();
    if (busy) {
      return {
        id: "busy",
        pieces: [
          {
            kind: "span",
            text: "Compacting…",
            className: "ui-cwc__shimmer",
            dataText: "Compacting…",
          },
        ],
      };
    }
    if (hotEntry) {
      const share = hotEntry.tokens / limit;
      return {
        id: `hot-${hotEntry.part.id}`,
        pieces: [
          { kind: "bold", text: hotEntry.part.label, dir: "auto" },
          {
            kind: "span",
            text: ` · ${limit > 0 ? (share * 100).toFixed(share < 0.1 ? 0 : 1) : 0}% of the window`,
          },
        ],
      };
    }
    if (note) {
      return {
        id: `saved-${note.id}`,
        tone: "ok",
        pieces: [
          { kind: "text", text: "Saved " },
          { kind: "bold", text: tokenShort(note.amount) },
          { kind: "text", text: " tokens" },
        ],
      };
    }
    if (level !== "ok") {
      return {
        id: level,
        tone: level,
        pieces: [
          {
            kind: "text",
            text:
              level === "full"
                ? this.used() > limit
                  ? `${tokenShort(this.used() - limit)} over the limit`
                  : "Window is full"
                : `${tokenShort(this.left())} left`,
          },
        ],
      };
    }
    return { id: "rest", pieces: [{ kind: "text", text: `${tokenShort(this.left())} free` }] };
  });

  protected readonly rootClass = computed(() => cn("ui-cwc", this.className()));
  protected readonly fieldStyle = computed(() =>
    cssText({
      "--ui-cwc-cols": this.columns(),
      "--ui-cwc-cols-narrow": narrowColumns(this.columns()),
    }),
  );
  protected readonly tokenFigure = tokenFigure;
  protected readonly tokenShort = tokenShort;
  protected readonly tokenCount = tokenCount;
  protected readonly itemKey = itemKey;
  protected readonly figureText = computed(() =>
    tokenFigure(this.shown()["#figure"] ?? this.used()),
  );
  protected readonly percentage = computed(() => {
    const limit = this.limitValue();
    return limit > 0
      ? `${Math.round(((this.shown()["#used"] ?? this.used()) / limit) * 100)}%`
      : "0%";
  });
  protected readonly srText = computed(
    () =>
      `${tokenShort(this.used())} of ${tokenShort(this.limitValue())} tokens used, ${Math.round(
        this.ratio() * 100,
      )} percent`,
  );

  constructor() {
    // The chunk's 640 ms quartic glide between token figures.
    effect((onCleanup) => {
      const target = this.figureTarget();
      const from = { ...this.latest };
      const rest = Object.keys(target).every((id) => from[id] === target[id]);
      cancelAnimationFrame(this.frame);
      if (prefersReducedMotion() || rest) {
        this.latest = { ...target };
        this.shown.set({ ...target });
        return;
      }
      const started = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - started) / 640);
        const eased = 1 - (1 - progress) ** 4;
        const merged: Record<string, number> = {};
        for (const id in target) {
          const wanted = target[id] ?? 0;
          const base = from[id] ?? wanted;
          merged[id] = base + (wanted - base) * eased;
        }
        this.latest = merged;
        this.shown.set(merged);
        if (progress < 1) this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(this.frame));
    });

    // A compact button leaves a little after its check appears.
    effect((onCleanup) => {
      const leaver = this.leaver();
      if (!leaver) return;
      const timer = window.setTimeout(
        () => this.leaver.set(leaver.leaving ? null : { ...leaver, leaving: true }),
        leaver.leaving ? 420 : 1500,
      );
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const note = this.note();
      if (!note) return;
      const timer = window.setTimeout(() => this.note.set(null), 3200);
      onCleanup(() => window.clearTimeout(timer));
    });

    // A delegated compaction lands when the host's new figures arrive.
    effect(() => {
      const pending = this.pending();
      if (!pending) return;
      const tokens = this.pendingTokens();
      if (tokens >= pending.before) return;
      this.shrunk.update((previous) => ({ ...previous, [pending.id]: tokens }));
      this.note.set({ id: Date.now(), amount: pending.before - tokens });
      this.pending.set(null);
    });
  }

  ngOnDestroy(): void {
    this.mounted = false;
    cancelAnimationFrame(this.frame);
  }

  protected hasCompact(part: ContextPart): boolean {
    return Boolean(part.compact);
  }

  protected entryAt(index: number | null): SizedEntry | undefined {
    return index === null ? undefined : this.sized()[index];
  }

  protected partFigure(entry: SizedEntry): string {
    return tokenFigure(this.shown()[entry.part.id] ?? entry.tokens);
  }

  protected isCompacted(entry: SizedEntry): boolean {
    const limitTokens = this.shrunk()[entry.part.id];
    return limitTokens !== undefined && entry.tokens <= limitTokens;
  }

  protected swatchStyle(color: string): string {
    return cssText({ background: color });
  }

  protected cellStyle(entry: SizedEntry | undefined, index: number): string {
    const style: Record<string, string | number | undefined> = { "--i": index };
    if (entry) style["--ui-cwc-color"] = entry.color;
    return cssText(style);
  }

  protected pointCell(event: PointerEvent, index: number | null): void {
    if (event.pointerType !== "mouse") return;
    const entry = index === null ? null : this.sized()[index];
    this.hot.set(entry ? entry.part.id : null);
  }

  protected pointPart(event: PointerEvent, partId: string): void {
    if (event.pointerType !== "mouse") return;
    this.hot.set(partId);
  }

  protected toggle(partId: string): void {
    this.expanded.update((current) => (current === partId ? null : partId));
  }

  protected async compact(part: ContextPart): Promise<void> {
    if (this.busy()) return;
    this.busy.set(part.id);
    const before = this.sized().find((entry) => entry.part.id === part.id)?.tokens ?? 0;
    this.onCompact.emit(part.id);
    await delay(prefersReducedMotion() ? 0 : 1300);
    if (!this.mounted) return;
    this.busy.set(null);
    this.shrunk.update((previous) => ({ ...previous, [part.id]: before }));
    this.leaver.set({ id: part.id, leaving: false });
    if (hasListeners(this.onCompact)) {
      this.pending.set({ id: part.id, before });
      return;
    }
    const share = typeof part.compact === "number" ? part.compact : 0.3;
    const shrunkTokens = Math.round(before * share);
    this.shrunk.update((previous) => ({ ...previous, [part.id]: shrunkTokens }));
    this.note.set({ id: Date.now(), amount: before - shrunkTokens });
  }

  protected async remove(partId: string, itemId: string): Promise<void> {
    const key = itemKey(partId, itemId);
    this.leavingItems.update((previous) => ({ ...previous, [key]: true }));
    if (!prefersReducedMotion()) {
      await delay(240);
    }
    if (!this.mounted) return;
    this.leavingItems.update((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    if (hasListeners(this.onRemoveItem)) this.onRemoveItem.emit({ partId, itemId });
    else this.removed.update((previous) => ({ ...previous, [key]: true }));
  }
}
