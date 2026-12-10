import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import type { OnInit } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/reasoning-summary/reasoning-summary.css";

export interface ReasonStep {
  id: string;
  kind: string;
  label: string;
  model?: string;
  ms?: number;
  running?: boolean;
}

export type ReasonEffort = "low" | "medium" | "high" | "max";

export interface ReasonModel {
  id: string;
  name: string;
  logo?: TemplateRef<unknown> | null;
  effort?: ReasonEffort;
  role?: string;
  provider?: string;
  tokens?: { input?: number; output?: number };
  cost?: number;
  note?: string;
}

export interface ReasonSource {
  id?: string;
  name: string;
  detail?: string;
  href?: string;
  logo?: TemplateRef<unknown> | null;
}

export interface ReasonKind {
  label: string;
  color: string;
  icon?: TemplateRef<unknown> | null;
}

export interface ReasoningSummaryProps {
  steps: ReasonStep[];
  models?: ReasonModel[];
  sources?: ReasonSource[];
  sourceCount?: number;
  running?: boolean;
  estimate?: number;
  kinds?: Record<string, ReasonKind>;
  agent?: { id: string; color?: string };
  defaultOpen?: boolean;
  className?: string;
}

interface KindInfo extends ReasonKind {
  path?: string;
}

interface ModelView {
  entry: ReasonModel;
  effort: ReasonEffort;
  own: ReasonStep[];
  isRunning: boolean;
  open: boolean;
  moreId: string;
  lit: boolean;
  dim: boolean;
  facts: string[];
  time: string;
  style: string | null;
}

const BUILT_IN: Record<string, KindInfo> = {
  search: {
    label: "Search",
    color: "var(--dz-red, #f04438)",
    path: "M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z",
  },
  analyze: {
    label: "Analyze",
    color: "var(--dz-amber, #e8b000)",
    path: "M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6",
  },
  code: {
    label: "Code",
    color: "var(--dz-green, #5fc88a)",
    path: "M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16",
  },
  test: {
    label: "Test",
    color: "var(--dz-blue, #0190fe)",
    path: "M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10",
  },
  plan: {
    label: "Plan",
    color: "var(--dz-purple, #a651f0)",
    path: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  },
  read: {
    label: "Read",
    color: "var(--dz-teal, #13b3a0)",
    path: "M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14",
  },
  write: {
    label: "Write",
    color: "var(--dz-cyan, #14b3f0)",
    path: "M15.2 5.3 18.7 8.8M4 20l1-4.5L16.1 4.4a2.5 2.5 0 0 1 3.5 3.5L8.5 19 4 20ZM13 20h7",
  },
  check: {
    label: "Check",
    color: "var(--dz-pink, #ee3e9e)",
    path: "M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  },
};

const UNKNOWN: ReasonKind = { label: "Working", color: "#8a8a8a" };
const EFFORT: Record<ReasonEffort, number> = { low: 1, medium: 2, high: 3, max: 4 };
const EFFORT_LEVELS = [1, 2, 3, 4];
const PIXEL_SLOTS = ["px0", "px1", "px2", "px3", "px4", "px5", "px6", "px7", "px8"];
let nextId = 0;

/** Tenths under ten seconds, whole seconds under a minute, then minutes and hours. */
const spanText = (ms: number): string => {
  const total = Math.max(0, Number.isFinite(ms) ? ms : 0) / 1_000;
  if (total < 60) return `${total < 10 ? total.toFixed(1) : Math.round(total)}s`;
  const minutes = Math.floor(total / 60);
  return minutes < 60
    ? `${minutes}m ${String(Math.round(total % 60)).padStart(2, "0")}s`
    : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
};

const countText = (value: number): string | null =>
  !Number.isFinite(value)
    ? null
    : value >= 1_000_000
      ? `${(value / 1_000_000).toFixed(1)}M`
      : value >= 1_000
        ? `${(value / 1_000).toFixed(1)}k`
        : String(Math.round(value));

/** Deterministic 3×3 pixel mark for an agent id, lit in a diagonal wave. */
function pixelsOf(id: string): boolean[] {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const cell = (hash >> (attempt % 26)) & 63;
    const bits = [0, 1, 2].flatMap((column) => {
      const bit = (cell >> (column * 2)) & 1;
      return [bit, (cell >> (column * 2 + 1)) & 1, bit];
    });
    if (bits.filter(Boolean).length >= 5) return bits.map(Boolean);
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [true, false, true, false, true, false, true, false, true];
}

@Component({
  selector: "dz-reasoning-summary",
  imports: [NgTemplateOutlet],
  styles: [
    ":where(:host) { display: contents; }",
    // `font: inherit` on the kinds buttons drops their type back to the page
    // font inside Angular's scoped view; pin the type the React version gets.
    ".ui-rsc__kind { font-size: 13px; line-height: 20px; }",
  ],
  template: `
    <section [attr.class]="rootClass()" aria-label="Reasoning summary">
      <div class="ui-rsc__block">
        <div class="ui-rsc__head">
          <p class="ui-rsc__title">
            <span
              class="ui-rsc__mark"
              [attr.data-busy]="counting() ? '' : null"
              aria-hidden="true"
              [attr.style]="markStyle()"
            >
              @for (slot of PIXEL_SLOTS; track slot; let index = $index) {
                <i
                  [attr.data-on]="pixels()[index] ? '' : null"
                  [attr.style]="'animation-delay: ' + pixelDelay(index) + 'ms;'"
                ></i>
              }
            </span>
            <span class="ui-rsc__label">
              @if (counting()) {
                <span class="ui-rsc__live">Reasoning</span>
              } @else {
                <span>Reasoned for</span>
              }
            </span>
          </p>
          <p class="ui-rsc__total">
            <b>{{ spanText(total()) }}</b>
          </p>
        </div>

        <div class="ui-rsc__bar" role="img" [attr.aria-label]="barLabel() || 'No steps yet'">
          @for (step of steps(); track step.id) {
            <span
              class="ui-rsc__seg"
              [attr.data-fresh]="!known().has(step.id) && !still ? '' : null"
              [attr.data-dim]="selected(step) ? null : ''"
              [attr.data-running]="step.running ? '' : null"
              [attr.title]="step.label + ' · ' + segmentTime(step)"
              [attr.style]="segmentStyle(step)"
              (pointerenter)="stepFocus.set(step.id)"
              (pointerleave)="clearStepFocus(step.id)"
            ></span>
          }
          @if (rest() > 1 || steps().length === 0) {
            <span class="ui-rsc__rest" aria-hidden="true" [attr.style]="restStyle()"></span>
          }
        </div>

        <div class="ui-rsc__grow" [attr.style]="growStyle()">
          <div #grow>
            @if (kindOrder().length > 0) {
              <ul
                class="ui-rsc__kinds"
                aria-label="Time per kind"
                (keydown)="walkKinds($event)"
                (pointerleave)="kindFocus.set(null)"
              >
                @for (kind of kindOrder(); track kind) {
                  @let info = kindOf(kind);
                  <li>
                    <button
                      type="button"
                      class="ui-rsc__kind"
                      [attr.data-kind]="kind"
                      [attr.data-hover]="kindFocus() === kind ? '' : null"
                      [attr.data-dim]="dimOfKind(kind) ? '' : null"
                      [attr.tabindex]="kind === kindTabStop() ? 0 : -1"
                      [attr.aria-pressed]="kindFocus() === kind ? 'true' : 'false'"
                      (pointerenter)="kindFocus.set(kind)"
                      (focus)="kindFocus.set(kind)"
                      (blur)="kindFocus.set(null)"
                      (click)="kindFocus.set(kindFocus() === kind ? null : kind)"
                      [attr.style]="cssText({ '--ui-rsc-k': info.color })"
                    >
                      <span class="ui-rsc__icon" aria-hidden="true">
                        @if (info.icon) {
                          <ng-container *ngTemplateOutlet="info.icon" />
                        } @else if (info.path) {
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                          >
                            <path [attr.d]="info.path" />
                          </svg>
                        } @else {
                          <i></i>
                        }
                      </span>
                      <span class="ui-rsc__kind-name">{{ info.label }}</span>
                      <span class="ui-rsc__kind-time">{{ kindTime(kind) }}</span>
                    </button>
                  </li>
                }
              </ul>
            }
          </div>
        </div>
      </div>

      @if (models().length > 0) {
        <ul class="ui-rsc__block ui-rsc__models" aria-label="Models" (keydown)="walkModels($event)">
          @for (entry of models(); track entry.id) {
            @let view = modelView(entry);
            <li
              class="ui-rsc__model"
              [attr.data-on]="view.isRunning ? '' : null"
              [attr.data-lit]="view.lit ? '' : null"
              [attr.data-dim]="view.dim ? '' : null"
              [attr.style]="view.style"
              (pointerenter)="modelFocus.set(entry.id)"
              (pointerleave)="modelFocus.set(null)"
            >
              <button
                type="button"
                class="ui-rsc__model-btn"
                [attr.data-model]="entry.id"
                [attr.tabindex]="entry.id === modelTabStop() ? 0 : -1"
                [attr.aria-expanded]="view.open ? 'true' : 'false'"
                [attr.aria-controls]="view.moreId"
                [attr.aria-label]="modelLabel(view)"
                (focus)="modelFocus.set(entry.id)"
                (blur)="modelFocus.set(null)"
                (click)="toggleModel($event, entry.id, view.open)"
              >
                <span class="ui-rsc__logo" aria-hidden="true">
                  @if (entry.logo) {
                    <ng-container *ngTemplateOutlet="entry.logo" />
                  } @else {
                    <b>{{ entry.name.slice(0, 1) }}</b>
                  }
                </span>
                <span class="ui-rsc__model-name" dir="auto" [attr.title]="entry.name">{{
                  entry.name
                }}</span>
                <span class="ui-rsc__effort" aria-hidden="true">
                  @for (level of EFFORT_LEVELS; track level) {
                    <i
                      [attr.data-on]="level <= effortOf(view.effort) ? '' : null"
                      [attr.style]="'height: ' + (4.5 + (level - 1) * 1.5) + 'px;'"
                    ></i>
                  }
                </span>
                <span class="ui-rsc__role" dir="auto" [attr.title]="entry.role">
                  @if (view.isRunning) {
                    <span class="ui-rsc__live">{{ entry.role }}</span>
                  } @else {
                    <span>{{ entry.role }}</span>
                  }
                </span>
                <b class="ui-rsc__mtime">{{ view.time }}</b>
              </button>
              <div
                class="ui-rsc__more"
                [attr.id]="view.moreId"
                [attr.data-open]="view.open ? '' : null"
              >
                <div class="ui-rsc__more-in">
                  @if (view.open) {
                    <div class="ui-rsc__md">
                      @if (view.own.length > 0) {
                        <div class="ui-rsc__md-bar" aria-hidden="true">
                          @for (step of view.own; track step.id) {
                            <i [attr.style]="modelBarStyle(step)"></i>
                          }
                        </div>
                      }
                      <p class="ui-rsc__md-facts">
                        @for (fact of view.facts; track fact) {
                          <span>{{ fact }}</span>
                        }
                      </p>
                      @if (entry.note) {
                        <p class="ui-rsc__md-note">{{ entry.note }}</p>
                      }
                    </div>
                  }
                </div>
              </div>
            </li>
          }
        </ul>
      }

      <div class="ui-rsc__block ui-rsc__foot">
        @if (sourceTotal() > 0) {
          <button
            type="button"
            class="ui-rsc__sources"
            [disabled]="sources().length === 0"
            [attr.aria-expanded]="openSources() ? 'true' : 'false'"
            [attr.aria-controls]="sourcesId"
            (click)="toggleSources()"
          >
            <span class="ui-rsc__stack" aria-hidden="true">
              @for (source of sources().slice(0, 4); track $index) {
                <span class="ui-rsc__src" [attr.title]="source.name">
                  @if (source.logo) {
                    <ng-container *ngTemplateOutlet="source.logo" />
                  } @else {
                    <b>{{ source.name.slice(0, 1) }}</b>
                  }
                </span>
              }
            </span>
            <span
              >Searched {{ sourceTotal().toLocaleString("en-US") }}
              {{ sourceTotal() === 1 ? "source" : "sources" }}</span
            >
          </button>
        } @else {
          <span class="ui-rsc__sources ui-rsc__muted">No sources</span>
        }
        @if (steps().length > 0) {
          <button
            type="button"
            class="ui-rsc__toggle"
            aria-label="Steps"
            title="Steps"
            [attr.aria-expanded]="openSteps() ? 'true' : 'false'"
            [attr.aria-controls]="stepsId"
            (click)="toggleSteps($event)"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
            </svg>
          </button>
        }
      </div>

      <div
        class="ui-rsc__more"
        [attr.id]="stepsId"
        [attr.data-open]="openSteps() ? '' : null"
        [hidden]="steps().length === 0"
      >
        <div class="ui-rsc__more-in">
          <ol class="ui-rsc__steps" aria-label="Steps">
            @for (step of steps(); track step.id) {
              <li
                class="ui-rsc__step"
                [attr.data-running]="step.running ? '' : null"
                [attr.style]="cssText({ '--ui-rsc-k': kindOf(step.kind).color })"
              >
                @let info = kindOf(step.kind);
                <span class="ui-rsc__icon" aria-hidden="true">
                  @if (info.icon) {
                    <ng-container *ngTemplateOutlet="info.icon" />
                  } @else if (info.path) {
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path [attr.d]="info.path" />
                    </svg>
                  } @else {
                    <i></i>
                  }
                </span>
                <span class="ui-rsc__step-label" dir="auto" [attr.title]="step.label">
                  @if (step.running) {
                    <span class="ui-rsc__live">{{ step.label }}</span>
                  } @else {
                    <span>{{ step.label }}</span>
                  }
                </span>
                @if (step.model) {
                  <span class="ui-rsc__step-model" [attr.title]="modelName(step.model)">
                    <ng-container *ngTemplateOutlet="modelLogo(step.model)" />
                  </span>
                }
                <span class="ui-rsc__step-time">{{ segmentTime(step) }}</span>
              </li>
            }
          </ol>
        </div>
      </div>

      <div
        class="ui-rsc__more"
        [attr.id]="sourcesId"
        [attr.data-open]="openSources() ? '' : null"
        [hidden]="sources().length === 0"
      >
        <div class="ui-rsc__more-in">
          <ul class="ui-rsc__steps" aria-label="Sources">
            @for (source of sources(); track $index) {
              <li class="ui-rsc__step">
                <span class="ui-rsc__src" aria-hidden="true">
                  @if (source.logo) {
                    <ng-container *ngTemplateOutlet="source.logo" />
                  } @else {
                    <b>{{ source.name.slice(0, 1) }}</b>
                  }
                </span>
                <span class="ui-rsc__step-label" dir="auto" [attr.title]="source.name">
                  @if (source.href) {
                    <a [attr.href]="source.href" target="_blank" rel="noreferrer">{{
                      source.name
                    }}</a>
                  } @else {
                    <span>{{ source.name }}</span>
                  }
                </span>
                @if (source.detail) {
                  <span class="ui-rsc__src-detail" dir="auto" [attr.title]="source.detail">{{
                    source.detail
                  }}</span>
                }
              </li>
            }
            @if (sourceTotal() > sources().length) {
              <li class="ui-rsc__step ui-rsc__src-more">
                +{{ (sourceTotal() - sources().length).toLocaleString("en-US") }} more
              </li>
            }
          </ul>
        </div>
      </div>

      <span class="ui-rsc__sr" aria-live="polite">{{ note() }}</span>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReasoningSummary implements OnInit {
  readonly steps = input<ReasonStep[]>([]);
  readonly models = input<ReasonModel[]>([]);
  readonly sources = input<ReasonSource[]>([]);
  readonly sourceCount = input<number>();
  readonly running = input(false);
  readonly estimate = input<number>();
  readonly kinds = input<Record<string, ReasonKind>>({});
  readonly agent = input<{ id: string; color?: string }>();
  readonly defaultOpen = input(false);
  readonly className = input("");

  protected readonly PIXEL_SLOTS = PIXEL_SLOTS;
  protected readonly EFFORT_LEVELS = EFFORT_LEVELS;
  protected readonly spanText = spanText;

  private readonly uid = `dz-rsc-${(nextId += 1)}`;
  protected readonly stepsId = `${this.uid}-steps`;
  protected readonly sourcesId = `${this.uid}-sources`;

  protected readonly clock = signal(Date.now());
  private readonly starts = signal<Record<string, number>>({});
  private readonly knownState = signal<Set<string>>(new Set());
  protected readonly note = signal("");
  protected readonly kindFocus = signal<string | null>(null);
  protected readonly stepFocus = signal<string | null>(null);
  protected readonly kindTab = signal<string | null>(null);
  protected readonly modelTab = signal<string | null>(null);
  protected readonly modelFocus = signal<string | null>(null);
  protected readonly openModel = signal<string | null>(null);
  protected readonly openSteps = signal(false);
  protected readonly openSources = signal(false);
  private readonly growHeight = signal<number | null>(null);
  private readonly growRef = viewChild<ElementRef<HTMLDivElement>>("grow");
  private lastToggle: HTMLElement | null = null;
  private wasRunning = false;

  protected readonly still =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  protected readonly counting = computed(
    () => this.running() || this.steps().some((step) => step.running),
  );
  protected readonly liveStep = computed(() =>
    this.steps().some((step) => step.running && step.ms === undefined),
  );
  protected readonly noteText = computed(() =>
    this.counting() ? "" : `Reasoned for ${spanText(this.total())}, ${this.steps().length} steps`,
  );

  protected readonly dictionary = computed<Record<string, KindInfo>>(() => ({
    ...BUILT_IN,
    ...this.kinds(),
  }));

  constructor() {
    effect((onCleanup) => {
      if (!this.liveStep()) return;
      let frame = 0;
      const tick = (): void => {
        this.clock.set(Date.now());
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });

    effect(() => {
      if (!this.liveStep()) return;
      const list = this.steps();
      const now = Date.now();
      this.starts.update((current) => {
        let changed = false;
        const next = { ...current };
        for (const step of list) {
          if (step.running && step.ms === undefined && next[step.id] === undefined) {
            next[step.id] = now;
            changed = true;
          }
        }
        return changed ? next : current;
      });
    });

    effect((onCleanup) => {
      const list = this.steps();
      const timer = window.setTimeout(() => {
        this.knownState.set(new Set(list.map((step) => step.id)));
      }, 700);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const node = this.growRef()?.nativeElement;
      if (!node) return;
      const measure = (): void => this.growHeight.set(node.getBoundingClientRect().height);
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      if (this.openModel() === null && !this.openSteps() && !this.openSources()) return;
      const close = (event: KeyboardEvent): void => {
        if (event.key !== "Escape") return;
        this.openModel.set(null);
        this.openSteps.set(false);
        this.openSources.set(false);
        this.lastToggle?.focus();
      };
      document.addEventListener("keydown", close);
      onCleanup(() => document.removeEventListener("keydown", close));
    });

    effect(() => {
      const counting = this.counting();
      const text = this.noteText();
      if (this.wasRunning && !counting) this.note.set(text);
      this.wasRunning = counting;
    });
  }

  ngOnInit(): void {
    this.openSteps.set(this.defaultOpen());
    this.knownState.set(new Set(this.steps().map((step) => step.id)));
    this.wasRunning = this.counting();
  }

  protected readonly rootClass = computed(() => cn("ui-rsc", this.className()));

  protected known(): Set<string> {
    return this.knownState();
  }

  protected kindOf(kind: string): KindInfo {
    const found = this.dictionary()[kind];
    if (found) return found;
    return {
      color: UNKNOWN.color,
      label: kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : UNKNOWN.label,
    };
  }

  protected timeOf(step: ReasonStep): number {
    if (typeof step.ms === "number" && Number.isFinite(step.ms)) return Math.max(0, step.ms);
    if (step.running) return Math.max(0, this.clock() - (this.starts()[step.id] ?? this.clock()));
    return 0;
  }

  protected readonly total = computed(() =>
    this.steps().reduce((sum, step) => sum + this.timeOf(step), 0),
  );

  protected readonly perKind = computed<Map<string, number>>(() => {
    const map = new Map<string, number>();
    for (const step of this.steps())
      map.set(step.kind, (map.get(step.kind) ?? 0) + this.timeOf(step));
    return map;
  });

  protected readonly kindOrder = computed(() => [...this.perKind().keys()]);

  protected readonly brightest = computed(
    () => [...this.perKind().entries()].toSorted((left, right) => right[1] - left[1])[0]?.[0],
  );

  protected stepsOfModel(id: string): ReasonStep[] {
    return this.steps().filter((step) => step.model === id);
  }

  protected timeOfModel(id: string): number {
    return this.stepsOfModel(id).reduce((sum, step) => sum + this.timeOf(step), 0);
  }

  protected dominantKind(id: string): string | undefined {
    const own = this.stepsOfModel(id);
    if (own.length === 0) return this.brightest();
    const tally = new Map<string, number>();
    for (const step of own) tally.set(step.kind, (tally.get(step.kind) ?? 0) + this.timeOf(step));
    return [...tally.entries()].toSorted((left, right) => right[1] - left[1])[0]?.[0];
  }

  protected readonly fill = computed(() =>
    Math.max(
      this.total(),
      this.estimate() !== undefined && Number.isFinite(this.estimate())
        ? (this.estimate() as number)
        : 0,
      this.counting() ? this.total() / 0.82 : 0,
      1,
    ),
  );
  protected readonly rest = computed(() => this.fill() - this.total());

  protected readonly sourceTotal = computed(() => {
    const count = this.sourceCount();
    return count !== undefined && Number.isFinite(count)
      ? Math.max(0, Math.round(count))
      : this.sources().length;
  });

  protected readonly pixels = computed(() => pixelsOf(this.agent()?.id ?? "agent"));

  protected readonly kindTabStop = computed(() => this.kindTab() ?? this.kindOrder()[0] ?? null);
  protected readonly modelTabStop = computed(() => this.modelTab() ?? this.models()[0]?.id ?? null);

  protected readonly barLabel = computed(() =>
    this.kindOrder()
      .map((kind) => `${this.kindOf(kind).label} ${this.kindTime(kind)}`)
      .join(", "),
  );

  protected readonly markStyle = computed(() =>
    this.agent()?.color ? cssText({ "--ui-rsc-mark": this.agent()!.color }) : null,
  );
  protected readonly restStyle = computed(() => cssText({ flexGrow: Math.max(1, this.rest()) }));
  protected readonly growStyle = computed(() =>
    this.growHeight() === null ? null : cssText({ height: this.growHeight() as number }),
  );

  protected pixelDelay(index: number): number {
    return (Math.floor(index / 3) + (index % 3)) * 120;
  }

  protected segmentTime(step: ReasonStep): string {
    return spanText(this.timeOf(step));
  }

  protected kindTime(kind: string): string {
    return spanText(this.perKind().get(kind) ?? 0);
  }

  protected segmentStyle(step: ReasonStep): string {
    return cssText({ "--ui-rsc-k": this.kindOf(step.kind).color, flexGrow: this.timeOf(step) });
  }

  protected modelBarStyle(step: ReasonStep): string {
    return cssText({
      "--ui-rsc-k": this.kindOf(step.kind).color,
      flexGrow: Math.max(1, this.timeOf(step)),
    });
  }

  protected effortOf(effort: ReasonEffort): number {
    return EFFORT[effort];
  }

  protected selected(step: ReasonStep): boolean {
    if (this.kindFocus() === null && this.modelFocus() === null && this.stepFocus() === null)
      return true;
    return (
      (this.kindFocus() !== null && step.kind === this.kindFocus()) ||
      (this.modelFocus() !== null && step.model === this.modelFocus()) ||
      (this.stepFocus() !== null && step.id === this.stepFocus())
    );
  }

  protected dimOfKind(kind: string): boolean {
    if (this.kindFocus() !== null) return this.kindFocus() !== kind;
    if (this.modelFocus() !== null)
      return !this.steps().some((step) => step.model === this.modelFocus() && step.kind === kind);
    if (this.stepFocus() !== null)
      return !this.steps().some((step) => step.id === this.stepFocus() && step.kind === kind);
    return false;
  }

  protected dimOfModel(id: string): boolean {
    if (this.openModel() === id) return false;
    if (this.modelFocus() !== null) return this.modelFocus() !== id;
    if (this.kindFocus() !== null)
      return !this.steps().some((step) => step.model === id && step.kind === this.kindFocus());
    if (this.stepFocus() !== null)
      return !this.steps().some((step) => step.model === id && step.id === this.stepFocus());
    return false;
  }

  protected modelView(entry: ReasonModel): ModelView {
    const effort = entry.effort ?? "medium";
    const own = this.stepsOfModel(entry.id);
    const kind = this.dominantKind(entry.id);
    const colour = kind === undefined ? undefined : this.kindOf(kind).color;
    const isRunning = own.some((step) => step.running);
    const open = this.openModel() === entry.id;
    const moreId = `${this.uid}-${entry.id}`;
    const selecting =
      this.kindFocus() !== null || this.modelFocus() !== null || this.stepFocus() !== null;
    const lit = open || (selecting && own.some((step) => this.selected(step)));
    const tokenTotal = (entry.tokens?.input ?? 0) + (entry.tokens?.output ?? 0);
    const facts = [
      entry.provider,
      `${own.length} ${own.length === 1 ? "step" : "steps"}`,
      tokenTotal > 0 ? `${countText(tokenTotal)} ${tokenTotal === 1 ? "token" : "tokens"}` : null,
      entry.cost !== undefined && Number.isFinite(entry.cost)
        ? `$${entry.cost < 0.01 ? entry.cost.toFixed(3) : entry.cost.toFixed(2)}`
        : null,
    ].filter((fact): fact is string => fact !== undefined && fact !== null);
    return {
      entry,
      effort,
      own,
      isRunning,
      open,
      moreId,
      lit,
      dim: this.dimOfModel(entry.id),
      facts,
      time: spanText(this.timeOfModel(entry.id)),
      style: colour === undefined ? null : cssText({ "--ui-rsc-k": colour }),
    };
  }

  protected modelLabel(view: ModelView): string {
    const { entry } = view;
    return `${entry.name}${entry.role ? `, ${entry.role}` : ""}, ${view.time}${entry.effort ? `, ${entry.effort} effort` : ""}`;
  }

  protected modelName(id: string): string {
    return this.models().find((entry) => entry.id === id)?.name ?? id;
  }

  protected modelLogo(id: string): TemplateRef<unknown> | null {
    return this.models().find((entry) => entry.id === id)?.logo ?? null;
  }

  protected clearStepFocus(id: string): void {
    if (this.stepFocus() === id) this.stepFocus.set(null);
  }

  protected toggleModel(event: Event, id: string, open: boolean): void {
    this.lastToggle = event.currentTarget as HTMLElement;
    this.openModel.set(open ? null : id);
  }

  protected toggleSources(): void {
    if (this.sources().length === 0) return;
    this.lastToggle = null;
    this.openSources.update((open) => !open);
  }

  protected toggleSteps(event: Event): void {
    this.lastToggle = event.currentTarget as HTMLElement;
    this.openSteps.update((open) => !open);
  }

  protected walkKinds(event: KeyboardEvent): void {
    const order = this.kindOrder();
    if (order.length === 0) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const stop = this.kindTabStop();
    const index = stop === null ? -1 : order.indexOf(stop);
    const delta =
      event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowLeft"
          ? -1
          : event.key === "ArrowDown"
            ? 2
            : event.key === "ArrowUp"
              ? -2
              : 0;
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? order.length - 1
          : Math.max(0, Math.min(order.length - 1, index + delta));
    const next = order[nextIndex] ?? null;
    if (next === null) return;
    this.kindTab.set(next);
    this.kindFocus.set(next);
    const buttons = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
      "[data-kind]",
    );
    for (const button of buttons) if (button.dataset["kind"] === next) button.focus();
  }

  protected walkModels(event: KeyboardEvent): void {
    const models = this.models();
    if (models.length === 0) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const stop = this.modelTabStop();
    const index = models.findIndex((entry) => entry.id === stop);
    const forward =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? -1
          : 0;
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? models.length - 1
          : Math.max(0, Math.min(models.length - 1, index + forward));
    const next = models[nextIndex];
    if (!next) return;
    this.modelTab.set(next.id);
    this.modelFocus.set(next.id);
    const buttons = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
      "[data-model]",
    );
    for (const button of buttons) if (button.dataset["model"] === next.id) button.focus();
  }

  protected readonly cssText = cssText;
}
