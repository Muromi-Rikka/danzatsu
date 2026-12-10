import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  afterRenderEffect,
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
import "@danzatsu/agent-ui-core/css/fan-out-grid/fan-out-grid.css";

export type FanoutStatus = "queued" | "running" | "retrying" | "done" | "failed";

export interface FanoutTask {
  id: string;
  label: string;
  status: FanoutStatus;
  worker?: string;
  start?: number;
  end?: number;
  cost?: number;
  attempts?: number;
  result?: string;
  error?: string;
}

export interface FanoutGridProps {
  tasks: FanoutTask[];
  job?: string;
  workers?: number;
  now?: number;
  onRetry?: (ids: string[]) => void;
  onSelect?: (task: FanoutTask | null) => void;
  renderCost?: (amount: number) => string;
  title?: string;
  icon?: TemplateRef<unknown>;
  className?: string;
}

const STATUS_WORD: Record<FanoutStatus, string> = {
  queued: "Queued",
  running: "Running",
  retrying: "Retrying",
  done: "Done",
  failed: "Failed",
};

const LEGEND: FanoutStatus[] = ["done", "running", "retrying", "failed"];

const CELL_CAP = 240;

/** A finite number, or undefined for anything else (bad data stays out of the sums). */
function finite(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

/** Dollars, with the small-change steps the grid uses. */
function dollars(amount: number): string {
  if (!Number.isFinite(amount)) return "$0";
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 100) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

/** A task's span: milliseconds under a second, tenths under ten, then minutes. */
function span(ms: number): string {
  const value = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (value < 1000) return `${Math.round(value)}ms`;
  const seconds = value / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(Math.round(seconds) / 60);
  const rest = Math.round(seconds) % 60;
  if (minutes < 60) return `${minutes}m ${String(rest).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

const count = (value: number): string => value.toLocaleString("en-US");

let nextId = 0;

@Component({
  selector: "dz-fan-out-grid",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()">
      <header class="ui-fogc__bar">
        <span class="ui-fogc__mark">
          @if (icon()) {
            <ng-container *ngTemplateOutlet="icon()" />
          } @else {
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="3" cy="8" r="1.9" fill="currentColor" />
              <rect
                x="10.2"
                y="1.6"
                width="3.6"
                height="3.6"
                rx="1"
                fill="currentColor"
                opacity="0.9"
              />
              <rect
                x="10.2"
                y="6.2"
                width="3.6"
                height="3.6"
                rx="1"
                fill="currentColor"
                opacity="0.6"
              />
              <rect
                x="10.2"
                y="10.8"
                width="3.6"
                height="3.6"
                rx="1"
                fill="currentColor"
                opacity="0.3"
              />
              <path
                d="M4.9 8H7c.6 0 .9-.3 1-.9l.4-2.4c.1-.6.4-.9 1-.9h.6M4.9 8h5.1M4.9 8H7c.6 0 .9.3 1 .9l.4 2.4c.1.6.4.9 1 .9h.6"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
            </svg>
          }
        </span>
        <span class="ui-fogc__title" [attr.title]="title()">{{ title() }}</span>
        @if (job()) {
          <span class="ui-fogc__job" dir="auto" [attr.title]="job()">{{ job() }}</span>
        }
        <span class="ui-fogc__sum">
          <span
            ><b>{{ count(counts().done) }}</b> / {{ count(total()) }}</span
          >
          <span
            ><b>{{ renderCost()(cost()) }}</b></span
          >
          <span class="ui-fogc__time" [attr.data-done]="finished() ? '' : null">{{
            timeText()
          }}</span>
        </span>
      </header>
      <div class="ui-fogc__panel" #panel>
        <div
          class="ui-fogc__grid"
          role="group"
          [attr.aria-label]="count(total()) + ' tasks – arrow keys move, Enter keeps the details'"
          [attr.aria-describedby]="activeTask() ? tipId : null"
          [attr.tabindex]="0"
          (keydown)="onGridKeyDown($event)"
          (mouseleave)="hovered.set(null)"
          (blur)="focused.set(null)"
        >
          @for (task of tasks(); track task.id; let index = $index) {
            <span
              #cell
              class="ui-fogc__cell"
              [attr.data-status]="task.status"
              [attr.data-dim]="filter() !== null && filter() !== task.status ? '' : null"
              [attr.data-on]="active() === index ? '' : null"
              [attr.data-pinned]="pinned() === task.id ? '' : null"
              [attr.style]="cellStyle(index)"
              (mouseenter)="hovered.set(index)"
              (click)="pick(index)"
              (keydown)="onCellKeyDown($event, index)"
            ></span>
          }
        </div>
        <div class="ui-fogc__foot">
          <div class="ui-fogc__legend" role="group" aria-label="Show only">
            @for (status of legend; track status) {
              <button
                type="button"
                class="ui-fogc__key"
                [attr.data-status]="status"
                [attr.aria-pressed]="filter() === status"
                [attr.data-off]="filter() !== null && filter() !== status ? '' : null"
                [attr.data-zero]="counts()[status] === 0 && status !== 'done' ? '' : null"
                (click)="toggleFilter(status)"
              >
                <span class="ui-fogc__swatch" aria-hidden="true"></span>
                <span class="ui-fogc__n">{{ count(counts()[status]) }}</span>
                {{ " " + STATUS_WORD[status].toLowerCase() }}
              </button>
            }
          </div>
          @if (retryable() && counts().failed > 0) {
            <button type="button" class="ui-fogc__retry" (click)="retryFailed()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                />
              </svg>
              Retry failed
            </button>
          }
        </div>
        @if (activeTask(); as task) {
          <div
            #tip
            [attr.id]="tipId"
            role="tooltip"
            class="ui-fogc__tip"
            [attr.data-status]="task.status"
          >
            <span class="ui-fogc__tip-head">
              <span class="ui-fogc__tip-label" dir="auto">{{ task.label }}</span>
              <span class="ui-fogc__pill" [attr.data-status]="task.status">
                {{ STATUS_WORD[task.status] }}
              </span>
            </span>
            <span class="ui-fogc__tip-meta">{{ tipMeta(task) }}</span>
            @if (task.error && (task.status === "failed" || task.status === "retrying")) {
              <span class="ui-fogc__tip-error" dir="auto">{{ task.error }}</span>
            }
            @if (task.result && task.status === "done") {
              <span class="ui-fogc__tip-result" dir="auto">{{ task.result }}</span>
            }
          </div>
        }
      </div>
      <div class="ui-fogc__sr" aria-live="polite" aria-atomic="true" [attr.data-step]="step()">
        {{ live() }}
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FanoutGrid {
  readonly tasks = input<FanoutTask[]>([]);
  readonly job = input<string>();
  readonly workers = input<number>();
  readonly now = input<number | undefined>(0);
  readonly renderCost = input<(amount: number) => string>(dollars);
  readonly title = input("Fan-out");
  readonly icon = input<TemplateRef<unknown> | null>(null);
  readonly className = input("");
  /** Outputs cannot report whether a consumer is bound, so the retry control asks explicitly. */
  readonly retryable = input(false);
  readonly onRetry = output<string[]>();
  readonly onSelect = output<FanoutTask | null>();

  protected readonly legend = LEGEND;
  protected readonly STATUS_WORD = STATUS_WORD;
  protected readonly count = count;
  protected readonly tipId = `dz-fogc-${nextId++}-tip`;
  protected readonly Math = Math;
  protected readonly hovered = signal<number | null>(null);
  protected readonly focused = signal<number | null>(null);
  protected readonly pinned = signal<string | null>(null);
  protected readonly filter = signal<FanoutStatus | null>(null);

  private readonly panelRef = viewChild<ElementRef<HTMLElement>>("panel");
  private readonly tipRef = viewChild<ElementRef<HTMLElement>>("tip");
  private readonly cellRefs = viewChildren<ElementRef<HTMLElement>>("cell");

  protected readonly rootClass = computed(() => cn("ui-fogc", this.className()));

  protected readonly counts = computed<Record<FanoutStatus, number>>(() => {
    const tally: Record<FanoutStatus, number> = {
      queued: 0,
      running: 0,
      retrying: 0,
      done: 0,
      failed: 0,
    };
    for (const task of this.tasks()) tally[task.status] += 1;
    return tally;
  });
  protected readonly total = computed(() => this.tasks().length);
  protected readonly settled = computed(() => this.counts().done + this.counts().failed);
  protected readonly finished = computed(() => this.total() > 0 && this.settled() === this.total());
  protected readonly cost = computed(() =>
    this.tasks().reduce((sum, task) => sum + (finite(task.cost) ?? 0), 0),
  );
  private readonly average = computed(() => {
    const durations: number[] = [];
    for (const task of this.tasks()) {
      if (task.status !== "done") continue;
      const start = finite(task.start);
      const end = finite(task.end);
      if (start === undefined || end === undefined) continue;
      durations.push(end - start);
    }
    return durations.length
      ? durations.reduce((sum, value) => sum + value, 0) / durations.length
      : 0;
  });
  private readonly left = computed(() => {
    const remaining = this.total() - this.settled();
    return this.remainingDurations() >= 3 && remaining > 0
      ? (this.average() * remaining) / this.lanes()
      : null;
  });
  private readonly remainingDurations = computed(() => {
    let n = 0;
    for (const task of this.tasks()) {
      if (task.status !== "done") continue;
      if (finite(task.start) === undefined || finite(task.end) === undefined) continue;
      n += 1;
    }
    return n;
  });
  private readonly lanes = computed(() =>
    Math.max(1, finite(this.workers()) ?? this.counts().running + this.counts().retrying),
  );
  protected readonly clock = computed(() =>
    this.finished()
      ? this.tasks().reduce((latest, task) => Math.max(latest, finite(task.end) ?? 0), 0)
      : (finite(this.now()) ?? 0),
  );
  private readonly pinnedIndex = computed(() =>
    this.pinned() === null ? -1 : this.tasks().findIndex((task) => task.id === this.pinned()),
  );
  protected readonly active = computed(() =>
    this.pinnedIndex() >= 0 ? this.pinnedIndex() : (this.hovered() ?? this.focused()),
  );
  protected readonly activeTask = computed<FanoutTask | null>(() => {
    const at = this.active();
    return at === null || at < 0 ? null : (this.tasks()[at] ?? null);
  });

  protected readonly step = computed(() =>
    this.total() ? Math.floor((this.settled() / this.total()) * 10) : 0,
  );
  protected readonly live = computed(() => {
    const done = count(this.counts().done);
    const all = count(this.total());
    if (this.finished()) {
      return `Finished: ${done} done, ${count(this.counts().failed)} failed, ${this.renderCost()(this.cost())}.`;
    }
    const failed = this.counts().failed;
    return `${done} of ${all} done${failed ? `, ${count(failed)} failed` : ""}.`;
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.activeTask() !== null) this.placeTip();
    });
    effect((onCleanup) => {
      const panel = this.panelRef()?.nativeElement;
      if (!panel || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.placeTip());
      observer.observe(panel);
      onCleanup(() => observer.disconnect());
    });
  }

  protected timeText(): string {
    if (this.finished()) return `Finished in ${span(this.clock())}`;
    const left = this.left();
    return left === null ? `${span(this.clock())} so far` : `~${span(left)} left`;
  }

  protected cellStyle(index: number): string {
    return cssText({ "--i": index, "--d": Math.min(index, CELL_CAP) });
  }

  private placeTip(): void {
    const tip = this.tipRef()?.nativeElement;
    const panel = this.panelRef()?.nativeElement;
    const at = this.active();
    if (at === null || at < 0 || !tip || !panel) return;
    const cell = this.cellRefs()[at]?.nativeElement;
    if (!cell) return;
    const panelRect = panel.getBoundingClientRect();
    const scale = panel.offsetWidth ? panelRect.width / panel.offsetWidth : 1;
    const cellRect = cell.getBoundingClientRect();
    const center = (cellRect.left + cellRect.width / 2 - panelRect.left) / scale;
    const top = (cellRect.top - panelRect.top) / scale;
    const bottom = (cellRect.bottom - panelRect.top) / scale;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const below = top - height - 10 < 4;
    const x = Math.max(8, Math.min(center - width / 2, panel.offsetWidth - width - 8));
    tip.style.left = `${x}px`;
    tip.style.top = `${below ? bottom + 10 : top - height - 10}px`;
    tip.style.setProperty("--x", `${center - x}px`);
    tip.dataset["side"] = below ? "below" : "above";
  }

  protected toggleFilter(status: FanoutStatus): void {
    this.filter.set(this.filter() === status ? null : status);
  }

  protected retryFailed(): void {
    this.onRetry.emit(
      this.tasks()
        .filter((task) => task.status === "failed")
        .map((task) => task.id),
    );
  }

  protected pick(index: number | null): void {
    const task = index === null ? undefined : this.tasks()[index];
    const next = task && task.id !== this.pinned() ? task.id : null;
    this.pinned.set(next);
    this.onSelect.emit(next !== null && task ? task : null);
  }

  protected onCellKeyDown(event: KeyboardEvent, index: number): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.pick(index);
  }

  private columns(): number {
    const first = this.cellRefs()[0]?.nativeElement;
    if (!first) return 1;
    const top = first.offsetTop;
    let run = 0;
    for (const cell of this.cellRefs()) {
      if (cell.nativeElement.offsetTop !== top) break;
      run += 1;
    }
    return Math.max(1, run);
  }

  protected onGridKeyDown(event: KeyboardEvent): void {
    const total = this.total();
    if (total === 0) return;
    const current = this.focused() ?? 0;
    const byColumn = this.columns();
    const step: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: byColumn,
      ArrowUp: -byColumn,
      Home: -current,
      End: total - 1 - current,
    };
    if (event.key in step) {
      event.preventDefault();
      this.pinned.set(null);
      this.focused.set(Math.max(0, Math.min(total - 1, current + (step[event.key] ?? 0))));
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.pick(current);
      return;
    }
    if (event.key === "Escape") {
      this.pinned.set(null);
      this.focused.set(null);
      this.onSelect.emit(null);
    }
  }

  protected tipMeta(task: FanoutTask): string {
    const start = finite(task.start);
    const took =
      start === undefined
        ? undefined
        : span((finite(task.end) ?? Math.max(finite(this.now()) ?? 0, start)) - start);
    const tipCost =
      finite(task.cost) === undefined ? undefined : this.renderCost()(finite(task.cost) ?? 0);
    const attempts =
      (finite(task.attempts) ?? 1) > 1
        ? `${count(finite(task.attempts) ?? 0)} attempts`
        : undefined;
    return (
      [task.worker, took, tipCost, attempts].filter(Boolean).join(" · ") || "Waiting for a worker"
    );
  }
}
