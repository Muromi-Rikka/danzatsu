import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  afterNextRender,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from "@angular/core";
import { Button } from "@danzatsu/agent-ui-angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatTokens } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/context-compaction/context-compaction.css";

export type ContextEntryKind =
  | "system"
  | "tools"
  | "user"
  | "assistant"
  | "tool"
  | "file"
  | "summary";

export interface ContextApp {
  name: string;
  path?: string;
  icon?: TemplateRef<unknown>;
  color?: string;
  tile?: string;
}

export interface ContextEntry {
  id: string;
  kind: ContextEntryKind;
  label: string;
  tokens: number;
  replaces?: string[];
  before?: number;
  count?: number;
  apps?: ContextApp[];
  total?: number;
}

export interface ContextCompactionProps {
  entries: ContextEntry[];
  limit: number;
  threshold?: number;
  compacting?: readonly string[];
  title?: string;
  model?: string;
  onCompact?: () => void;
  rows?: number;
  className?: string;
}

const KIND_COLOR: Record<ContextEntryKind, string> = {
  system: "var(--ui-cpxc-k-system)",
  tools: "var(--ui-cpxc-k-tools)",
  user: "var(--ui-cpxc-k-user)",
  assistant: "var(--ui-cpxc-k-agent)",
  tool: "var(--ui-cpxc-k-tool)",
  file: "var(--ui-cpxc-k-file)",
  summary: "var(--ui-cpxc-k-summary)",
};

const KIND_WORD: Record<ContextEntryKind, string> = {
  system: "System prompt",
  tools: "Tool definitions",
  user: "You",
  assistant: "Agent",
  tool: "Tool result",
  file: "File",
  summary: "Summary",
};

const LEGEND: Array<{ key: ContextEntryKind; label: string }> = [
  { key: "user", label: "You" },
  { key: "assistant", label: "Agent" },
  { key: "tool", label: "Tools" },
  { key: "file", label: "Files" },
  { key: "summary", label: "Summary" },
];

const MARK_CELLS = Array.from({ length: 9 }, (_, cell) => cell);

/** Token label in the capture's own style: 3,200 → "3.2K", 200,000 → "200K". */
function tokens(n: number): string {
  return formatTokens(n).replace(/k$/, "K").replace(/m$/, "M");
}

function rowLabel(entry: ContextEntry, compacting: boolean): string {
  const label = (entry.label ?? "").trim() || KIND_WORD[entry.kind];
  const base = `${KIND_WORD[entry.kind]}, ${label}, ${tokens(entry.tokens)} tokens`;
  const held = entry.before !== undefined ? `${base}, was ${tokens(entry.before)}` : base;
  return compacting ? `${held}, being compacted` : held;
}

const FOLD_MS = 520;

interface FoldRow {
  entry: ContextEntry;
  slot: number;
}

interface Fold {
  id: string;
  slot: number;
  before: number;
  rows: FoldRow[];
  started: number;
}

interface BarItem {
  key: string;
  entry: ContextEntry;
  value: number;
}

const NO_IDS: readonly string[] = [];

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** `motion=off` (gallery capture mode) scrolls instantly, like reduced motion. */
function instantScroll(): boolean {
  return prefersReducedMotion() || document.documentElement.dataset.motion === "off";
}

/** The tiny 3×3 mark: one deterministic glyph per id, with at least the centre lit. */
function markBits(id: string, fallback = 0x1ff): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  const bits = hash & 0x1ff;
  return bits === 0 ? fallback : bits;
}

function extensionOf(label: string): string {
  const name = label.split(/[\\/]/).pop() ?? label;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1, dot + 4).toUpperCase() : "";
}

function focusVisible(element: HTMLElement): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(emitter: unknown): boolean {
  if (typeof emitter !== "object" || emitter === null || !("listeners" in emitter)) return false;
  const listeners = emitter.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

let nextCompactionId = 0;

@Component({
  selector: "dz-cpxc-mark",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-cpxc__mark" [attr.data-busy]="busy() ? '' : null" aria-hidden="true">
      @for (cell of cells(); track cell.index) {
        <i [attr.data-on]="cell.on ? '' : null" [attr.style]="cell.style"></i>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ContextCompactionMark {
  readonly bits = input(0);
  readonly busy = input(false);

  protected readonly cells = computed(() => {
    const bits = this.bits();
    return MARK_CELLS.map((cell) => ({
      index: cell,
      on: ((bits >> cell) & 1) === 1,
      style: `animation-delay: ${cell * 60}ms`,
    }));
  });
}

@Component({
  selector: "dz-cpxc-app-glyph",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (app().icon) {
      <ng-container *ngTemplateOutlet="app().icon ?? null" />
    } @else if (app().path) {
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path [attr.d]="app().path" fill="currentColor" />
      </svg>
    } @else {
      <span class="ui-cpxc__app-letter">{{ letter() }}</span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ContextCompactionAppGlyph {
  readonly app = input.required<ContextApp>();

  protected readonly letter = computed(() => (this.app().tile ?? this.app().name).slice(0, 1));
}

@Component({
  selector: "dz-cpxc-entry-icon",
  imports: [ContextCompactionMark],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @switch (entry().kind) {
      @case ("system") {
        <span class="ui-cpxc__icon">
          <svg
            class="ui-cpxc__glyph"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z"
            />
            <path
              d="M21.011 14.0965C21.5329 13.9558 21.7939 13.8854 21.8969 13.7508C22 13.6163 22 13.3998 22 12.9669V11.0332C22 10.6003 22 10.3838 21.8969 10.2493C21.7938 10.1147 21.5329 10.0443 21.011 9.90358C19.0606 9.37759 17.8399 7.33851 18.3433 5.40087C18.4817 4.86799 18.5509 4.60156 18.4848 4.44529C18.4187 4.28902 18.2291 4.18134 17.8497 3.96596L16.125 2.98673C15.7528 2.77539 15.5667 2.66972 15.3997 2.69222C15.2326 2.71472 15.0442 2.90273 14.6672 3.27873C13.208 4.73448 10.7936 4.73442 9.33434 3.27864C8.95743 2.90263 8.76898 2.71463 8.60193 2.69212C8.43489 2.66962 8.24877 2.77529 7.87653 2.98663L6.15184 3.96587C5.77253 4.18123 5.58287 4.28891 5.51678 4.44515C5.45068 4.6014 5.51987 4.86787 5.65825 5.4008C6.16137 7.3385 4.93972 9.37763 2.98902 9.9036C2.46712 10.0443 2.20617 10.1147 2.10308 10.2492C2 10.3838 2 10.6003 2 11.0332V12.9669C2 13.3998 2 13.6163 2.10308 13.7508C2.20615 13.8854 2.46711 13.9558 2.98902 14.0965C4.9394 14.6225 6.16008 16.6616 5.65672 18.5992C5.51829 19.1321 5.44907 19.3985 5.51516 19.5548C5.58126 19.7111 5.77092 19.8188 6.15025 20.0341L7.87495 21.0134C8.24721 21.2247 8.43334 21.3304 8.6004 21.3079C8.76746 21.2854 8.95588 21.0973 9.33271 20.7213C10.7927 19.2644 13.2088 19.2643 14.6689 20.7212C15.0457 21.0973 15.2341 21.2853 15.4012 21.3078C15.5682 21.3303 15.7544 21.2246 16.1266 21.0133L17.8513 20.034C18.2307 19.8187 18.4204 19.711 18.4864 19.5547C18.5525 19.3984 18.4833 19.132 18.3448 18.5991C17.8412 16.6616 19.0609 14.6226 21.011 14.0965Z"
            />
          </svg>
        </span>
      }
      @case ("tools") {
        <span class="ui-cpxc__icon">
          <svg
            class="ui-cpxc__glyph"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M20.3584 13.3567C19.1689 14.546 16.9308 14.4998 13.4992 14.4998C11.2914 14.4998 9.50138 12.7071 9.50024 10.4993C9.50024 7.07001 9.454 4.83065 10.6435 3.64138C11.8329 2.45212 12.3583 2.50027 17.6274 2.50027C18.1366 2.49809 18.3929 3.11389 18.0329 3.47394L15.3199 6.18714C14.6313 6.87582 14.6294 7.99233 15.3181 8.68092C16.0068 9.36952 17.1234 9.36959 17.8122 8.68109L20.5259 5.96855C20.886 5.60859 21.5019 5.86483 21.4997 6.37395C21.4997 11.6422 21.5479 12.1675 20.3584 13.3567Z"
            />
            <path
              d="M13.5 14.5L7.32842 20.6716C6.22386 21.7761 4.433 21.7761 3.32843 20.6716C2.22386 19.567 2.22386 17.7761 3.32843 16.6716L9.5 10.5"
            />
            <path d="M5.50896 18.5H5.5" />
          </svg>
        </span>
      }
      @case ("user") {
        <span class="ui-cpxc__icon" data-person="">
          <svg
            class="ui-cpxc__glyph"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
            <path d="M4.5 20.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6" />
          </svg>
        </span>
      }
      @case ("assistant") {
        <span class="ui-cpxc__icon" data-person="">
          <svg
            class="ui-cpxc__glyph"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M20.5 12.5c0 3.9-3.8 7-8.5 7-1 0-2-.1-2.9-.4L4 21l1.3-3.6C3.9 16.1 3 14.4 3 12.5c0-3.9 3.8-7 8.5-7s9 3.1 9 7Z"
            />
          </svg>
        </span>
      }
      @case ("tool") {
        <span class="ui-cpxc__icon">
          <svg
            class="ui-cpxc__glyph"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 7.5 8.5 12 4 16.5" />
            <path d="M12 19h8" />
          </svg>
        </span>
      }
      @case ("file") {
        <span class="ui-cpxc__icon">
          <svg class="ui-cpxc__doc" viewBox="0 0 16 20" aria-hidden="true">
            <path class="ui-cpxc__doc-page" d="M2 .5h7.6L14 4.9v14.6H2Z" />
            <path class="ui-cpxc__doc-fold" d="M9.6.5v4.4H14" />
            @if (extension()) {
              <text
                class="ui-cpxc__doc-ext"
                x="8"
                y="15"
                font-size="5.4"
                text-anchor="middle"
                fill="currentColor"
              >
                {{ extension() }}
              </text>
            }
          </svg>
        </span>
      }
      @case ("summary") {
        <span class="ui-cpxc__icon">
          <dz-cpxc-mark [bits]="mark()" />
        </span>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ContextCompactionEntryIcon {
  readonly entry = input.required<ContextEntry>();

  protected readonly extension = computed(() => extensionOf(this.entry().label));
  protected readonly mark = computed(() => markBits(this.entry().id));
}

@Component({
  selector: "dz-context-compaction",
  imports: [Button, ContextCompactionMark, ContextCompactionAppGlyph, ContextCompactionEntryIcon],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-labelledby]="titleId" [attr.style]="rootStyle()">
      <header class="ui-cpxc__bar">
        <span class="ui-cpxc__title" [attr.id]="titleId" dir="auto">{{ title() }}</span>
        @if (model()) {
          <span class="ui-cpxc__model" dir="auto">{{ model() }}</span>
        }
        <span class="ui-cpxc__state">
          @if (busy().length > 0) {
            <span class="ui-cpxc__badge" data-tone="busy">
              <dz-cpxc-mark [bits]="511" [busy]="true" />
              Compacting {{ busy().length }}
            </span>
          } @else if (over()) {
            <span class="ui-cpxc__badge" data-tone="warn">Near the limit</span>
          }
          <span class="ui-cpxc__pct" [attr.data-over]="over() ? '' : null">{{ percent() }}%</span>
        </span>
      </header>

      <div
        class="ui-cpxc__meter"
        role="meter"
        aria-label="Context used"
        [attr.aria-valuemin]="0"
        [attr.aria-valuemax]="limit()"
        [attr.aria-valuenow]="meterNow()"
        [attr.aria-valuetext]="meterText()"
      >
        <div class="ui-cpxc__track">
          @for (item of bar(); track item.key) {
            <span
              class="ui-cpxc__slice"
              [attr.data-on]="lit() === item.entry.id ? '' : null"
              [attr.data-dim]="lit() !== null && lit() !== item.entry.id ? '' : null"
              [attr.data-going]="busyIds().has(item.entry.id) ? '' : null"
              [attr.data-fold]="hasFold(item.entry.id) ? '' : null"
              [attr.style]="sliceStyle(item)"
            ></span>
          }
        </div>
        <span class="ui-cpxc__mark-line" aria-hidden="true" [attr.style]="markLineStyle()"></span>
      </div>

      <div class="ui-cpxc__meta">
        <span
          ><b>{{ tokens(shown()) }}</b> of {{ tokens(limit()) }}</span
        >
        <span class="ui-cpxc__meta-end">{{ metaEnd() }}</span>
      </div>

      <ul
        #list
        class="ui-cpxc__list"
        aria-label="Entries in the context"
        (keydown)="onListKeyDown($event)"
      >
        @if (entries().length === 0) {
          <li class="ui-cpxc__empty">Nothing in the context yet</li>
        }
        @for (entry of entries(); track entry.id; let index = $index) {
          <li
            #row
            class="ui-cpxc__row"
            [attr.data-id]="entry.id"
            [attr.data-kind]="entry.kind"
            [attr.data-card]="hasCardFor(entry) ? '' : null"
            [attr.data-on]="lit() === entry.id ? '' : null"
            [attr.data-going]="busyIds().has(entry.id) ? '' : null"
            [attr.data-fold]="hasFold(entry.id) ? '' : null"
            [attr.tabindex]="index === activeIndex() ? 0 : -1"
            [attr.aria-label]="rowLabelOf(entry, busyIds().has(entry.id))"
            [attr.aria-expanded]="hasCardFor(entry) ? isOpen(entry) : null"
            [attr.style]="rowStyle(entry)"
            (focus)="onRowFocus(entry.id, $event)"
            (blur)="onRowBlur(entry.id)"
            (keydown)="onRowKeyDown(entry, $event)"
            (pointerenter)="hovered.set(entry.id)"
            (pointerleave)="onRowLeave(entry.id)"
            (click)="onRowClick(entry)"
          >
            <span class="ui-cpxc__line">
              <dz-cpxc-entry-icon [entry]="entry" />
              <span
                class="ui-cpxc__label"
                dir="auto"
                [attr.title]="hasCardFor(entry) ? null : labelOf(entry)"
              >
                {{ labelOf(entry) }}
              </span>
              @if ((entry.apps?.length ?? 0) > 0) {
                <span class="ui-cpxc__apps" aria-hidden="true">
                  @for (app of appsFirst3(entry); track app.name) {
                    <span class="ui-cpxc__app" [attr.style]="appStyle(app)">
                      <dz-cpxc-app-glyph [app]="app" />
                    </span>
                  }
                  @if (totalOf(entry) > appsFirst3(entry).length) {
                    <span class="ui-cpxc__app-more"
                      >+{{ totalOf(entry) - appsFirst3(entry).length }}</span
                    >
                  }
                </span>
              }
              @if (entry.kind === "summary" && entry.before !== undefined) {
                <span class="ui-cpxc__was"
                  ><s>{{ tokens(entry.before ?? 0) }}</s></span
                >
              }
              <span class="ui-cpxc__tokens">{{ tokens(valueOf(entry)) }}</span>
            </span>

            @if (foldOf(entry.id); as fold) {
              <span class="ui-cpxc__ghosts" aria-hidden="true">
                @for (ghost of fold.rows; track ghost.entry.id) {
                  <span class="ui-cpxc__ghost" [attr.style]="ghostStyle(fold, ghost)">
                    <span class="ui-cpxc__line">
                      <dz-cpxc-entry-icon [entry]="ghost.entry" />
                      <span class="ui-cpxc__label" dir="auto">{{ ghost.entry.label }}</span>
                      <span class="ui-cpxc__tokens">{{ tokens(ghost.entry.tokens) }}</span>
                    </span>
                  </span>
                }
              </span>
            }

            @if (hasCardFor(entry) && isOpen(entry)) {
              <div class="ui-cpxc__card" role="tooltip" [attr.style]="rowStyle(entry)">
                @if (entry.kind === "summary") {
                  <span class="ui-cpxc__card-head">
                    <span class="ui-cpxc__card-title">{{ cardTitle(entry) }}</span>
                    @if (beforeOf(entry) > 0) {
                      <span class="ui-cpxc__card-meta">
                        {{ tokens(beforeOf(entry)) }} → {{ tokens(entry.tokens) }}
                      </span>
                    }
                  </span>
                  @if (ghostsOf(entry).length > 0) {
                    <ul class="ui-cpxc__card-list">
                      @for (ghost of ghostsFirst8(entry); track ghost.id) {
                        <li [attr.style]="rowStyle(ghost)">
                          <dz-cpxc-entry-icon [entry]="ghost" />
                          <span class="ui-cpxc__card-name">{{ labelOf(ghost) }}</span>
                          <span class="ui-cpxc__card-num">{{ tokens(ghost.tokens) }}</span>
                        </li>
                      }
                    </ul>
                  }
                  @if (ghostsOf(entry).length > 8) {
                    <span class="ui-cpxc__card-more">
                      and {{ ghostsOf(entry).length - 8 }} more
                    </span>
                  }
                } @else {
                  <span class="ui-cpxc__card-head">
                    <span class="ui-cpxc__card-title">{{ labelOf(entry) }}</span>
                    <span class="ui-cpxc__card-meta">{{ tokens(entry.tokens) }} tokens</span>
                  </span>
                  <ul class="ui-cpxc__card-apps">
                    @for (app of appsFirst24(entry); track app.name) {
                      <li>
                        <span class="ui-cpxc__app-icon">
                          <dz-cpxc-app-glyph [app]="app" />
                        </span>
                        <span class="ui-cpxc__card-name">{{ app.name }}</span>
                      </li>
                    }
                  </ul>
                  @if (maxApps(entry) > minApps(entry)) {
                    <span class="ui-cpxc__card-more"
                      >and {{ maxApps(entry) - minApps(entry) }} more</span
                    >
                  }
                }
              </div>
            }
          </li>
        }
      </ul>

      @if (hasCompact()) {
        <footer class="ui-cpxc__foot">
          <span class="ui-cpxc__legend" aria-hidden="true">
            @for (item of legend; track item.key) {
              <span class="ui-cpxc__key" [attr.style]="legendStyle(item.key)">
                <span class="ui-cpxc__swatch"></span>
                {{ item.label }}
              </span>
            }
          </span>
          <dz-button
            [unstyled]="true"
            type="button"
            className="ui-cpxc__btn"
            [disabled]="busy().length > 0"
            (onAction)="onCompact.emit()"
          >
            Compact now
          </dz-button>
        </footer>
      }

      <span class="ui-cpxc__sr" role="status" aria-live="polite">{{ note() }}</span>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextCompaction {
  readonly entries = input.required<ContextEntry[]>();
  readonly limit = input.required<number>();
  readonly threshold = input(0.8);
  readonly compacting = input<readonly string[]>();
  readonly title = input("Context");
  readonly model = input<string>();
  readonly rows = input(7);
  readonly className = input("");
  readonly onCompact = output<void>();

  private readonly autoId = `dz-cpxc-${nextCompactionId++}`;
  protected readonly titleId = `${this.autoId}-title`;
  protected readonly legend = LEGEND;

  protected readonly busy = computed<readonly string[]>(() => this.compacting() ?? NO_IDS);
  protected readonly busyIds = computed(() => new Set(this.busy()));

  protected readonly pinned = signal<string | null>(null);
  protected readonly hovered = signal<string | null>(null);
  protected readonly focused = signal<string | null>(null);
  protected readonly activeId = signal<string | null>(null);
  protected readonly folds = signal<Fold[]>([]);
  protected readonly clock = signal(0);
  protected readonly note = signal("");

  private readonly listRef = viewChild<ElementRef<HTMLUListElement>>("list");
  private readonly rowRefs = viewChildren<ElementRef<HTMLLIElement>>("row");
  private previousEntries: ContextEntry[] | null = null;

  protected readonly rootClass = computed(() => cn("ui-cpxc", this.className()));

  protected readonly tailId = computed(() => this.entries()[this.entries().length - 1]?.id);

  protected readonly activeIndex = computed(() => {
    const entries = this.entries();
    const lastIndex = Math.max(0, entries.length - 1);
    const activeId = this.activeId();
    const chosenIndex =
      activeId === null ? -1 : entries.findIndex((entry) => entry.id === activeId);
    return chosenIndex >= 0 ? chosenIndex : lastIndex;
  });

  protected readonly lit = computed(() => this.hovered() ?? this.focused());

  protected readonly openCard = computed(() => {
    const candidate = this.hovered() ?? this.focused();
    if (this.pinned() !== null) return this.pinned();
    if (!candidate) return null;
    const entry = this.entries().find((next) => next.id === candidate);
    const hasCard = Boolean(
      entry &&
      ((entry.apps?.length ?? 0) > 0 || (entry.kind === "summary" && !this.hasFold(candidate))),
    );
    return hasCard ? candidate : null;
  });

  protected readonly bar = computed<BarItem[]>(() => {
    const entries = this.entries();
    const folds = this.folds();
    const items: BarItem[] = [];
    for (const entry of entries) {
      const fold = folds.find((next) => next.id === entry.id);
      if (!fold) {
        items.push({ key: entry.id, entry, value: entry.tokens });
        continue;
      }
      const progress = this.progressOf(fold);
      for (const row of fold.rows) {
        items.push({
          key: `${fold.id}:${row.entry.id}`,
          entry: row.entry,
          value: row.entry.tokens * (1 - progress),
        });
      }
      items.push({
        key: entry.id,
        entry,
        value: fold.before + (entry.tokens - fold.before) * progress,
      });
    }
    return items;
  });

  protected readonly shown = computed(() =>
    Math.round(this.bar().reduce((sum, item) => sum + item.value, 0)),
  );

  protected readonly ratio = computed(() => {
    const limit = this.limit();
    return limit > 0 ? this.shown() / limit : 0;
  });

  protected readonly over = computed(() => this.ratio() >= this.threshold());
  protected readonly left = computed(() => Math.max(0, this.limit() - this.shown()));
  protected readonly percent = computed(() => Math.min(999, Math.round(this.ratio() * 100)));

  protected readonly meterNow = computed(() => Math.round(Math.min(this.shown(), this.limit())));

  protected readonly meterText = computed(
    () => `${tokens(this.shown())} of ${tokens(this.limit())} tokens`,
  );

  protected readonly metaEnd = computed(() => {
    const shown = this.shown();
    const limit = this.limit();
    return shown >= limit
      ? "Full"
      : `${tokens(this.left())} left · compacts at ${tokens(this.threshold() * limit)}`;
  });

  private readonly held = computed(() => {
    const map = new Map<string, ContextEntry>();
    for (const fold of this.folds()) for (const row of fold.rows) map.set(row.entry.id, row.entry);
    for (const entry of this.entries()) map.set(entry.id, entry);
    return map;
  });

  constructor() {
    afterNextRender(() => {
      const list = this.listRef()?.nativeElement;
      if (!list || typeof list.scrollTo !== "function") return;
      list.scrollTo({ top: list.scrollHeight, behavior: instantScroll() ? "auto" : "smooth" });
    });

    effect(() => {
      const tailId = this.tailId();
      if (!tailId) return;
      const list = this.listRef()?.nativeElement;
      if (!list || typeof list.scrollTo !== "function") return;
      list.scrollTo({
        top: list.scrollHeight,
        behavior: instantScroll() ? "auto" : "smooth",
      });
    });

    effect(() => {
      const count = this.busy().length;
      if (count === 0) return;
      const list = this.listRef()?.nativeElement;
      if (!list || typeof list.scrollTo !== "function") return;
      list.scrollTo({ top: 0, behavior: instantScroll() ? "auto" : "smooth" });
    });

    effect((onCleanup) => {
      if (this.pinned() === null) return;
      const close = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        if (this.rowRefs().some((ref) => ref.nativeElement.contains(target))) return;
        this.pinned.set(null);
      };
      document.addEventListener("pointerdown", close);
      onCleanup(() => document.removeEventListener("pointerdown", close));
    });

    // Rows that a summary folds away: keep them for one beat so the ghosts can slide into it.
    effect((onCleanup) => {
      const entries = this.entries();
      const before = this.previousEntries ?? entries;
      this.previousEntries = entries;
      if (prefersReducedMotion()) return;
      const added: Fold[] = [];
      for (const entry of entries) {
        if (entry.kind !== "summary" || !entry.replaces?.length) continue;
        if (before.some((previous) => previous.id === entry.id)) continue;
        const gone: FoldRow[] = [];
        const slots: number[] = [];
        for (const id of entry.replaces) {
          const slot = before.findIndex((previous) => previous.id === id);
          if (slot < 0) continue;
          slots.push(slot);
          gone.push({ entry: before[slot]!, slot });
        }
        if (!gone.length) continue;
        added.push({
          id: entry.id,
          slot: Math.min(...slots),
          before: entry.before ?? gone.reduce((sum, row) => sum + row.entry.tokens, 0),
          rows: gone,
          started: performance.now(),
        });
      }
      if (!added.length) return;
      // Deferred a frame so the ghosts start from the rows as they landed, not mid-render.
      const timers: number[] = [];
      const start = window.setTimeout(() => {
        this.folds.update((current) => [...current, ...added]);
        timers.push(
          window.setTimeout(() => {
            this.folds.update((current) =>
              current.filter((fold) => !added.some((next) => next.id === fold.id)),
            );
            this.note.set(
              added
                .map(
                  (fold) =>
                    `Compacted ${fold.rows.length} ${fold.rows.length === 1 ? "entry" : "entries"}, ${tokens(fold.before)} to ${tokens(entries.find((entry) => entry.id === fold.id)?.tokens ?? 0)} tokens`,
                )
                .join(" "),
            );
          }, FOLD_MS + 40),
        );
      }, 0);
      timers.push(start);
      onCleanup(() => {
        for (const id of timers) window.clearTimeout(id);
      });
    });

    effect((onCleanup) => {
      if (this.folds().length === 0) return;
      let frame = 0;
      const tick = () => {
        this.clock.set(performance.now());
        frame = window.requestAnimationFrame(tick);
      };
      frame = window.requestAnimationFrame(tick);
      onCleanup(() => window.cancelAnimationFrame(frame));
    });
  }

  protected progressOf(fold: Fold): number {
    const clock = this.clock();
    if (!clock) return 0;
    const linear = Math.min(1, Math.max(0, (clock - fold.started) / FOLD_MS));
    return linear * linear * (3 - 2 * linear);
  }

  protected hasFold(id: string): boolean {
    return this.folds().some((fold) => fold.id === id);
  }

  protected foldOf(id: string): Fold | undefined {
    return this.folds().find((fold) => fold.id === id);
  }

  protected hasCardFor(entry: ContextEntry): boolean {
    return (entry.apps?.length ?? 0) > 0 || (entry.kind === "summary" && !this.hasFold(entry.id));
  }

  protected isOpen(entry: ContextEntry): boolean {
    return this.openCard() === entry.id;
  }

  protected labelOf(entry: ContextEntry): string {
    return (entry.label ?? "").trim() || KIND_WORD[entry.kind];
  }

  protected rowLabelOf(entry: ContextEntry, compacting: boolean): string {
    return rowLabel(entry, compacting);
  }

  protected appsFirst3(entry: ContextEntry): ContextApp[] {
    return (entry.apps ?? []).slice(0, 3);
  }

  protected appsFirst24(entry: ContextEntry): ContextApp[] {
    return (entry.apps ?? []).slice(0, 24);
  }

  protected totalOf(entry: ContextEntry): number {
    return entry.total ?? (entry.apps ?? []).length;
  }

  protected maxApps(entry: ContextEntry): number {
    return Math.max((entry.apps ?? []).length, this.totalOf(entry));
  }

  protected minApps(entry: ContextEntry): number {
    return Math.min((entry.apps ?? []).length, 24);
  }

  protected beforeOf(entry: ContextEntry): number {
    return entry.before ?? 0;
  }

  protected countOf(entry: ContextEntry): number {
    return entry.count ?? entry.replaces?.length ?? 0;
  }

  protected cardTitle(entry: ContextEntry): string {
    const count = this.countOf(entry);
    return count > 0 ? `${count} ${count === 1 ? "entry" : "entries"} in one summary` : "Summary";
  }

  protected ghostsOf(entry: ContextEntry): ContextEntry[] {
    const held = this.held();
    return (entry.replaces ?? []).flatMap((id) => {
      const item = held.get(id);
      return item ? [item] : [];
    });
  }

  protected ghostsFirst8(entry: ContextEntry): ContextEntry[] {
    return this.ghostsOf(entry).slice(0, 8);
  }

  protected valueOf(entry: ContextEntry): number {
    const fold = this.foldOf(entry.id);
    if (!fold) return entry.tokens;
    return fold.before + (entry.tokens - fold.before) * this.progressOf(fold);
  }

  protected tokens(n: number): string {
    return tokens(n);
  }

  protected rootStyle(): string {
    return cssText({ "--ui-cpxc-rows": Math.max(1, Math.round(this.rows()) || 7) });
  }

  protected rowStyle(entry: ContextEntry): string {
    return cssText({ "--ui-cpxc-c": KIND_COLOR[entry.kind] });
  }

  protected sliceStyle(item: BarItem): string {
    const limit = this.limit();
    return cssText({
      "--ui-cpxc-c": KIND_COLOR[item.entry.kind],
      width: `${limit > 0 ? Math.min(100, Math.max(0, (item.value / limit) * 100)) : 0}%`,
    });
  }

  protected markLineStyle(): string {
    return cssText({ left: `${this.threshold() * 100}%` });
  }

  protected ghostStyle(fold: Fold, row: FoldRow): string {
    const progress = this.progressOf(fold);
    return cssText({
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      transform: `translateY(${(row.slot - fold.slot) * 32 * (1 - progress)}px)`,
      opacity: 1 - progress,
    });
  }

  protected appStyle(app: ContextApp): string {
    return app.color ? cssText({ background: app.color }) : "";
  }

  protected legendStyle(key: ContextEntryKind): string {
    return cssText({ "--ui-cpxc-c": KIND_COLOR[key] });
  }

  protected hasCompact(): boolean {
    return hasListeners(this.onCompact);
  }

  private move(delta: number): void {
    const entries = this.entries();
    const next = Math.max(0, Math.min(entries.length - 1, this.activeIndex() + delta));
    this.activeId.set(entries[next]?.id ?? null);
    this.rowRefs()[next]?.nativeElement.focus();
  }

  protected onRowFocus(id: string, event: Event): void {
    this.activeId.set(id);
    const target = event.currentTarget;
    if (target instanceof HTMLElement && focusVisible(target)) this.focused.set(id);
  }

  protected onRowBlur(id: string): void {
    if (this.focused() === id) this.focused.set(null);
  }

  protected onRowLeave(id: string): void {
    if (this.hovered() === id) this.hovered.set(null);
  }

  protected onRowClick(entry: ContextEntry): void {
    if (!this.hasCardFor(entry)) return;
    this.pinned.update((current) => (current === entry.id ? null : entry.id));
  }

  protected onRowKeyDown(entry: ContextEntry, event: KeyboardEvent): void {
    if (!this.hasCardFor(entry) || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    this.pinned.update((current) => (current === entry.id ? null : entry.id));
  }

  protected onListKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const row = target.closest(".ui-cpxc__row");
    if (!row) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.move(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      this.activeId.set(this.entries()[0]?.id ?? null);
      this.rowRefs()[0]?.nativeElement.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      const last = this.entries().length - 1;
      this.activeId.set(this.entries()[last]?.id ?? null);
      this.rowRefs()[last]?.nativeElement.focus();
    } else if (event.key === "Escape") {
      this.pinned.set(null);
      this.hovered.set(null);
      this.focused.set(null);
      if (row instanceof HTMLElement) row.blur();
    }
  }
}
