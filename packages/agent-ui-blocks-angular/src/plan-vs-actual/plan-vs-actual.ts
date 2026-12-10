import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  afterRenderEffect,
  computed,
  effect,
  input,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/plan-vs-actual/plan-vs-actual.css";

export interface PlanStep {
  id: string;
  title: string;
  plan: number;
  deps?: string[];
  start?: number;
  end?: number;
  icon?: TemplateRef<unknown>;
  /** Spend so far of the step, in USD – a focused row shows it and the header sums it. */
  cost?: number;
  /** Spend the step was planned at, in USD – summed into the header's planned budget. */
  planCost?: number;
}

export interface PlanVsActualProps {
  steps: PlanStep[];
  now?: number;
  task?: string;
  renderTime?: (ms: number) => string;
  renderCost?: (usd: number) => string;
  title?: string;
  className?: string;
}

type RowStatus = "running" | "waiting" | "done";
type Result = "on" | "late" | "early";

interface Placed {
  step: PlanStep;
  index: number;
  planStart: number;
  planEnd: number;
  start: number;
  end: number;
  status: RowStatus;
}

interface Link {
  key: string;
  from: number;
  to: number;
  style: string;
}

const NO_DEPS: string[] = [];

/** A difference under this reads as on plan, and a row shows its drift once past it. */
const TOLERANCE = 1500;
/** Planned starts step by this many milliseconds when the axis needs a coarser grid. */
const GRID = [
  30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000, 7_200_000, 10_800_000,
  21_600_000, 43_200_000, 86_400_000, 172_800_000, 604_800_000,
];
/** Width of one character of a bar's tag, in px. */
const GLYPH = 7;
/** Milliseconds a gliding value takes to close 63% of its gap. */
const TAU = 110;

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** h:mm:ss past an hour, d h past a day, m:ss below it – the clock. */
function clock(seconds: number): string {
  if (seconds >= 86_400)
    return `${Math.floor(seconds / 86_400)}d ${Math.floor((seconds % 86_400) / 3600)}h`;
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}

const defaultRenderTime = (ms: number) => clock(Math.max(0, Math.round(ms / 1000)));

/** A signed duration: `+25s`, `−1:30`. */
function signed(ms: number): string {
  const total = Math.round(Math.abs(ms) / 1000);
  return `${ms < 0 ? "−" : "+"}${total < 60 ? `${total}s` : clock(total)}`;
}

const defaultRenderCost = (usd: number) =>
  usd !== 0 && Math.abs(usd) < 0.005 ? `${usd < 0 ? "-" : ""}<$0.01` : currency.format(usd);

/** `--s` / `--d` of a span; a negative span is pinned to zero width. */
function span(start: number, end: number) {
  return { "--s": start, "--d": Math.max(0, end - start) };
}

interface Axis {
  range: number;
  ticks: number[];
}

/** A grid of round step widths, wide enough for the run plus a fifth headroom. */
function axisFor(plannedEnd: number, expectedEnd: number, now: number): Axis {
  const reach = Math.max(plannedEnd, expectedEnd, now) * 1.22;
  let grid = Math.max(plannedEnd, expectedEnd) > 240_000 ? 60_000 : 30_000;
  for (const candidate of GRID) {
    if (candidate > grid && reach / grid > 10) grid = candidate;
  }
  const range = Math.ceil(reach / grid) * grid || grid;
  const ticks: number[] = [];
  for (let index = 1; index * grid < range; index += 1) ticks.push(index * grid);
  return { range, ticks };
}

function placeSteps(steps: PlanStep[], now: number): Placed[] {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const indexOf = new Map(steps.map((step, index) => [step.id, index]));
  const placed = new Map<string, Placed>();
  const visiting = new Set<string>();

  const place = (step: PlanStep, index: number): Placed => {
    const cached = placed.get(step.id);
    if (cached) return cached;
    visiting.add(step.id);
    const deps = (step.deps ?? NO_DEPS)
      .map((id) => byId.get(id))
      .filter((dep): dep is PlanStep => dep !== undefined && !visiting.has(dep.id))
      .map((dep) => place(dep, indexOf.get(dep.id) ?? 0));
    visiting.delete(step.id);

    const plan = Math.max(0, num(step.plan) ?? 0);
    const plannedStart = Math.max(0, ...deps.map((dep) => dep.planEnd));
    const plannedFinish = plannedStart + plan;
    const from = num(step.start);
    const to = num(step.end);
    const status: RowStatus =
      to !== undefined ? "done" : from !== undefined ? "running" : "waiting";
    let start: number;
    let end: number;
    if (to !== undefined) {
      start = from ?? to - plan;
      end = to;
    } else if (from !== undefined) {
      start = from;
      end = Math.max(now, start + plan);
    } else {
      start = Math.max(now, ...deps.map((dep) => dep.end));
      end = start + plan;
    }
    const row: Placed = {
      step,
      index,
      planStart: plannedStart,
      planEnd: plannedFinish,
      start,
      end,
      status,
    };
    placed.set(step.id, row);
    return row;
  };

  return steps.map((step, index) => place(step, index));
}

interface Tick {
  tick: number;
  label: string;
  flip: boolean;
  style: string;
}

interface PlanRow {
  step: PlanStep;
  status: RowStatus;
  focused: boolean;
  lit: boolean;
  plan: number;
  elapsed: number;
  over: boolean;
  late: number;
  end: number;
  showDiff: boolean;
  cost?: number;
  costText: string;
  diffText: string;
  tookText: string;
  text: string;
  tagWidth: number;
  tagStart: number;
  tagEnd: number;
  side: "before" | "after";
  aria: string;
  forecastStyle: string;
  restStyle: string;
  actualStyle: string;
  overStyle: string;
  ghostStyle: string;
  tagStyle: string;
}

let nextUid = 0;

@Component({
  selector: "dz-plan-vs-actual",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [attr.class]="rootClass()" [attr.style]="rootStyle()">
      <header class="ui-pvac__head">
        <span class="ui-pvac__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1.5" y="2.5" width="7" height="3" rx="1.5" fill="currentColor" />
            <rect x="5" y="6.5" width="8" height="3" rx="1.5" fill="currentColor" opacity="0.6" />
            <rect
              x="8.5"
              y="10.5"
              width="6"
              height="3"
              rx="1.5"
              fill="currentColor"
              opacity="0.32"
            />
          </svg>
        </span>
        <span class="ui-pvac__title" [id]="titleId" dir="auto" [attr.title]="title()">{{
          title()
        }}</span>
        @if (task()) {
          <span class="ui-pvac__task" dir="auto" [attr.title]="task()">{{ task() }}</span>
        }
        <dl class="ui-pvac__stats">
          <div class="ui-pvac__stat" [attr.data-over]="timeOver() ? '' : null">
            <dt>Time</dt>
            <dd>
              <b class="ui-pvac__live" [attr.data-live]="allDone() ? null : ''">{{
                time(allDone() ? expectedEnd() : liveNow())
              }}</b>
              <span>{{ " / " + time(plannedEnd()) }}</span>
            </dd>
          </div>
          @if (hasCost()) {
            <div class="ui-pvac__stat" [attr.data-over]="costOver() ? '' : null">
              <dt>Cost</dt>
              <dd>
                <b class="ui-pvac__live" [attr.data-live]="allDone() ? null : ''">{{
                  costOf(spent())
                }}</b>
                @if (plannedCost() > 0) {
                  <span>{{ " / " + costOf(plannedCost()) }}</span>
                }
              </dd>
            </div>
          }
        </dl>
        <span class="ui-pvac__verdict" [attr.data-state]="result()">{{ resultText() }}</span>
      </header>
      <div
        #body
        class="ui-pvac__body"
        role="list"
        [attr.aria-labelledby]="titleId"
        [attr.data-focus]="focused() ? '' : null"
      >
        <div class="ui-pvac__layer" aria-hidden="true">
          @for (tick of ticks(); track tick.tick) {
            <span
              class="ui-pvac__tick"
              [attr.data-flip]="tick.flip ? '' : null"
              [attr.style]="tick.style"
            >
              <span>{{ tick.label }}</span>
            </span>
          }
          @if (driftGap()) {
            <span
              class="ui-pvac__gap"
              [attr.data-state]="drift() > 0 ? 'late' : 'early'"
              [attr.style]="gapStyle()"
            ></span>
          }
          <span
            class="ui-pvac__finish"
            data-kind="plan"
            [attr.data-side]="drift() < 0 ? 'right' : 'left'"
            [attr.style]="planFinishStyle()"
          >
            <span>{{ "Plan " + time(plannedEnd()) }}</span>
          </span>
          <span
            class="ui-pvac__finish"
            data-kind="eta"
            [attr.data-side]="drift() < 0 ? 'left' : 'right'"
            [attr.data-state]="result()"
            [attr.data-hidden]="driftGap() ? null : ''"
            [attr.style]="etaFinishStyle()"
          >
            <span>{{ (allDone() ? "Done " : "ETA ") + time(expectedEnd()) }}</span>
          </span>
          @if (!allDone()) {
            <span class="ui-pvac__now" [attr.style]="nowStyle()"></span>
          }
        </div>
        <div class="ui-pvac__axis" aria-hidden="true">Step</div>
        @for (row of rows(); track row.step.id) {
          <div
            class="ui-pvac__row"
            role="listitem"
            tabindex="0"
            [attr.data-status]="row.status"
            [attr.data-lit]="row.lit ? '' : null"
            [attr.data-focus]="row.focused ? '' : null"
            [attr.aria-label]="row.aria"
            (pointerenter)="focusOn(row.step.id)"
            (pointerleave)="blurFrom(row.step.id)"
            (focus)="focusOn(row.step.id)"
            (blur)="blurFrom(row.step.id)"
          >
            <span class="ui-pvac__name">
              <span class="ui-pvac__state" [attr.data-status]="row.status">
                @switch (row.status) {
                  @case ("done") {
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                      <path
                        d="M3 7.4 5.7 10 11 4.2"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  }
                  @case ("running") {
                    <svg
                      class="ui-pvac__spin"
                      width="14"
                      height="14"
                      viewBox="0 0 14 14"
                      fill="none"
                      aria-hidden="true"
                    >
                      <circle
                        cx="7"
                        cy="7"
                        r="5"
                        stroke="currentColor"
                        strokeOpacity="0.22"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M7 2a5 5 0 0 1 5 5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  }
                  @default {
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                      <circle
                        cx="7"
                        cy="7"
                        r="4.5"
                        stroke="currentColor"
                        strokeWidth="1.2"
                        strokeDasharray="2 2"
                      />
                    </svg>
                  }
                }
              </span>
              @if (row.step.icon) {
                <span class="ui-pvac__icon">
                  <ng-container *ngTemplateOutlet="row.step.icon" />
                </span>
              }
              <span class="ui-pvac__label" dir="auto" [attr.title]="row.step.title">{{
                row.step.title
              }}</span>
            </span>
            <span class="ui-pvac__track">
              @if (row.status === "waiting") {
                <span
                  class="ui-pvac__bar"
                  data-kind="forecast"
                  [attr.style]="row.forecastStyle"
                ></span>
              } @else {
                @if (row.status === "running" && !row.over) {
                  <span
                    class="ui-pvac__bar"
                    data-kind="forecast"
                    data-rest=""
                    [attr.style]="row.restStyle"
                  ></span>
                }
                <span
                  class="ui-pvac__bar"
                  data-kind="actual"
                  [attr.data-status]="row.status"
                  [attr.data-over]="row.over ? '' : null"
                  [attr.style]="row.actualStyle"
                ></span>
                @if (row.over) {
                  <span
                    class="ui-pvac__bar"
                    data-kind="over"
                    [attr.data-status]="row.status"
                    [attr.style]="row.overStyle"
                  ></span>
                }
              }
              <span class="ui-pvac__ghost" [attr.style]="row.ghostStyle"></span>
              <span
                class="ui-pvac__tag"
                [attr.data-side]="row.side"
                [attr.data-status]="row.status"
                [attr.style]="row.tagStyle"
              >
                @if (row.status === "waiting") {
                  {{ row.text }}
                } @else {
                  <span class="ui-pvac__took">{{ row.tookText }}</span>
                  @if (row.showDiff) {
                    <span class="ui-pvac__diff" [attr.data-late]="row.late > 0 ? '' : null">{{
                      row.diffText
                    }}</span>
                  }
                  @if (row.costText) {
                    <span class="ui-pvac__cost">{{ row.costText }}</span>
                  }
                }
              </span>
            </span>
          </div>
        }
        <div class="ui-pvac__links" aria-hidden="true">
          @for (link of links(); track link.key) {
            <span class="ui-pvac__link" [attr.style]="link.style"></span>
          }
        </div>
        <div class="ui-pvac__foot" aria-hidden="true">
          <span class="ui-pvac__key" data-kind="plan">Plan</span>
          <span class="ui-pvac__key" data-kind="actual">Actual</span>
          <span class="ui-pvac__key" data-kind="over">Over plan</span>
        </div>
      </div>
    </div>
  `,
})
export class PlanVsActual {
  readonly steps = input<PlanStep[]>([]);
  readonly now = input(0);
  readonly task = input<string>();
  readonly renderTime = input<(ms: number) => string>();
  readonly renderCost = input<(usd: number) => string>();
  readonly title = input("Plan vs actual");
  readonly className = input("");

  protected readonly titleId = `dz-pvac-${(nextUid += 1)}`;

  private readonly bodyRef = viewChild<ElementRef<HTMLElement>>("body");
  private readonly focusId = signal<string | null>(null);
  private readonly trackWidth = signal(0);
  private readonly shownValues = signal<Record<string, number> | null>(null);

  protected readonly rootClass = computed(() => cn("ui-pvac", this.className()));
  private readonly timeFormat = computed(() => this.renderTime() ?? defaultRenderTime);
  private readonly costFormat = computed(() => this.renderCost() ?? defaultRenderCost);
  protected readonly liveNow = computed(() => num(this.now()) ?? 0);
  private readonly placed = computed(() => placeSteps(this.steps(), this.liveNow()));
  private readonly plannedEnd = computed(() =>
    Math.max(0, ...this.placed().map((row) => row.planEnd)),
  );
  private readonly expectedEnd = computed(() =>
    Math.max(0, ...this.placed().map((row) => row.end)),
  );
  private readonly allDone = computed(() => this.placed().every((row) => row.status === "done"));
  private readonly axis = computed(() =>
    axisFor(this.plannedEnd(), this.expectedEnd(), this.liveNow()),
  );
  protected readonly drift = computed(() => this.expectedEnd() - this.plannedEnd());
  protected readonly driftGap = computed(() => Math.abs(this.drift()) >= TOLERANCE);

  private readonly glideTargets = computed<Record<string, number>>(() => {
    const values: Record<string, number> = { eta: this.expectedEnd() };
    for (const row of this.placed()) {
      values[`${row.step.id}:s`] = row.start;
      values[`${row.step.id}:e`] = row.end;
    }
    return values;
  });
  private readonly glide = computed(() => this.shownValues() ?? this.glideTargets());

  constructor() {
    afterRenderEffect((onCleanup) => {
      if (this.steps().length === 0) return;
      const track = this.bodyRef()?.nativeElement.querySelector(".ui-pvac__track");
      if (!track) return;
      const measure = () => this.trackWidth.set(track.getBoundingClientRect().width);
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(track);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const target = this.glideTargets();
      const current = untracked(this.shownValues);
      if (!current) {
        this.shownValues.set(target);
        return;
      }
      const reduced =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const threshold = this.axis().range * 0.012;
      const gliding = new Set<string>();
      if (!reduced) {
        for (const [key, goal] of Object.entries(target)) {
          const from = current[key] ?? goal;
          if (Math.abs(goal - from) > threshold) gliding.add(key);
        }
      }
      if (gliding.size === 0) {
        let changed = false;
        for (const [key, goal] of Object.entries(target)) {
          if (current[key] !== goal) changed = true;
        }
        if (changed) this.shownValues.set(target);
        return;
      }

      let frame = 0;
      let last = performance.now();
      const tick = (time: number) => {
        const delta = Math.min(64, time - last);
        last = time;
        const cur = untracked(this.shownValues) ?? target;
        const next: Record<string, number> = {};
        for (const [key, goal] of Object.entries(target)) {
          if (!gliding.has(key)) {
            next[key] = goal;
            continue;
          }
          const from = cur[key] ?? goal;
          const eased = from + (goal - from) * (1 - Math.exp(-delta / TAU));
          if (Math.abs(goal - eased) <= threshold * 0.04) {
            gliding.delete(key);
            next[key] = goal;
          } else {
            next[key] = eased;
          }
        }
        this.shownValues.set(next);
        frame = gliding.size > 0 ? requestAnimationFrame(tick) : 0;
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  protected time(ms: number): string {
    return this.timeFormat()(ms);
  }

  protected costOf(usd: number): string {
    return this.costFormat()(usd);
  }

  private readonly shown = computed(() => {
    const glide = this.glide();
    const placed = this.placed();
    return placed.map((row) =>
      row.status === "waiting"
        ? {
            ...row,
            start: glide[`${row.step.id}:s`] ?? row.start,
            end: glide[`${row.step.id}:e`] ?? row.end,
          }
        : row,
    );
  });

  protected readonly range = computed(() => this.axis().range);
  protected readonly ticks = computed<Tick[]>(() => {
    const { range, ticks } = this.axis();
    const width = this.trackWidth();
    return ticks.map((tick) => {
      const label = this.time(tick);
      return {
        tick,
        label,
        flip: width > 0 && (tick / range) * width + 6 + label.length * GLYPH > width,
        style: cssText({ "--v": tick }),
      };
    });
  });

  protected readonly result = computed<Result>(() => {
    const drift = this.drift();
    return Math.abs(drift) < TOLERANCE ? "on" : drift > 0 ? "late" : "early";
  });

  protected readonly resultText = computed(() => {
    const drift = this.drift();
    const result = this.result();
    if (result === "on") return "On plan";
    if (drift > 0) return `${signed(drift)} ${this.allDone() ? "late" : "behind"}`;
    return `${signed(drift).slice(1)} ${this.allDone() ? "early" : "ahead"}`;
  });

  protected readonly spent = computed(() =>
    this.steps().reduce((sum, step) => sum + (num(step.cost) ?? 0), 0),
  );
  protected readonly plannedCost = computed(() =>
    this.steps().reduce((sum, step) => sum + (num(step.planCost) ?? 0), 0),
  );
  protected readonly hasCost = computed(() =>
    this.steps().some((step) => num(step.cost) !== undefined || num(step.planCost) !== undefined),
  );
  protected readonly timeOver = computed(
    () => !this.allDone() && this.liveNow() > this.plannedEnd(),
  );
  protected readonly costOver = computed(
    () => this.plannedCost() > 0 && this.spent() > this.plannedCost(),
  );

  protected readonly focused = computed(
    () => this.shown().find((row) => row.step.id === this.focusId()) ?? null,
  );

  protected readonly links = computed<Link[]>(() => {
    const focused = this.focused();
    const shown = this.shown();
    const links: Link[] = [];
    if (!focused) return links;
    const connect = (from: Placed, to: Placed) => {
      links.push({
        key: `${from.step.id}-${to.step.id}`,
        from: from.index,
        to: to.index,
        style: cssText({
          "--a0": from.start,
          "--a1": from.end,
          "--b0": Math.max(from.end, to.start),
          "--from": from.index,
          "--to": to.index,
        }),
      });
    };
    for (const id of focused.step.deps ?? NO_DEPS) {
      const dep = shown.find((row) => row.step.id === id);
      if (dep) connect(dep, focused);
    }
    for (const row of shown) {
      if ((row.step.deps ?? NO_DEPS).includes(focused.step.id)) connect(focused, row);
    }
    return links;
  });

  private readonly litIds = computed(() => {
    const focused = this.focused();
    const shown = this.shown();
    const lit = new Set<string>();
    if (!focused) return lit;
    lit.add(focused.step.id);
    for (const id of focused.step.deps ?? NO_DEPS) {
      const dep = shown.find((row) => row.step.id === id);
      if (dep) lit.add(dep.step.id);
    }
    for (const row of shown) {
      if ((row.step.deps ?? NO_DEPS).includes(focused.step.id)) lit.add(row.step.id);
    }
    return lit;
  });

  protected readonly rows = computed<PlanRow[]>(() => {
    const glide = this.glide();
    const lit = this.litIds();
    const width = this.trackWidth();
    const { range } = this.axis();
    const focusedId = this.focusId();
    return this.shown().map((row) => {
      const plan = Math.max(0, num(row.step.plan) ?? 0);
      const elapsed =
        row.status === "done"
          ? row.end - row.start
          : row.status === "running"
            ? this.liveNow() - row.start
            : 0;
      const over = row.status !== "waiting" && elapsed - plan >= TOLERANCE;
      const late = row.status === "done" || over ? elapsed - plan : 0;
      const end = row.status === "running" ? this.liveNow() : row.end;
      const showDiff = (row.status === "done" || over) && Math.abs(late) >= TOLERANCE;
      const isFocused = focusedId === row.step.id;
      const cost = num(row.step.cost);
      const costText = cost !== undefined && isFocused ? this.costOf(cost) : "";
      const diffText = showDiff ? signed(late) : "";
      const text =
        row.status === "waiting" ? this.time(plan) : `${this.time(elapsed)}${diffText}${costText}`;
      const tagWidth = text.length * GLYPH + 8 + (diffText ? 13 : 0) + (costText ? 10 : 0);
      const tagStart = Math.min(row.start, row.planStart);
      const tagEnd = Math.max(row.end, row.planEnd);
      let side: "before" | "after" = tagEnd / range > 0.8 ? "before" : "after";
      if (width > 0) {
        const after = width - (tagEnd / range) * width - 3;
        const before = (tagStart / range) * width - 3;
        if (side === "after" && tagWidth > after && before > after) side = "before";
        else if (side === "before" && tagWidth > before && after > before) side = "after";
      }
      const aria = `${row.step.title}: ${
        row.status === "done"
          ? `took ${this.time(elapsed)}, planned ${this.time(plan)}`
          : row.status === "running"
            ? `running for ${this.time(elapsed)} of ${this.time(plan)} planned`
            : `starts in about ${this.time(Math.max(0, Math.round((row.start - this.liveNow()) / 1000)) * 1000)}`
      }${cost === undefined ? "" : `, ${this.costOf(cost)}`}`;
      const restTarget = glide[`${row.step.id}:e`] ?? row.end;
      return {
        step: row.step,
        status: row.status,
        focused: isFocused,
        lit: lit.has(row.step.id),
        plan,
        elapsed,
        over,
        late,
        end,
        showDiff,
        cost,
        costText,
        diffText,
        tookText: this.time(elapsed),
        text,
        tagWidth,
        tagStart,
        tagEnd,
        side,
        aria,
        forecastStyle: cssText(span(row.start, row.end)),
        restStyle: cssText(span(this.liveNow(), restTarget)),
        actualStyle: cssText(span(row.start, end)),
        overStyle: cssText(span(row.start + plan, end)),
        ghostStyle: cssText(span(row.planStart, row.planEnd)),
        tagStyle: cssText({
          "--s": side === "after" ? tagEnd : tagStart,
          "--tw": tagWidth,
        }),
      };
    });
  });

  protected readonly rootStyle = computed(() =>
    cssText({ "--ui-pvac-range": this.range(), "--ui-pvac-rows": this.shown().length }),
  );

  protected readonly gapStyle = computed(() => {
    const eta = this.glide().eta ?? this.expectedEnd();
    return cssText(span(Math.min(this.plannedEnd(), eta), Math.max(this.plannedEnd(), eta)));
  });
  protected readonly planFinishStyle = computed(() => cssText({ "--v": this.plannedEnd() }));
  protected readonly etaFinishStyle = computed(() =>
    cssText({ "--v": this.glide().eta ?? this.expectedEnd() }),
  );
  protected readonly nowStyle = computed(() => cssText({ "--v": this.liveNow() }));

  protected focusOn(id: string): void {
    this.focusId.set(id);
  }

  protected blurFrom(id: string): void {
    this.focusId.update((current) => (current === id ? null : current));
  }
}
