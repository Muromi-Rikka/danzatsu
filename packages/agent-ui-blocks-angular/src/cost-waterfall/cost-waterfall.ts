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
  viewChild,
  viewChildren,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/cost-waterfall/cost-waterfall.css";

export type CostStepKind = "agent" | "llm" | "tool";
export type CostStepStatus = "running" | "done" | "failed";
export type CostMode = "cost" | "tokens";

export interface CostStep {
  id: string;
  name: string;
  kind: CostStepKind;
  status: CostStepStatus;
  model?: string;
  detail?: string;
  icon?: TemplateRef<unknown>;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  duration?: number;
  input?: string;
  output?: string;
  error?: string;
  children?: CostStep[];
}

export interface CostWaterfallProps {
  steps: CostStep[];
  task?: string;
  status?: CostStepStatus;
  mode?: CostMode;
  defaultMode?: CostMode;
  onModeChange?: (mode: CostMode) => void;
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, step?: CostStep) => void;
  maxHeight?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

interface Row {
  step: CostStep;
  depth: number;
  parentId: string | undefined;
  hidden: boolean;
  start: number;
  size: number;
  split: number;
  credit: boolean;
}

interface DelayBook {
  seeded: boolean;
  values: Map<string, number>;
}

const KIND_WORD: Record<CostStepKind, string> = {
  agent: "Sub-agent",
  llm: "LLM call",
  tool: "Tool call",
};

const STATUS_WORD: Record<CostStepStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const LABELS: Record<CostStepKind, [string, string]> = {
  agent: ["Task", "Result"],
  llm: ["Prompt", "Response"],
  tool: ["Input", "Output"],
};

const RUNNING_HINT: Record<CostStepKind, string> = {
  agent: "Still working…",
  llm: "Waiting for the response…",
  tool: "Running…",
};

const NO_IDS: string[] = [];
const RANGE_GLIDE_MS = 720;
const ROW_DELAY_MS = 36;
const ROW_DELAY_BASE_MS = 60;
const ROW_DELAY_MAX_MS = 400;
const SWITCH_MS = 600;
const CLOSE_MS = 240;
const MODES: readonly CostMode[] = ["cost", "tokens"];

function finite(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

function dollars(amount: number): string {
  if (amount < 0) return `−${dollars(-amount)}`;
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 10) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function countUp(value: number): string {
  if (value < 1_000) return String(Math.round(value));
  if (value < 100_000) return `${(value / 1_000).toFixed(1)}k`;
  if (value < 999_500) return `${Math.round(value / 1_000)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

function clockLabel(ms: number): string {
  if (ms < 1_000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1_000).toFixed(1)}s`;
  const seconds = Math.round(ms / 1_000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function reduceMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function easeOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - (-2 * value + 2) ** 3 / 2;
}

function niceCeil(value: number): number {
  const unit = 10 ** Math.floor(Math.log10(value));
  const mantissa =
    [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((step) => step * unit >= value - 1e-12) ?? 10;
  return mantissa * unit;
}

function tickStep(range: number, count: number): number {
  const unit = range / count;
  const floor = 10 ** Math.floor(Math.log10(unit));
  return ([1, 2, 5, 10].find((step) => step * floor >= unit - 1e-12) ?? 10) * floor;
}

function ownValue(step: CostStep, mode: CostMode): number {
  if (mode === "cost") return finite(step.cost) ?? 0;
  return Math.max(0, finite(step.tokensIn) ?? 0) + Math.max(0, finite(step.tokensOut) ?? 0);
}

function tokensOf(step: CostStep): [number, number] {
  return (step.children ?? []).reduce<[number, number]>(
    (totals, child) => {
      const [into, out] = tokensOf(child);
      return [totals[0] + into, totals[1] + out];
    },
    [Math.max(0, finite(step.tokensIn) ?? 0), Math.max(0, finite(step.tokensOut) ?? 0)],
  );
}

function costOf(step: CostStep): number {
  return (
    (finite(step.cost) ?? 0) + (step.children ?? []).reduce((sum, child) => sum + costOf(child), 0)
  );
}

function knowsCost(step: CostStep): boolean {
  return finite(step.cost) !== undefined || (step.children ?? []).some(knowsCost);
}

function allOf(step: CostStep): CostStep[] {
  return [step, ...(step.children ?? []).flatMap(allOf)];
}

function descendantsOf(step: CostStep): CostStep[] {
  return (step.children ?? []).flatMap(allOf);
}

function hasRunning(step: CostStep): boolean {
  return step.status === "running" || (step.children ?? []).some(hasRunning);
}

function findStep(steps: readonly CostStep[], id: string): CostStep | undefined {
  for (const step of steps) {
    if (step.id === id) return step;
    const hit = step.children ? findStep(step.children, id) : undefined;
    if (hit) return hit;
  }
  return undefined;
}

function autosize(node: HTMLParagraphElement | null): void {
  if (!node) return;
  if (node.scrollHeight > node.clientHeight + 1) node.tabIndex = 0;
  else node.removeAttribute("tabindex");
}

@Component({
  selector: "dz-cost-waterfall",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.data-mode]="metric.value()"
      [attr.data-switching]="switching() ? '' : null"
    >
      <header class="ui-cwfc__head">
        <span class="ui-cwfc__spark">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
              fill="currentColor"
            ></path>
            <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
          </svg>
        </span>
        <span class="ui-cwfc__heading">{{ title() }}</span>
        @if (task()) {
          <span class="ui-cwfc__task" dir="auto" [attr.title]="task()">{{ task() }}</span>
        }
        <span class="ui-cwfc__switch" role="group" aria-label="Measure by">
          @for (value of modes; track value) {
            <button
              type="button"
              [attr.aria-pressed]="metric.value() === value"
              (click)="pickMode(value)"
            >
              {{ value === "cost" ? "Cost" : "Tokens" }}
            </button>
          }
        </span>
        <span class="ui-cwfc__pill" [attr.data-status]="runState()" aria-live="polite">
          @if (runState() === "running") {
            <span class="ui-cwfc__pulse" aria-hidden="true"></span>
          }
          {{ runState() === "running" ? "Live" : statusWord[runState()] }}
        </span>
      </header>

      <dl class="ui-cwfc__stats">
        <div class="ui-cwfc__stat">
          <dt>Total cost</dt>
          <dd>
            <span class="ui-cwfc__amount" [attr.data-live]="anyRunning() ? '' : null">
              {{ renderCost()(totalCost()) }}
            </span>
          </dd>
        </div>
        <div class="ui-cwfc__stat">
          <dt>Total tokens</dt>
          <dd>
            <span class="ui-cwfc__amount" [attr.data-live]="anyRunning() ? '' : null">
              {{ countUp(tokensIn() + tokensOut()) }}
            </span>
            <span class="ui-cwfc__sub">
              {{ countUp(tokensIn()) + " in · " + countUp(tokensOut()) + " out" }}
            </span>
          </dd>
        </div>
        <div class="ui-cwfc__stat">
          <dt>Most expensive</dt>
          <dd>
            @if (expensive(); as top) {
              <button type="button" class="ui-cwfc__top" (click)="revealExpensive(top.id)">
                <span class="ui-cwfc__top-name" dir="auto" [attr.title]="top.name">
                  {{ top.name }}
                </span>
                <span class="ui-cwfc__sub">{{ renderCost()(finite(top.cost) ?? 0) }}</span>
              </button>
            } @else {
              <span class="ui-cwfc__sub">–</span>
            }
          </dd>
        </div>
      </dl>

      <div class="ui-cwfc__body">
        <div #layer class="ui-cwfc__layer" aria-hidden="true">
          @for (value of ticks(); track metric.value() + ":" + value) {
            <span
              class="ui-cwfc__tick"
              [attr.data-zero]="value === 0 ? '' : null"
              [attr.style]="tickStyle(value)"
            >
              <span>{{ axisLabel(value) }}</span>
            </span>
          }
        </div>

        <div class="ui-cwfc__cols" aria-hidden="true">
          <span>Step</span>
          <span></span>
          <span data-col="in">In</span>
          <span data-col="out">Out</span>
          <span data-col="cost">Cost</span>
          <span data-col="tok">Tokens</span>
          <span data-col="time">Time</span>
        </div>

        @if (rows().length === 0) {
          <p class="ui-cwfc__empty">
            {{ runState() === "running" ? "Waiting for the first step…" : "No steps in this run" }}
          </p>
        }

        <div
          class="ui-cwfc__rows"
          role="tree"
          [attr.aria-label]="title()"
          [attr.hidden]="rows().length === 0 ? '' : null"
          [attr.data-scroll]="maxHeight() ? '' : null"
          [attr.style]="rowsStyle()"
        >
          @for (row of rows(); track row.step.id; let index = $index) {
            @let item = row.step;
            @let hasKids = hasChildren(row);
            @let isFolded = hasKids && folded().has(item.id);
            @let isOpen = open.value() === item.id;
            @let closingFrame = closing() === item.id && !isOpen;
            @let tokens = tokensOf(item);
            @let cost = knowsCost(item) ? costOf(item) : undefined;
            @let duration = finite(item.duration);
            @let running = item.status === "running";
            @let subtreeRunning = hasRunning(item);
            <div
              class="ui-cwfc__item"
              [attr.data-hidden]="row.hidden ? '' : null"
              [attr.style]="itemStyle(item.id)"
            >
              <div class="ui-cwfc__clip">
                <div
                  #cwRow
                  class="ui-cwfc__row"
                  role="treeitem"
                  [attr.aria-level]="row.depth + 1"
                  [attr.aria-expanded]="hasKids ? (!isFolded).toString() : null"
                  [attr.aria-selected]="isOpen"
                  [attr.aria-hidden]="row.hidden ? 'true' : null"
                  [attr.aria-label]="labelOf(row)"
                  [attr.tabindex]="!row.hidden && activeId() === item.id ? 0 : -1"
                  [attr.data-kind]="item.kind"
                  [attr.data-status]="item.status"
                  [attr.data-parent]="hasKids ? '' : null"
                  [attr.data-folded]="isFolded ? '' : null"
                  [attr.data-open]="isOpen ? '' : null"
                  [attr.style]="rowStyle(row)"
                  (click)="onRowClick(item)"
                  (focus)="onRowFocus($event, item.id)"
                  (keydown)="onRowKeyDown($event, row)"
                >
                  <div class="ui-cwfc__name">
                    @if (row.depth > 0) {
                      <span
                        class="ui-cwfc__guides"
                        [attr.style]="guideStyle(row.depth)"
                        aria-hidden="true"
                      ></span>
                    }
                    <span
                      class="ui-cwfc__chev"
                      [attr.data-leaf]="hasKids ? null : ''"
                      aria-hidden="true"
                      (click)="onChevron($event, item.id)"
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
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="1.8"
                          ></path>
                        </svg>
                      }
                    </span>
                    <span class="ui-cwfc__icon">
                      @if (item.icon) {
                        <ng-container *ngTemplateOutlet="item.icon" />
                      } @else {
                        <span class="ui-cwfc__swatch"></span>
                      }
                    </span>
                    <span class="ui-cwfc__label" [attr.title]="labelTitle(item)">
                      <span class="ui-cwfc__title" dir="auto">{{ item.name }}</span>
                      @if (item.model ?? item.detail) {
                        <span class="ui-cwfc__model" dir="auto">
                          {{ item.model ?? item.detail }}
                        </span>
                      }
                    </span>
                    @if (isFolded && descendantsOf(item).length > 0) {
                      <span class="ui-cwfc__more">+{{ descendantsOf(item).length }}</span>
                    }
                    @if (marksBest() && expensive()?.id === item.id) {
                      <span class="ui-cwfc__flag">Top</span>
                    }
                    @if (running && !hasKids) {
                      <span class="ui-cwfc__state" data-status="running">
                        <svg
                          class="ui-cwfc__spin"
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
                            stroke-opacity="0.25"
                            stroke-width="2.5"
                          ></circle>
                          <path
                            d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
                            stroke="currentColor"
                            stroke-linecap="round"
                            stroke-width="2.5"
                          ></path>
                        </svg>
                      </span>
                    }
                    @if (item.status === "failed") {
                      <span class="ui-cwfc__state" data-status="failed">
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
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                          ></path>
                          <path
                            d="M12 9V13"
                            stroke="currentColor"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2.2"
                          ></path>
                          <path
                            d="M12 16.8V17"
                            stroke="currentColor"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2.6"
                          ></path>
                        </svg>
                      </span>
                    }
                  </div>

                  <div class="ui-cwfc__track">
                    <span
                      class="ui-cwfc__bar"
                      [attr.data-kind]="item.kind"
                      [attr.data-status]="subtreeRunning ? 'running' : item.status"
                      [attr.data-credit]="row.credit ? '' : null"
                    >
                      <span class="ui-cwfc__out"></span>
                    </span>
                  </div>

                  <span class="ui-cwfc__num" data-col="in">
                    <span
                      class="ui-cwfc__amount"
                      [attr.data-live]="subtreeRunning && tokens[0] > 0 ? '' : null"
                    >
                      {{ tokens[0] > 0 ? countUp(tokens[0]) : "–" }}
                    </span>
                  </span>
                  <span class="ui-cwfc__num" data-col="out">
                    <span
                      class="ui-cwfc__amount"
                      [attr.data-live]="subtreeRunning && tokens[1] > 0 ? '' : null"
                    >
                      {{ tokens[1] > 0 ? countUp(tokens[1]) : "–" }}
                    </span>
                  </span>
                  <span class="ui-cwfc__num" data-col="cost">
                    <span
                      class="ui-cwfc__amount"
                      [attr.data-live]="subtreeRunning && cost !== undefined ? '' : null"
                    >
                      {{ cost === undefined ? "–" : renderCost()(cost) }}
                    </span>
                  </span>
                  <span class="ui-cwfc__num" data-col="tok">
                    <span
                      class="ui-cwfc__amount"
                      [attr.data-live]="subtreeRunning && tokens[0] + tokens[1] > 0 ? '' : null"
                    >
                      {{ tokens[0] + tokens[1] > 0 ? countUp(tokens[0] + tokens[1]) : "–" }}
                    </span>
                  </span>
                  <span class="ui-cwfc__num" data-col="time">
                    <span
                      class="ui-cwfc__amount"
                      [attr.data-live]="subtreeRunning && duration !== undefined ? '' : null"
                    >
                      {{ duration === undefined ? "–" : clockLabel(duration) }}
                    </span>
                  </span>
                </div>

                @if (!row.hidden && (isOpen || closingFrame)) {
                  <div
                    class="ui-cwfc__detail"
                    [attr.data-closing]="closingFrame ? '' : null"
                    role="region"
                    [attr.aria-label]="item.name + ' details'"
                    (keydown)="onDetailKeyDown($event, item.id)"
                  >
                    <div class="ui-cwfc__detail-in" [attr.style]="detailStyle(row.depth)">
                      @if (row.depth > 0) {
                        <span class="ui-cwfc__guides" aria-hidden="true"></span>
                      }
                      @if (item.error) {
                        <p class="ui-cwfc__error">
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
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2"
                            ></path>
                            <path
                              d="M12 9V13"
                              stroke="currentColor"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2.2"
                            ></path>
                            <path
                              d="M12 16.8V17"
                              stroke="currentColor"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2.6"
                            ></path>
                          </svg>
                          <span dir="auto">{{ item.error }}</span>
                        </p>
                      }
                      <div class="ui-cwfc__io">
                        <div>
                          <span>{{ labels[item.kind][0] }}</span>
                          <p dir="auto" [attr.data-mono]="item.kind === 'tool' ? '' : null">
                            {{ item.input ?? "–" }}
                          </p>
                        </div>
                        <div>
                          <span>{{ labels[item.kind][1] }}</span>
                          <p
                            dir="auto"
                            [attr.data-mono]="item.kind === 'tool' ? '' : null"
                            [attr.data-live]="item.status === 'running' ? '' : null"
                          >
                            {{
                              item.output ??
                                (item.status === "running" ? runningHint[item.kind] : "–")
                            }}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CostWaterfall {
  readonly steps = input.required<CostStep[]>();
  readonly task = input<string>();
  readonly status = input<CostStepStatus>();
  readonly mode = input<CostMode>();
  readonly defaultMode = input<CostMode>("cost");
  readonly collapsed = input<string[]>();
  readonly defaultCollapsed = input<string[]>(NO_IDS);
  readonly openId = input<string | null>();
  readonly defaultOpenId = input<string | null>(null);
  readonly maxHeight = input<number>();
  readonly renderCost = input<(amount: number) => string>(dollars);
  readonly title = input("Run cost");
  readonly className = input("");

  readonly onModeChange = output<CostMode>();
  readonly onCollapsedChange = output<string[]>();
  readonly onOpenChange = output<{ id: string | null; step?: CostStep }>();

  protected readonly modes = MODES;
  protected readonly countUp = countUp;
  protected readonly clockLabel = clockLabel;
  protected readonly finite = finite;
  protected readonly tokensOf = tokensOf;
  protected readonly costOf = costOf;
  protected readonly knowsCost = knowsCost;
  protected readonly hasRunning = hasRunning;
  protected readonly descendantsOf = descendantsOf;
  protected readonly statusWord = STATUS_WORD;
  protected readonly labels = LABELS;
  protected readonly runningHint = RUNNING_HINT;

  private readonly rootRef = viewChild.required<ElementRef<HTMLDivElement>>("root");
  private readonly layerRef = viewChild.required<ElementRef<HTMLDivElement>>("layer");
  private readonly cwRows = viewChildren<ElementRef<HTMLDivElement>>("cwRow");

  private readonly trackW = signal(0);
  private readonly switching = signal(false);
  private readonly closing = signal<string | null>(null);
  private readonly focusId = signal<string | undefined>(undefined);
  private readonly delayBook = signal<DelayBook>({ seeded: false, values: new Map() });

  private shownRange = 0;
  private firstRange = true;
  private rangeFrame = 0;
  private shownMode: CostMode;
  private firstSwitch = true;
  private previousOpen: string | null = null;
  private pendingFocus: string | null = null;

  protected readonly metric = useChange<CostMode>(
    () => this.mode(),
    () => this.defaultMode(),
    (next) => this.onModeChange.emit(next),
  );

  private readonly closed = useChange<string[]>(
    () => this.collapsed(),
    () => this.defaultCollapsed(),
    (next) => this.onCollapsedChange.emit(next),
  );

  protected readonly open = useChange<string | null>(
    () => this.openId(),
    () => this.defaultOpenId(),
    (next) =>
      this.onOpenChange.emit({
        id: next,
        step: next === null ? undefined : findStep(this.steps(), next),
      }),
  );

  protected readonly folded = computed(() => new Set(this.closed.value()));
  protected readonly allSteps = computed(() => this.steps().flatMap(allOf));

  private readonly layout = computed<{ rows: Row[]; reach: number }>(() => {
    const list: Row[] = [];
    const metric = this.metric.value();
    const folded = this.folded();
    let end = 0;
    let max = 0;
    const walk = (step: CostStep, depth: number, parentId: string | undefined, hidden: boolean) => {
      const row: Row = {
        step,
        depth,
        parentId,
        hidden,
        start: end,
        size: 0,
        split: 0,
        credit: false,
      };
      list.push(row);
      end += ownValue(step, metric);
      max = Math.max(max, end);
      const childHidden = hidden || folded.has(step.id);
      for (const child of step.children ?? []) walk(child, depth + 1, step.id, childHidden);
      row.credit = end < row.start;
      row.size = Math.abs(end - row.start);
      row.start = Math.max(0, Math.min(row.start, end));
      const [into, out] = tokensOf(step);
      row.split = metric === "tokens" && into + out > 0 ? out / (into + out) : 0;
    };
    for (const step of this.steps()) walk(step, 0, undefined, false);
    return { rows: list, reach: max };
  });

  protected readonly rows = computed<Row[]>(() => this.layout().rows);

  protected readonly axis = computed(() =>
    niceCeil(Math.max(this.metric.value() === "cost" ? 0.1 : 10_000, this.layout().reach * 1.08)),
  );

  protected readonly ticks = computed<number[]>(() => {
    const axis = this.axis();
    const count = Math.min(6, Math.max(2, Math.round((this.trackW() || 400) / 90)));
    const step = tickStep(axis, count);
    const ticks: number[] = [];
    for (let value = 0; value < axis - step * 0.01; value += step) {
      ticks.push(Number(value.toPrecision(6)));
    }
    return ticks;
  });

  protected readonly visible = computed(() => this.rows().filter((row) => !row.hidden));

  protected readonly activeId = computed(() => {
    let id = this.focusId();
    let row = id === undefined ? undefined : this.rows().find((entry) => entry.step.id === id);
    while (row?.hidden) {
      id = row.parentId;
      row = id === undefined ? undefined : this.rows().find((entry) => entry.step.id === id);
    }
    if (!this.visible().some((entry) => entry.step.id === id)) id = this.visible()[0]?.step.id;
    return id;
  });

  protected readonly anyRunning = computed(() =>
    this.allSteps().some((entry) => entry.status === "running"),
  );

  protected readonly runState = computed<CostStepStatus>(() => {
    const status = this.status();
    if (status !== undefined) return status;
    if (this.anyRunning()) return "running";
    const steps = this.steps();
    return this.allSteps().some((entry) => entry.status === "failed") &&
      steps.at(-1)?.status === "failed"
      ? "failed"
      : "done";
  });

  protected readonly tokensIn = computed(() => {
    let total = 0;
    for (const entry of this.steps()) total += tokensOf(entry)[0];
    return total;
  });

  protected readonly tokensOut = computed(() => {
    let total = 0;
    for (const entry of this.steps()) total += tokensOf(entry)[1];
    return total;
  });

  protected readonly totalCost = computed(() =>
    this.steps().reduce((sum, entry) => sum + costOf(entry), 0),
  );

  private readonly priced = computed(() =>
    this.allSteps().filter((entry) => entry.kind !== "agent" && (finite(entry.cost) ?? 0) > 0),
  );

  protected readonly expensive = computed<CostStep | undefined>(() => {
    const priced = this.priced();
    if (priced.length === 0) return undefined;
    return priced.reduce((best, entry) =>
      (finite(entry.cost) ?? 0) > (finite(best.cost) ?? 0) ? entry : best,
    );
  });

  protected readonly marksBest = computed(() => this.priced().length > 1);

  protected readonly delays = computed(() => {
    const book = this.delayBook();
    const delays = new Map<string, number>();
    let fresh = 0;
    for (const row of this.rows()) {
      const known = book.values.get(row.step.id);
      if (known !== undefined) delays.set(row.step.id, known);
      else {
        delays.set(
          row.step.id,
          Math.min(ROW_DELAY_MAX_MS, (book.seeded ? 0 : ROW_DELAY_BASE_MS) + fresh * ROW_DELAY_MS),
        );
        fresh += 1;
      }
    }
    return delays;
  });

  protected readonly rootClass = computed(() => cn("ui-cwfc", this.className()));

  constructor() {
    this.shownMode = this.metric.value();

    effect((onCleanup) => {
      const layer = this.layerRef().nativeElement;
      const measure = () => this.trackW.set(layer.offsetWidth ?? 0);
      const observer = new ResizeObserver(measure);
      observer.observe(layer);
      measure();
      onCleanup(() => observer.disconnect());
    });

    // The axis glides to its next round value; bars and ticks rescale with the variable.
    effect((onCleanup) => {
      const host = this.rootRef().nativeElement;
      const axis = this.axis();
      const metric = this.metric.value();
      cancelAnimationFrame(this.rangeFrame);
      const changed = this.shownMode !== metric;
      this.shownMode = metric;
      const apply = (value: number) => host.style.setProperty("--ui-cwfc-range", String(value));
      if (this.firstRange || changed || reduceMotion()) {
        this.firstRange = false;
        this.shownRange = axis;
        apply(axis);
        return;
      }
      const from = this.shownRange;
      if (from === axis) return;
      const started = performance.now();
      const frame = () => {
        const progress = Math.min(1, (performance.now() - started) / RANGE_GLIDE_MS);
        const value = from + (axis - from) * easeOutCubic(progress);
        this.shownRange = progress < 1 ? value : axis;
        apply(value);
        if (progress < 1) this.rangeFrame = requestAnimationFrame(frame);
      };
      this.rangeFrame = requestAnimationFrame(frame);
      onCleanup(() => cancelAnimationFrame(this.rangeFrame));
    });

    effect((onCleanup) => {
      // Read the metric so this effect reruns when the view changes.
      this.metric.value();
      if (this.firstSwitch) {
        this.firstSwitch = false;
        return;
      }
      if (reduceMotion()) return;
      this.switching.set(true);
      const timer = window.setTimeout(() => this.switching.set(false), SWITCH_MS);
      onCleanup(() => window.clearTimeout(timer));
    });

    // New rows keep their entry delay; later arrivals rise at once.
    effect(() => {
      const rows = this.rows();
      const previous = this.delayBook();
      const alive = new Set(rows.map((row) => row.step.id));
      const values = new Map(previous.values);
      let changed = false;
      for (const id of values.keys()) {
        if (!alive.has(id)) {
          values.delete(id);
          changed = true;
        }
      }
      let added = 0;
      for (const row of rows) {
        if (values.has(row.step.id)) continue;
        values.set(
          row.step.id,
          Math.min(
            ROW_DELAY_MAX_MS,
            (previous.seeded ? 0 : ROW_DELAY_BASE_MS) + added * ROW_DELAY_MS,
          ),
        );
        added += 1;
        changed = true;
      }
      if (!changed && previous.seeded) return;
      this.delayBook.set({ seeded: true, values });
    });

    // A closed window keeps its last frame for the fade, then unmounts.
    effect((onCleanup) => {
      const next = this.open.value();
      const before = this.previousOpen;
      this.previousOpen = next;
      if (before && before !== next && !reduceMotion()) {
        this.closing.set(before);
        const timer = window.setTimeout(() => this.closing.set(null), CLOSE_MS);
        onCleanup(() => window.clearTimeout(timer));
      }
    });

    effect(() => {
      this.open.value();
      this.rows();
      const id = this.pendingFocus;
      if (!id) return;
      this.pendingFocus = null;
      const node = this.rowElement(id);
      node?.focus({ preventScroll: true });
      node?.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
    });

    effect(() => {
      this.open.value();
      this.closing();
      this.rows();
      const root = this.rootRef().nativeElement;
      for (const node of root.querySelectorAll<HTMLParagraphElement>(".ui-cwfc__io p")) {
        autosize(node);
      }
    });
  }

  protected pickMode(next: CostMode): void {
    if (next === this.metric.value()) return;
    this.metric.set(next);
  }

  protected hasChildren(row: Row): boolean {
    return (row.step.children ?? []).length > 0;
  }

  protected tickStyle(value: number): string {
    return cssText({ "--v": value });
  }

  protected rowStyle(row: Row): string {
    return cssText({ "--s": row.start, "--d": row.size, "--split": row.split });
  }

  protected itemStyle(id: string): string {
    return cssText({ "--ui-cwfc-delay": `${this.delays().get(id) ?? 0}ms` });
  }

  protected guideStyle(depth: number): string {
    return cssText({
      width: `calc(min(${depth}, var(--ui-cwfc-depth)) * var(--ui-cwfc-indent))`,
    });
  }

  protected detailStyle(depth: number): string {
    return cssText({ "--ui-cwfc-level": depth });
  }

  protected rowsStyle(): string | null {
    const maxHeight = this.maxHeight();
    return maxHeight ? cssText({ "max-height": `${maxHeight}px` }) : null;
  }

  protected axisLabel(value: number): string {
    if (value === 0) return this.metric.value() === "cost" ? this.renderCost()(0) : "0";
    return this.metric.value() === "cost" ? this.renderCost()(value) : countUp(value);
  }

  protected labelOf(row: Row): string {
    const step = row.step;
    const [into, out] = tokensOf(step);
    const cost = knowsCost(step) ? costOf(step) : undefined;
    const duration = finite(step.duration);
    return [
      step.name,
      KIND_WORD[step.kind],
      STATUS_WORD[step.status],
      cost === undefined ? "" : this.renderCost()(cost),
      into + out > 0 ? `${countUp(into + out)} tokens` : "",
      duration === undefined ? "" : clockLabel(duration),
      this.marksBest() && this.expensive()?.id === step.id ? "most expensive" : "",
    ]
      .filter(Boolean)
      .join(", ");
  }

  protected labelTitle(step: CostStep): string {
    return `${step.name}${(step.model ?? step.detail) ? ` · ${step.model ?? step.detail}` : ""}`;
  }

  protected rowElement(id: string): HTMLDivElement | undefined {
    const index = this.rows().findIndex((row) => row.step.id === id);
    return index < 0 ? undefined : this.cwRows()[index]?.nativeElement;
  }

  protected onRowClick(step: CostStep): void {
    this.focusId.set(step.id);
    this.open.set(this.open.value() === step.id ? null : step.id);
  }

  protected onRowFocus(event: FocusEvent, id: string): void {
    if (event.target === event.currentTarget) this.focusId.set(id);
  }

  protected onChevron(event: MouseEvent, id: string): void {
    const row = this.rows().find((entry) => entry.step.id === id);
    if (!row || !this.hasChildren(row)) return;
    event.stopPropagation();
    this.focusId.set(id);
    this.toggleFold(id);
  }

  protected onDetailKeyDown(event: KeyboardEvent, id: string): void {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    this.open.set(null);
    this.rowElement(id)?.focus();
  }

  protected toggleFold(id: string): void {
    const closed = this.closed.value();
    this.closed.set(this.folded().has(id) ? closed.filter((item) => item !== id) : [...closed, id]);
  }

  protected toggleOpen(id: string): void {
    this.focusId.set(id);
    this.open.set(this.open.value() === id ? null : id);
  }

  protected revealExpensive(id: string): void {
    const chain: string[] = [];
    let row = this.rows().find((entry) => entry.step.id === id);
    while (row?.parentId) {
      chain.push(row.parentId);
      row = this.rows().find((entry) => entry.step.id === row?.parentId);
    }
    const closed = this.closed.value();
    const foldedChain = chain.filter((item) => closed.includes(item));
    if (foldedChain.length > 0) {
      this.closed.set(closed.filter((item) => !foldedChain.includes(item)));
    }
    this.focusId.set(id);
    this.open.set(id);
    this.pendingFocus = id;
  }

  protected onRowKeyDown(event: KeyboardEvent, row: Row): void {
    if (event.target !== event.currentTarget) return;
    const visible = this.visible();
    const index = visible.indexOf(row);
    if (index < 0) return;
    const hasKids = this.hasChildren(row);
    const isFolded = this.folded().has(row.step.id);
    const actions: Record<string, () => void> = {
      ArrowDown: () => this.moveTo(visible[index + 1]?.step.id),
      ArrowUp: () => this.moveTo(visible[index - 1]?.step.id),
      Home: () => this.moveTo(visible[0]?.step.id),
      End: () => this.moveTo(visible.at(-1)?.step.id),
      ArrowRight: () => {
        if (hasKids && isFolded) this.toggleFold(row.step.id);
        else if (hasKids) this.moveTo(visible[index + 1]?.step.id);
      },
      ArrowLeft: () => {
        if (hasKids && !isFolded) this.toggleFold(row.step.id);
        else this.moveTo(row.parentId);
      },
      Enter: () => this.toggleOpen(row.step.id),
      " ": () => this.toggleOpen(row.step.id),
      Escape: () => {
        if (this.open.value() !== null) this.open.set(null);
      },
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  private moveTo(id: string | undefined): void {
    if (!id) return;
    this.focusId.set(id);
    this.rowElement(id)?.focus();
  }
}
