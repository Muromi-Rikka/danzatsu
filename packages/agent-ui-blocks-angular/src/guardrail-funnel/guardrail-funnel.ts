import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChildren,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/guardrail-funnel/guardrail-funnel.css";

export interface GuardrailExample {
  id: string;
  text: string;
  match?: string;
  replace?: string;
  rule?: string;
  at?: string;
  code?: boolean;
  logo?: TemplateRef<unknown>;
  action?: string;
  resolved?: string;
}

export interface GuardrailPart {
  id: string;
  label: string;
  value: string | number;
  note?: string;
  share?: number;
}

export type GuardrailIcon = "requests" | "input" | "pii" | "tool" | "output" | "delivered";

export interface GuardrailStage {
  id: string;
  label: string;
  hint?: string;
  passed: number;
  blocked?: number;
  changed?: number;
  verb?: string;
  changedVerb?: string;
  tone?: string;
  icon?: GuardrailIcon;
  examples?: GuardrailExample[];
  parts?: GuardrailPart[];
}

export interface GuardrailFunnelProps {
  stages: GuardrailStage[];
  title?: string;
  agent?: string;
  ranges?: string[];
  range?: string;
  onRangeChange?: (range: string) => void;
  live?: boolean;
  defaultStage?: string;
  onStageChange?: (id: string) => void;
  onAction?: (stageId: string, exampleId: string) => void;
  className?: string;
}

const TONES = ["blue", "pink", "purple", "orange", "amber", "green"];

const FUNNEL_WIDTH = 229;
const BAND_HEIGHT = 16;
const BAND_STEP = 40;

const NUMBER = new Intl.NumberFormat("en-US");

const GLYPHS: Record<GuardrailIcon, string[]> = {
  requests: [
    "M7 2.5C5.59269 2.66536 4.62427 3.01488 3.89124 3.75363C2.5 5.15575 2.5 7.41242 2.5 11.9258C2.5 16.4391 2.5 18.6958 3.89124 20.0979C5.28249 21.5 7.52166 21.5 12 21.5C16.4783 21.5 18.7175 21.5 20.1088 20.0979C21.5 18.6958 21.5 16.4391 21.5 11.9258C21.5 7.41242 21.5 5.15575 20.1088 3.75363C19.3757 3.01488 18.4073 2.66536 17 2.5",
    "M9.5 8C9.99153 8.5057 11.2998 10.5 12 10.5M14.5 8C14.0085 8.5057 12.7002 10.5 12 10.5M12 10.5V2.5",
    "M21.5 13.5H16.5743C15.7322 13.5 15.0706 14.2036 14.6995 14.9472C14.2963 15.7551 13.4889 16.5 12 16.5C10.5111 16.5 9.70373 15.7551 9.30054 14.9472C8.92942 14.2036 8.26777 13.5 7.42566 13.5H2.5",
  ],
  input: [
    "M18.7088 3.49534C16.8165 2.55382 14.5009 2 12 2C9.4991 2 7.1835 2.55382 5.29116 3.49534C4.36318 3.95706 3.89919 4.18792 3.4496 4.91378C3 5.63965 3 6.34248 3 7.74814V11.2371C3 16.9205 7.54236 20.0804 10.173 21.4338C10.9067 21.8113 11.2735 22 12 22C12.7265 22 13.0933 21.8113 13.8269 21.4338C16.4576 20.0804 21 16.9205 21 11.2371L21 7.74814C21 6.34249 21 5.63966 20.5504 4.91378C20.1008 4.18791 19.6368 3.95706 18.7088 3.49534Z",
    "M9 11.5C9 11.5 10.4079 11.7519 11 13.5C11 13.5 12.5 10.5 15 9.5",
  ],
  pii: [
    "M19.439 15.439C20.3636 14.5212 21.0775 13.6091 21.544 12.955C21.848 12.5287 22 12.3155 22 12C22 11.6845 21.848 11.4713 21.544 11.045C20.1779 9.12944 16.6892 5 12 5C11.0922 5 10.2294 5.15476 9.41827 5.41827M6.74742 6.74742C4.73118 8.1072 3.24215 9.94266 2.45604 11.045C2.15201 11.4713 2 11.6845 2 12C2 12.3155 2.15201 12.5287 2.45604 12.955C3.8221 14.8706 7.31078 19 12 19C13.9908 19 15.7651 18.2557 17.2526 17.2526",
    "M9.85786 10C9.32783 10.53 9 11.2623 9 12.0711C9 13.6887 10.3113 15 11.9289 15C12.7377 15 13.47 14.6722 14 14.1421",
    "M3 3L21 21",
  ],
  tool: [
    "M20.3584 13.3567C19.1689 14.546 16.9308 14.4998 13.4992 14.4998C11.2914 14.4998 9.50138 12.7071 9.50024 10.4993C9.50024 7.07001 9.454 4.83065 10.6435 3.64138C11.8329 2.45212 12.3583 2.50027 17.6274 2.50027C18.1366 2.49809 18.3929 3.11389 18.0329 3.47394L15.3199 6.18714C14.6313 6.87582 14.6294 7.99233 15.3181 8.68092C16.0068 9.36952 17.1234 9.36959 17.8122 8.68109L20.5259 5.96855C20.886 5.60859 21.5019 5.86483 21.4997 6.37395C21.4997 11.6422 21.5479 12.1675 20.3584 13.3567Z",
    "M13.5 14.5L7.32842 20.6716C6.22386 21.7761 4.433 21.7761 3.32843 20.6716C2.22386 19.567 2.22386 17.7761 3.32843 16.6716L9.5 10.5",
    "M5.50896 18.5H5.5",
  ],
  output: [
    "M6.09881 19.5C4.7987 19.3721 3.82475 18.9816 3.17157 18.3284C2 17.1569 2 15.2712 2 11.5V11C2 7.22876 2 5.34315 3.17157 4.17157C4.34315 3 6.22876 3 10 3H11.5M6.5 18C6.29454 19.0019 5.37769 21.1665 6.31569 21.8651C6.806 22.2218 7.58729 21.8408 9.14987 21.0789C10.2465 20.5441 11.3562 19.9309 12.5546 19.655C12.9931 19.5551 13.4395 19.5125 14 19.5C17.7712 19.5 19.6569 19.5 20.8284 18.3284C21.947 17.2098 21.9976 15.4403 21.9999 12",
    "M8 14H14M8 9H11",
    "M15.2 3.2L20.8 8.8M22 6C22 3.79086 20.2091 2 18 2C15.7909 2 14 3.79086 14 6C14 8.20914 15.7909 10 18 10C20.2091 10 22 8.20914 22 6Z",
  ],
  delivered: [
    "M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z",
    "M8 12.5L10.5 15L16 9",
  ],
};

const FALLBACK_ICONS: GuardrailIcon[] = ["requests", "input", "pii", "tool", "output", "delivered"];

function shareOf(part: number, whole: number): string {
  if (whole <= 0) return "0%";
  return `${Number(((part / whole) * 100).toFixed(1))}%`;
}

function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function round(value: number): number {
  return Number(value.toFixed(4));
}

/** The band of a stage is as wide as what reached it; the blocked part shows in a stage's colour at its ends. */
function widthsOf(stages: GuardrailStage[]): { inner: number[]; outer: number[] } {
  const total = stages[0]?.passed ?? 0;
  const inner = stages.map((stage) =>
    total > 0
      ? Math.min(FUNNEL_WIDTH, FUNNEL_WIDTH * (Math.max(0, stage.passed) / total) ** 2)
      : FUNNEL_WIDTH,
  );
  const outer = inner.map((width, index) =>
    index === 0 ? width : Math.max(width, inner[index - 1] ?? width),
  );
  return { inner, outer };
}

let nextId = 0;

@Component({
  selector: "dz-guardrail-funnel",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-labelledby]="titleId">
      <header class="ui-gdfc__bar">
        <span class="ui-gdfc__title" [attr.id]="titleId" dir="auto">{{ title() }}</span>
        @if (agent()) {
          <span class="ui-gdfc__agent" dir="auto" [attr.title]="agent()">
            <span class="ui-gdfc__mark" [attr.data-busy]="live() ? '' : null" aria-hidden="true">
              @for (cell of markCells(); track $index) {
                <i
                  [attr.data-on]="cell.on ? '' : null"
                  [attr.style]="'animation-delay: ' + cell.delay + 'ms;'"
                ></i>
              }
            </span>
            <span class="ui-gdfc__agent-name">{{ agent() }}</span>
          </span>
        }
        <span class="ui-gdfc__state">
          @if (live()) {
            <span class="ui-gdfc__live">
              <span class="ui-gdfc__dot" aria-hidden="true"></span>
              <span class="ui-gdfc__live-word">Live</span>
            </span>
          }
          @if (ranges() && ranges()!.length > 1) {
            <span
              class="ui-gdfc__ranges"
              role="radiogroup"
              aria-label="Time range"
              tabindex="-1"
              (keydown)="onRangesKeyDown($event)"
            >
              @for (entry of ranges(); track entry) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="entry === activeRange()"
                  [attr.tabindex]="entry === activeRange() ? 0 : -1"
                  class="ui-gdfc__range"
                  (click)="pickRange(entry)"
                >
                  {{ entry }}
                </button>
              }
            </span>
          }
        </span>
      </header>

      <div
        class="ui-gdfc__stages"
        [attr.style]="'grid-template-rows: repeat(' + Math.max(1, stages().length) + ', 40px);'"
      >
        <ul
          class="ui-gdfc__list"
          role="listbox"
          aria-label="Guardrail stages"
          aria-orientation="vertical"
          (keydown)="onListKeyDown($event)"
        >
          @for (entry of stages(); track entry.id; let index = $index) {
            <li
              #row
              role="option"
              [attr.aria-selected]="shown() === entry.id"
              [attr.aria-controls]="panelId"
              [attr.aria-label]="labelOf(entry)"
              [attr.tabindex]="shown() === entry.id ? 0 : -1"
              class="ui-gdfc__row"
              [attr.data-on]="shown() === entry.id ? '' : null"
              [attr.style]="toneStyle(entry, index)"
              (focus)="show(entry.id)"
              (mouseenter)="show(entry.id)"
              (click)="pickStage(entry.id)"
            >
              <span class="ui-gdfc__name">
                <span class="ui-gdfc__head">
                  <span class="ui-gdfc__icon">
                    <svg
                      class="ui-gdfc__glyph"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      @for (d of glyphPaths(entry, index); track $index) {
                        <path [attr.d]="d"></path>
                      }
                    </svg>
                  </span>
                  <span class="ui-gdfc__label" dir="auto" [attr.title]="entry.label">
                    {{ entry.label }}
                  </span>
                </span>
                <span class="ui-gdfc__meta" dir="auto">{{ metaOf(entry, index) }}</span>
              </span>
              <span class="ui-gdfc__gap" aria-hidden="true"></span>
              <span class="ui-gdfc__nums">
                <span class="ui-gdfc__count">{{ number(entry.passed) }}</span>
                <span class="ui-gdfc__pct">{{ shareOf(entry.passed, total()) }}</span>
              </span>
            </li>
          }
        </ul>

        <div class="ui-gdfc__funnel" aria-hidden="true">
          <svg
            class="ui-gdfc__svg"
            [attr.width]="FUNNEL_WIDTH"
            [attr.height]="funnelHeight()"
            [attr.viewBox]="'0 0 ' + FUNNEL_WIDTH + ' ' + funnelHeight()"
          >
            <defs>
              <linearGradient [attr.id]="uid + '-core'" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" class="ui-gdfc__g-core-a"></stop>
                <stop offset="1" class="ui-gdfc__g-core-b"></stop>
              </linearGradient>
              <linearGradient [attr.id]="uid + '-sheen'" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" class="ui-gdfc__g-sheen" stop-opacity="0"></stop>
                <stop offset="0.5" class="ui-gdfc__g-sheen"></stop>
                <stop offset="1" class="ui-gdfc__g-sheen" stop-opacity="0"></stop>
              </linearGradient>
              @for (entry of stages(); track entry.id; let index = $index) {
                <clipPath [attr.id]="uid + '-c' + index">
                  <rect
                    class="ui-gdfc__clip"
                    [attr.x]="clipX(index)"
                    [attr.y]="12 + index * 40"
                    [attr.width]="outer()[index] ?? 229"
                    [attr.height]="16"
                    rx="5"
                  ></rect>
                </clipPath>
              }
            </defs>
            @for (entry of stages().slice(1); track entry.id; let offset = $index) {
              <path
                class="ui-gdfc__taper"
                [attr.d]="taperPath(offset + 1)"
                [attr.style]="'d: ' + taperStyle(offset + 1) + ';'"
              ></path>
            }
            @for (entry of stages(); track entry.id; let index = $index) {
              <g class="ui-gdfc__stage" [attr.style]="stageStyle(entry, index)">
                @if (shrinks(index)) {
                  <rect
                    class="ui-gdfc__end"
                    [attr.y]="12 + index * 40"
                    height="16"
                    rx="5"
                    [attr.x]="round(outerX(index))"
                    [attr.width]="round(outerWidth(index))"
                    [attr.style]="rectStyle(outerX(index), outerWidth(index))"
                  ></rect>
                }
                <rect
                  class="ui-gdfc__core"
                  [attr.data-last]="index === stages().length - 1 ? '' : null"
                  [attr.y]="12 + index * 40"
                  height="16"
                  rx="5"
                  [attr.fill]="'url(#' + uid + '-core)'"
                  [attr.x]="round(coreX(index))"
                  [attr.width]="round(inner()[index] ?? 229)"
                  [attr.style]="rectStyle(coreX(index), inner()[index] ?? 229)"
                ></rect>
                @if (bandWidth(index); as width) {
                  <rect
                    class="ui-gdfc__band"
                    [attr.y]="15 + index * 40"
                    height="10"
                    rx="3"
                    [attr.x]="round(bandX(index))"
                    [attr.width]="round(width)"
                    [attr.style]="rectStyle(bandX(index), width)"
                  ></rect>
                }
                <g [attr.clip-path]="'url(#' + uid + '-c' + index + ')'">
                  <rect
                    class="ui-gdfc__sheen"
                    [attr.x]="round(sheenX(index))"
                    [attr.y]="12 + index * 40"
                    [attr.width]="round(sheenWidth(index))"
                    height="16"
                    [attr.fill]="'url(#' + uid + '-sheen)'"
                    [attr.style]="cssText({ '--ui-gdfc-run': round(sheenRun(index)) + 'px' })"
                  ></rect>
                </g>
              </g>
            }
          </svg>
        </div>
      </div>

      @if (stage(); as current) {
        <div
          class="ui-gdfc__panel"
          [attr.id]="panelId"
          role="region"
          [attr.aria-label]="'Caught at ' + current.label"
          aria-live="polite"
          [attr.style]="panelStyle(current)"
        >
          <div class="ui-gdfc__panel-head">
            <span class="ui-gdfc__panel-title" dir="auto" [attr.title]="current.label">
              {{ current.label }}
            </span>
            @if (current.hint) {
              <span class="ui-gdfc__panel-hint" dir="auto">{{ current.hint }}</span>
            }
          </div>
          @if ((current.examples?.length ?? 0) > 0 || (current.parts?.length ?? 0) > 0) {
            <ul class="ui-gdfc__examples" [attr.style]="'height: 156px;'">
              @for (example of current.examples ?? []; track example.id) {
                <li class="ui-gdfc__ex">
                  @if (example.logo) {
                    <span class="ui-gdfc__logo" aria-hidden="true">
                      <ng-container *ngTemplateOutlet="example.logo" />
                    </span>
                  }
                  <span class="ui-gdfc__ex-body">
                    <span
                      class="ui-gdfc__ex-text"
                      [attr.data-code]="example.code ? '' : null"
                      dir="auto"
                      [attr.title]="example.replace ? null : example.text"
                    >
                      @if (textOf(example); as text) {
                        @if (text.plain) {
                          {{ text.after }}
                        } @else {
                          {{ text.before
                          }}<mark
                            class="ui-gdfc__hit"
                            [attr.data-masked]="text.masked ? '' : null"
                            >{{ text.mark }}</mark
                          >{{ text.after }}
                        }
                      }
                    </span>
                    <span class="ui-gdfc__ex-meta">
                      @if (example.rule) {
                        <span class="ui-gdfc__rule" dir="auto" [attr.title]="example.rule">
                          {{ example.rule }}
                        </span>
                      }
                      @if (example.at) {
                        <span class="ui-gdfc__at">{{ example.at }}</span>
                      }
                    </span>
                  </span>
                  @if (example.resolved) {
                    <span class="ui-gdfc__done">
                      <svg class="ui-gdfc__check" viewBox="0 0 12 12" aria-hidden="true">
                        <path
                          d="M2.5 6.2L4.8 8.5L9.5 3.8"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span dir="auto">{{ example.resolved }}</span>
                    </span>
                  } @else if (example.action) {
                    <button
                      type="button"
                      class="ui-gdfc__act"
                      [attr.title]="example.action"
                      (click)="runAction(current.id, example)"
                    >
                      {{ example.action }}
                    </button>
                  }
                </li>
              }
              @if ((current.examples?.length ?? 0) === 0) {
                @for (part of current.parts ?? []; track part.id) {
                  <li class="ui-gdfc__part">
                    <span class="ui-gdfc__part-line">
                      <span class="ui-gdfc__part-label">{{ part.label }}</span>
                      @if (part.note) {
                        <span class="ui-gdfc__part-note">{{ part.note }}</span>
                      }
                      <span class="ui-gdfc__part-value">{{ partValue(part) }}</span>
                      @if (part.share !== undefined) {
                        <span class="ui-gdfc__part-pct">{{ shareOf(part.share, 1) }}</span>
                      }
                    </span>
                    @if (part.share !== undefined) {
                      <span class="ui-gdfc__part-track">
                        <span
                          class="ui-gdfc__part-fill"
                          [attr.style]="
                            'width: ' + Math.max(0, Math.min(1, part.share)) * 100 + '%;'
                          "
                        ></span>
                      </span>
                    }
                  </li>
                }
              }
            </ul>
          } @else {
            <div class="ui-gdfc__empty">{{ emptyText(current) }}</div>
          }
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuardrailFunnel {
  readonly stages = input<GuardrailStage[]>([]);
  readonly title = input("Guardrails");
  readonly agent = input<string>();
  readonly ranges = input<string[]>();
  readonly range = input<string>();
  readonly live = input(false);
  readonly defaultStage = input<string>();
  readonly className = input("");
  readonly onRangeChange = output<string>();
  readonly onStageChange = output<string>();
  readonly onAction = output<[stageId: string, exampleId: string]>();

  protected readonly FUNNEL_WIDTH = FUNNEL_WIDTH;
  protected readonly uid = `dz-gdfc-${nextId++}`;
  protected readonly titleId = `${this.uid}-t`;
  protected readonly panelId = `${this.uid}-p`;
  protected readonly Math = Math;
  protected readonly number = (value: number): string => NUMBER.format(value);
  protected readonly shareOf = shareOf;
  protected readonly round = round;
  protected readonly cssText = cssText;

  private readonly ownPick = signal<string | null | undefined>(undefined);
  private readonly ownShown = signal<string | null | undefined>(undefined);
  private readonly ownRange = signal<string | undefined>(undefined);
  private readonly rangeSeen = signal<string | undefined>(undefined);
  private readonly rowRefs = viewChildren<ElementRef<HTMLElement>>("row");

  protected readonly rootClass = computed(() => cn("ui-gdfc", this.className()));
  private readonly firstCaught = computed(() =>
    this.stages().find((stage) => (stage.blocked ?? 0) > 0 || (stage.changed ?? 0) > 0),
  );
  private seeded = false;
  private seedValue: string | null = null;
  /* Like `defaultStage` in React, the seed is read once on mount; later prop changes do not move it. */
  private readonly initial = computed(() => {
    if (!this.seeded) {
      this.seeded = true;
      this.seedValue =
        this.defaultStage() ?? this.firstCaught()?.id ?? this.stages()[0]?.id ?? null;
    }
    return this.seedValue;
  });
  protected readonly picked = computed(() => {
    const own = this.ownPick();
    return own === undefined ? this.initial() : own;
  });
  protected readonly shown = computed(() => {
    const own = this.ownShown();
    return own === undefined ? this.initial() : own;
  });
  protected readonly activeRange = computed(() => this.ownRange() ?? this.ranges()?.[0]);
  protected readonly total = computed(() => this.stages()[0]?.passed ?? 0);
  private readonly widths = computed(() => widthsOf(this.stages()));
  protected readonly inner = computed(() => this.widths().inner);
  protected readonly outer = computed(() => this.widths().outer);
  protected readonly funnelHeight = computed(() => this.stages().length * BAND_STEP);
  protected readonly stage = computed(() => {
    const shown = this.shown();
    return shown === null ? undefined : this.stages().find((entry) => entry.id === shown);
  });
  protected readonly markCells = computed(() => {
    const bits = fnv1a(this.agent() ?? "") & 0x1ff;
    return Array.from({ length: 9 }, (_, cell) => ({
      on: Math.floor(bits / 2 ** cell) % 2 !== 0,
      delay: (Math.floor(cell / 3) + (cell % 3)) * 120,
    }));
  });

  constructor() {
    effect(() => {
      const range = this.range();
      if (range === this.rangeSeen()) return;
      this.rangeSeen.set(range);
      this.ownRange.set(range);
    });
  }

  protected toneOf(entry: GuardrailStage, index: number): string {
    return entry.tone ?? TONES[index % TONES.length]!;
  }

  protected toneStyle(entry: GuardrailStage, index: number): string {
    return cssText({ "--ui-gdfc-c": `var(--ui-gdfc-t-${this.toneOf(entry, index)})` });
  }

  protected stageStyle(entry: GuardrailStage, index: number): string {
    return cssText({
      "--ui-gdfc-c": `var(--ui-gdfc-t-${this.toneOf(entry, index)})`,
      "--ui-gdfc-i": index,
    });
  }

  protected panelStyle(entry: GuardrailStage): string {
    return cssText({
      "--ui-gdfc-c": `var(--ui-gdfc-t-${this.toneOf(entry, this.stages().indexOf(entry))})`,
    });
  }

  protected glyphPaths(entry: GuardrailStage, index: number): string[] {
    const key = entry.icon ?? FALLBACK_ICONS[index] ?? "requests";
    return GLYPHS[key] ?? GLYPHS.requests;
  }

  protected metaOf(entry: GuardrailStage, index: number): string {
    if (index === 0) return "Came in";
    if (index === this.stages().length - 1) return "Reached the user";
    if ((entry.changed ?? 0) > 0) {
      return `${NUMBER.format(entry.changed ?? 0)} ${entry.changedVerb ?? "redacted"}`;
    }
    if ((entry.blocked ?? 0) > 0) {
      return `${NUMBER.format(entry.blocked ?? 0)} ${entry.verb ?? "blocked"}`;
    }
    return "";
  }

  protected labelOf(entry: GuardrailStage): string {
    const total = this.total();
    const through = `${NUMBER.format(entry.passed)} through`;
    const share = `${shareOf(entry.passed, total)} of all requests`;
    const drop =
      (entry.blocked ?? 0) > 0
        ? `, ${NUMBER.format(entry.blocked ?? 0)} ${entry.verb ?? "blocked"} (${shareOf(entry.blocked ?? 0, total)})`
        : (entry.changed ?? 0) > 0
          ? `, ${NUMBER.format(entry.changed ?? 0)} ${entry.changedVerb ?? "changed"} (${shareOf(entry.changed ?? 0, total)})`
          : "";
    const hint = entry.hint ? `, ${entry.hint}` : "";
    return `${entry.label}${hint}: ${through}${drop}, ${share}`;
  }

  protected clipX(index: number): number {
    const width = this.outer()[index] ?? FUNNEL_WIDTH;
    return (FUNNEL_WIDTH - width) / 2;
  }

  protected outerWidth(index: number): number {
    return this.outer()[index] ?? FUNNEL_WIDTH;
  }

  protected coreX(index: number): number {
    const core = this.inner()[index] ?? FUNNEL_WIDTH;
    return (FUNNEL_WIDTH - core) / 2;
  }

  protected outerX(index: number): number {
    return (FUNNEL_WIDTH - this.outerWidth(index)) / 2;
  }

  protected shrinks(index: number): boolean {
    return this.outerWidth(index) > (this.inner()[index] ?? FUNNEL_WIDTH) + 0.0001;
  }

  protected sheenWidth(index: number): number {
    return this.outerWidth(index) * 0.35;
  }

  protected sheenX(index: number): number {
    return this.outerX(index) - this.sheenWidth(index);
  }

  protected sheenRun(index: number): number {
    return this.outerWidth(index) + this.sheenWidth(index);
  }

  protected bandWidth(index: number): number | null {
    const entry = this.stages()[index];
    if (!entry) return null;
    const changed = entry.changed ?? 0;
    if (changed <= 0 || entry.passed <= 0) return null;
    const core = this.inner()[index] ?? FUNNEL_WIDTH;
    return core * Math.min(1, changed / entry.passed);
  }

  protected bandX(index: number): number {
    const core = this.inner()[index] ?? FUNNEL_WIDTH;
    const width = this.bandWidth(index) ?? 0;
    return this.coreX(index) + (core - width) / 2;
  }

  protected rectStyle(x: number, width: number): string {
    return cssText({ x: `${round(x)}px`, width: `${round(width)}px` });
  }

  protected taperPath(index: number): string {
    const width = this.outerWidth(index);
    const x = (FUNNEL_WIDTH - width) / 2;
    const right = x + width;
    const top = 12 + (index - 1) * BAND_STEP + BAND_HEIGHT;
    const bottom = 12 + index * BAND_STEP;
    const middle = (top + bottom) / 2;
    return `M${round(x)} ${top}C${round(x)} ${middle} ${round(x)} ${middle} ${round(x)} ${bottom}H${round(right)}C${round(right)} ${middle} ${round(right)} ${middle} ${round(right)} ${top}Z`;
  }

  protected taperStyle(index: number): string {
    const width = this.outerWidth(index);
    const x = (FUNNEL_WIDTH - width) / 2;
    const right = x + width;
    const top = 12 + (index - 1) * BAND_STEP + BAND_HEIGHT;
    const bottom = 12 + index * BAND_STEP;
    const middle = (top + bottom) / 2;
    return `path("M ${round(x)} ${top} C ${round(x)} ${middle} ${round(x)} ${middle} ${round(x)} ${bottom} H ${round(right)} C ${round(right)} ${middle} ${round(right)} ${middle} ${round(right)} ${top} Z")`;
  }

  protected textOf(example: GuardrailExample): {
    before: string;
    mark: string;
    after: string;
    masked: boolean;
    plain: boolean;
  } {
    const mark = example.replace ?? example.match;
    if (!mark || !example.match || !example.text.includes(example.match)) {
      return { before: "", mark: "", after: example.text, masked: false, plain: true };
    }
    const [before = "", ...rest] = example.text.split(example.match);
    return {
      before,
      mark,
      after: rest.join(example.match),
      masked: example.replace !== undefined,
      plain: false,
    };
  }

  protected partValue(part: GuardrailPart): string {
    return typeof part.value === "number" ? NUMBER.format(part.value) : part.value;
  }

  protected emptyText(entry: GuardrailStage): string {
    if (entry.blocked || entry.changed) return "No examples kept for this range";
    const stages = this.stages();
    return entry.id === stages[0]?.id || entry.id === stages[stages.length - 1]?.id
      ? "Pick a check to see what it caught"
      : "Nothing caught in this range";
  }

  protected show(id: string): void {
    this.ownShown.set(id);
  }

  protected pickStage(id: string): void {
    this.ownPick.set(id);
    this.ownShown.set(id);
    this.onStageChange.emit(id);
  }

  protected pickRange(next: string): void {
    this.ownRange.set(next);
    this.onRangeChange.emit(next);
  }

  private moveRange(delta: number | "first" | "last"): void {
    const ranges = this.ranges();
    if (!ranges || ranges.length === 0) return;
    const index = Math.max(0, ranges.indexOf(this.activeRange() ?? ""));
    const nextIndex =
      delta === "first"
        ? 0
        : delta === "last"
          ? ranges.length - 1
          : (index + delta + ranges.length) % ranges.length;
    const next = ranges[nextIndex];
    if (next !== undefined) this.pickRange(next);
  }

  protected onRangesKeyDown(event: KeyboardEvent): void {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      this.moveRange(1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      this.moveRange(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      this.moveRange("first");
    } else if (event.key === "End") {
      event.preventDefault();
      this.moveRange("last");
    }
  }

  private focusStage(id: string | undefined): void {
    if (id === undefined) return;
    this.ownShown.set(id);
    const index = this.stages().findIndex((entry) => entry.id === id);
    this.rowRefs()[index]?.nativeElement.focus();
  }

  protected onListKeyDown(event: KeyboardEvent): void {
    const ids = this.stages().map((entry) => entry.id);
    const shown = this.shown();
    const index = shown === null ? -1 : ids.indexOf(shown);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.focusStage(ids[Math.min(ids.length - 1, index + 1)]);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.focusStage(ids[Math.max(0, index - 1)]);
    } else if (event.key === "Home") {
      event.preventDefault();
      this.focusStage(ids[0]);
    } else if (event.key === "End") {
      event.preventDefault();
      this.focusStage(ids[ids.length - 1]);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (shown !== null) {
        this.ownPick.set(shown);
        this.ownShown.set(shown);
        this.onStageChange.emit(shown);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      const picked = this.picked();
      this.ownShown.set(picked);
      if (picked !== null) this.focusStage(picked);
    }
  }

  protected runAction(stageId: string, example: GuardrailExample): void {
    this.onAction.emit([stageId, example.id]);
  }
}
