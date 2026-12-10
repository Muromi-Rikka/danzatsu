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
  output,
  signal,
  TemplateRef,
  viewChild,
  DestroyRef,
} from "@angular/core";
import type { OnDestroy } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Popover as UiPopover, PopoverContent as UiPopoverContent } from "@ui-sdk/angular/popover";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-queue/agent-queue.css";

export type QueueKind = "llm" | "tool" | "agent" | "human";
export type QueueStatus = "queued" | "running" | "done" | "failed";
export type QueuePriority = "high" | "normal" | "low";

export interface QueueJob {
  id: string;
  name: string;
  kind: QueueKind;
  status: QueueStatus;
  enqueuedAt: number;
  priority?: QueuePriority;
  startedAt?: number;
  endedAt?: number;
  worker?: string;
  progress?: number;
  estimate?: number;
  attempt?: number;
  maxAttempts?: number;
  detail?: string;
  icon?: TemplateRef<unknown>;
  error?: string;
}

export interface QueueWorker {
  id: string;
  name: string;
  detail?: string;
  icon?: TemplateRef<unknown>;
}

export interface QueueRateLimit {
  from: number;
  until: number;
  label?: string;
}

export interface QueueTotals {
  done?: number;
  failed?: number;
}

export interface AgentQueueProps {
  jobs: QueueJob[];
  workers: QueueWorker[];
  now?: number;
  rateLimits?: QueueRateLimit[];
  paused?: boolean;
  onPausedChange?: (paused: boolean) => void;
  onConcurrencyChange?: (workers: number) => void;
  minConcurrency?: number;
  maxConcurrency?: number;
  backpressure?: number;
  window?: number;
  totals?: QueueTotals;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, job?: QueueJob) => void;
  onPromote?: (job: QueueJob) => void;
  onCancel?: (job: QueueJob) => void;
  title?: string;
  name?: string;
  className?: string;
}

const KIND_WORD: Record<QueueKind, string> = {
  llm: "LLM call",
  tool: "Tool call",
  agent: "Agent",
  human: "Person",
};
const PRIORITY_WORD: Record<QueuePriority, string> = { high: "High", normal: "Normal", low: "Low" };
const PRIORITY_WEIGHT: Record<QueuePriority, number> = { high: 0, normal: 1, low: 2 };
const NO_LIMITS: QueueRateLimit[] = [];

const PAD = 16;
const GAP = 24;
const BIN_W = 92;
const BIN_H = 85;
const BIN_GAP = 8;
const HEAD_Y = 14;
const HEAD_H = 16;
const BODY_TOP = 40;
const BOTTOM = 18;
const SLOT_H = 40;
const SLOT_GAP = 6;
const CHIP_H = 28;
const CHIP_GAP = 4;
const WELL_MIN = 80;
const WELL_GAP = 6;
const CHART_H = 112;
const CHART_GUTTER = 26;
const NARROW_AT = 600;
const MAX_CHIPS = 6;
const LANDING_MS = 800;
const SAMPLE_COUNT = 48;
const SQUARE_SIZE = 10;
const NICE_SCALE_STEPS = [
  4, 6, 8, 10, 12, 16, 20, 24, 30, 40, 50, 60, 80, 100, 120, 160, 200, 300, 400, 500, 600, 800,
  1_000, 1_500, 2_000,
];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  narrow: boolean;
  width: number;
  height: number;
  queueHead: Box;
  workersHead: Box;
  well: Box;
  chips: Box[];
  more: Box | null;
  moreCount: number;
  slots: Box[];
  rails: Box[];
  whoW: number;
  bins: { done: Box; failed: Box };
  boxes: Map<string, Box>;
}

interface JobView {
  job: QueueJob;
  box: Box;
  shape: "chip" | "bar" | "square" | "gone";
  label: string;
  meta: string;
  flash: boolean;
  style: string;
  attempt: number;
  high: boolean;
}

function waitLabel(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  return ms < 10_000 ? `${(ms / 1000).toFixed(1)}s` : formatDuration(ms);
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[index]!;
}

function sampleDepths(jobs: QueueJob[], from: number, to: number, steps: number): number[] {
  const span = Math.max(1, to - from);
  const values: number[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const at = from + (span * step) / steps;
    let depth = 0;
    for (const job of jobs) {
      const left = job.startedAt ?? job.endedAt ?? Number.POSITIVE_INFINITY;
      if (job.enqueuedAt <= at && left > at) depth += 1;
    }
    values.push(depth);
  }
  return values;
}

function smoothPath(values: number[], width: number): string {
  const count = values.length;
  if (count === 0) return "";
  const dx = count > 1 ? width / (count - 1) : 0;
  const points = values.map((value, index) => [index * dx, value] as [number, number]);
  const first = points[0]!;
  let d = `M ${round(first[0])} ${round(first[1])}`;
  for (let index = 0; index < count - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index]!;
    const p1 = points[index]!;
    const p2 = points[index + 1]!;
    const p3 = points[index + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(p2[0])} ${round(p2[1])}`;
  }
  return d;
}

let nextId = 0;

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = (output as { listeners: unknown }).listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-agqc-icon",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @switch (kind()) {
      @case ("llm") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="2"
          ></path>
          <path
            d="M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="2"
          ></path>
        </svg>
      }
      @case ("tool") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M14.5 4.5C15.6 3.4 17.4 3.4 18.5 4.5C19.6 5.6 19.6 7.4 18.5 8.5L8.5 18.5C7.4 19.6 5.6 19.6 4.5 18.5C3.4 17.4 3.4 15.6 4.5 14.5L14.5 4.5Z"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="1.6"
          ></path>
          <path d="M6 6L9 9" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6"></path>
        </svg>
      }
      @case ("agent") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="4"
            y="7"
            width="16"
            height="12"
            rx="3"
            stroke="currentColor"
            strokeWidth="1.6"
          ></rect>
          <path d="M12 3V7" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6"></path>
          <path
            d="M9 12.5V13.5M15 12.5V13.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2"
          ></path>
        </svg>
      }
      @default {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.6"></circle>
          <path
            d="M5 20C5 16.1 8.1 13.5 12 13.5C15.9 13.5 19 16.1 19 20"
            stroke="currentColor"
            strokeWidth="1.6"
          ></path>
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentQueueIcon {
  readonly kind = input.required<QueueKind>();
}

interface Tween {
  el: HTMLElement | null;
  shown: number;
  target: number;
  format: (value: number) => string;
}

const reduceMotion = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One eased readout whose text the parent's frame loop owns. */
@Component({
  selector: "dz-agqc-tween",
  template: `<span class="ui-agqc__num" #node></span>`,
  styles: [":where(:host) { display: contents; }"],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AgqcTween {
  readonly readout = input.required<string>();
  readonly value = input.required<number>();
  readonly format = input.required<(value: number) => string>();
  readonly registry = input.required<Map<string, Tween>>();

  private readonly node = viewChild<ElementRef<HTMLSpanElement>>("node");
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect(() => {
      const element = this.node()?.nativeElement;
      const registry = this.registry();
      const readout = this.readout();
      let entry = registry.get(readout);
      if (!entry) {
        entry = {
          el: element ?? null,
          shown: this.value(),
          target: this.value(),
          format: this.format(),
        };
        registry.set(readout, entry);
      }
      if (element) entry.el = element;
      entry.target = this.value();
      entry.format = this.format();
      if (element && !element.textContent) element.textContent = entry.format(entry.shown);
    });

    this.destroyRef.onDestroy(() => {
      const entry = this.registry().get(this.readout());
      if (entry) entry.el = null;
    });
  }
}

@Component({
  selector: "dz-agent-queue",
  imports: [NgTemplateOutlet, UiPopover, UiPopoverContent, AgentQueueIcon, AgqcTween],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiPopover
      style="display: contents"
      [open]="openJob() !== null"
      (openChange)="onPopoverChange($event)"
    >
      <div #root [attr.class]="rootClass()" [attr.data-state]="state()">
        <header class="ui-agqc__head">
          <span class="ui-agqc__mark">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M18 18H6C5.05719 18 4.58579 18 4.29289 17.7071C4 17.4142 4 16.9428 4 16C4 15.0572 4 14.5858 4.29289 14.2929C4.58579 14 5.05719 14 6 14H18C18.9428 14 19.4142 14 19.7071 14.2929C20 14.5858 20 15.0572 20 16C20 16.9428 20 17.4142 19.7071 17.7071C19.4142 18 18.9428 18 18 18Z"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
              ></path>
              <path
                d="M4 10H20"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
              ></path>
              <path
                d="M4 6H20"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
              ></path>
            </svg>
          </span>
          <span class="ui-agqc__title" [attr.title]="title()">{{ title() }}</span>
          @if (name()) {
            <span class="ui-agqc__name">{{ name() }}</span>
          }
          <span
            class="ui-agqc__pill"
            [attr.data-status]="state()"
            [attr.role]="limited() ? 'status' : null"
            [attr.title]="limited() ? limit()?.label : null"
          >
            @if (state() === "live" || state() === "limited") {
              <span class="ui-agqc__pulse" aria-hidden="true"></span>
            }
            @if (limited()) {
              Rate limited ·
              <span class="ui-agqc__num">{{
                limitSeconds() < 100 ? limitSeconds() + "s" : waitLabel(limitSeconds() * 1000)
              }}</span>
            } @else if (state() === "live") {
              Live
            } @else if (state() === "paused") {
              Paused
            } @else {
              Idle
            }
          </span>
          <span class="ui-agqc__tools">
            @if (pausable()) {
              <button
                type="button"
                class="ui-agqc__btn"
                [attr.aria-pressed]="paused()"
                [attr.aria-label]="paused() ? 'Resume the queue' : 'Pause the queue'"
                (click)="onPausedChange.emit(!paused())"
              >
                @if (paused()) {
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M6 4.5L18.5 11.4C19.2 11.8 19.2 12.2 18.5 12.6L6 19.5V4.5Z"
                      stroke="currentColor"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    ></path>
                  </svg>
                } @else {
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    ></path>
                    <path
                      d="M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    ></path>
                  </svg>
                }
                <span class="ui-agqc__btn-text">{{ paused() ? "Resume" : "Pause" }}</span>
              </button>
            }
            @if (steppable()) {
              <span class="ui-agqc__stepper" role="group" aria-label="Workers">
                <button
                  type="button"
                  aria-label="One worker less"
                  [disabled]="workers().length <= minConcurrency()"
                  (click)="
                    onConcurrencyChange.emit(Math.max(minConcurrency(), workers().length - 1))
                  "
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M20 12L4 12"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    ></path>
                  </svg>
                </button>
                <output
                  class="ui-agqc__stepper-value"
                  aria-live="polite"
                  [attr.aria-label]="workers().length + ' workers'"
                  >{{ workers().length }}</output
                >
                <button
                  type="button"
                  aria-label="One worker more"
                  [disabled]="workers().length >= maxConcurrency()"
                  (click)="
                    onConcurrencyChange.emit(Math.min(maxConcurrency(), workers().length + 1))
                  "
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 4V20M20 12H4"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    ></path>
                  </svg>
                </button>
              </span>
            }
          </span>
        </header>

        <div class="ui-agqc__card">
          <dl class="ui-agqc__stats">
            @for (stat of stats(); track stat.label) {
              <div class="ui-agqc__stat" [attr.data-kind]="stat.kind">
                <dt>{{ stat.label }}</dt>
                <dd>
                  <dz-agqc-tween
                    [registry]="tweens"
                    [readout]="stat.readout"
                    [value]="stat.value"
                    [format]="stat.format"
                  />
                  @if (stat.of) {
                    <span class="ui-agqc__of">{{ stat.of }}</span>
                  }
                </dd>
              </div>
            }
          </dl>

          <div
            class="ui-agqc__flow"
            [attr.data-narrow]="layout().narrow ? '' : null"
            [attr.style]="cssText({ height: layout().height })"
          >
            <span
              class="ui-agqc__col-head"
              [attr.style]="
                cssText({
                  translate: layout().queueHead.x + 'px ' + layout().queueHead.y + 'px',
                  width: layout().queueHead.w,
                  height: layout().queueHead.h,
                })
              "
            >
              <span>Queue</span>
              <b
                ><dz-agqc-tween
                  [registry]="tweens"
                  readout="depth"
                  [value]="queued().length"
                  [format]="formatCount"
              /></b>
              @if (layout().moreCount > 0) {
                <span class="ui-agqc__col-more">+{{ layout().moreCount }}</span>
              }
            </span>
            <span
              class="ui-agqc__col-head"
              [attr.style]="
                cssText({
                  translate: layout().workersHead.x + 'px ' + layout().workersHead.y + 'px',
                  width: layout().workersHead.w,
                  height: layout().workersHead.h,
                })
              "
            >
              <span>Workers</span>
              <b>{{ runningCount() }}/{{ workers().length }}</b>
            </span>

            <span
              class="ui-agqc__well"
              aria-hidden="true"
              [attr.data-empty]="queued().length <= chipCapacity() ? '' : null"
              [attr.style]="boxStyle(layout().well)"
            ></span>
            @if (queued().length === 0) {
              <span class="ui-agqc__empty" [attr.style]="boxStyle(layout().well)"
                >Nothing waiting</span
              >
            }

            @for (slot of slots(); track slot.key) {
              <div
                class="ui-agqc__slot"
                [attr.data-busy]="slot.busy ? '' : null"
                [attr.style]="
                  cssText({
                    translate: slot.box.x + 'px ' + slot.box.y + 'px',
                    width: slot.box.w,
                    height: slot.box.h,
                  })
                "
              >
                <span class="ui-agqc__who" [attr.style]="'width: ' + layout().whoW + 'px'">
                  <span class="ui-agqc__logo" [attr.data-logo]="slot.worker?.icon ? '' : null">
                    @if (slot.worker?.icon; as icon) {
                      <ng-container *ngTemplateOutlet="icon" />
                    } @else {
                      {{ (slot.worker?.name ?? "?").slice(0, 2).toUpperCase() }}
                    }
                  </span>
                  <span class="ui-agqc__who-text">
                    <span class="ui-agqc__who-name">{{ slot.worker?.name ?? "Spare worker" }}</span>
                  </span>
                </span>
                <span
                  class="ui-agqc__rail"
                  [attr.style]="
                    cssText({
                      left: slot.rail.x - slot.box.x,
                      top: slot.rail.y - slot.box.y,
                      width: slot.rail.w,
                      height: slot.rail.h,
                    })
                  "
                >
                  @if (!slot.busy) {
                    Idle
                  }
                </span>
              </div>
            }

            <div class="ui-agqc__bin" data-kind="done" [attr.style]="binStyle('done')">
              <span class="ui-agqc__bin-icon">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M5 14L8.5 17.5L19 6.5"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.4"
                  ></path>
                </svg>
              </span>
              <span class="ui-agqc__bin-label">Done</span>
              <span class="ui-agqc__bin-count" [attr.title]="formatCount(doneCount())"
                ><dz-agqc-tween
                  [registry]="tweens"
                  readout="bin-done"
                  [value]="doneCount()"
                  [format]="formatCount"
              /></span>
              <span class="ui-agqc__bin-hit" aria-hidden="true"></span>
            </div>
            <div class="ui-agqc__bin" data-kind="failed" [attr.style]="binStyle('failed')">
              <span class="ui-agqc__bin-icon">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.4"
                  ></path>
                </svg>
              </span>
              <span class="ui-agqc__bin-label">Failed</span>
              <span class="ui-agqc__bin-count" [attr.title]="formatCount(failedCount())"
                ><dz-agqc-tween
                  [registry]="tweens"
                  readout="bin-failed"
                  [value]="failedCount()"
                  [format]="formatCount"
              /></span>
              <span class="ui-agqc__bin-hit" aria-hidden="true"></span>
            </div>

            @if (layout().more; as more) {
              <span class="ui-agqc__more" [attr.style]="boxStyle(more)">
                +{{ layout().moreCount }} more
              </span>
            }

            <div
              class="ui-agqc__jobs"
              role="group"
              [attr.aria-label]="
                'Jobs: ' + running().length + ' running, ' + queued().length + ' waiting'
              "
            >
              @for (view of jobViews(); track view.job.id) {
                <button
                  type="button"
                  class="ui-agqc__job"
                  [attr.data-job-id]="view.job.id"
                  [attr.data-shape]="view.shape"
                  [attr.data-kind]="view.job.kind"
                  [attr.data-status]="view.job.status"
                  [attr.data-priority]="view.job.priority"
                  [attr.data-halted]="view.job.status === 'running' && halted() ? '' : null"
                  [attr.data-open]="open() === view.job.id ? '' : null"
                  [attr.data-flash]="view.flash ? '' : null"
                  [attr.tabindex]="view.shape === 'gone' ? -1 : atId() === view.job.id ? 0 : -1"
                  [attr.aria-hidden]="view.shape === 'gone' ? 'true' : null"
                  aria-haspopup="dialog"
                  [attr.aria-expanded]="open() === view.job.id"
                  [attr.aria-label]="view.label"
                  [attr.style]="view.style"
                  (click)="pick(view.job)"
                  (keydown)="onJobKeyDown($event, view.job)"
                >
                  <span class="ui-agqc__fill" aria-hidden="true"></span>
                  <span class="ui-agqc__job-in" aria-hidden="true">
                    <span class="ui-agqc__job-icon" [attr.data-logo]="view.job.icon ? '' : null">
                      @if (view.job.icon; as icon) {
                        <ng-container *ngTemplateOutlet="icon" />
                      } @else {
                        <dz-agqc-icon [kind]="view.job.kind" />
                      }
                    </span>
                    <span class="ui-agqc__job-name" dir="auto">{{ view.job.name }}</span>
                    @if (view.high) {
                      <span class="ui-agqc__badge" data-kind="high" title="High priority">
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M12 5.5V19"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2.8"
                          ></path>
                          <path
                            d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2.8"
                          ></path>
                        </svg>
                      </span>
                    }
                    @if (view.attempt > 1) {
                      <span
                        class="ui-agqc__badge"
                        data-kind="retry"
                        [attr.title]="'Attempt ' + view.job.attempt"
                      >
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M20 12C20 16.4 16.4 20 12 20C7.6 20 4 16.4 4 12C4 7.6 7.6 4 12 4"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeWidth="2.2"
                          ></path>
                          <path
                            d="M12 0.5V7.5M12 0.5H5.5M12 0.5H18.5"
                            stroke="currentColor"
                            strokeLinecap="round"
                            strokeWidth="2.2"
                          ></path></svg
                        >×{{ view.job.attempt }}
                      </span>
                    }
                    <span class="ui-agqc__job-meta">{{ view.meta }}</span>
                  </span>
                </button>
              }
            </div>

            @if (openJob(); as job) {
              <div
                *uiPopoverContent="{ inline: true, initialFocus: '.ui-agqc__close' }"
                class="ui-agqc__pop"
                data-pinned=""
                role="dialog"
                [attr.aria-label]="job.name"
                [attr.style]="drawerStyle(job)"
              >
                <div class="ui-agqc__pop-head">
                  <span class="ui-agqc__pop-icon" [attr.data-logo]="job.icon ? '' : null">
                    @if (job.icon; as icon) {
                      <ng-container *ngTemplateOutlet="icon" />
                    } @else {
                      <dz-agqc-icon [kind]="job.kind" />
                    }
                  </span>
                  <span class="ui-agqc__pop-who">
                    <span class="ui-agqc__pop-name">{{ job.name }}</span>
                    <span class="ui-agqc__pop-kind">
                      {{ KIND_WORD[job.kind] }}{{ job.detail ? " · " + job.detail : "" }}
                    </span>
                  </span>
                  <span class="ui-agqc__pill" [attr.data-status]="jobStatus(job)">
                    {{
                      job.status === "queued"
                        ? "Queued"
                        : job.status === "running"
                          ? "Running"
                          : job.status === "done"
                            ? "Done"
                            : "Failed"
                    }}
                  </span>
                  <button
                    type="button"
                    class="ui-agqc__close"
                    aria-label="Close the job card"
                    (click)="closeDrawer()"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M17.999 6.001L6.001 17.999M6.001 6.001L17.999 17.999"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="1.8"
                      ></path>
                    </svg>
                  </button>
                </div>
                <dl class="ui-agqc__pop-stats">
                  <div>
                    <dt>Waited</dt>
                    <dd>{{ waitLabel((job.startedAt ?? clock()) - job.enqueuedAt) }}</dd>
                  </div>
                  <div>
                    <dt>
                      {{ job.status === "running" || job.status === "done" ? "Worker" : "Next" }}
                    </dt>
                    <dd>
                      {{ workerOf(job)?.name ?? (job.status === "queued" ? "Free slot" : "—") }}
                    </dd>
                  </div>
                  <div>
                    <dt>Attempt</dt>
                    <dd>
                      {{ job.attempt ?? 1 }}{{ job.maxAttempts ? " / " + job.maxAttempts : "" }}
                    </dd>
                  </div>
                  <div>
                    <dt>Priority</dt>
                    <dd>{{ PRIORITY_WORD[job.priority ?? "normal"] }}</dd>
                  </div>
                </dl>
                @if (job.error) {
                  <p class="ui-agqc__pop-error">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M12 8V13"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                      ></path>
                      <path
                        d="M12 16.5V17"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="2"
                      ></path>
                      <circle
                        cx="12"
                        cy="12"
                        r="9"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      ></circle>
                    </svg>
                    {{ job.error }}
                  </p>
                }
                @if (promotable() || cancellable()) {
                  <div class="ui-agqc__pop-actions">
                    @if (promotable() && job.status === "queued") {
                      <button type="button" class="ui-agqc__btn" (click)="promote(job)">
                        <span class="ui-agqc__btn-text">Move to front</span>
                      </button>
                    }
                    @if (cancellable() && (job.status === "queued" || job.status === "running")) {
                      <button
                        type="button"
                        class="ui-agqc__btn"
                        data-kind="danger"
                        (click)="cancel(job)"
                      >
                        <span class="ui-agqc__btn-text">Cancel</span>
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </div>

          <div class="ui-agqc__chart" [attr.style]="'--ui-agqc-gutter: ' + CHART_GUTTER + 'px'">
            <div class="ui-agqc__chart-head">
              <span class="ui-agqc__chart-title">Queue depth</span>
            </div>
            <div
              class="ui-agqc__plot"
              role="img"
              [attr.aria-label]="summary()"
              [attr.style]="'height: ' + CHART_H + 'px'"
            >
              <span class="ui-agqc__grid" data-zero="" aria-hidden="true" style="--v: 0">
                <span>0</span>
              </span>
              <span class="ui-agqc__grid" aria-hidden="true" [attr.style]="'--v: ' + ymax()">
                <span>{{ ymax() }}</span>
              </span>
              <svg
                class="ui-agqc__svg"
                [attr.width]="chartW()"
                height="112"
                [attr.viewBox]="'0 0 ' + chartW() + ' ' + CHART_H"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient [attr.id]="gradientId" x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0" class="ui-agqc__stop" data-at="top"></stop>
                    <stop offset="1" class="ui-agqc__stop" data-at="bottom"></stop>
                  </linearGradient>
                </defs>
                @for (band of bands(); track band.x + "-" + band.w) {
                  <g class="ui-agqc__band">
                    <rect
                      [attr.x]="round(band.x)"
                      y="0"
                      [attr.width]="round(band.w)"
                      [attr.height]="CHART_H"
                    ></rect>
                  </g>
                }
                <g class="ui-agqc__scaled" [attr.style]="'--h: ' + CHART_H">
                  <path class="ui-agqc__area" [attr.d]="area()" [attr.fill]="areaFill()"></path>
                  <path class="ui-agqc__line" [attr.d]="line()"></path>
                  @if (bpValue() > 0) {
                    <line
                      class="ui-agqc__bp"
                      x1="0"
                      [attr.y1]="bpValue()"
                      [attr.x2]="chartW()"
                      [attr.y2]="bpValue()"
                    ></line>
                  }
                </g>
              </svg>
              @if (bpValue() > 0) {
                <span
                  class="ui-agqc__bp-label"
                  aria-hidden="true"
                  [attr.style]="'--v: ' + bpValue()"
                >
                  {{ bpValue() }}
                </span>
              }
              <span
                class="ui-agqc__dot"
                aria-hidden="true"
                [attr.style]="'--v: ' + queued().length"
              ></span>
            </div>
            <div class="ui-agqc__axis" aria-hidden="true">
              <span>{{ Math.round(horizon() / 1000) }}s ago</span>
              <span>now</span>
            </div>
          </div>
        </div>

        <div class="ui-agqc__sr" aria-live="polite">{{ announcement() }}</div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentQueue implements OnDestroy {
  readonly jobs = input<QueueJob[]>([]);
  readonly workers = input<QueueWorker[]>([]);
  readonly now = input<number>();
  readonly rateLimits = input<QueueRateLimit[]>(NO_LIMITS);
  readonly paused = input(false);
  readonly onPausedChange = output<boolean>();
  readonly onConcurrencyChange = output<number>();
  readonly minConcurrency = input(1);
  readonly maxConcurrency = input(8);
  readonly backpressure = input<number>();
  readonly window = input(120_000);
  readonly totals = input<QueueTotals>();
  readonly openId = input<string | null>();
  readonly defaultOpenId = input<string | null>(null);
  readonly onOpenChange = output<{ id: string | null; job?: QueueJob }>();
  readonly onPromote = output<QueueJob>();
  readonly onCancel = output<QueueJob>();
  readonly title = input("Queue");
  readonly name = input<string>();
  readonly className = input("");

  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");
  protected readonly KIND_WORD = KIND_WORD;
  protected readonly PRIORITY_WORD = PRIORITY_WORD;
  protected readonly CHART_GUTTER = CHART_GUTTER;
  protected readonly CHART_H = CHART_H;
  protected readonly Math = Math;
  protected readonly cssText = cssText;
  protected readonly formatCount = formatCount;
  protected readonly waitLabel = waitLabel;
  protected readonly round = round;
  protected readonly rootClass = computed(() => cn("ui-agqc", this.className()));

  private readonly width = signal(0);
  // Inputs are bound after construction, so `this.defaultOpenId()` is still null in a field
  // initializer; the initial open state is seeded from the input in the constructor effect.
  private readonly uncontrolledOpen = signal<string | null>(null);
  protected readonly at = signal<string | null>(null);
  protected readonly announcement = signal("");
  private pendingFocus: string | null = null;
  private readonly announced = { limited: false, failed: 0, overBackpressure: false };
  private attempts: Map<string, number> | null = null;
  protected readonly tweens = new Map<string, Tween>();
  private readonly tweenTargets = { ymax: 0 };
  private shownY = 0;
  private tweenFrame = 0;
  private lastFrame = 0;
  private awake = true;

  protected readonly queued = computed(() => {
    const indexed = this.jobs()
      .filter((job) => job.status === "queued")
      .map((job, index) => ({ job, index }));
    indexed.sort(
      (a, b) =>
        PRIORITY_WEIGHT[a.job.priority ?? "normal"] - PRIORITY_WEIGHT[b.job.priority ?? "normal"] ||
        a.index - b.index,
    );
    return indexed.map((entry) => entry.job);
  });
  protected readonly running = computed(() =>
    this.jobs().filter((job) => job.status === "running"),
  );
  private readonly failed = computed(() => this.jobs().filter((job) => job.status === "failed"));
  private readonly ticking = computed(
    () =>
      this.now() === undefined &&
      (this.queued().length > 0 || this.running().length > 0 || this.rateLimits().length > 0),
  );
  protected readonly clock = useNow(
    () => this.ticking(),
    () => this.now(),
    100,
  );
  protected readonly limit = computed(() =>
    this.rateLimits().find((entry) => entry.from <= this.clock() && entry.until > this.clock()),
  );
  protected readonly limited = computed(() => Boolean(this.limit()));
  protected readonly halted = computed(() => this.paused() || this.limited());

  protected readonly open = computed(() =>
    this.openId() !== undefined ? this.openId() : this.uncontrolledOpen(),
  );
  protected readonly openJob = computed(
    () => this.jobs().find((job) => job.id === this.open()) ?? null,
  );
  protected pausable(): boolean {
    return hasListeners(this.onPausedChange);
  }

  protected steppable(): boolean {
    return hasListeners(this.onConcurrencyChange);
  }

  protected promotable(): boolean {
    return hasListeners(this.onPromote);
  }

  protected cancellable(): boolean {
    return hasListeners(this.onCancel);
  }

  private readonly workerSlot = (job: QueueJob): number => {
    const workers = this.workers();
    const index = job.worker ? workers.findIndex((worker) => worker.id === job.worker) : -1;
    if (index >= 0) return index;
    const taken = new Set(
      this.running()
        .filter((other) => other.id !== job.id)
        .map((other) => other.worker ?? ""),
    );
    const free = workers.findIndex((worker) => !taken.has(worker.id));
    return free >= 0
      ? free
      : Math.min(this.running().indexOf(job), Math.max(0, workers.length - 1));
  };

  protected readonly runningCount = computed(
    () =>
      this.running().filter(
        (job) =>
          job.worker !== undefined && this.workers().some((worker) => worker.id === job.worker),
      ).length,
  );

  protected readonly layout = computed<Layout>(() => {
    const w = this.width() || 756;
    const narrow = w < NARROW_AT;
    const inner = w - PAD * 2;
    const queued = this.queued();
    const ws = this.workers().length;
    const moreCount = queued.length > MAX_CHIPS ? queued.length - (MAX_CHIPS - 1) : 0;
    const visibleChips = moreCount > 0 ? MAX_CHIPS - 1 : queued.length;
    const chipRows = visibleChips + (moreCount > 0 ? 1 : 0);
    const chipsH = chipRows === 0 ? 0 : chipRows * CHIP_H + (chipRows - 1) * CHIP_GAP;
    const rows = Math.max(1, ws);
    const slotBlockH = rows * SLOT_H + (rows - 1) * SLOT_GAP;
    const queueW = narrow ? inner : Math.round(w * 0.26);
    const workersX = PAD + queueW + GAP;
    const workersW = narrow ? inner : Math.max(140, inner - queueW - BIN_W - GAP * 2);
    const binX = narrow ? PAD : workersX + workersW + GAP;

    const chips: Box[] = [];
    const boxes = new Map<string, Box>();

    if (!narrow) {
      for (let index = 0; index < visibleChips; index += 1) {
        const box = { x: PAD, y: BODY_TOP + index * (CHIP_H + CHIP_GAP), w: queueW, h: CHIP_H };
        chips.push(box);
        boxes.set(queued[index]!.id, box);
      }
      const bodyH = Math.max(
        slotBlockH,
        BIN_H * 2 + BIN_GAP,
        chipsH + (chipsH > 0 ? WELL_GAP : 0) + WELL_MIN,
      );
      const slots: Box[] = [];
      const rails: Box[] = [];
      const whoW = Math.round(workersW * 0.36);
      const railLeft = whoW + 16;
      for (let index = 0; index < rows; index += 1) {
        const slot = {
          x: workersX,
          y: BODY_TOP + index * (SLOT_H + SLOT_GAP),
          w: workersW,
          h: SLOT_H,
        };
        slots.push(slot);
        rails.push({
          x: slot.x + railLeft,
          y: slot.y + 6,
          w: Math.max(60, slot.w - railLeft - 6),
          h: 28,
        });
      }
      return {
        narrow,
        width: w,
        height: BODY_TOP + bodyH + BOTTOM,
        queueHead: { x: PAD, y: HEAD_Y, w: queueW, h: HEAD_H },
        workersHead: { x: workersX, y: HEAD_Y, w: workersW, h: HEAD_H },
        well: {
          x: PAD,
          y: chipsH > 0 ? BODY_TOP + chipsH + WELL_GAP : BODY_TOP,
          w: queueW,
          h: chipsH > 0 ? bodyH - chipsH - WELL_GAP : bodyH,
        },
        chips,
        more:
          moreCount > 0
            ? { x: PAD, y: BODY_TOP + visibleChips * (CHIP_H + CHIP_GAP), w: queueW, h: CHIP_H }
            : null,
        moreCount,
        slots,
        rails,
        whoW,
        bins: {
          done: { x: binX, y: BODY_TOP, w: BIN_W, h: (bodyH - BIN_GAP) / 2 },
          failed: {
            x: binX,
            y: BODY_TOP + (bodyH - BIN_GAP) / 2 + BIN_GAP,
            w: BIN_W,
            h: (bodyH - BIN_GAP) / 2,
          },
        },
        boxes,
      };
    }

    for (let index = 0; index < visibleChips; index += 1) {
      const box = { x: PAD, y: BODY_TOP + index * (CHIP_H + CHIP_GAP), w: inner, h: CHIP_H };
      chips.push(box);
      boxes.set(queued[index]!.id, box);
    }
    let cursor = BODY_TOP + chipsH;
    const wellH = 48;
    if (chipsH > 0) cursor += GAP;
    const well = { x: PAD, y: cursor, w: inner, h: wellH };
    cursor += wellH + GAP;
    const slots: Box[] = [];
    const rails: Box[] = [];
    for (let index = 0; index < rows; index += 1) {
      const slot = { x: PAD, y: cursor + index * (SLOT_H + SLOT_GAP), w: inner, h: SLOT_H };
      slots.push(slot);
      rails.push({ x: slot.x + 48, y: slot.y + 6, w: Math.max(60, slot.w - 54), h: 28 });
    }
    cursor += slotBlockH + GAP;
    const binW = (inner - GAP) / 2;
    return {
      narrow,
      width: w,
      height: cursor + 64 + BOTTOM,
      queueHead: { x: PAD, y: HEAD_Y, w: inner, h: HEAD_H },
      workersHead: { x: PAD, y: slots[0]!.y - 26, w: inner, h: HEAD_H },
      well,
      chips,
      more:
        moreCount > 0
          ? { x: PAD, y: BODY_TOP + visibleChips * (CHIP_H + CHIP_GAP), w: inner, h: CHIP_H }
          : null,
      moreCount,
      slots,
      rails,
      whoW: 40,
      bins: {
        done: { x: PAD, y: cursor, w: binW, h: 64 },
        failed: { x: PAD + binW + GAP, y: cursor, w: binW, h: 64 },
      },
      boxes,
    };
  });

  protected readonly runningBoxes = computed(() => {
    const map = new Map<string, Box>();
    const used = new Set<number>();
    const layout = this.layout();
    for (const job of this.running()) {
      let slot = this.workerSlot(job);
      if (used.has(slot)) {
        const free = layout.slots.findIndex((_, index) => !used.has(index));
        if (free >= 0) slot = free;
      }
      used.add(slot);
      map.set(job.id, layout.rails[slot] ?? layout.rails[0]!);
    }
    return map;
  });

  private readonly landing = computed(() => {
    let latest: QueueJob | null = null;
    for (const job of this.jobs()) {
      if (job.status !== "done" && job.status !== "failed") continue;
      if (!latest || (job.endedAt ?? 0) > (latest.endedAt ?? 0)) latest = job;
    }
    return latest;
  });

  private landingBox(job: QueueJob): Box {
    const bin = job.status === "failed" ? this.layout().bins.failed : this.layout().bins.done;
    return {
      x: bin.x + 22 - SQUARE_SIZE / 2,
      y: bin.y + 22 - SQUARE_SIZE / 2,
      w: SQUARE_SIZE,
      h: SQUARE_SIZE,
    };
  }

  private shapeOf(job: QueueJob): "chip" | "bar" | "square" | "gone" {
    if (job.status === "running") return "bar";
    if (job.status === "queued") return "chip";
    const ended = job.endedAt ?? 0;
    return this.clock() - ended < LANDING_MS ? "square" : "gone";
  }

  protected readonly flowOrder = computed(() => {
    const ids: string[] = [];
    const boxes = this.runningBoxes();
    for (const rail of this.layout().rails) {
      const job = this.running().find((candidate) => boxes.get(candidate.id) === rail);
      if (job) ids.push(job.id);
    }
    for (const job of this.running()) if (!ids.includes(job.id)) ids.push(job.id);
    for (const job of this.queued()) ids.push(job.id);
    return ids;
  });

  protected readonly atId = computed(() => {
    const at = this.at();
    return at && this.flowOrder().includes(at) ? at : (this.flowOrder()[0] ?? null);
  });

  protected readonly depths = computed(() => {
    const sample = sampleDepths(
      this.jobs(),
      this.clock() - this.horizon(),
      this.clock(),
      SAMPLE_COUNT,
    );
    const peak = Math.max(1, ...sample);
    return { sample, peak, average: sample.reduce((sum, value) => sum + value, 0) / sample.length };
  });

  protected readonly ymax = computed(() => {
    const scale = Math.max(this.depths().peak * 1.15, (this.backpressure() ?? 0) * 1.2, 4);
    return NICE_SCALE_STEPS.find((step) => step >= scale) ?? Math.ceil(scale / 500) * 500;
  });

  protected readonly waits = computed(() =>
    this.jobs().flatMap((job) =>
      job.startedAt !== undefined && job.startedAt >= job.enqueuedAt
        ? [job.startedAt - job.enqueuedAt]
        : [],
    ),
  );
  protected readonly p95 = computed(() => percentile(this.waits(), 0.95));

  protected readonly doneCount = computed(
    () => this.totals()?.done ?? this.jobs().filter((job) => job.status === "done").length,
  );
  protected readonly failedCount = computed(() => this.totals()?.failed ?? this.failed().length);

  private readonly throughput = computed(() => {
    const finished = this.jobs().filter(
      (job) =>
        (job.status === "done" || job.status === "failed") &&
        job.endedAt !== undefined &&
        job.endedAt >= this.clock() - this.horizon(),
    ).length;
    return Math.round((finished * 60_000) / Math.max(1, this.horizon()));
  });

  protected readonly stats = computed(() => {
    const bp = this.backpressure() ?? 0;
    return [
      {
        label: "Waiting",
        readout: "waiting",
        value: this.queued().length,
        format: formatCount,
        of: undefined as string | undefined,
        kind: bp > 0 && this.queued().length >= bp ? "warn" : undefined,
      },
      {
        label: "Running",
        readout: "running",
        value: this.runningCount(),
        format: formatCount,
        of: `/${this.workers().length}`,
        kind: undefined as string | undefined,
      },
      {
        label: "Throughput",
        readout: "rate",
        value: this.throughput(),
        format: formatCount,
        of: "/min",
        kind: undefined as string | undefined,
      },
      {
        label: "Wait p95",
        readout: "p95",
        value: this.p95(),
        format: waitLabel,
        of: undefined as string | undefined,
        kind: undefined as string | undefined,
      },
    ];
  });

  protected readonly chartW = computed(() => {
    const layout = this.layout();
    return Math.max(80, layout.width - 2 * (layout.narrow ? 12 : 16) - CHART_GUTTER);
  });
  protected readonly line = computed(() => smoothPath(this.depths().sample, this.chartW()));
  protected readonly area = computed(() => {
    const line = this.line();
    return line ? `${line} L ${this.chartW()} 0 L 0 0 Z` : "";
  });
  protected readonly gradientId = `ui-agqc-dz-${nextId++}`;
  protected readonly bpValue = computed(() => this.backpressure() ?? 0);

  protected readonly bands = computed(() => {
    const clock = this.clock();
    const horizon = this.horizon();
    const chartW = this.chartW();
    return this.rateLimits()
      .map((entry) => {
        const from = Math.max(entry.from, clock - horizon);
        const until = Math.min(entry.until, clock);
        if (until <= from) return null;
        return {
          x: ((from - (clock - horizon)) / horizon) * chartW,
          w: ((until - from) / horizon) * chartW,
        };
      })
      .filter((band): band is { x: number; w: number } => band !== null);
  });

  protected readonly summary = computed(() => {
    const bpValue = this.bpValue();
    const bands = this.bands();
    return (
      `Queue depth over the last ${Math.round(this.horizon() / 1000)}s: ${this.queued().length} waiting now, ` +
      `peak ${this.depths().peak}, average ${this.depths().average.toFixed(1)}` +
      (bpValue > 0 ? `, backpressure line at ${bpValue}` : "") +
      (bands.length ? `, rate limited ${bands.length} times` : "") +
      (this.failedCount() ? `, ${this.failedCount()} failed in all` : "") +
      "."
    );
  });

  protected readonly state = computed(() =>
    this.limited()
      ? "limited"
      : this.paused()
        ? "paused"
        : this.queued().length || this.running().length
          ? "live"
          : "idle",
  );

  protected readonly limitSeconds = computed(() =>
    this.limit() ? Math.max(0, Math.ceil((this.limit()!.until - this.clock()) / 1000)) : 0,
  );

  protected readonly chipCapacity = computed(() => (this.layout().narrow ? 2 : 3));

  protected readonly slots = computed(() => {
    const layout = this.layout();
    return layout.slots.map((box, index) => ({
      key: this.workers()[index]?.id ?? `slot-${index}`,
      box,
      rail: layout.rails[index]!,
      worker: this.workers()[index],
      busy: index < this.running().length,
    }));
  });

  protected readonly jobViews = computed<JobView[]>(() => {
    const layout = this.layout();
    const clock = this.clock();
    const queued = this.queued();
    const boxes = this.runningBoxes();
    const landing = this.landing();
    return this.jobs()
      .filter((job) => {
        if (job.status === "running") return true;
        if (job.status === "queued") return layout.boxes.has(job.id);
        return landing?.id === job.id;
      })
      .map((job) => {
        const isRunning = job.status === "running";
        const isQueued = job.status === "queued";
        const box = isRunning
          ? (boxes.get(job.id) ?? this.landingBox(job))
          : isQueued
            ? (layout.boxes.get(job.id) ?? this.landingBox(job))
            : this.landingBox(job);
        const shape = this.shapeOf(job);
        const position = isQueued ? queued.indexOf(job) + 1 : 0;
        const ran = job.startedAt !== undefined ? clock - job.startedAt : 0;
        const waited = (job.startedAt ?? clock) - job.enqueuedAt;
        const percent =
          job.progress !== undefined
            ? Math.round(job.progress * 100)
            : Math.round((ran / Math.max(1, job.estimate ?? 1500)) * 100);
        const label = isRunning
          ? `${job.name}, ${KIND_WORD[job.kind]}, running ${waitLabel(ran)}${percent >= 0 ? `, ${Math.min(100, percent)}%` : ""}${job.priority === "high" ? ", high priority" : ""}${(job.attempt ?? 1) > 1 ? `, attempt ${job.attempt}` : ""}`
          : isQueued
            ? `${job.name}, ${KIND_WORD[job.kind]}, waiting ${waitLabel(waited)}, position ${position} of ${queued.length}${job.priority === "high" ? ", high priority" : ""}${(job.attempt ?? 1) > 1 ? `, attempt ${job.attempt}` : ""}`
            : `${job.name}, ${KIND_WORD[job.kind]}${job.status === "failed" ? `, failed${job.error ? `, ${job.error}` : ""}` : ""}`;
        const meta = isRunning
          ? this.halted()
            ? `${Math.max(0, Math.ceil(((this.limit()?.until ?? clock) - clock) / 1000))}s`
            : waitLabel(ran)
          : isQueued
            ? waitLabel(waited)
            : job.status === "done"
              ? "Done"
              : "Failed";
        const flash = job.status === "failed" && clock - (job.endedAt ?? 0) < LANDING_MS;
        const p =
          shape === "bar"
            ? Math.max(0, Math.min(1, job.progress ?? 0.5))
            : shape === "gone"
              ? 1
              : 0;
        return {
          job,
          box,
          shape,
          label,
          meta,
          flash,
          attempt: job.attempt ?? 1,
          high: job.priority === "high",
          style: cssText({
            translate: `${box.x}px ${box.y}px`,
            width: box.w,
            height: box.h,
            "--p": p,
          }),
        };
      });
  });

  constructor() {
    effect(() => {
      const id = this.defaultOpenId() ?? null;
      // Seed once: later user interaction (or a controlled `openId`) owns the state.
      if (id !== null && this.openId() === undefined && this.uncontrolledOpen() === null) {
        this.uncontrolledOpen.set(id);
      }
    });

    effect(() => {
      const limited = this.limited();
      const label = this.limit()?.label;
      if (limited && !this.announced.limited) {
        this.announcement.set(
          `${label ? `${label} ` : ""}rate limit applies – the queue is holding`,
        );
        announce?.(`${label ? `${label} ` : ""}rate limit applies`);
      } else if (!limited && this.announced.limited) {
        this.announcement.set("Rate limit lifted – the queue is moving again");
      }
      this.announced.limited = limited;
    });

    effect(() => {
      const failedCount = this.failedCount();
      if (failedCount > this.announced.failed) {
        const newest = this.failed()[this.failed().length - 1];
        this.announcement.set(newest ? `${newest.name} failed` : "A job failed");
      }
      this.announced.failed = failedCount;
    });

    effect(() => {
      const jobs = this.jobs();
      if (!this.attempts) {
        this.attempts = new Map(jobs.map((job) => [job.id, job.attempt ?? 1]));
        return;
      }
      let bumped: QueueJob | undefined;
      for (const job of jobs) {
        const seen = this.attempts.get(job.id) ?? 0;
        if ((job.attempt ?? 1) > seen) bumped = job;
        this.attempts.set(job.id, job.attempt ?? 1);
      }
      if (bumped?.attempt && bumped.attempt > 1) {
        this.announcement.set(`${bumped.name} retrying, attempt ${bumped.attempt}`);
      }
    });

    effect(() => {
      const over = this.bpValue() > 0 && this.queued().length >= this.bpValue();
      if (over && !this.announced.overBackpressure) {
        this.announcement.set(`Queue above backpressure: ${this.queued().length} waiting`);
      }
      this.announced.overBackpressure = over;
    });

    afterNextRender(
      () => {
        const root = this.root()?.nativeElement;
        if (root && typeof ResizeObserver !== "undefined") {
          const observer = new ResizeObserver(() =>
            this.width.set(root.getBoundingClientRect().width),
          );
          observer.observe(root);
          this.destroyRef.onDestroy(() => observer.disconnect());
        }
        if (root) this.width.set(root.getBoundingClientRect().width);
      },
      { injector: this.injector },
    );

    effect(() => {
      this.tweenTargets.ymax = this.ymax();
      this.kick();
    });

    afterNextRender(() => {
      const root = this.root()?.nativeElement;
      if (root) {
        this.shownY = this.tweenTargets.ymax;
        root.style.setProperty("--ui-agqc-ymax", String(this.shownY));
      }
      if (root && typeof IntersectionObserver === "function") {
        const observer = new IntersectionObserver(([entry]) => {
          this.awake = !!entry?.isIntersecting;
          this.kick();
        });
        observer.observe(root);
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
      const onVisibility = () => {
        if (!document.hidden) this.kick();
      };
      document.addEventListener("visibilitychange", onVisibility);
      this.destroyRef.onDestroy(() =>
        document.removeEventListener("visibilitychange", onVisibility),
      );
      this.destroyRef.onDestroy(() => {
        if (this.tweenFrame) cancelAnimationFrame(this.tweenFrame);
      });
      this.kick();
    });
  }

  private kick(): void {
    if (this.tweenFrame || !this.awake || document.hidden) return;
    this.lastFrame = performance.now();
    this.tweenFrame = requestAnimationFrame(this.tweenStep);
  }

  private readonly tweenStep = (time: number): void => {
    this.tweenFrame = 0;
    const step = Math.min(64, Math.max(0, time - this.lastFrame));
    this.lastFrame = time;
    const root = this.root()?.nativeElement;
    const still = reduceMotion() || !!root?.closest('[data-motion="off"]');
    let moving = false;
    for (const entry of this.tweens.values()) {
      if (entry.shown === entry.target) continue;
      const gap = entry.target - entry.shown;
      entry.shown =
        still || Math.abs(gap) < 0.02 * Math.max(1, Math.abs(entry.target)) * 0.05 + 0.004
          ? entry.target
          : entry.shown + gap * (1 - Math.exp(-step / 110));
      if (entry.el) entry.el.textContent = entry.format(entry.shown);
      moving = true;
    }
    const target = this.tweenTargets.ymax;
    if (this.shownY !== target) {
      const gap = target - this.shownY;
      this.shownY =
        still || Math.abs(gap) < 0.01 ? target : this.shownY + gap * (1 - Math.exp(-step / 160));
      root?.style.setProperty("--ui-agqc-ymax", String(this.shownY));
      moving = true;
    }
    if (moving && this.awake && !document.hidden) {
      this.tweenFrame = requestAnimationFrame(this.tweenStep);
    }
  };

  ngOnDestroy(): void {
    this.pendingFocus = null;
  }

  protected readonly horizon = computed(() => this.window());

  protected boxStyle(box: Box): string {
    return cssText({
      translate: `${box.x}px ${box.y}px`,
      width: box.w,
      height: box.h,
    });
  }

  protected binStyle(kind: "done" | "failed"): string {
    return this.boxStyle(this.layout().bins[kind]);
  }

  protected jobBox(job: QueueJob): Box {
    return this.runningBoxes().get(job.id) ?? this.landingBox(job);
  }

  protected drawerStyle(job: QueueJob): string {
    const box = this.jobBox(job);
    const layout = this.layout();
    return cssText({
      translate: `${Math.min(box.x, Math.max(0, layout.width - 300))}px ${box.y + Math.min(box.h, 40) + 6}px`,
      width: Math.min(280, layout.width - 32),
    });
  }

  protected jobStatus(job: QueueJob): string {
    return job.status === "running"
      ? "running"
      : job.status === "done"
        ? "done"
        : job.status === "failed"
          ? "failed"
          : "live";
  }

  protected workerOf(job: QueueJob | null): QueueWorker | undefined {
    return job?.worker ? this.workers().find((worker) => worker.id === job.worker) : undefined;
  }

  protected areaFill(): string {
    return `url(#${this.gradientId})`;
  }

  protected pick(job: QueueJob): void {
    this.at.set(job.id);
    this.setOpen(this.open() === job.id ? null : job.id, job);
  }

  protected setOpen(next: string | null, job?: QueueJob): void {
    if (this.openId() === undefined) this.uncontrolledOpen.set(next);
    this.onOpenChange.emit({ id: next, job });
  }

  protected onPopoverChange(open: boolean): void {
    if (!open) this.closeDrawer();
  }

  protected closeDrawer(): void {
    const id = this.open();
    this.setOpen(null);
    if (id) this.pendingFocus = id;
    afterNextRender(
      () => {
        if (!this.pendingFocus) return;
        const target = this.root()?.nativeElement.querySelector<HTMLElement>(
          `[data-job-id="${this.pendingFocus}"]`,
        );
        this.pendingFocus = null;
        target?.focus();
      },
      { injector: this.injector },
    );
  }

  protected promote(job: QueueJob): void {
    this.onPromote.emit(job);
    this.closeDrawer();
  }

  protected cancel(job: QueueJob): void {
    this.onCancel.emit(job);
    this.closeDrawer();
  }

  protected focusJob(id: string): void {
    this.at.set(id);
    this.root()?.nativeElement.querySelector<HTMLElement>(`[data-job-id="${id}"]`)?.focus();
  }

  protected onJobKeyDown(event: KeyboardEvent, job: QueueJob): void {
    const flowOrder = this.flowOrder();
    const index = flowOrder.indexOf(job.id);
    const move = (next: number) => {
      const clamped = Math.max(0, Math.min(flowOrder.length - 1, next));
      this.focusJob(flowOrder[clamped]!);
    };
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        move(index + 1);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        move(index - 1);
        break;
      case "Home":
        event.preventDefault();
        move(0);
        break;
      case "End":
        event.preventDefault();
        move(flowOrder.length - 1);
        break;
      default:
        break;
    }
  }
}
