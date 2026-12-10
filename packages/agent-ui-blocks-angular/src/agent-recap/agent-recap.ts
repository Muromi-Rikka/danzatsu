import { NgTemplateOutlet } from "@angular/common";
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from "@angular/core";
import type { OnDestroy } from "@angular/core";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-recap/agent-recap.css";

export type RecapKind = "needs" | "failed" | "done";

export interface RecapEvent {
  id: string;
  at: Date | string | number;
  kind: RecapKind;
  title: string;
  detail?: string;
  logo?: TemplateRef<unknown>;
  count?: number;
  action?: string;
  doneLabel?: string;
}

export type RecapAction = "primary" | "review";

export interface AgentRecapProps {
  events: RecapEvent[];
  since?: Date | string | number;
  until?: Date | string | number;
  onAction?: (event: RecapEvent, action: RecapAction) => void | Promise<void>;
  onUndo?: (event: RecapEvent) => void;
  onRedo?: (event: RecapEvent) => void;
  limit?: number;
  replay?: number;
  title?: string;
  locale?: string;
  className?: string;
}

const LANES: RecapKind[] = ["needs", "failed", "done"];

const LANE_NAME: Record<RecapKind, string> = {
  needs: "Needs you",
  failed: "Failed",
  done: "Done",
};

const LANE_WORD: Record<RecapKind, string> = {
  needs: "need you",
  failed: "failed",
  done: "done",
};

const LANE_EMPTY: Record<RecapKind, string> = {
  needs: "Nothing needs you.",
  failed: "Nothing failed.",
  done: "Nothing finished.",
};

const SAMPLES = 120;
const CHART_FLOOR = 95.68;

function toMs(value: Date | string | number | undefined): number | null {
  if (value === undefined) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function prefersStill(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.dataset.motion === "off") return true;
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function spanLabel(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

function doneLabel(event: RecapEvent): string {
  return event.doneLabel ?? (event.kind === "failed" ? "Retried" : "Done");
}

interface Placed {
  event: RecapEvent;
  at: number;
  x: number;
  weight: number;
}

interface Peak extends Placed {
  y: number;
  sigma: number;
}

interface Dot {
  id: string;
  kind: RecapKind;
  x: number;
  y: number;
}

interface Chart {
  line: string;
  area: string;
  dots: Dot[];
  grid: { horizontal: number[]; vertical: number[] };
}

interface FocusTarget {
  id: string;
  target: "undo" | "primary" | "redo";
}

let nextId = 0;

@Component({
  selector: "dz-rcp-kind",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (kind() === "done") {
      <svg
        class="ui-rcp__kind"
        data-kind="done"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="5.75"></circle>
        <path d="m5.6 8.2 1.6 1.6 3.2-3.4"></path>
      </svg>
    } @else if (kind() === "failed") {
      <svg
        class="ui-rcp__kind"
        data-kind="failed"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          d="M7.13 2.75a1 1 0 0 1 1.74 0l5.2 9.25a1 1 0 0 1-.87 1.5H2.8a1 1 0 0 1-.87-1.5z"
        ></path>
        <path d="M8 6.5v2.75M8 11.25v.01"></path>
      </svg>
    } @else {
      <svg
        class="ui-rcp__kind"
        data-kind="needs"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="8" cy="5.25" r="2.5"></circle>
        <path d="M3.25 13.25c.6-2.35 2.45-3.75 4.75-3.75s4.15 1.4 4.75 3.75"></path>
      </svg>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecapKindIcon {
  readonly kind = input.required<RecapKind>();
}

@Component({
  selector: "dz-agent-recap",
  imports: [NgTemplateOutlet, RecapKindIcon],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section
      #root
      [attr.class]="rootClass()"
      [attr.aria-label]="title()"
      [attr.style]="rootStyle()"
    >
      <p class="ui-rcp__sr" aria-live="polite">{{ live() }}</p>
      <header class="ui-rcp__head">
        <div>
          <h2 class="ui-rcp__title">{{ title() }}</h2>
          <p class="ui-rcp__since">
            Since {{ time(start()) }}
            <span class="ui-rcp__pill">{{ spanLabel(end() - start()) }}</span>
          </p>
        </div>
        <ul class="ui-rcp__counts" aria-label="Summary">
          @for (kind of summaryKinds; track kind) {
            <li [attr.data-kind]="kind">
              <dz-rcp-kind [kind]="kind" />
              <b>{{ counts()[kind] }}</b>
              {{ LANE_WORD[kind] }}
            </li>
          }
        </ul>
      </header>

      <div
        class="ui-rcp__chart"
        aria-hidden="true"
        (pointermove)="onChartMove($event)"
        (pointerleave)="hover.set(null)"
      >
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient [attr.id]="gradientId + '-fade'" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="var(--ui-rcp-area)" stop-opacity="1" />
              <stop offset="1" stop-color="var(--ui-rcp-area)" stop-opacity="0" />
            </linearGradient>
            <clipPath [attr.id]="gradientId + '-clip'">
              <rect x="0" y="0" [attr.width]="reveal()" height="100" />
            </clipPath>
          </defs>
          <g class="ui-rcp__grid">
            @for (y of chart().grid.horizontal; track y) {
              <line
                x1="0"
                x2="1000"
                [attr.y1]="y"
                [attr.y2]="y"
                vectorEffect="non-scaling-stroke"
              />
            }
            @for (x of chart().grid.vertical; track x) {
              <line [attr.x1]="x" [attr.x2]="x" y1="0" y2="100" vectorEffect="non-scaling-stroke" />
            }
          </g>
          <g [attr.clipPath]="'url(#' + gradientId + '-clip)'">
            <path class="ui-rcp__area" [attr.d]="chart().area" [attr.fill]="areaFill()" />
            <path class="ui-rcp__line" [attr.d]="chart().line" />
          </g>
        </svg>
        <span class="ui-rcp__frame"></span>
        @for (dot of chart().dots; track dot.id) {
          <span
            class="ui-rcp__dot"
            [attr.data-kind]="dot.kind"
            [attr.data-on]="dot.x <= reveal() + 1e-6 ? 'true' : null"
            [attr.data-hot]="hover()?.id === dot.id || hotCard() === dot.id ? 'true' : null"
            [attr.style]="dotStyle(dot)"
          ></span>
        }
        @if (hover(); as spot) {
          <span class="ui-rcp__cursor" [attr.style]="'left: ' + spot.fraction * 100 + '%'"></span>
        }
        @if (tip(); as dot) {
          <span
            class="ui-rcp__tip"
            [attr.data-edge]="dot.x < 120 ? 'start' : dot.x > 880 ? 'end' : null"
            [attr.style]="'left: ' + dot.x / 10 + '%; top: ' + dot.y + '%;'"
          >
            {{ titleOf(dot.id) }}
          </span>
        }
      </div>

      <div class="ui-rcp__ends" aria-hidden="true">
        <span>{{ time(start()) }}</span>
        <span>{{ time(end()) }}</span>
      </div>

      <div class="ui-rcp__board">
        @for (kind of LANES; track kind) {
          <div class="ui-rcp__lane" [attr.data-kind]="kind">
            <h3 class="ui-rcp__lane-head">
              <span>
                <dz-rcp-kind [kind]="kind" />
                {{ LANE_NAME[kind] }}
              </span>
              <span class="ui-rcp__lane-n">{{ laneEvents(kind).length }}</span>
            </h3>
            <ul class="ui-rcp__cards">
              @if (shownEvents(kind).length === 0) {
                <li class="ui-rcp__empty">{{ LANE_EMPTY[kind] }}</li>
              }
              @for (event of shownEvents(kind); track event.id) {
                <li
                  class="ui-rcp__card"
                  [attr.data-card-id]="event.id"
                  [attr.data-kind]="event.kind"
                  [attr.data-state]="cardState(event)"
                  [attr.data-seen]="progress() > 0 ? 'true' : null"
                  [attr.data-hot]="isHot(event.id) ? 'true' : null"
                  (pointerenter)="hotCard.set(event.id)"
                  (pointerleave)="clearHot(event.id)"
                  (focusin)="hotCard.set(event.id)"
                  (focusout)="onCardBlur($event, event.id)"
                >
                  <span class="ui-rcp__card-top">
                    @if (event.logo; as logo) {
                      <span class="ui-rcp__mark" aria-hidden="true">
                        <ng-container *ngTemplateOutlet="logo" />
                      </span>
                    }
                    <span class="ui-rcp__card-title" [attr.title]="event.title">{{
                      event.title
                    }}</span>
                  </span>
                  <span class="ui-rcp__card-meta">
                    <span class="ui-rcp__detail" [attr.title]="event.detail">{{
                      event.detail ?? ""
                    }}</span>
                    @if (event.count !== undefined) {
                      <span class="ui-rcp__tag">{{ event.count }}</span>
                    }
                    <time class="ui-rcp__time" [attr.dateTime]="cardIso(event)">
                      {{ time(toMs(event.at) ?? start()) }}
                    </time>
                  </span>
                  <span class="ui-rcp__card-foot">
                    <span class="ui-rcp__status">
                      @if (isReverted(event.id)) {
                        <span class="ui-rcp__state" data-off="true">Undone</span>
                      } @else if (labelOf(event.id); as label) {
                        <span class="ui-rcp__state">{{ label }}</span>
                      } @else if (event.kind === "done") {
                        <span class="ui-rcp__state">Done</span>
                      }
                    </span>
                    @if (isReverted(event.id)) {
                      @if (onRedo()) {
                        <button
                          type="button"
                          class="ui-rcp__btn"
                          data-focus="redo"
                          [attr.aria-label]="'Redo: ' + event.title"
                          (click)="redo(event)"
                        >
                          Redo
                        </button>
                      }
                    } @else if (labelOf(event.id) || event.kind === "done") {
                      @if (onUndo()) {
                        <button
                          type="button"
                          class="ui-rcp__btn"
                          data-focus="undo"
                          [attr.aria-label]="'Undo: ' + event.title"
                          (click)="undo(event)"
                        >
                          Undo
                        </button>
                      }
                    } @else {
                      @if (event.kind === "needs" && onAction()) {
                        <button
                          type="button"
                          class="ui-rcp__btn"
                          [attr.aria-label]="'Review: ' + event.title"
                          (click)="run(event, 'review')"
                        >
                          Review
                        </button>
                      }
                      @if ((event.action !== undefined || event.kind === "failed") && onAction()) {
                        <button
                          type="button"
                          class="ui-rcp__btn ui-rcp__btn--main"
                          data-focus="main"
                          [attr.aria-label]="(event.action ?? 'Retry') + ': ' + event.title"
                          [attr.aria-busy]="isActing(event.id) ? 'true' : null"
                          [disabled]="isActing(event.id)"
                          (click)="run(event, 'primary')"
                        >
                          @if (isActing(event.id)) {
                            <span class="ui-rcp__spin" aria-hidden="true"></span>
                          }
                          <span class="ui-rcp__btn-label">{{ event.action ?? "Retry" }}</span>
                        </button>
                      }
                    }
                  </span>
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentRecap implements OnDestroy {
  readonly events = input<RecapEvent[]>([]);
  readonly since = input<Date | string | number>();
  readonly until = input<Date | string | number>();
  readonly onAction = input<(event: RecapEvent, action: RecapAction) => void | Promise<void>>();
  readonly onUndo = input<(event: RecapEvent) => void>();
  readonly onRedo = input<(event: RecapEvent) => void>();
  readonly limit = input(3);
  readonly replay = input(1800);
  readonly title = input("While you were away");
  readonly locale = input<string>();
  readonly className = input("");

  private readonly injector = inject(Injector);
  private readonly root = viewChild<ElementRef<HTMLElement>>("root");
  protected readonly gradientId = `dz-rcp-${nextId++}`;
  protected readonly LANES = LANES;
  protected readonly LANE_NAME = LANE_NAME;
  protected readonly LANE_WORD = LANE_WORD;
  protected readonly LANE_EMPTY = LANE_EMPTY;
  protected readonly summaryKinds: RecapKind[] = ["done", "needs", "failed"];
  protected readonly rootClass = computed(() => cn("ui-rcp", this.className()));
  protected readonly rootStyle = computed(() => cssText({ "--ui-rcp-limit": this.limit() }));
  protected readonly spanLabel = spanLabel;
  protected readonly toMs = toMs;

  private readonly clock = Date.now();
  protected readonly start = computed(() => toMs(this.since()) ?? this.clock - 12 * 3_600_000);
  protected readonly end = computed(() => toMs(this.until()) ?? this.clock);
  private readonly span = computed(() => Math.max(1, this.end() - this.start()));

  private readonly renderTime = computed(
    () => new Intl.DateTimeFormat(this.locale(), { hour: "numeric", minute: "2-digit" }),
  );

  private readonly acting = signal<Record<string, boolean>>({});
  private readonly acted = signal<Record<string, string>>({});
  private readonly reverted = signal<string[]>([]);
  protected readonly live = signal("");
  protected readonly hover = signal<{ fraction: number; id: string | null } | null>(null);
  protected readonly hotCard = signal<string | null>(null);
  private pending: FocusTarget | null = null;

  protected readonly progress = signal(prefersStill() || this.replay() <= 0 ? 1 : 0);
  protected readonly reveal = computed(() => this.progress() * 1000);

  protected readonly placed = computed<Placed[]>(() => {
    const start = this.start();
    const span = this.span();
    return this.events()
      .map((event) => {
        const at = toMs(event.at);
        if (at === null) return null;
        const fraction = Math.min(1, Math.max(0, (at - start) / span));
        return { event, at, x: fraction * 1000, weight: Math.max(1, event.count ?? 1) };
      })
      .filter((entry): entry is Placed => entry !== null)
      .sort((left, right) => left.at - right.at);
  });

  protected readonly chart = computed<Chart>(() => {
    const placed = this.placed();
    const start = this.start();
    const end = this.end();
    const span = this.span();
    const maxWeight = placed.reduce((best, entry) => Math.max(best, entry.weight), 1);
    const peaks: Peak[] = placed.map((entry) => {
      let gap = Number.POSITIVE_INFINITY;
      for (const other of placed) {
        if (other !== entry) gap = Math.min(gap, Math.abs(other.x - entry.x));
      }
      const sigma = Math.max(14, Math.min(40, (Number.isFinite(gap) ? gap : 120) * 0.4));
      const y = 34.8 - 21.3 * Math.pow(entry.weight / maxWeight, 0.62);
      return { ...entry, y, sigma };
    });
    const sampleY = (x: number) => {
      let y = CHART_FLOOR;
      for (const peak of peaks) {
        const next =
          CHART_FLOOR - (CHART_FLOOR - peak.y) * Math.exp(-(((x - peak.x) / peak.sigma) ** 2));
        if (next < y) y = next;
      }
      return Math.min(100, Math.max(0, y));
    };
    const points = Array.from({ length: SAMPLES + 1 }, (_, index) => {
      const x = (index * 1000) / SAMPLES;
      return { x, y: sampleY(x) };
    });
    const round = (value: number) => Number(value.toFixed(2));
    const point = (index: number) =>
      points[Math.min(points.length - 1, Math.max(0, index))] ?? { x: 0, y: CHART_FLOOR };
    const first = point(0);
    let line = `M ${round(first.x)} ${round(first.y)}`;
    for (let index = 1; index < points.length; index += 1) {
      const p0 = point(index - 2);
      const p1 = point(index - 1);
      const p2 = point(index);
      const p3 = point(index + 1);
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      line += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(p2.x)} ${round(p2.y)}`;
    }
    const vertical: number[] = [];
    const step = span > 36 * 3_600_000 ? 6 * 3_600_000 : 3_600_000;
    for (let tick = Math.ceil(start / step) * step; tick < end; tick += step) {
      vertical.push(((tick - start) / span) * 1000);
    }
    return {
      line,
      area: `${line} L 1000 100 L 0 100 Z`,
      dots: peaks.map((peak) => ({
        id: peak.event.id,
        kind: peak.event.kind,
        x: peak.x,
        y: sampleY(peak.x),
      })),
      grid: { horizontal: [25, 50, 75], vertical },
    };
  });

  protected readonly visibleDots = computed(() =>
    this.chart().dots.filter((dot) => dot.x <= this.reveal() + 1e-6),
  );

  protected readonly counts = computed<Record<RecapKind, number>>(() => {
    const counts: Record<RecapKind, number> = { needs: 0, failed: 0, done: 0 };
    for (const dot of this.visibleDots()) counts[dot.kind] += 1;
    return counts;
  });

  protected readonly tip = computed<Dot | undefined>(() => {
    const hover = this.hover();
    return hover?.id ? this.chart().dots.find((dot) => dot.id === hover.id) : undefined;
  });

  protected readonly areaFill = computed(() => `url(#${this.gradientId}-fade)`);

  constructor() {
    effect((onCleanup) => {
      if (untracked(this.progress) >= 1) return;
      if (this.replay() <= 0 || prefersStill()) {
        this.progress.set(1);
        return;
      }
      let frame = 0;
      const begin = performance.now();
      const step = (now: number) => {
        if (prefersStill()) {
          this.progress.set(1);
          return;
        }
        const value = Math.min(1, Math.max(0, (now - begin) / this.replay()));
        this.progress.set(value);
        if (value < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  ngOnDestroy(): void {
    this.pending = null;
  }

  protected time(ms: number): string {
    return this.renderTime().format(ms);
  }

  protected dotStyle(dot: Dot): string {
    return `left: ${dot.x / 10}%; top: ${dot.y}%;`;
  }

  protected titleOf(id: string): string {
    return this.placed().find((entry) => entry.event.id === id)?.event.title ?? "";
  }

  protected laneEvents(kind: RecapKind): Placed[] {
    return this.placed().filter((entry) => entry.event.kind === kind);
  }

  protected shownEvents(kind: RecapKind): RecapEvent[] {
    return this.laneEvents(kind)
      .slice(0, Math.max(0, this.limit()))
      .map((entry) => entry.event);
  }

  protected labelOf(id: string): string | undefined {
    return this.acted()[id];
  }

  protected isReverted(id: string): boolean {
    return this.reverted().includes(id);
  }

  protected isActing(id: string): boolean {
    return Boolean(this.acting()[id]);
  }

  protected isHot(id: string): boolean {
    return this.hotCard() === id || this.hover()?.id === id;
  }

  protected cardState(event: RecapEvent): string {
    if (this.isReverted(event.id)) return "undone";
    return this.acted()[event.id] ? "resolved" : "open";
  }

  protected cardIso(event: RecapEvent): string {
    return new Date(toMs(event.at) ?? this.start()).toISOString();
  }

  protected clearHot(id: string): void {
    if (this.hotCard() === id) this.hotCard.set(null);
  }

  protected onCardBlur(event: FocusEvent, id: string): void {
    const next = event.relatedTarget;
    const current = event.currentTarget as Node;
    if (!(next instanceof Node) || !current.contains(next)) this.clearHot(id);
  }

  protected onChartMove(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width) return;
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const at = fraction * 1000;
    let nearest: Placed | null = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const entry of this.placed()) {
      const delta = Math.abs(entry.x - at);
      if (delta < distance) {
        distance = delta;
        nearest = entry;
      }
    }
    const snap = (24 / box.width) * 1000;
    this.hover.set({ fraction, id: nearest && distance <= snap ? nearest.event.id : null });
  }

  protected async run(event: RecapEvent, action: RecapAction): Promise<void> {
    const handler = this.onAction();
    if (!handler) return;
    this.acting.update((previous) => ({ ...previous, [event.id]: true }));
    try {
      await handler(event, action);
      const label = action === "review" ? "Reviewed" : doneLabel(event);
      this.acted.update((previous) => ({ ...previous, [event.id]: label }));
      this.reverted.update((previous) => previous.filter((id) => id !== event.id));
      this.pending = { id: event.id, target: "undo" };
      this.live.set(`${label}: ${event.title}`);
      announce(`${label}: ${event.title}`);
      this.focusAfterRender();
    } catch {
      this.live.set(`${event.title} did not go through.`);
      announce(`${event.title} did not go through.`);
    } finally {
      this.acting.update((previous) => {
        const next = { ...previous };
        delete next[event.id];
        return next;
      });
    }
  }

  protected undo(event: RecapEvent): void {
    this.acted.update((previous) => {
      const next = { ...previous };
      delete next[event.id];
      return next;
    });
    this.reverted.update((previous) => [...previous, event.id]);
    this.pending = { id: event.id, target: event.kind === "done" ? "redo" : "primary" };
    this.live.set(`Undone: ${event.title}`);
    announce(`Undone: ${event.title}`);
    this.onUndo()?.(event);
    this.focusAfterRender();
  }

  protected redo(event: RecapEvent): void {
    const label = doneLabel(event);
    this.acted.update((previous) => ({ ...previous, [event.id]: label }));
    this.reverted.update((previous) => previous.filter((id) => id !== event.id));
    this.live.set(`${label}: ${event.title}`);
    announce(`${label}: ${event.title}`);
    this.onRedo()?.(event);
    this.focusAfterRender();
  }

  private focusAfterRender(): void {
    afterNextRender(
      () => {
        const wanted = this.pending;
        if (!wanted) return;
        this.pending = null;
        const card = this.root()?.nativeElement.querySelector(`[data-card-id="${wanted.id}"]`);
        card?.querySelector<HTMLElement>(`[data-focus="${wanted.target}"]`)?.focus();
      },
      { injector: this.injector },
    );
  }
}
