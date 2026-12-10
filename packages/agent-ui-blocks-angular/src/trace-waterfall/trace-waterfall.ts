import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/trace-waterfall/trace-waterfall.css";

export type TraceSpanKind = "agent" | "subagent" | "llm" | "tool";
export type TraceSpanStatus = "running" | "done" | "failed";

export interface TraceSpan {
  id: string;
  name: string;
  kind: TraceSpanKind;
  status: TraceSpanStatus;
  start: number;
  end?: number;
  detail?: string;
  icon?: TemplateRef<unknown> | null;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  input?: string;
  output?: string;
  error?: string;
  children?: readonly TraceSpan[];
}

export interface TraceWaterfallProps {
  root: TraceSpan;
  now?: number;
  startedAt?: number;
  collapsed?: readonly string[];
  defaultCollapsed?: readonly string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, span?: TraceSpan) => void;
  markSlowest?: boolean;
  minRange?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const KIND_LABEL: Record<TraceSpanKind, string> = {
  agent: "Agent run",
  subagent: "Sub-agent",
  llm: "LLM call",
  tool: "Tool call",
};

const STATUS_LABEL: Record<TraceSpanStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const SECOND = 1000;
const RANGE_STEPS = [
  5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 450, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200,
].map((seconds) => seconds * SECOND);
const TICK_STEPS = [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600].map(
  (seconds) => seconds * SECOND,
);
const TICK_FADE_MS = 520;
const RANGE_GLIDE_MS = 720;
const LEAVE_HOLD_MS = 580;
const DRAWER_CLOSE_MS = 170;
const ENTER_BASE_MS = 60;
const ENTER_STEP_MS = 36;
const ENTER_MAX_MS = 400;
const BAR_ENTER_MS = 60;
const NO_IDS: readonly string[] = [];
const NO_ROWS: readonly ListedRow[] = [];

/** The site's own formatting: ms under a second, tenths under ten, then whole units. */
function formatSpan(ms: number): string {
  if (ms < SECOND) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10 * SECOND) return `${(ms / SECOND).toFixed(1)}s`;
  const seconds = Math.round(ms / SECOND);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function tickLabel(ms: number): string {
  const seconds = Math.round(ms / SECOND);
  if (seconds < 60) return `${seconds}s`;
  if (seconds >= 3600) {
    return seconds % 3600
      ? `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
      : `${seconds / 3600}h`;
  }
  return seconds % 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds / 60}m`;
}

/** Matches the site's default: exact under a cent, two decimals up to ten dollars. */
function formatDollars(amount: number): string {
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 10) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function formatTokensUp(value: number): string {
  if (value < SECOND) return String(Math.round(value));
  if (value < 100_000) return `${(value / SECOND).toFixed(1)}k`;
  if (value < 999_500) return `${Math.round(value / SECOND)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

function reduceMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function easeOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - (-2 * value + 2) ** 3 / 2;
}

function costOf(span: TraceSpan): number {
  return (
    (span.cost ?? 0) + (span.children ?? []).reduce((total, child) => total + costOf(child), 0)
  );
}

function tokensOf(span: TraceSpan): [number, number] {
  return (span.children ?? []).reduce<[number, number]>(
    (pairs, child) => {
      const [into, out] = tokensOf(child);
      return [pairs[0] + into, pairs[1] + out];
    },
    [span.tokensIn ?? 0, span.tokensOut ?? 0],
  );
}

function allSpans(span: TraceSpan, out: TraceSpan[] = []): TraceSpan[] {
  out.push(span);
  for (const child of span.children ?? []) allSpans(child, out);
  return out;
}

function descendantsOf(span: TraceSpan, out: TraceSpan[] = []): TraceSpan[] {
  for (const child of span.children ?? []) {
    out.push(child);
    descendantsOf(child, out);
  }
  return out;
}

function findSpan(span: TraceSpan, id: string): TraceSpan | undefined {
  if (span.id === id) return span;
  for (const child of span.children ?? []) {
    const found = findSpan(child, id);
    if (found) return found;
  }
  return undefined;
}

function collectIds(span: TraceSpan, out: string[] = []): string[] {
  out.push(span.id);
  for (const child of span.children ?? []) collectIds(child, out);
  return out;
}

function roundRange(value: number): number {
  return RANGE_STEPS.find((step) => step >= value) ?? Math.ceil(value / 3_600_000) * 3_600_000;
}

interface ListedRow {
  span: TraceSpan;
  depth: number;
  parentId?: string;
  hidden: boolean;
}

interface LeavingRow {
  row: ListedRow;
  index: number;
  delay: number;
}

type Side = "after" | "inside" | "before";

@Component({
  selector: "dz-trace-waterfall",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #chart
      [attr.class]="rootClass()"
      [attr.data-live]="pillStatus() === 'running' ? '' : null"
      [attr.style]="rootStyle()"
    >
      <header class="ui-trwc__bar-head">
        <span class="ui-trwc__spark">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
              fill="currentColor"
            ></path>
            <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
          </svg>
        </span>
        <span class="ui-trwc__heading" [attr.title]="title()">{{ title() }}</span>
        <span class="ui-trwc__task" dir="auto">{{ root().input ?? root().name }}</span>
        <span class="ui-trwc__pill" [attr.data-status]="pillStatus()" aria-live="polite">
          @if (pillStatus() === "running") {
            <span class="ui-trwc__pulse" aria-hidden="true"></span>
          }
          {{ pillStatus() === "running" ? "Live" : STATUS_LABEL[pillStatus()] }}
        </span>
      </header>

      <div class="ui-trwc__card">
        <dl class="ui-trwc__stats">
          @for (stat of stats(); track stat[0]) {
            <div class="ui-trwc__stat" [attr.data-kind]="stat[3] ?? null">
              <dt>{{ stat[0] }}</dt>
              <dd>
                <span class="ui-trwc__amount" [attr.data-live]="stat[2] ? '' : null">{{
                  stat[1]
                }}</span>
              </dd>
            </div>
          }
        </dl>

        <div #body class="ui-trwc__body">
          <div #layer class="ui-trwc__layer" aria-hidden="true">
            @for (tick of shownTicks(); track tick.value) {
              <span
                class="ui-trwc__tick"
                [attr.data-zero]="tick.value === 0 ? '' : null"
                [attr.data-leaving]="tick.leaving ? '' : null"
                [attr.style]="tickStyle(tick.value)"
              >
                <span>{{ tickLabelOf(tick.value) }}</span>
              </span>
            }
            @if (pillStatus() === "running") {
              <span class="ui-trwc__now"></span>
            }
          </div>

          <div class="ui-trwc__axis" aria-hidden="true">
            <span>Span</span>
          </div>

          <div #rows class="ui-trwc__rows" role="tree" [attr.aria-label]="title()">
            @for (row of renderRows(); track rowKey(row)) {
              @let span = row.span;
              @let hasKids = span.children !== undefined && span.children.length > 0;
              @let isFolded = hasKids && folded().has(span.id);
              @let isLeaving = leavingDelay().has(span.id);
              @let delay =
                isLeaving ? (leavingDelay().get(span.id) ?? 0) : (enterDelays()[span.id] ?? 0);
              @let duration = durationOf(span);
              @let showCost = costVisible(span);
              <div
                class="ui-trwc__row"
                role="treeitem"
                [attr.aria-level]="row.depth + 1"
                [attr.aria-selected]="open() === span.id ? 'true' : 'false'"
                [attr.aria-expanded]="hasKids && !isLeaving ? (isFolded ? 'false' : 'true') : null"
                [attr.aria-hidden]="row.hidden || isLeaving ? 'true' : null"
                [attr.aria-label]="labelOf(span)"
                [attr.tabindex]="!row.hidden && !isLeaving && currentFocus() === span.id ? 0 : -1"
                [attr.data-row-id]="span.id"
                [attr.data-kind]="span.kind"
                [attr.data-status]="span.status"
                [attr.data-parent]="hasKids ? '' : null"
                [attr.data-hidden]="row.hidden ? '' : null"
                [attr.data-folded]="isFolded ? '' : null"
                [attr.data-leaving]="isLeaving ? '' : null"
                [attr.data-open]="open() === span.id ? '' : null"
                [attr.style]="delayStyle(delay)"
                (click)="onRowClick(span, isLeaving)"
                (keydown)="onRowKeyDown($event, row)"
              >
                <div class="ui-trwc__name">
                  @if (row.depth > 0) {
                    <span
                      class="ui-trwc__guides"
                      aria-hidden="true"
                      [attr.style]="guideStyle(row.depth)"
                    ></span>
                  }
                  <span
                    class="ui-trwc__chev"
                    [attr.data-leaf]="hasKids ? null : ''"
                    aria-hidden="true"
                    (click)="foldFromChev(span, $event, isLeaving)"
                  >
                    @if (hasKids) {
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="1.8"
                        ></path>
                      </svg>
                    }
                  </span>
                  <span class="ui-trwc__icon" [attr.data-logo]="span.icon ? '' : null">
                    @if (span.icon) {
                      <ng-container *ngTemplateOutlet="span.icon" />
                    } @else {
                      <span class="ui-trwc__swatch"></span>
                    }
                  </span>
                  <span class="ui-trwc__label">
                    <span class="ui-trwc__title" dir="auto">{{ span.name }}</span>
                    @if (span.detail ?? span.model) {
                      <span class="ui-trwc__detail" dir="auto">{{
                        span.detail ?? span.model
                      }}</span>
                    }
                  </span>
                  @if (hasKids && isFolded) {
                    <span class="ui-trwc__more">+{{ descendantCount(span) }}</span>
                  }
                  @if (span.status === "running" && !hasKids) {
                    <span class="ui-trwc__state" data-status="running">
                      <svg
                        class="ui-trwc__spin"
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="12"
                          cy="12"
                          r="8.5"
                          stroke="currentColor"
                          strokeOpacity="0.25"
                          strokeWidth="2.5"
                        ></circle>
                        <path
                          d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeWidth="2.5"
                        ></path>
                      </svg>
                    </span>
                  }
                  @if (span.status === "failed") {
                    <span class="ui-trwc__state" data-status="failed">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        ></path>
                        <path
                          d="M12 9V13"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeWidth="2.2"
                        ></path>
                        <path
                          d="M12 16.8V17"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeWidth="2.6"
                        ></path>
                      </svg>
                    </span>
                  }
                  <span class="ui-trwc__meta">
                    @if (slowest()?.id === span.id) {
                      <span class="ui-trwc__slow">Slowest</span>
                    }
                    <span
                      class="ui-trwc__amount"
                      [attr.data-live]="span.status === 'running' ? '' : null"
                    >
                      {{ formatSpan(duration) }}
                      @if (showCost) {
                        <span class="ui-trwc__meta-cost"> · {{ costText(span) }}</span>
                      }
                    </span>
                  </span>
                </div>

                <div class="ui-trwc__track">
                  <span
                    class="ui-trwc__bar"
                    data-bar=""
                    [attr.data-kind]="span.kind"
                    [attr.data-status]="span.status"
                    [attr.style]="barStyle(span, delay)"
                  ></span>
                  @for (mark of marksOf(span); track mark.id) {
                    <span
                      class="ui-trwc__mark"
                      [attr.data-kind]="mark.kind"
                      [attr.data-status]="mark.status"
                      aria-hidden="true"
                      [attr.style]="markStyle(mark)"
                    ></span>
                  }
                  <span
                    class="ui-trwc__tag"
                    [attr.data-side]="sideOf(span)"
                    [attr.style]="tagStyle(span)"
                  >
                    <span
                      class="ui-trwc__amount"
                      [attr.data-live]="span.status === 'running' ? '' : null"
                      >{{ amountOf(span) }}</span
                    >
                    @if (slowest()?.id === span.id) {
                      <span class="ui-trwc__slow">Slowest</span>
                    }
                  </span>
                </div>
              </div>
            }
          </div>

          @if (shownDrawer(); as drawerSpan) {
            <div
              #drawer
              class="ui-trwc__pop"
              role="dialog"
              [attr.aria-label]="drawerSpan.name + ' details'"
              [attr.data-closing]="openSpan() ? null : ''"
              [attr.data-kind]="drawerSpan.kind"
              [attr.data-status]="drawerSpan.status"
              (keydown)="onDrawerKeyDown($event, drawerSpan)"
            >
              <div class="ui-trwc__pop-head">
                <span class="ui-trwc__icon" [attr.data-logo]="drawerSpan.icon ? '' : null">
                  @if (drawerSpan.icon) {
                    <ng-container *ngTemplateOutlet="drawerSpan.icon" />
                  } @else {
                    <span class="ui-trwc__swatch"></span>
                  }
                </span>
                <span class="ui-trwc__pop-who">
                  <span class="ui-trwc__pop-name" dir="auto">{{ drawerSpan.name }}</span>
                  <span class="ui-trwc__pop-kind">{{ kindLine(drawerSpan) }}</span>
                </span>
                <span class="ui-trwc__pill" [attr.data-status]="drawerSpan.status">
                  {{ STATUS_LABEL[drawerSpan.status] }}
                </span>
                <button
                  type="button"
                  class="ui-trwc__close"
                  aria-label="Close details"
                  (click)="$event.stopPropagation(); closeDetails(drawerSpan.id)"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M19 5L5 19M5 5L19 19"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    ></path>
                  </svg>
                </button>
              </div>

              <dl class="ui-trwc__pop-stats">
                @for (detail of detailsOf(drawerSpan); track detail[0]) {
                  <div>
                    <dt>{{ detail[0] }}</dt>
                    <dd>{{ detail[1] }}</dd>
                  </div>
                }
              </dl>

              @if (drawerSpan.error) {
                <p class="ui-trwc__pop-error">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    ></path>
                    <path
                      d="M12 9V13"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="2.2"
                    ></path>
                    <path
                      d="M12 16.8V17"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="2.6"
                    ></path>
                  </svg>
                  <span class="ui-trwc__pop-error-text" dir="auto">{{ drawerSpan.error }}</span>
                </p>
              }

              @if (drawerSpan.input) {
                <div class="ui-trwc__pop-io">
                  <span>Input</span>
                  <p dir="auto">{{ drawerSpan.input }}</p>
                </div>
              }

              @if (drawerSpan.output) {
                <div class="ui-trwc__pop-io">
                  <span>Output</span>
                  <p dir="auto">{{ drawerSpan.output }}</p>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TraceWaterfall {
  readonly root = input.required<TraceSpan>();
  readonly now = input<number>();
  readonly startedAt = input<number>();
  readonly collapsed = input<readonly string[]>();
  readonly defaultCollapsed = input<readonly string[]>(NO_IDS);
  readonly onCollapsedChange = output<readonly string[]>();
  readonly openId = input<string | null>();
  readonly defaultOpenId = input<string | null>(null);
  readonly onOpenChange = output<{ id: string | null; span?: TraceSpan }>();
  readonly markSlowest = input(true);
  readonly minRange = input(10 * SECOND);
  readonly renderCost = input<(amount: number) => string>(formatDollars);
  readonly title = input("Trace");
  readonly className = input("");

  protected readonly STATUS_LABEL = STATUS_LABEL;
  protected readonly tickLabelOf = tickLabel;
  protected readonly formatSpan = formatSpan;

  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("chart");
  private readonly body = viewChild<ElementRef<HTMLDivElement>>("body");
  private readonly rowsRef = viewChild<ElementRef<HTMLDivElement>>("rows");
  private readonly layerRef = viewChild<ElementRef<HTMLDivElement>>("layer");
  private readonly drawerRef = viewChild<ElementRef<HTMLDivElement>>("drawer");

  private readonly spans = computed(() => allSpans(this.root()));
  private readonly ids = computed(() => collectIds(this.root()));
  private readonly running = computed(() => this.spans().some((span) => span.status === "running"));
  private readonly maxEnd = computed(() =>
    Math.max(0, ...this.spans().map((span) => span.end ?? span.start)),
  );
  private readonly tick = useNow(
    () => this.running() && this.now() === undefined && this.startedAt() !== undefined,
    () => undefined,
    100,
  );
  private readonly clock = computed(
    () =>
      this.now() ??
      (this.running() && this.startedAt() !== undefined
        ? this.tick() - this.startedAt()!
        : this.maxEnd()),
  );

  private readonly byId = computed(() => {
    const map = new Map<string, TraceSpan>();
    for (const id of this.ids()) {
      const span = findSpan(this.root(), id);
      if (span) map.set(id, span);
    }
    return map;
  });

  private readonly closeState = useChange<readonly string[]>(
    () => this.collapsed(),
    () => this.defaultCollapsed(),
    (next) => this.onCollapsedChange.emit(next),
  );
  private readonly folded = computed(() => new Set(this.closeState.value()));

  private readonly openState = useChange<string | null>(
    () => this.openId(),
    () => this.defaultOpenId(),
    (next) =>
      this.onOpenChange.emit({
        id: next,
        span: next === null ? undefined : this.byId().get(next),
      }),
  );
  protected readonly open = this.openState.value;
  protected readonly openSpan = computed(() => {
    const id = this.open();
    return id === null ? undefined : this.byId().get(id);
  });

  protected readonly focusId = signal<string | null>(null);
  protected readonly enterDelays = signal<Record<string, number>>({});
  private readonly tickLeaving = signal<readonly number[]>([]);
  private readonly leavingRows = signal<readonly LeavingRow[]>([]);
  private readonly closingSpan = signal<TraceSpan | null>(null);
  protected readonly trackW = signal(0);

  private readonly nodes = new Map<string, HTMLElement>();
  private previousRows: readonly ListedRow[] = NO_ROWS;
  private previousTicks: readonly number[] = [];
  private firstEnter = true;
  private previousOpen: TraceSpan | undefined;
  private readonly leaveTimers: number[] = [];
  private observer: ResizeObserver | undefined;
  private shownRange = 0;
  private rangeFrame = 0;
  private firstRange = true;

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      for (const timer of this.leaveTimers) window.clearTimeout(timer);
      cancelAnimationFrame(this.rangeFrame);
      this.observer?.disconnect();
    });

    afterNextRender(() => {
      const layer = this.layerRef()?.nativeElement;
      if (!layer) return;
      this.observer = new ResizeObserver(() => this.trackW.set(layer.offsetWidth));
      this.observer.observe(layer);
      this.trackW.set(layer.offsetWidth);
    });

    // Every commit records the rows that appeared, so a fresh span keeps its delay.
    effect(() => {
      const alive = new Set(this.allRows().map((row) => row.span.id));
      const base = this.firstEnter ? ENTER_BASE_MS : 0;
      this.firstEnter = false;
      const previous = untracked(() => this.enterDelays());
      const next: Record<string, number> = {};
      let changed = false;
      let fresh = 0;
      for (const [id, delay] of Object.entries(previous)) {
        if (alive.has(id)) next[id] = delay;
        else changed = true;
      }
      for (const row of this.allRows()) {
        if (next[row.span.id] !== undefined) continue;
        next[row.span.id] = Math.min(ENTER_MAX_MS, base + fresh * ENTER_STEP_MS);
        fresh += 1;
        changed = true;
      }
      if (changed) untracked(() => this.enterDelays.set(next));
    });

    // Rows that leave slide out in reverse order, then collapse after the beat.
    effect(() => {
      const rows = this.allRows();
      const previous = this.previousRows;
      this.previousRows = rows;
      if (reduceMotion()) return;
      const alive = new Set(rows.map((row) => row.span.id));
      const gone = previous.filter((row) => !alive.has(row.span.id));
      if (gone.length === 0) return;
      const entries = gone.map((row, index) => ({
        row,
        index: previous.indexOf(row),
        delay: Math.min(240, (gone.length - 1 - index) * 22),
      }));
      const current = untracked(() => this.leavingRows());
      this.leavingRows.set([
        ...current.filter((entry) => !alive.has(entry.row.span.id)),
        ...entries,
      ]);
      const timer = window.setTimeout(() => {
        this.leavingRows.update((list) =>
          list.filter((entry) => !entries.some((gone2) => gone2.row.span.id === entry.row.span.id)),
        );
      }, LEAVE_HOLD_MS);
      this.leaveTimers.push(timer);
    });

    // Ticks that fall outside the new axis fade where they are before being dropped.
    effect((onCleanup) => {
      const ticks = this.tickValues();
      const previous = this.previousTicks.filter((value) => !ticks.includes(value));
      this.previousTicks = ticks;
      if (previous.length === 0 || reduceMotion()) return;
      const current = untracked(() => this.tickLeaving());
      this.tickLeaving.set([
        ...current.filter((value) => !ticks.includes(value) && !previous.includes(value)),
        ...previous,
      ]);
      const timer = window.setTimeout(() => {
        this.tickLeaving.update((current2) =>
          current2.filter(
            (value) => !previous.includes(value) || this.previousTicks.includes(value),
          ),
        );
      }, TICK_FADE_MS);
      onCleanup(() => window.clearTimeout(timer));
    });

    // The range glides to its next round value; bars and ticks rescale with the variable.
    afterRenderEffect((onCleanup) => {
      const host = this.rootRef()?.nativeElement;
      if (!host) return;
      const range = this.range();
      const apply = (value: number) => host.style.setProperty("--ui-trwc-range", String(value));
      cancelAnimationFrame(this.rangeFrame);
      if (this.firstRange || reduceMotion()) {
        this.firstRange = false;
        this.shownRange = range;
        apply(range);
        onCleanup(() => cancelAnimationFrame(this.rangeFrame));
        return;
      }
      const from = this.shownRange;
      if (from === range) {
        onCleanup(() => cancelAnimationFrame(this.rangeFrame));
        return;
      }
      const started = performance.now();
      const step = () => {
        const progress = Math.min(1, (performance.now() - started) / RANGE_GLIDE_MS);
        const value = from + (range - from) * easeOutCubic(progress);
        this.shownRange = progress < 1 ? value : range;
        apply(value);
        if (progress < 1) this.rangeFrame = requestAnimationFrame(step);
      };
      this.rangeFrame = requestAnimationFrame(step);
      onCleanup(() => cancelAnimationFrame(this.rangeFrame));
    });

    afterRenderEffect(() => {
      const rootElement = this.rootRef()?.nativeElement;
      if (!rootElement) return;
      this.nodes.clear();
      for (const element of rootElement.querySelectorAll<HTMLElement>(".ui-trwc__row")) {
        const id = element.dataset.rowId;
        if (id !== undefined && !this.nodes.has(id)) this.nodes.set(id, element);
      }
      const drawer = this.drawerRef()?.nativeElement;
      const body = this.body()?.nativeElement;
      const span = this.shownDrawer();
      if (!drawer || !body || !span) return;
      const node = this.nodes.get(span.id);
      if (!node) return;
      const bodyRect = body.getBoundingClientRect();
      const scale = body.offsetWidth ? bodyRect.width / body.offsetWidth : 1;
      const rowRect = node.getBoundingClientRect();
      const barRect = node.querySelector<HTMLElement>("[data-bar]")?.getBoundingClientRect();
      const drawerW = drawer.offsetWidth;
      const drawerH = drawer.offsetHeight;
      const rowH = node.offsetHeight || 1;
      const below = (rowRect.bottom - bodyRect.top) / scale + 6;
      const aboveLimit = (rowRect.top - bodyRect.top) / scale - drawerH - 6;
      const firstTop = this.rowsRef()
        ? (this.rowsRef()!.nativeElement.getBoundingClientRect().top - bodyRect.top) / scale + 4
        : 0;
      const snapped = firstTop + Math.floor((aboveLimit - firstTop) / rowH) * rowH;
      const above = snapped >= firstTop ? snapped : aboveLimit;
      const top = below + drawerH > body.offsetHeight + 24 && above > 0 ? above : below;
      const anchor = barRect ? (barRect.left - bodyRect.left) / scale : 8;
      drawer.style.left = `${Math.max(8, Math.min(anchor, body.offsetWidth - drawerW - 8))}px`;
      drawer.style.top = `${top}px`;
      drawer.dataset.side = top === above ? "above" : "below";
    });

    // A closed window keeps its last frame for the fade, then unmounts.
    effect((onCleanup) => {
      const span = this.openSpan();
      const previous = this.previousOpen;
      this.previousOpen = span;
      if (previous && !span) {
        this.closingSpan.set(previous);
        const timer = window.setTimeout(() => this.closingSpan.set(null), DRAWER_CLOSE_MS);
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      if (span) this.closingSpan.set(null);
    });

    effect((onCleanup) => {
      const span = this.openSpan();
      if (!span) return;
      const away = (event: PointerEvent) => {
        const target = event.target instanceof Node ? event.target : null;
        if (
          target &&
          (this.drawerRef()?.nativeElement.contains(target) ||
            this.rowsRef()?.nativeElement.contains(target))
        )
          return;
        this.setOpen(null);
      };
      document.addEventListener("pointerdown", away);
      onCleanup(() => document.removeEventListener("pointerdown", away));
    });
  }

  private readonly range = computed(() => this.rangeOf());

  private durationOf(span: TraceSpan): number {
    const end =
      span.end ?? (span.status === "running" ? Math.max(this.clock(), span.start) : span.start);
    return Math.max(0, end - span.start);
  }

  private rangeOf(): number {
    return roundRange(
      Math.max(
        this.minRange(),
        Math.max(
          this.running() ? this.clock() : 0,
          ...this.spans().map(
            (span) =>
              span.end ??
              (span.status === "running" ? Math.max(this.clock(), span.start) : span.start),
          ),
        ) * 1.2,
      ),
    );
  }

  protected readonly allRows = computed<readonly ListedRow[]>(() => {
    const list: ListedRow[] = [];
    const folded = this.folded();
    const walk = (
      span: TraceSpan,
      depth: number,
      parentId: string | undefined,
      hidden: boolean,
    ) => {
      list.push({ span, depth, parentId, hidden });
      const childHidden = hidden || folded.has(span.id);
      for (const child of span.children ?? []) walk(child, depth + 1, span.id, childHidden);
    };
    walk(this.root(), 0, undefined, false);
    return list;
  });

  private readonly visibleRows = computed(() => this.allRows().filter((row) => !row.hidden));
  private readonly visibleIds = computed(() => this.visibleRows().map((row) => row.span.id));
  protected readonly currentFocus = computed(() => {
    const ids = this.visibleIds();
    const focus = this.focusId();
    return focus !== null && ids.includes(focus) ? focus : (ids[0] ?? this.root().id);
  });

  private readonly aliveIds = computed(() => new Set(this.allRows().map((row) => row.span.id)));
  private readonly shownLeaving = computed(() =>
    this.leavingRows()
      .filter((entry) => !this.aliveIds().has(entry.row.span.id))
      .toSorted((left, right) => left.index - right.index),
  );

  protected readonly renderRows = computed<readonly ListedRow[]>(() => {
    const list = this.allRows().slice();
    const rootLeaving = this.shownLeaving().some((entry) => entry.row.depth === 0);
    for (const entry of this.shownLeaving()) {
      if (rootLeaving) list.push(entry.row);
      else list.splice(Math.min(entry.index, list.length), 0, entry.row);
    }
    return list;
  });

  protected readonly leavingDelay = computed(() => {
    const map = new Map<string, number>();
    for (const entry of this.shownLeaving()) map.set(entry.row.span.id, entry.delay);
    return map;
  });

  protected readonly slowest = computed(() => {
    if (!this.markSlowest()) return undefined;
    const finished = this.spans().filter(
      (span) =>
        (span.kind === "llm" || span.kind === "tool") &&
        span.status !== "running" &&
        span.end !== undefined,
    );
    if (finished.length < 2) return undefined;
    return finished.reduce((best, span) =>
      this.durationOf(span) > this.durationOf(best) ? span : best,
    );
  });

  private readonly tickCount = computed(() =>
    Math.min(8, Math.max(3, Math.round((this.trackW() || 600) / 96))),
  );
  private readonly tickStep = computed(
    () =>
      TICK_STEPS.find((step) => this.range() / step <= this.tickCount()) ??
      this.range() / this.tickCount(),
  );
  protected readonly tickValues = computed(() => {
    const values: number[] = [];
    for (let value = 0; value < this.range() - 1; value += this.tickStep()) values.push(value);
    return values;
  });

  protected readonly shownTicks = computed(() => [
    ...this.tickValues().map((value) => ({ value, leaving: false })),
    ...this.tickLeaving()
      .filter((value) => !this.tickValues().includes(value))
      .map((value) => ({ value, leaving: true })),
  ]);

  protected readonly shownDrawer = computed(() => this.openSpan() ?? this.closingSpan());

  protected readonly pillStatus = computed(() =>
    this.running() ? "running" : this.root().status === "failed" ? "failed" : "done",
  );

  private readonly totalCost = computed(() => costOf(this.root()));
  private readonly tokenTotals = computed(() => tokensOf(this.root()));
  private readonly counts = computed(() => ({
    llm: this.spans().filter((span) => span.kind === "llm").length,
    tool: this.spans().filter((span) => span.kind === "tool").length,
    errors: this.spans().filter((span) => span.status === "failed").length,
  }));

  protected readonly stats = computed<Array<[string, string, boolean, string?]>>(() => {
    const root = this.root();
    const status = this.pillStatus();
    const [tokensIn, tokensOut] = this.tokenTotals();
    const counts = this.counts();
    return [
      ["Duration", formatSpan(this.durationOf(root)), status === "running"],
      ["Cost", this.renderCost()(this.totalCost()), status === "running"],
      ["Tokens", formatTokensUp(tokensIn + tokensOut), status === "running"],
      ["LLM calls", formatCount(counts.llm), false],
      ["Tool calls", formatCount(counts.tool), false],
      ["Errors", formatCount(counts.errors), false, counts.errors > 0 ? "failed" : undefined],
    ];
  });

  protected readonly rootClass = computed(() => cn("ui-trwc", this.className()));
  protected readonly rootStyle = computed(() =>
    cssText({ "--ui-trwc-at": this.clock(), "--ui-trwc-range": this.range() }),
  );

  protected rowKey(row: ListedRow): string {
    return this.leavingDelay().has(row.span.id) ? `${row.span.id}~out` : row.span.id;
  }

  protected hasChildren(span: TraceSpan): boolean {
    return (span.children ?? []).length > 0;
  }

  protected descendantCount(span: TraceSpan): string {
    return formatCount(descendantsOf(span).length);
  }

  private branchCost(span: TraceSpan): number | undefined {
    return this.hasChildren(span) ? costOf(span) : span.cost;
  }

  protected costVisible(span: TraceSpan): boolean {
    const cost = this.branchCost(span);
    return cost !== undefined && cost > 0 && (span.kind !== "tool" || span.cost !== undefined);
  }

  protected costText(span: TraceSpan): string {
    return this.renderCost()(this.branchCost(span) ?? 0);
  }

  protected amountOf(span: TraceSpan): string {
    const duration = formatSpan(this.durationOf(span));
    return `${duration}${this.costVisible(span) ? ` · ${this.costText(span)}` : ""}`;
  }

  protected labelOf(span: TraceSpan): string {
    return `${span.name}, ${KIND_LABEL[span.kind]}, ${STATUS_LABEL[span.status]}, ${this.amountOf(span)}`;
  }

  protected marksOf(span: TraceSpan): readonly TraceSpan[] {
    if (!this.hasChildren(span)) return [];
    return descendantsOf(span).filter((child) => child.kind === "llm" || child.kind === "tool");
  }

  protected detailsOf(span: TraceSpan): Array<[string, string]> {
    const children = this.hasChildren(span);
    const cost = this.branchCost(span);
    const [into, out] = tokensOf(span);
    return [
      ["Duration", formatSpan(this.durationOf(span))],
      ["Started", `+${formatSpan(span.start)}`],
      ...(cost !== undefined && cost > 0
        ? ([["Cost", this.renderCost()(cost)]] as Array<[string, string]>)
        : []),
      ...(into > 0 ? ([["Tokens in", formatTokensUp(into)]] as Array<[string, string]>) : []),
      ...(out > 0 ? ([["Tokens out", formatTokensUp(out)]] as Array<[string, string]>) : []),
      ...(children
        ? ([["Spans", formatCount(descendantsOf(span).length)]] as Array<[string, string]>)
        : []),
    ];
  }

  protected kindLine(span: TraceSpan): string {
    return `${KIND_LABEL[span.kind]}${
      span.model ? ` · ${span.model}` : span.detail ? ` · ${span.detail}` : ""
    }`;
  }

  protected delayStyle(delay: number): string {
    return cssText({ "animation-delay": `${delay}ms` });
  }

  protected guideStyle(depth: number): string {
    return cssText({
      width: `calc(min(${depth}, var(--ui-trwc-depth)) * var(--ui-trwc-indent))`,
    });
  }

  protected barStyle(span: TraceSpan, delay: number): string {
    return cssText({
      "--s": span.start,
      "--d": this.durationOf(span),
      "animation-delay": `${delay + BAR_ENTER_MS}ms`,
    });
  }

  protected markStyle(span: TraceSpan): string {
    return cssText({ "--s": span.start, "--d": this.durationOf(span) });
  }

  protected tagStyle(span: TraceSpan): string {
    return cssText({ "--s": span.start, "--d": this.durationOf(span) });
  }

  protected tickStyle(value: number): string {
    return cssText({ "--v": value });
  }

  protected sideOf(span: TraceSpan): Side {
    const duration = this.durationOf(span);
    const tagWidth =
      this.amountOf(span).length * 6.4 + (this.slowest()?.id === span.id ? 58 : 0) + 8;
    const startPx = (span.start / this.range()) * this.trackW();
    const endPx = ((span.start + duration) / this.range()) * this.trackW();
    if (!this.trackW() || endPx + 6 + tagWidth <= this.trackW()) return "after";
    if (endPx - startPx >= tagWidth + 10) return "inside";
    if (startPx >= tagWidth + 6) return "before";
    return "inside";
  }

  private setOpen(next: string | null): void {
    this.openState.set(next);
  }

  private moveTo(id: string | undefined): void {
    if (!id) return;
    this.focusId.set(id);
    this.nodes.get(id)?.focus();
  }

  protected toggleFold(id: string): void {
    const span = this.byId().get(id);
    if (!span) return;
    this.closeState.set(
      this.folded().has(id)
        ? [...this.closeState.value()].filter((item) => item !== id)
        : [...this.closeState.value(), id],
    );
  }

  private toggleOpen(id: string): void {
    this.focusId.set(id);
    this.setOpen(this.open() === id ? null : id);
  }

  protected closeDetails(refocus?: string): void {
    this.setOpen(null);
    if (refocus) this.nodes.get(refocus)?.focus();
  }

  protected onRowClick(span: TraceSpan, leaving: boolean): void {
    if (leaving) return;
    this.toggleOpen(span.id);
  }

  protected foldFromChev(span: TraceSpan, event: Event, leaving: boolean): void {
    if (!this.hasChildren(span) || leaving) return;
    event.stopPropagation();
    this.focusId.set(span.id);
    this.toggleFold(span.id);
  }

  protected onDrawerKeyDown(event: KeyboardEvent, span: TraceSpan): void {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    this.closeDetails(span.id);
  }

  protected onRowKeyDown(event: KeyboardEvent, row: ListedRow): void {
    if (event.target !== event.currentTarget) return;
    const index = this.visibleRows().findIndex((entry) => entry.span.id === row.span.id);
    if (index < 0) return;
    const hasChildren = this.hasChildren(row.span);
    const isFolded = this.folded().has(row.span.id);
    const keys: Record<string, () => void> = {
      ArrowDown: () => this.moveTo(this.visibleRows()[index + 1]?.span.id),
      ArrowUp: () => this.moveTo(this.visibleRows()[index - 1]?.span.id),
      Home: () => this.moveTo(this.visibleRows()[0]?.span.id),
      End: () => this.moveTo(this.visibleRows().at(-1)?.span.id),
      ArrowRight: () => {
        if (hasChildren && isFolded) this.toggleFold(row.span.id);
        else if (hasChildren) this.moveTo(this.visibleRows()[index + 1]?.span.id);
      },
      ArrowLeft: () => {
        if (hasChildren && !isFolded) this.toggleFold(row.span.id);
        else this.moveTo(row.parentId);
      },
      Enter: () => this.toggleOpen(row.span.id),
      " ": () => this.toggleOpen(row.span.id),
      Escape: () => {
        if (this.openSpan()) this.closeDetails();
      },
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    if (event.key === "Escape") event.stopPropagation();
    action();
  }
}
