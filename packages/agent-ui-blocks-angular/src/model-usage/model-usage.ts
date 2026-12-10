import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { Toolbar, ToolbarButton } from "@ui-sdk/angular/toolbar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-usage/model-usage.css";

export type UsageMetric = "tokens" | "cost" | "requests";

export interface UsageModel {
  id: string;
  name: string;
  /** Usage per metric – tokens, cost in dollars, or a request count */
  usage?: Partial<Record<UsageMetric, number>>;
  /** Spend per task kind, per metric */
  tasks?: Record<string, Partial<Record<UsageMetric, number>>>;
}

export interface UsageCompany {
  id: string;
  name: string;
  color?: string;
  logo?: TemplateRef<unknown>;
  models?: UsageModel[];
}

export interface UsageKind {
  label: string;
  color: string;
  icon?: TemplateRef<unknown>;
}

export interface ModelUsageProps {
  companies: UsageCompany[];
  /** Measures to switch between, in order */
  metrics?: UsageMetric[];
  defaultMetric?: UsageMetric;
  title?: string;
  /** The same totals for the period before, for the change badge */
  previous?: Partial<Record<UsageMetric, number>>;
  since?: string;
  /** Extra task kinds beyond the built-in ones */
  kinds?: Record<string, UsageKind>;
  className?: string;
}

const COLORS = [
  "var(--dz-red, #f04438)",
  "var(--dz-amber, #e8b000)",
  "var(--dz-green, #5fc88a)",
  "var(--dz-blue, #0190fe)",
  "var(--dz-purple, #a651f0)",
  "var(--dz-teal, #13b3a0)",
  "var(--dz-pink, #ee3e9e)",
  "var(--dz-cyan, #14b3f0)",
];

const SHADES = [1, 0.5, 0.26, 0.14, 0.08];
const METRIC_LABELS: Record<UsageMetric, string> = {
  tokens: "Tokens",
  cost: "Cost",
  requests: "Requests",
};
const DEFAULT_METRICS: UsageMetric[] = ["tokens", "cost", "requests"];
const GRID_LEVELS = [1, 0.5, 0];

interface BuiltinKind {
  label: string;
  color: string;
  path: string;
}

const KIND_ICONS: Record<string, BuiltinKind> = {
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
    path: "M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  },
};

const positive = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

/** 12.4M / 830k / 61.2T … */
function big(value: number): string {
  if (value >= 1e12) return `${+(value / 1e12).toFixed(value >= 1e13 ? 0 : 1)}T`;
  if (value >= 1e9) return `${+(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  if (value >= 1e6) return `${+(value / 1e6).toFixed(value >= 1e7 ? 1 : 2)}M`;
  if (value >= 1e3) return `${+(value / 1e3).toFixed(value >= 1e4 ? 0 : 1)}k`;
  return String(value < 10 ? +value.toFixed(1) : Math.round(value));
}

function metricOf(value: number, metric: UsageMetric, compact = false): string {
  if (metric === "cost") {
    if (compact || value >= 1e5) return `$${big(value)}`;
    if (value >= 1e3) return `$${Math.round(value).toLocaleString("en-US")}`;
    return `$${value.toFixed(2)}`;
  }
  if (metric === "tokens" || compact || value >= 1e6) return big(value);
  return Math.round(value).toLocaleString("en-US");
}

function percentOf(part: number, total: number): string {
  if (!total || part <= 0) return "0%";
  const percent = Math.round((part / total) * 100);
  return percent < 1 ? "<1%" : `${percent}%`;
}

/** Smallest "nice" ceiling (1/1.2/1.6/2/2.4/3/4/5/6/8/10 × 10ⁿ) that fits the value. */
function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) {
    if (step * magnitude >= value) return step * magnitude;
  }
  return 10 * magnitude;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface RollItem {
  text: string;
  k: number;
  out: boolean;
}

@Component({
  selector: "dz-model-usage-roll",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-muc__roll">
      @if (items().length) {
        @for (item of items(); track item.k) {
          <span
            [attr.data-out]="item.out ? '' : null"
            [attr.data-in]="item.k > 0 && !item.out ? '' : null"
            [attr.aria-hidden]="item.out ? 'true' : null"
            >{{ item.text }}</span
          >
        }
      } @else {
        <span>{{ text() }}</span>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Roll {
  readonly text = input.required<string>();

  protected readonly items = signal<RollItem[]>([]);
  private seq = 0;
  private last: string | undefined;

  constructor() {
    effect(() => {
      const text = this.text();
      if (this.last === undefined) {
        this.last = text;
        this.items.set([{ text, k: 0, out: false }]);
        return;
      }
      if (text === this.last) return;
      this.last = text;
      const key = (this.seq += 1);
      if (reducedMotion()) {
        this.items.set([{ text, k: key, out: false }]);
        return;
      }
      this.items.update((list) => [
        ...list.filter((item) => !item.out).map((item) => ({ ...item, out: true })),
        { text, k: key, out: false },
      ]);
    });

    effect((onCleanup) => {
      if (!this.items().some((item) => item.out)) return;
      const timer = window.setTimeout(
        () => this.items.update((list) => list.filter((item) => !item.out)),
        520,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}

interface Kind {
  label: string;
  color: string;
  path?: string;
  icon?: TemplateRef<unknown>;
}

interface TaskRow {
  key: string;
  value: number;
  kind: Kind;
}

let nextUsageId = 0;

@Component({
  selector: "dz-model-usage",
  imports: [Toolbar, ToolbarButton, NgTemplateOutlet, Roll],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-label]="'Model usage, ' + titleText()">
      <div class="ui-muc__head">
        <div class="ui-muc__sum">
          <p class="ui-muc__title">{{ titleText() }}</p>
          <p class="ui-muc__total">
            <b><dz-model-usage-roll [text]="grandText()" /></b>
            @if (changeBadge(); as badge) {
              <span class="ui-muc__change" [attr.data-down]="badge.amount < 0 ? '' : null">
                {{ badge.amount > 0 ? "+" : "" }}<dz-model-usage-roll [text]="changeText()" /> since
                {{ sinceText() }}
              </span>
            }
          </p>
        </div>
        @if (metricList().length > 1) {
          <div class="ui-muc__tabs" role="group" aria-label="Measure">
            @for (entry of metricList(); track entry) {
              <button
                type="button"
                class="ui-muc__tab"
                [attr.aria-pressed]="metric() === entry ? 'true' : 'false'"
                (click)="selectMetric(entry)"
              >
                {{ metricLabels[entry] }}
              </button>
            }
          </div>
        }
      </div>
      <div class="ui-muc__chart">
        <div class="ui-muc__grid" aria-hidden="true">
          @for (level of gridLevels; track level) {
            <span [attr.style]="levelStyle(level)">
              <i>
                @if (!empty()) {
                  <dz-model-usage-roll [text]="axisText(level)" />
                }
              </i>
            </span>
          }
        </div>
        @if (empty()) {
          <p class="ui-muc__empty">{{ emptyText() }}</p>
        }
        <div role="group" [attr.aria-label]="colsLabel()" style="display: contents">
          <div
            #cols
            uiToolbar
            class="ui-muc__cols"
            [attr.data-tight]="tight() ? '' : null"
            [attr.style]="gridStyleText()"
            (pointerleave)="hovered.set(null)"
          >
            @for (company of companiesList(); track company.id; let index = $index) {
              <button
                uiToolbarButton
                type="button"
                class="ui-muc__col"
                [attr.aria-describedby]="hovered() === index ? tooltipId : null"
                [attr.aria-label]="columnLabel(company, index)"
                [attr.data-on]="hovered() === index ? '' : null"
                [attr.data-dim]="hovered() !== null && hovered() !== index ? '' : null"
                [attr.style]="columnStyle(index)"
                (pointerenter)="hovered.set(index)"
                (focus)="hovered.set(index)"
                (blur)="blurColumn(index)"
              >
                <span class="ui-muc__value">
                  <dz-model-usage-roll [text]="columnValue(index)" />
                </span>
                <span class="ui-muc__stack">
                  @for (model of sorted()[index] ?? []; track model.id; let shade = $index) {
                    @if (usageOf(model) > 0) {
                      <i [attr.style]="stackStyle(index, model, shade)"></i>
                    }
                  }
                </span>
              </button>
            }
          </div>
        </div>
        <div
          [attr.id]="tooltipId"
          role="tooltip"
          class="ui-muc__tip"
          [attr.data-open]="hoveredCompany() ? '' : null"
          [attr.data-side]="tipSide()"
          [attr.style]="tipStyle()"
        >
          @if (hoveredCompany(); as company) {
            <p class="ui-muc__tip-head">
              @if (company.logo) {
                <span class="ui-muc__tip-logo">
                  <ng-container *ngTemplateOutlet="company.logo ?? null" />
                </span>
              }
              <span dir="auto">{{ company.name }}</span>
            </p>
            <ul>
              @for (model of hoveredModels(); track model.id; let shade = $index) {
                <li [attr.style]="tipRowStyle(shade)">
                  <i aria-hidden="true"></i>
                  <span dir="auto">{{ model.name }}</span>
                  <em>{{ percentOfValue(usageOf(model), hoveredTotal()) }}</em>
                  <b>{{ metricOfValue(usageOf(model)) }}</b>
                </li>
              }
            </ul>
            <p class="ui-muc__tip-total">
              <span>Total</span>
              <b>{{ metricOfValue(hoveredTotal()) }}</b>
            </p>
          }
        </div>
      </div>
      <div class="ui-muc__axis" aria-hidden="true" [attr.style]="gridStyleText()">
        @for (company of companiesList(); track company.id; let index = $index) {
          <span
            [attr.data-on]="hovered() === index ? '' : null"
            [attr.data-dim]="hovered() !== null && hovered() !== index ? '' : null"
          >
            @if (company.logo) {
              <span class="ui-muc__axis-logo">
                <ng-container *ngTemplateOutlet="company.logo ?? null" />
              </span>
            }
            <span class="ui-muc__axis-name" [attr.title]="company.name">{{ company.name }}</span>
          </span>
        }
      </div>
      @if (taskRows().length) {
        <div class="ui-muc__tasks-wrap">
          <p class="ui-muc__tasks-title">
            @if (hoveredCompany(); as company) {
              Tasks
              @if (company.logo) {
                <span class="ui-muc__tasks-logo">
                  <ng-container *ngTemplateOutlet="company.logo ?? null" />
                </span>
              }
              <b>{{ company.name }}</b>
            } @else {
              Tasks across all models
            }
          </p>
          <ul class="ui-muc__tasks" [attr.aria-label]="tasksLabel()">
            @for (row of taskRows(); track row.key) {
              <li
                class="ui-muc__task"
                [attr.data-none]="row.value <= 0 ? '' : null"
                [attr.title]="row.kind.label + ': ' + metricOfValue(row.value)"
                [attr.style]="taskStyle(row)"
              >
                <span class="ui-muc__icon" aria-hidden="true">
                  @if (row.kind.path) {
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
                      <path [attr.d]="row.kind.path" />
                    </svg>
                  } @else if (row.kind.icon) {
                    <ng-container *ngTemplateOutlet="row.kind.icon ?? null" />
                  } @else {
                    <i></i>
                  }
                </span>
                <span class="ui-muc__task-name">{{ row.kind.label }}</span>
                <span class="ui-muc__task-bar" aria-hidden="true">
                  <i [attr.style]="'width: ' + barWidth(row.value) + ';'"></i>
                </span>
                <span class="ui-muc__task-pct">
                  <dz-model-usage-roll [text]="taskPercent(row.value)" />
                </span>
                <span class="ui-muc__sr">{{ metricOfValue(row.value) }}</span>
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelUsage {
  readonly companies = input<UsageCompany[]>([]);
  readonly metrics = input<UsageMetric[]>(DEFAULT_METRICS);
  readonly defaultMetric = input<UsageMetric>();
  readonly title = input<string>();
  readonly previous = input<Partial<Record<UsageMetric, number>>>();
  readonly since = input<string>();
  readonly kinds = input<Record<string, UsageKind>>();
  readonly className = input("");

  protected readonly metricLabels = METRIC_LABELS;
  protected readonly gridLevels = GRID_LEVELS;
  protected readonly tooltipId = `dz-muc-${nextUsageId++}`;
  protected readonly hovered = signal<number | null>(null);
  protected readonly tight = signal(false);
  protected readonly metric = signal<UsageMetric>("tokens");

  private readonly cols = viewChild<ElementRef<HTMLDivElement>>("cols");
  private metricInitialized = false;

  protected readonly companiesList = computed(() => this.companies() ?? []);
  protected readonly metricList = computed(() => this.metrics() ?? DEFAULT_METRICS);
  protected readonly titleText = computed(() => this.title() ?? "This week");
  protected readonly sinceText = computed(() => this.since() ?? "last week");
  protected readonly rootClass = computed(() => cn("ui-muc", this.className()));
  private readonly firstMetric = computed<UsageMetric>(() => this.metricList()[0] ?? "tokens");

  protected readonly sorted = computed(() =>
    this.companiesList().map((company) =>
      [...(company.models ?? [])].sort(
        (left, right) =>
          positive(right.usage?.[this.firstMetric()]) - positive(left.usage?.[this.firstMetric()]),
      ),
    ),
  );
  protected readonly totals = computed(() =>
    this.sorted().map((models) => models.reduce((sum, model) => sum + this.usageOf(model), 0)),
  );
  private readonly grand = computed(() => this.totals().reduce((sum, total) => sum + total, 0));
  private readonly top = computed(() =>
    niceCeil(Math.max(this.metric() === "cost" ? 0 : this.grand() ? 2 : 0, ...this.totals())),
  );
  protected readonly empty = computed(() => this.grand() <= 0);
  private readonly before = computed(() => positive(this.previous()?.[this.metric()]));
  protected readonly change = computed<number | null>(() =>
    this.before() ? Math.round(((this.grand() - this.before()) / this.before()) * 100) : null,
  );
  protected readonly changeBadge = computed(() => {
    const amount = this.change();
    return amount === null ? null : { amount };
  });

  private readonly taskKeys = computed(() => {
    const sums = new Map<string, number>();
    for (const company of this.companiesList()) {
      for (const model of company.models ?? []) {
        for (const [key, value] of Object.entries(model.tasks ?? {})) {
          sums.set(key, (sums.get(key) ?? 0) + positive(value?.[this.firstMetric()]));
        }
      }
    }
    return [...sums].sort((left, right) => right[1] - left[1]).map(([key]) => key);
  });

  protected readonly taskRows = computed<TaskRow[]>(() =>
    this.taskKeys().map((key) => ({
      key,
      value: this.tasksTotal(key, this.hovered()),
      kind: this.kindOf(key),
    })),
  );

  private readonly tasksGrand = computed(() =>
    this.taskKeys().reduce((sum, key) => sum + this.tasksTotal(key, this.hovered()), 0),
  );

  protected readonly hoveredCompany = computed(() => {
    const index = this.hovered();
    return index === null ? null : (this.companiesList()[index] ?? null);
  });
  protected readonly hoveredModels = computed(() => {
    const index = this.hovered();
    return index === null ? [] : (this.sorted()[index] ?? []);
  });
  protected readonly hoveredTotal = computed(() => {
    const index = this.hovered();
    return index === null ? 0 : (this.totals()[index] ?? 0);
  });
  protected readonly tipSide = computed(() =>
    this.hovered() !== null && this.hovered()! >= this.companiesList().length / 2
      ? "left"
      : "right",
  );

  constructor() {
    effect(() => {
      const list = this.metricList();
      const preferred = this.defaultMetric();
      if (this.metricInitialized) return;
      this.metricInitialized = true;
      this.metric.set(preferred && list.includes(preferred) ? preferred : (list[0] ?? "tokens"));
    });

    effect((onCleanup) => {
      const element = this.cols()?.nativeElement;
      // Re-measure when either the data or the selected measure changes.
      this.companies();
      this.metric();
      if (!element || typeof ResizeObserver === "undefined") return;
      const check = (): void => {
        const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 0;
        const buttons = [...element.querySelectorAll<HTMLElement>(":scope > button")];
        this.tight.set(
          buttons.some(
            (button) =>
              (button.querySelector<HTMLElement>(".ui-muc__value")?.scrollWidth ?? 0) >
              button.clientWidth + gap - 2,
          ),
        );
      };
      check();
      const observer = new ResizeObserver(check);
      observer.observe(element);
      element
        .querySelectorAll<HTMLElement>(".ui-muc__value")
        .forEach((value) => observer.observe(value));
      onCleanup(() => observer.disconnect());
    });
  }

  protected selectMetric(entry: UsageMetric): void {
    this.metric.set(entry);
  }

  protected blurColumn(index: number): void {
    this.hovered.update((current) => (current === index ? null : current));
  }

  protected usageOf(model: UsageModel): number {
    return positive(model.usage?.[this.metric()]);
  }

  protected metricOfValue(value: number): string {
    return metricOf(value, this.metric());
  }

  protected percentOfValue(part: number, total: number): string {
    return percentOf(part, total);
  }

  protected grandText(): string {
    return metricOf(this.grand(), this.metric());
  }

  protected changeText(): string {
    return `${this.change()}%`;
  }

  protected axisText(level: number): string {
    return metricOf(this.top() * level, this.metric(), true);
  }

  protected columnValue(index: number): string {
    return metricOf(this.totals()[index] ?? 0, this.metric(), true);
  }

  protected columnLabel(company: UsageCompany, index: number): string {
    return `${company.name}: ${metricOf(this.totals()[index] ?? 0, this.metric())}`;
  }

  protected colsLabel(): string {
    return `${METRIC_LABELS[this.metric()]} per company`;
  }

  protected emptyText(): string {
    return `No usage ${
      this.titleText().toLowerCase().startsWith("this") ? this.titleText().toLowerCase() : "yet"
    }`;
  }

  protected tasksLabel(): string {
    const company = this.hoveredCompany();
    return company ? `Tasks, ${company.name}` : "Tasks across all models";
  }

  protected barWidth(value: number): string {
    const grand = this.tasksGrand();
    return `${grand ? (value / grand) * 100 : 0}%`;
  }

  protected taskPercent(value: number): string {
    return percentOf(value, this.tasksGrand());
  }

  protected gridStyleText(): string {
    return cssText({
      "grid-template-columns": `repeat(${Math.max(1, this.companiesList().length)}, minmax(0, 1fr))`,
    });
  }

  protected levelStyle(level: number): string {
    return cssText({ bottom: `${level * 100}%` });
  }

  protected columnStyle(index: number): string {
    const total = this.totals()[index] ?? 0;
    return cssText({
      "--ui-muc-c": this.colorOf(index),
      "--ui-muc-h": `${(total / this.top()) * 100}%`,
      "animation-delay": `${index * 60}ms`,
    });
  }

  protected stackStyle(index: number, model: UsageModel, shade: number): string {
    const total = this.totals()[index] ?? 0;
    return cssText({
      "--ui-muc-s": SHADES[Math.min(shade, SHADES.length - 1)]!,
      "flex-basis": `${total ? (this.usageOf(model) / total) * 100 : 0}%`,
    });
  }

  protected tipRowStyle(shade: number): string {
    return cssText({ "--ui-muc-s": SHADES[Math.min(shade, SHADES.length - 1)]! });
  }

  protected taskStyle(row: TaskRow): string {
    return cssText({ "--ui-muc-k": row.kind.color });
  }

  protected tipStyle(): string | null {
    const index = this.hovered();
    if (index === null) return null;
    return cssText({
      "--ui-muc-x": `${((index + 0.5) / Math.max(1, this.companiesList().length)) * 100}%`,
      "--ui-muc-c": this.colorOf(index),
    });
  }

  private colorOf(index: number): string {
    return this.companiesList()[index]?.color ?? COLORS[index % COLORS.length]!;
  }

  private kindOf(key: string): Kind {
    const custom = this.kinds()?.[key];
    if (custom) return { label: custom.label, color: custom.color, icon: custom.icon };
    const builtin = KIND_ICONS[key];
    if (builtin) return { label: builtin.label, color: builtin.color, path: builtin.path };
    return {
      label: key.charAt(0).toUpperCase() + key.slice(1),
      color: "#8a8a8a",
    };
  }

  private tasksTotal(key: string, only: number | null): number {
    return this.companiesList().reduce(
      (sum, company, index) =>
        only !== null && index !== only
          ? sum
          : sum +
            (company.models ?? []).reduce(
              (inner, model) => inner + positive(model.tasks?.[key]?.[this.metric()]),
              0,
            ),
      0,
    );
  }
}
