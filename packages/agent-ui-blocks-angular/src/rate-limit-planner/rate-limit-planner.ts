import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
import { Input as UiInput } from "@ui-sdk/angular/input";
import { Popover as UiPopover, PopoverContent as UiPopoverContent } from "@ui-sdk/angular/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/rate-limit-planner/rate-limit-planner.css";

export interface PlannedRun {
  id: string;
  name: string;
  at: number;
  peak: number;
  rise?: number;
  halfLife?: number;
  days?: "daily" | "weekdays" | "weekend";
  color?: string;
}

export interface RateLimitPlannerProps {
  runs?: PlannedRun[];
  defaultRuns?: PlannedRun[];
  onRunsChange?: (runs: PlannedRun[]) => void;
  limit: number;
  buffer?: number;
  startHour?: number;
  checkpoint?: { at: number; label: string };
  now?: number;
  actual?: number[];
  today?: "weekdays" | "weekend";
  selected?: string;
  onSelectedChange?: (id: string) => void;
  title?: string;
  className?: string;
}

const DAY = 1440;
const SAMPLE = 5;
/** The chart's y axis leaves this much headroom above the limit. */
const HEADROOM = 1.3;
/** The decay curve's half-life at the moment a run tops out (sqrt(0² + 28²)). */
const HALF_AT_PEAK = 28;
/** Share of the limit the day may reach before the badge warns (the buffer). */
const DEFAULT_BUFFER = 0.8;
const GLIDE_MS = 900;
const LEAVE_MS = 240;
const FRESH_MS = 600;
const EDIT_MS = 320;
const LOAD_CUTOFF = 0.12;

const COLORS = [
  "var(--dz-blue, #0190fe)",
  "var(--dz-purple, #a651f0)",
  "var(--dz-teal, #13b3a0)",
  "var(--dz-pink, #ee3e9e)",
  "var(--dz-cyan, #14b3f0)",
  "var(--dz-green, #5fc88a)",
  "var(--dz-amber, #e8b000)",
];

const NO_RUNS: PlannedRun[] = [];

type Today = "weekdays" | "weekend";
type Point = [number, number];

const sane = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

export function clockOf(minute: number): string {
  const wrapped = ((Math.round(minute) % DAY) + DAY) % DAY;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function tokens(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  if (abs < 1000) return String(Math.round(value));
  if (abs < 1_000_000) return `${Math.round(value / 1000)}k`;
  return `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
}

/** Load one run draws `offset` minutes after it starts, as a share of its peak. */
function loadAt(run: PlannedRun, offset: number, peak: number): number {
  const rise = Math.max(1, sane(run.rise ?? 30, 30));
  if (offset < 0) return 0;
  if (offset < rise) {
    const t = offset / rise;
    return peak * t * t * (3 - 2 * t);
  }
  const tail = offset - rise;
  return (
    peak *
    0.5 **
      ((Math.sqrt(tail * tail + HALF_AT_PEAK * HALF_AT_PEAK) - HALF_AT_PEAK) /
        Math.max(1, sane(run.halfLife ?? 45, 45)))
  );
}

/** Tokens per minute one run draws at an absolute minute of the day. */
export function runLoad(run: PlannedRun, minute: number): number {
  return loadAt(run, minute - Math.round(sane(run.at, 0)), Math.max(0, sane(run.peak, 0)));
}

export interface LoadPlan {
  values: number[];
  peak: number;
  peakAt: number;
}

export function planLoad(
  runs: readonly PlannedRun[],
  startHour = 6,
  today: Today = "weekdays",
): LoadPlan {
  const values = Array.from({ length: DAY }, () => 0);
  for (const run of runs) {
    if (run.days && run.days !== "daily" && run.days !== today) continue;
    const offset = offsetOf(sane(run.at, 0), startHour * 60);
    addLoad(values, run, offset, Math.max(0, sane(run.peak, 0)));
  }
  let peak = 0;
  let peakAt = startHour * 60;
  for (let index = 0; index < DAY; index += 1) {
    const value = values[index]!;
    if (value > peak) {
      peak = value;
      peakAt = (index + startHour * 60) % DAY;
    }
  }
  return { values, peak, peakAt };
}

/** How long a run's bar spans: its climb, then the tail until it drops under 12%. */
function durationOf(run: PlannedRun): number {
  let span = Math.max(1, sane(run.rise ?? 30, 30));
  while (span < DAY && loadAt(run, span, 1) > LOAD_CUTOFF) span += SAMPLE;
  return span;
}

function offsetOf(minute: number, startMin: number): number {
  return (((Math.round(minute) - startMin) % DAY) + DAY) % DAY;
}

function startsWithin(run: PlannedRun, today: Today): boolean {
  return !run.days || run.days === "daily" || run.days === today;
}

function addLoad(
  target: Float64Array | number[],
  run: PlannedRun,
  offset: number,
  peak: number,
): void {
  for (let minute = offset; minute < DAY; minute += 1) {
    const value = loadAt(run, minute - offset, peak);
    if (value < peak * 0.002 && minute - offset > 60) break;
    target[minute] = target[minute]! + value;
  }
}

function normalizeRun(run: PlannedRun): PlannedRun {
  return {
    ...run,
    at: ((Math.round(sane(run.at, 0)) % DAY) + DAY) % DAY,
    peak: Math.max(0, sane(run.peak, 0)),
    rise: run.rise === undefined ? undefined : Math.max(1, sane(run.rise, 30)),
    halfLife: run.halfLife === undefined ? undefined : Math.max(1, sane(run.halfLife, 45)),
  };
}

/** Nine dots lit by the run's id, so a row keeps its mark between renders. */
function marksOf(id: string): boolean[] {
  let seed = 0;
  for (let index = 0; index < id.length; index += 1) {
    seed = (Math.imul(seed, 31) + id.charCodeAt(index)) >>> 0;
  }
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const bits = (seed >>> (attempt % 26)) & 63;
    const dots = [0, 1, 2].flatMap((slot) => {
      const first = ((bits >>> (slot * 2)) & 1) === 1;
      const second = ((bits >>> (slot * 2 + 1)) & 1) === 1;
      return [first, second, first];
    });
    if (dots.filter(Boolean).length >= 5) return dots;
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  }
  return [true, false, true, false, true, false, true, false, true];
}

function curveOf(points: readonly Point[]): string {
  if (points.length === 0) return "";
  let path = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[Math.max(0, index - 1)]!;
    const p1 = points[index]!;
    const p2 = points[index + 1]!;
    const p3 = points[Math.min(points.length - 1, index + 2)]!;
    path += ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6}, ${
      p2[0] - (p3[0] - p1[0]) / 6
    } ${p2[1] - (p3[1] - p1[1]) / 6}, ${p2[0]} ${p2[1]}`;
  }
  return path;
}

/** The nearest 15-minute slot whose busiest minute is lowest within `window`. */
function bestSlot(
  run: PlannedRun,
  others: Float64Array,
  earliest: number,
  origin: number,
  window = DAY,
): number {
  let chosen = origin;
  let best = Number.POSITIVE_INFINITY;
  const low = Math.max(earliest, origin - window);
  const high = Math.min(DAY - durationOf(run), origin + window);
  for (let at = Math.ceil(low / 15) * 15; at <= high; at += 15) {
    let busiest = 0;
    for (let minute = at; minute < DAY; minute += 1) {
      const value = loadAt(run, minute - at, run.peak);
      if (value < run.peak * 0.01 && minute - at > 60) break;
      busiest = Math.max(busiest, others[minute]! + value);
    }
    const score = busiest + Math.abs(at - origin) * 1e-6;
    if (score < best) {
      best = score;
      chosen = at;
    }
  }
  return chosen;
}

function minuteAt(index: number, samples: number): number {
  return Math.min(DAY - 1, Math.max(0, Math.round((index / (samples - 1)) * (DAY - 1))));
}

function sampleAt(minute: number, samples: number): number {
  return Math.min(samples - 1, Math.max(0, Math.round((minute / (DAY - 1)) * (samples - 1))));
}

interface AxisEntry {
  minute: number;
  label: string;
}

interface LaneView {
  run: PlannedRun;
  offset: number;
  span: number;
  started: boolean;
  state: "running" | "done" | undefined;
  picked: boolean;
  editing: boolean;
  fresh: boolean;
  leaving: boolean;
  marks: boolean[];
  color: string;
  overSegments: { left: number; width: number }[];
  barStyle: string;
  tight: boolean;
  atText: string;
  ariaText: string;
  peakText: string;
  laneStyle: string;
}

interface ResultPart {
  text?: string;
  value?: string;
  width?: number;
}

let nextUid = 0;

const escapeId = (value: string) =>
  typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape(value)
    : value.replace(/["\\]/g, "\\$&");

@Component({
  selector: "dz-rate-limit-planner",
  imports: [UiInput, UiPopover, UiPopoverContent],
  styles: [":where(:host) { display: contents; }"],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #host
      [attr.class]="rootClass()"
      [attr.data-over]="isOver() ? '' : null"
      [attr.data-gliding]="gliding() ? '' : null"
      [attr.style]="rootStyle()"
    >
      <header class="ui-rlpc__head">
        <div class="ui-rlpc__heading">
          <h3 class="ui-rlpc__title">{{ title() }}</h3>
          <p class="ui-rlpc__sub">
            {{ visible().length }} {{ visible().length === 1 ? "run" : "runs" }} ·
            {{ tokens(plan().amount) }} tokens · {{ tokens(safeLimit()) }} / min
          </p>
        </div>
        <div class="ui-rlpc__head-end">
          <span class="ui-rlpc__badge" [attr.data-state]="badgeState()">{{ badgeText() }}</span>
          <button type="button" class="ui-rlpc__btn" (click)="spread()" [disabled]="!movable()">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M2.5 11.5c1.6 0 2-6 3.5-6s1.9 6 3.5 6 1.9-6 3.5-6"></path>
              <path d="M2.5 13.5h11"></path>
            </svg>
            Spread out
          </button>
        </div>
      </header>

      <div class="ui-rlpc__body">
        <div class="ui-rlpc__row ui-rlpc__row--chart">
          <div class="ui-rlpc__scale" aria-hidden="true">
            <span data-limit="" [attr.style]="limitLabelStyle()">{{ tokens(safeLimit()) }}</span>
            <span [attr.style]="bufferLabelStyle()">{{ tokens(safeLimit() * safeBuffer()) }}</span>
          </div>
          <div
            #chart
            class="ui-rlpc__chart"
            (pointermove)="chartMove($event)"
            (pointerleave)="hover.set(null)"
          >
            <svg
              class="ui-rlpc__svg"
              [attr.width]="size().width"
              [attr.height]="size().height"
              aria-hidden="true"
            >
              <defs>
                <linearGradient [attr.id]="uid + '-gray'" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-rlpc__stop-gray"></stop>
                  <stop offset="1" class="ui-rlpc__stop-gray" stop-opacity="0"></stop>
                </linearGradient>
                <linearGradient [attr.id]="uid + '-blue'" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-rlpc__stop-blue"></stop>
                  <stop offset="1" class="ui-rlpc__stop-blue" stop-opacity="0"></stop>
                </linearGradient>
                <pattern
                  [attr.id]="uid + '-hatch'"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect class="ui-rlpc__hatch-bg" width="6" height="6"></rect>
                  <line class="ui-rlpc__hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                </pattern>
                <clipPath [attr.id]="uid + '-over'">
                  <rect
                    x="0"
                    y="0"
                    [attr.width]="size().width"
                    [attr.height]="Math.max(0, limitY())"
                  ></rect>
                </clipPath>
                <clipPath [attr.id]="uid + '-future'">
                  <rect
                    [attr.x]="nowX() ?? 0"
                    y="-20"
                    [attr.width]="Math.max(0, size().width - (nowX() ?? 0))"
                    [attr.height]="size().height + 40"
                  ></rect>
                </clipPath>
              </defs>
              <line
                class="ui-rlpc__buffer"
                x1="0"
                [attr.x2]="size().width"
                [attr.y1]="Math.round(bufferY()) + 0.5"
                [attr.y2]="Math.round(bufferY()) + 0.5"
              ></line>
              @for (over of displayOver(); track over.from) {
                <rect
                  [attr.fill]="'url(#' + uid + '-hatch)'"
                  [attr.x]="over.left"
                  y="0"
                  [attr.width]="over.width"
                  [attr.height]="size().height"
                ></rect>
              }
              @if (planArea()) {
                <path
                  [attr.d]="planArea()"
                  [attr.fill]="'url(#' + uid + '-gray)'"
                  [attr.clip-path]="actualValues() ? 'url(#' + uid + '-future)' : null"
                ></path>
              }
              @if (selArea()) {
                <path [attr.d]="selArea()" [attr.fill]="'url(#' + uid + '-blue)'"></path>
              }
              <line
                class="ui-rlpc__limit"
                x1="0"
                [attr.x2]="size().width"
                [attr.y1]="limitY()"
                [attr.y2]="limitY()"
              ></line>
              @if (planCurve()) {
                <path
                  class="ui-rlpc__line"
                  [attr.data-plan]="actualValues() ? '' : null"
                  [attr.d]="planCurve()"
                  [attr.clip-path]="actualValues() ? 'url(#' + uid + '-future)' : null"
                ></path>
              }
              @if (actualCurve()) {
                <path class="ui-rlpc__line" data-actual="" [attr.d]="actualCurve()"></path>
              }
              @if (selCurve()) {
                <path class="ui-rlpc__line" data-sel="" [attr.d]="selCurve()"></path>
              }
              @if (planCurve()) {
                <path
                  class="ui-rlpc__line"
                  data-over=""
                  [attr.d]="planCurve()"
                  [attr.clip-path]="'url(#' + uid + '-over)'"
                ></path>
              }
              @if (checkpointInfo()) {
                <line
                  class="ui-rlpc__checkpoint"
                  [attr.x1]="(checkpointInfo()!.offset / 1440) * size().width"
                  [attr.x2]="(checkpointInfo()!.offset / 1440) * size().width"
                  y1="0"
                  [attr.y2]="size().height"
                ></line>
              }
              @if (nowX() !== null) {
                <line
                  class="ui-rlpc__now"
                  [attr.x1]="nowX()"
                  [attr.x2]="nowX()"
                  y1="0"
                  [attr.y2]="size().height"
                ></line>
              }
              @if (hover() !== null) {
                <line
                  class="ui-rlpc__guide"
                  [attr.x1]="(hover()! / 1440) * size().width"
                  [attr.x2]="(hover()! / 1440) * size().width"
                  y1="0"
                  [attr.y2]="size().height"
                ></line>
              }
            </svg>
            @if (nowX() !== null) {
              <span
                class="ui-rlpc__flag"
                data-now=""
                [attr.data-quiet]="nowQuiet() ? '' : null"
                [attr.style]="nowFlagStyle()"
                aria-hidden="true"
              >
                {{ "Now " + clockOf(now() ?? 0) }}
              </span>
            }
            @if (checkpointInfo(); as checkpointInfo) {
              <span
                class="ui-rlpc__flag"
                [attr.data-side]="
                  (checkpointInfo.offset / 1440) * size().width + 170 > size().width ? 'left' : null
                "
                [attr.data-quiet]="checkpointQuiet() ? '' : null"
                [attr.style]="checkpointFlagStyle()"
                aria-hidden="true"
              >
                {{ checkpointInfo.label + " " + clockOf(checkpointInfo.at) }}
              </span>
            }
            @if (plan().peak > 0) {
              <span
                class="ui-rlpc__peak"
                [attr.data-over]="displayTotal()[displayPeakIndex()]! > 1 ? '' : null"
                [attr.data-side]="displayPeakIndex() > (samples() - 1) * 0.72 ? 'left' : null"
                [attr.style]="peakStyle()"
                aria-hidden="true"
              >
                <i></i>
                <b>{{
                  "Peak " + tokens(plan().peak) + " · " + clockOf(plan().peakIndex + startMin())
                }}</b>
              </span>
            }
            @if (hover() !== null) {
              <span
                class="ui-rlpc__tip"
                [attr.data-side]="hover()! > 1440 * 0.72 ? 'left' : null"
                [attr.style]="tipStyle()"
                aria-hidden="true"
              >
                {{
                  clockOf(hover()! + startMin()) +
                    " · " +
                    tokens(hovered()) +
                    " / min" +
                    (actualValues() && nowOffset() !== null && hover()! < nowOffset()!
                      ? " measured"
                      : "")
                }}
              </span>
            }
          </div>
        </div>

        <div class="ui-rlpc__row ui-rlpc__row--axis" aria-hidden="true">
          <span></span>
          <div class="ui-rlpc__axis">
            @for (entry of axis(); track entry.minute) {
              <span [attr.style]="'left: ' + (entry.minute / 1440) * 100 + '%'">{{
                entry.label
              }}</span>
            }
          </div>
        </div>

        <div class="ui-rlpc__lanes" role="group" aria-label="Scheduled runs">
          <div #track class="ui-rlpc__lanes-track" aria-hidden="true">
            @for (entry of axis().slice(1); track entry.minute) {
              <i
                class="ui-rlpc__vline"
                [attr.style]="'left: ' + (entry.minute / 1440) * 100 + '%'"
              ></i>
            }
            @if (checkpointInfo()) {
              <i
                class="ui-rlpc__vline"
                data-dashed=""
                [attr.style]="'left: ' + (checkpointInfo()!.offset / 1440) * 100 + '%'"
              ></i>
            }
            @if (nowOffset() !== null) {
              <i
                class="ui-rlpc__vline"
                data-now=""
                [attr.style]="'left: ' + (nowOffset()! / 1440) * 100 + '%'"
              ></i>
            }
          </div>

          @for (lane of lanes(); track lane.run.id) {
            <div
              class="ui-rlpc__row ui-rlpc__lane"
              [attr.data-on]="lane.picked ? '' : null"
              [attr.data-state]="lane.state"
              [attr.data-fresh]="lane.fresh ? '' : null"
              [attr.data-leaving]="lane.leaving ? '' : null"
              [attr.data-editing]="lane.editing ? '' : null"
              [attr.data-run]="lane.run.id"
              [attr.style]="lane.laneStyle"
              (pointerdown)="select(lane.run.id)"
            >
              <div class="ui-rlpc__who">
                <span class="ui-rlpc__mark" aria-hidden="true">
                  @for (on of lane.marks; track $index) {
                    <i [attr.data-on]="on ? '' : null"></i>
                  }
                </span>
                <span class="ui-rlpc__name" [attr.title]="lane.run.name">{{ lane.run.name }}</span>
                <span class="ui-rlpc__at">{{
                  lane.state === "running" ? "Running" : clockOf(lane.run.at)
                }}</span>
              </div>
              <div class="ui-rlpc__slot">
                <button
                  type="button"
                  role="slider"
                  class="ui-rlpc__bar"
                  [attr.data-on]="lane.picked ? '' : null"
                  [attr.data-state]="lane.state"
                  [attr.data-drag]="drag() === lane.run.id ? '' : null"
                  [attr.data-tight]="lane.tight ? '' : null"
                  [attr.aria-label]="lane.run.name"
                  [attr.aria-valuemin]="nowOffset() ?? 0"
                  aria-valuemax="1380"
                  [attr.aria-valuenow]="lane.offset"
                  [attr.aria-valuetext]="lane.ariaText"
                  [attr.aria-disabled]="lane.started ? 'true' : null"
                  [attr.aria-describedby]="uid + '-verdict'"
                  [attr.style]="lane.barStyle"
                  (pointerdown)="startDrag($event, lane.run)"
                  (pointermove)="moveDrag($event)"
                  (pointerup)="endDrag()"
                  (pointercancel)="endDrag()"
                  (focus)="select(lane.run.id)"
                  (keydown)="keyBar($event, lane.run)"
                >
                  @for (segment of lane.overSegments; track segment.left) {
                    <span
                      class="ui-rlpc__bar-over"
                      [attr.style]="
                        'left: ' + segment.left * 100 + '%; width: ' + segment.width * 100 + '%'
                      "
                    ></span>
                  }
                  <span class="ui-rlpc__bar-peak">{{ lane.peakText }}</span>
                </button>
                @if (!lane.started) {
                  <span class="ui-rlpc__row-tools">
                    <button
                      type="button"
                      class="ui-rlpc__square"
                      [attr.aria-label]="'Remove ' + lane.run.name"
                      title="Remove"
                      (click)="remove(lane.run.id)"
                    >
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                        aria-hidden="true"
                      >
                        <path d="m4.5 4.5 7 7m0-7-7 7"></path>
                      </svg>
                    </button>
                    <button
                      type="button"
                      class="ui-rlpc__square"
                      [attr.data-more]="lane.run.id"
                      [attr.aria-label]="'Edit ' + lane.run.name"
                      aria-haspopup="dialog"
                      [attr.aria-expanded]="lane.editing ? 'true' : 'false'"
                      title="Edit"
                      (click)="lane.editing ? closeEditor() : edit(lane.run.id)"
                    >
                      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <circle cx="3.5" cy="8" r="1.25"></circle>
                        <circle cx="8" cy="8" r="1.25"></circle>
                        <circle cx="12.5" cy="8" r="1.25"></circle>
                      </svg>
                    </button>
                  </span>
                }
                @if (lane.editing) {
                  <div
                    uiPopover
                    style="display: contents"
                    [open]="true"
                    (openChange)="onEditorChange($event)"
                  >
                    <div
                      *uiPopoverContent="{ inline: true, initialFocus: '.ui-rlpc__field input' }"
                      class="ui-rlpc__editor"
                      role="dialog"
                      [attr.aria-label]="'Edit ' + lane.run.name"
                      (pointerdown)="$event.stopPropagation()"
                    >
                      <label
                        class="ui-rlpc__field ui-rlpc__field--wide"
                        [attr.for]="uid + '-edit-name'"
                      >
                        <span>Name</span>
                        <input
                          uiInput
                          [id]="uid + '-edit-name'"
                          type="text"
                          [value]="lane.run.name"
                          (valueChange)="update(lane.run.id, { name: $event })"
                        />
                      </label>
                      <label class="ui-rlpc__field" [attr.for]="uid + '-edit-start'">
                        <span>Starts</span>
                        <input
                          uiInput
                          [id]="uid + '-edit-start'"
                          type="time"
                          step="300"
                          [value]="clockOf(lane.run.at)"
                          (valueChange)="setStart(lane.run, $event)"
                        />
                      </label>
                      <label class="ui-rlpc__field" [attr.for]="uid + '-edit-peak'">
                        <span>Peak</span>
                        <span class="ui-rlpc__input-unit">
                          <input
                            uiInput
                            [id]="uid + '-edit-peak'"
                            type="number"
                            min="1"
                            step="1"
                            [value]="String(Math.round(lane.run.peak / 1000))"
                            (valueChange)="setPeak(lane.run.id, $event)"
                          />
                          <i>k / min</i>
                        </span>
                      </label>
                      <label class="ui-rlpc__field" [attr.for]="uid + '-edit-rise'">
                        <span>Climbs for</span>
                        <span class="ui-rlpc__input-unit">
                          <input
                            uiInput
                            [id]="uid + '-edit-rise'"
                            type="number"
                            min="1"
                            step="5"
                            [value]="String(lane.run.rise ?? 30)"
                            (valueChange)="setRise(lane.run.id, $event)"
                          />
                          <i>min</i>
                        </span>
                      </label>
                      <label class="ui-rlpc__field" [attr.for]="uid + '-edit-half-life'">
                        <span>Halves every</span>
                        <span class="ui-rlpc__input-unit">
                          <input
                            uiInput
                            [id]="uid + '-edit-half-life'"
                            type="number"
                            min="5"
                            step="5"
                            [value]="String(lane.run.halfLife ?? 45)"
                            (valueChange)="setHalfLife(lane.run.id, $event)"
                          />
                          <i>min</i>
                        </span>
                      </label>
                      <div class="ui-rlpc__editor-foot">
                        <button type="button" class="ui-rlpc__done" (click)="closeEditor()">
                          Done
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          }

          @if (visible().length === 0) {
            <div class="ui-rlpc__row ui-rlpc__lane ui-rlpc__empty">
              <span></span>
              <p>No runs planned for today yet</p>
            </div>
          }

          <div class="ui-rlpc__row ui-rlpc__add-row">
            <div class="ui-rlpc__who">
              <button type="button" class="ui-rlpc__add" (click)="add()">
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path d="M8 3.5v9M3.5 8h9"></path>
                </svg>
                Add run
              </button>
            </div>
          </div>
        </div>
      </div>

      <footer class="ui-rlpc__foot">
        <p [id]="uid + '-verdict'" class="ui-rlpc__verdict" aria-live="polite">
          @for (part of resultParts(); track $index) {
            @if (part.value !== undefined) {
              <span class="ui-rlpc__n" [attr.style]="'--w: ' + part.width">{{ part.value }}</span>
            } @else {
              {{ part.text }}
            }
          }
        </p>
        @if (fix(); as fix) {
          <button type="button" class="ui-rlpc__fix" (click)="applyFix(fix)">
            {{ "Move to " + clockOf(fix.at) }}
          </button>
        }
      </footer>
    </div>
  `,
})
export class RateLimitPlanner {
  readonly runs = input<PlannedRun[]>();
  readonly defaultRuns = input<PlannedRun[]>(NO_RUNS);
  readonly limit = input(1);
  readonly buffer = input(DEFAULT_BUFFER);
  readonly startHour = input(6);
  readonly checkpoint = input<{ at: number; label: string }>();
  readonly now = input<number>();
  readonly actual = input<number[]>();
  readonly today = input<Today>("weekdays");
  readonly selected = input<string>();
  readonly title = input("Rate limit");
  readonly className = input("");

  readonly onRunsChange = output<PlannedRun[]>();
  readonly onSelectedChange = output<string>();

  protected readonly uid = `dz-rlpc-${(nextUid += 1)}`;
  protected readonly Math = Math;
  protected readonly String = String;
  protected readonly gliding = signal(false);
  protected readonly hover = signal<number | null>(null);
  protected readonly drag = signal<string | null>(null);
  protected readonly size = signal({ width: 0, height: 0 });

  private readonly picked = signal<string | undefined>(undefined);
  private readonly editing = signal<string | null>(null);
  private readonly fresh = signal<string | null>(null);
  private readonly leaving = signal<string[]>([]);
  private readonly shape = signal({ total: new Float32Array(0), sel: new Float32Array(0) });
  private anim = { total: new Float32Array(0), sel: new Float32Array(0) };
  private latestRuns: PlannedRun[] = [];
  private readonly timers = new Set<number>();
  private glideTimer = 0;

  private readonly hostRef = viewChild<ElementRef<HTMLElement>>("host");
  private readonly chartRef = viewChild<ElementRef<HTMLElement>>("chart");
  private readonly trackRef = viewChild<ElementRef<HTMLElement>>("track");
  private readonly destroyRef = inject(DestroyRef);

  private readonly runsState = useChange<PlannedRun[]>(
    () => this.runs(),
    () => this.defaultRuns(),
    (next) => this.onRunsChange.emit(next),
  );

  protected readonly safeLimit = computed(() => {
    const limit = this.limit();
    return Number.isFinite(limit) && limit > 0 ? limit : 1;
  });
  protected readonly safeBuffer = computed(() =>
    Math.min(1, Math.max(0.1, sane(this.buffer(), DEFAULT_BUFFER))),
  );
  protected readonly startMin = computed(() => sane(this.startHour(), 6) * 60);
  protected readonly normalized = computed(() => this.runsState.value().map(normalizeRun));
  protected readonly visible = computed(() =>
    this.normalized().filter((run) => startsWithin(run, this.today())),
  );
  protected readonly nowOffset = computed(() => {
    const now = this.now();
    return now === undefined ? null : offsetOf(now, this.startMin());
  });

  private offsetOfRun(run: PlannedRun): number {
    return offsetOf(run.at, this.startMin());
  }

  protected readonly selectedId = computed(() => {
    const choice = this.selected() ?? this.picked();
    const visible = this.visible();
    if (visible.some((run) => run.id === choice)) return choice;
    const nowOffset = this.nowOffset();
    return (
      visible.find((run) => nowOffset === null || this.offsetOfRun(run) >= nowOffset) ?? visible[0]
    )?.id;
  });

  protected readonly selectedRun = computed(() =>
    this.visible().find((run) => run.id === this.selectedId()),
  );

  protected readonly accent = computed(() => {
    const selected = this.selectedRun();
    if (!selected) return COLORS[0]!;
    return (
      selected.color ??
      COLORS[
        Math.max(
          0,
          this.normalized().findIndex((run) => run.id === selected.id),
        ) % COLORS.length
      ]!
    );
  });

  private readonly load = computed(() => {
    const total = new Float64Array(DAY);
    const sel = new Float64Array(DAY);
    const without = new Float64Array(DAY);
    const selectedId = this.selectedId();
    for (const run of this.visible()) {
      const offset = this.offsetOfRun(run);
      addLoad(total, run, offset, run.peak);
      addLoad(run.id === selectedId ? sel : without, run, offset, run.peak);
    }
    return { total, sel, without };
  });

  protected readonly plan = computed(() => {
    const load = this.load();
    const safeLimit = this.safeLimit();
    let amount = 0;
    let peakIndex = 0;
    for (let minute = 0; minute < DAY; minute += 1) {
      amount += load.total[minute]!;
      if (load.total[minute]! > load.total[peakIndex]!) peakIndex = minute;
    }
    const overRanges: Array<[number, number]> = [];
    for (let minute = 0; minute < DAY; minute += 1) {
      if (load.total[minute]! <= safeLimit) continue;
      const last = overRanges[overRanges.length - 1];
      if (last && last[1] === minute - 1) last[1] = minute;
      else overRanges.push([minute, minute]);
    }
    let overWithout = false;
    for (let minute = 0; minute < DAY; minute += 1) {
      if (load.without[minute]! > safeLimit) {
        overWithout = true;
        break;
      }
    }
    return { amount, peak: load.total[peakIndex]!, peakIndex, overRanges, overWithout };
  });

  protected readonly isOver = computed(() => this.plan().overRanges.length > 0);
  protected readonly peakPct = computed(() =>
    Math.round((this.plan().peak / this.safeLimit()) * 100),
  );
  protected readonly badgeState = computed(() => {
    if (this.isOver()) return "over";
    return this.plan().peak > this.safeLimit() * this.safeBuffer() ? "close" : "ok";
  });
  protected readonly overLabel = computed(() => {
    const plan = this.plan();
    if (!this.isOver()) return "";
    return `${clockOf(plan.overRanges[0]![0] + this.startMin())}–${clockOf(
      plan.overRanges[plan.overRanges.length - 1]![1] + this.startMin() + 1,
    )}`;
  });
  protected readonly badgeText = computed(() =>
    this.isOver()
      ? `Over limit · ${this.overLabel()}`
      : `${this.badgeState() === "close" ? "Close to limit" : "Under limit"} · peak ${this.peakPct()}%`,
  );
  protected readonly movable = computed(() => {
    const nowOffset = this.nowOffset();
    return this.visible().some((run) => nowOffset === null || this.offsetOfRun(run) >= nowOffset);
  });

  protected readonly actualValues = computed(() => {
    const actual = this.actual();
    const nowOffset = this.nowOffset();
    if (!actual || actual.length === 0 || nowOffset === null) return null;
    const values = actual.map((value) => (Number.isFinite(value) && value >= 0 ? value : -1));
    let carry = 0;
    for (let index = 0; index < values.length; index += 1) {
      if (values[index]! < 0) values[index] = carry;
      else carry = values[index]!;
    }
    return values;
  });

  private readonly forecast = computed(() => {
    const actualValues = this.actualValues();
    const nowOffset = this.nowOffset();
    if (!actualValues || nowOffset === null || nowOffset < 30) return null;
    const load = this.load();
    let measured = 0;
    let planned = 0;
    for (
      let minute = Math.max(0, nowOffset - 60);
      minute < Math.min(nowOffset, actualValues.length);
      minute += 1
    ) {
      measured += actualValues[minute]!;
      planned += load.total[minute]!;
    }
    if (planned < 1) return null;
    const ratio = measured / planned;
    let peakIndex = nowOffset;
    for (let minute = nowOffset; minute < DAY; minute += 1) {
      if (load.total[minute]! > load.total[peakIndex]!) peakIndex = minute;
    }
    return { ratio, peak: load.total[peakIndex]! * ratio, at: peakIndex };
  });

  protected readonly fix = computed(() => {
    const selected = this.selectedRun();
    const selectedId = this.selectedId();
    if (!selected || !selectedId) return null;
    const nowOffset = this.nowOffset();
    const plan = this.plan();
    const load = this.load();
    const safeLimit = this.safeLimit();
    const startMin = this.startMin();
    if (nowOffset !== null && this.offsetOfRun(selected) < nowOffset) return null;
    if (plan.overRanges.length === 0 || plan.overWithout) return null;
    const peak = selected.peak;
    const fits = (offset: number) => {
      for (let minute = offset; minute < DAY; minute += 1) {
        const value = loadAt(selected, minute - offset, peak);
        if (value < 1 && minute - offset > 60) return true;
        if (load.without[minute]! + value > safeLimit) return false;
      }
      return true;
    };
    const origin = this.offsetOfRun(selected);
    const earliest = nowOffset ?? 0;
    for (let distance = SAMPLE; distance < DAY; distance += SAMPLE) {
      for (const at of [origin - distance, origin + distance]) {
        if (at >= earliest && at < 1380 && fits(at))
          return { run: selected, at: (at + startMin) % DAY };
      }
    }
    return null;
  });

  private readonly width = computed(() => this.size().width);
  private readonly height = computed(() => this.size().height);
  private readonly samples = computed(() => Math.max(2, Math.round(this.width() / 4) + 1));

  private readonly targets = computed(() => {
    const total = new Float32Array(this.samples());
    const sel = new Float32Array(this.samples());
    const load = this.load();
    const safeLimit = this.safeLimit();
    for (let index = 0; index < this.samples(); index += 1) {
      const minute = minuteAt(index, this.samples());
      total[index] = load.total[minute]! / safeLimit;
      sel[index] = load.sel[minute]! / safeLimit;
    }
    return { total, sel };
  });

  private readonly view = computed(() => {
    const samples = this.samples();
    const shape = this.shape();
    if (shape.total.length === samples) return shape;
    return { total: new Float32Array(samples), sel: new Float32Array(samples) };
  });

  private xAt(index: number): number {
    return (index / (this.samples() - 1)) * this.width();
  }

  private yAt(fraction: number): number {
    return this.height() * (1 - Math.min(HEADROOM, Math.max(0, fraction)) / HEADROOM);
  }

  private readonly measured = computed(() => {
    const values = this.actualValues();
    const nowOffset = this.nowOffset();
    if (!values || nowOffset === null || values.length === 0) return null;
    return values[Math.min(nowOffset, values.length) - 1]! / this.safeLimit();
  });
  private readonly sampleNow = computed(() =>
    this.nowOffset() === null ? -1 : sampleAt(this.nowOffset()!, this.samples()),
  );

  protected readonly displayTotal = computed(() => {
    const view = this.view();
    const measured = this.measured();
    const sampleNow = this.sampleNow();
    if (measured === null || sampleNow < 0) return view.total;
    const adjusted = Float32Array.from(view.total);
    const delta = measured - adjusted[sampleNow]!;
    for (let index = sampleNow; index < this.samples(); index += 1) {
      adjusted[index] = Math.max(
        0,
        adjusted[index]! +
          delta * Math.exp(-(((index - sampleNow) / (this.samples() - 1)) * DAY) / 40),
      );
    }
    return adjusted;
  });

  private curve(values: Float32Array): string {
    if (this.width() === 0) return "";
    const points: Point[] = [];
    for (let index = 0; index < this.samples(); index += 1) {
      points.push([this.xAt(index), this.yAt(values[index] ?? 0)]);
    }
    return curveOf(points);
  }

  protected readonly planCurve = computed(() => this.curve(this.displayTotal()));
  protected readonly selCurve = computed(() => this.curve(this.view().sel));
  protected readonly planArea = computed(() => {
    const path = this.planCurve();
    return path ? `${path} L ${this.width()} ${this.height()} L 0 ${this.height()} Z` : "";
  });
  protected readonly selArea = computed(() => {
    const path = this.selCurve();
    return path ? `${path} L ${this.width()} ${this.height()} L 0 ${this.height()} Z` : "";
  });
  protected readonly limitY = computed(() => this.yAt(1));
  protected readonly bufferY = computed(() => this.yAt(this.safeBuffer()));
  protected readonly nowX = computed(() => {
    const nowOffset = this.nowOffset();
    return nowOffset === null ? null : (nowOffset / DAY) * this.width();
  });

  protected readonly displayPeakIndex = computed(() => {
    const total = this.displayTotal();
    let index = 0;
    for (let at = 1; at < this.samples(); at += 1) {
      if (total[at]! > total[index]!) index = at;
    }
    return index;
  });

  protected readonly displayOver = computed(() => {
    const total = this.displayTotal();
    const samples = this.samples();
    const ranges: Array<{ from: number; left: number; width: number }> = [];
    let current: [number, number] | null = null;
    for (let index = 0; index < samples; index += 1) {
      if (total[index]! <= 1) {
        if (current) {
          ranges.push(this.overRange(current));
          current = null;
        }
        continue;
      }
      if (current && current[1] === index - 1) current[1] = index;
      else {
        if (current) ranges.push(this.overRange(current));
        current = [index, index];
      }
    }
    if (current) ranges.push(this.overRange(current));
    return ranges;
  });

  private overRange([from, to]: [number, number]) {
    const left = this.xAt(Math.max(0, from - 0.5));
    const right = this.xAt(Math.min(this.samples() - 1, to + 0.5));
    return { from, left, width: Math.max(2, right - left) };
  }

  protected readonly actualCurve = computed(() => {
    const values = this.actualValues();
    const nowOffset = this.nowOffset();
    if (!values || nowOffset === null || this.width() === 0) return "";
    const points: Point[] = [];
    const end = sampleAt(Math.min(nowOffset, values.length) - 1, this.samples());
    for (let index = 0; index <= end; index += 1) {
      const minute = Math.min(
        values.length - 1,
        Math.round((index / (this.samples() - 1)) * (DAY - 1)),
      );
      points.push([this.xAt(index), this.yAt((values[minute] ?? 0) / this.safeLimit())]);
    }
    points.push([
      (nowOffset / DAY) * this.width(),
      this.yAt((values[Math.min(nowOffset, values.length) - 1] ?? 0) / this.safeLimit()),
    ]);
    return curveOf(points);
  });

  protected readonly hovered = computed(() => {
    const hover = this.hover();
    const values = this.actualValues();
    const nowOffset = this.nowOffset();
    if (hover === null) return 0;
    if (values && nowOffset !== null && hover < nowOffset) return values[hover] ?? 0;
    return this.load().total[hover] ?? 0;
  });

  protected readonly checkpointInfo = computed(() => {
    const checkpoint = this.checkpoint();
    if (!checkpoint) return null;
    const offset = offsetOf(checkpoint.at, this.startMin());
    return { ...checkpoint, offset, load: this.load().total[offset]! };
  });

  protected readonly axis = computed<AxisEntry[]>(() =>
    Array.from({ length: 8 }, (_, index) => ({
      minute: index * 180,
      label: `${String((this.startHour() + index * 3) % 24).padStart(2, "0")}:00`,
    })),
  );

  protected readonly lanes = computed<LaneView[]>(() => {
    const nowOffset = this.nowOffset();
    const plan = this.plan();
    const selectedId = this.selectedId();
    const editing = this.editing();
    const fresh = this.fresh();
    const leaving = this.leaving();
    const drag = this.drag();
    const width = this.width();
    return this.visible().map((run) => {
      const offset = this.offsetOfRun(run);
      const span = Math.min(durationOf(run), DAY - offset);
      const started = nowOffset !== null && offset < nowOffset;
      const state = started
        ? nowOffset !== null && nowOffset < offset + span
          ? "running"
          : "done"
        : undefined;
      const overSegments = plan.overRanges
        .map(([from, to]): [number, number] => [
          Math.max(from, offset),
          Math.min(to + 1, offset + span),
        ])
        .filter(([from, to]) => to > from)
        .map(([from, to]) => ({
          left: (from - offset) / span,
          width: (to - from) / span,
        }));
      const color =
        run.color ??
        COLORS[
          Math.max(
            0,
            this.normalized().findIndex((item) => item.id === run.id),
          ) % COLORS.length
        ]!;
      return {
        run,
        offset,
        span,
        started,
        state,
        picked: run.id === selectedId,
        editing: editing === run.id,
        fresh: fresh === run.id,
        leaving: leaving.includes(run.id),
        marks: marksOf(run.id),
        color,
        overSegments,
        barStyle: cssText({
          left: `min(${(offset / DAY) * 100}%, calc(100% - 18px))`,
          width: `${(span / DAY) * 100}%`,
        }),
        tight: (span / DAY) * width < 38,
        atText: state === "running" ? "Running" : clockOf(run.at),
        ariaText: `${run.name} starts at ${clockOf(run.at)}, up to ${tokens(run.peak)} tokens a minute${started ? ", already started" : ""}`,
        peakText: tokens(run.peak),
        laneStyle: cssText({ "--k": color }),
      };
    });
  });

  protected readonly resultParts = computed<ResultPart[]>(() => {
    const plan = this.plan();
    const selected = this.selectedRun();
    const fix = this.fix();
    const forecast = this.forecast();
    const checkpointInfo = this.checkpointInfo();
    const startMin = this.startMin();
    if (this.isOver()) {
      if (plan.overWithout) {
        return [
          {
            text: `Over the limit even without ${selected?.name ?? "this run"} – try Spread out, or move another run`,
          },
        ];
      }
      const parts: ResultPart[] = [
        {
          text: `${selected?.name ?? "This run"} takes the day over the limit at ${clockOf(plan.overRanges[0]![0] + startMin)}.`,
        },
      ];
      if (fix) parts.push({ text: ` It fits at ${clockOf(fix.at)}.` });
      return parts;
    }
    if (forecast && Math.abs(forecast.ratio - 1) >= 0.03) {
      return [
        { text: "Today runs " },
        {
          value: `${Math.round(Math.abs(forecast.ratio - 1) * 100)}%`,
          width: 3.9,
        },
        {
          text: ` ${forecast.ratio > 1 ? "above" : "below"} plan – at this pace the peak reaches `,
        },
        {
          value: `${Math.round((forecast.peak / this.safeLimit()) * 100)}%`,
          width: 4.9,
        },
        { text: ` of the limit at ${clockOf(forecast.at + startMin)}` },
      ];
    }
    if (checkpointInfo) {
      if (checkpointInfo.load >= this.safeLimit() / 100) {
        return [
          { value: tokens(checkpointInfo.load), width: 3.9 },
          {
            text: ` / min still running when the ${checkpointInfo.label.toLowerCase()} starts at ${clockOf(checkpointInfo.at)}`,
          },
        ];
      }
      return [
        {
          text: `All quiet by the ${checkpointInfo.label.toLowerCase()} at ${clockOf(checkpointInfo.at)}`,
        },
      ];
    }
    return [{ text: "Stays under the limit all day" }];
  });

  protected readonly rootClass = computed(() => cn("ui-rlpc", this.className()));
  protected readonly rootStyle = computed(() =>
    this.selectedRun() ? cssText({ "--ui-rlpc-accent": this.accent() }) : "",
  );
  protected readonly limitLabelStyle = computed(() => `top: ${this.limitY()}px`);
  protected readonly bufferLabelStyle = computed(() => `top: ${this.bufferY()}px`);
  protected readonly nowQuiet = computed(() => {
    const plan = this.plan();
    const x = this.nowX();
    return plan.peak > 0 && x !== null && Math.abs((plan.peakIndex / DAY) * this.width() - x) < 110;
  });
  protected readonly nowFlagStyle = computed(() => `left: ${this.nowX()}px`);
  protected readonly checkpointQuiet = computed(() => {
    const plan = this.plan();
    const info = this.checkpointInfo();
    if (plan.peak <= 0 || !info) return false;
    return Math.abs(((plan.peakIndex - info.offset) / DAY) * this.width()) < 110;
  });
  protected readonly checkpointFlagStyle = computed(() => {
    const info = this.checkpointInfo();
    return info ? `left: ${(info.offset / DAY) * 100}%` : "";
  });
  protected readonly peakStyle = computed(() => {
    const total = this.displayTotal();
    return cssText({
      left: `${this.xAt(this.displayPeakIndex())}px`,
      top: `${this.yAt(total[this.displayPeakIndex()] ?? 0)}px`,
    });
  });
  protected readonly tipStyle = computed(() => {
    const hover = this.hover();
    const left = `${((hover ?? 0) / DAY) * 100}%`;
    const top = `${this.yAt(this.hovered() / this.safeLimit())}px`;
    return cssText({ left, top });
  });

  constructor() {
    effect(() => {
      this.latestRuns = this.normalized();
    });

    effect((onCleanup) => {
      const width = this.width();
      const samples = this.samples();
      const targets = this.targets();
      if (width === 0) return;
      if (this.anim.total.length !== samples) {
        this.anim = { total: new Float32Array(samples), sel: new Float32Array(samples) };
      }
      const current = this.anim;
      const reduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const canAnimate = !reduced && typeof requestAnimationFrame === "function";
      let frame = 0;
      const step = () => {
        let changed = false;
        for (let index = 0; index < samples; index += 1) {
          for (const key of ["total", "sel"] as const) {
            const target = targets[key][index]!;
            const value = current[key][index]!;
            const delta = target - value;
            if (Math.abs(delta) > 0.0005) {
              current[key][index] = value + delta * 0.2;
              changed = true;
            } else {
              current[key][index] = target;
            }
          }
        }
        this.shape.set({ total: current.total, sel: current.sel });
        if (changed) frame = requestAnimationFrame(step);
      };
      if (canAnimate) {
        frame = requestAnimationFrame(step);
      } else {
        for (let index = 0; index < samples; index += 1) {
          current.total[index] = targets.total[index]!;
          current.sel[index] = targets.sel[index]!;
        }
        this.shape.set({ total: current.total, sel: current.sel });
      }
      onCleanup(() => cancelAnimationFrame(frame));
    });

    afterRenderEffect(() => {
      if (!this.editing()) return;
      this.hostRef()
        ?.nativeElement.querySelector<HTMLInputElement>(".ui-rlpc__editor input")
        ?.focus();
    });

    afterNextRender(() => {
      const chart = this.chartRef()?.nativeElement;
      if (chart) {
        const read = () => {
          const width = chart.clientWidth;
          const height = chart.clientHeight;
          const previous = untracked(this.size);
          if (previous.width === width && previous.height === height) return;
          this.size.set({ width, height });
        };
        read();
        if (typeof ResizeObserver !== "undefined") {
          const observer = new ResizeObserver(read);
          observer.observe(chart);
          this.destroyRef.onDestroy(() => observer.disconnect());
        }
      }
      this.destroyRef.onDestroy(() => {
        for (const timer of this.timers) clearTimeout(timer);
        clearTimeout(this.glideTimer);
      });
    });
  }

  private later(run: () => void, ms: number): void {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
  }

  private glide(): void {
    this.gliding.set(true);
    window.clearTimeout(this.glideTimer);
    this.glideTimer = window.setTimeout(() => this.gliding.set(false), GLIDE_MS);
  }

  private commit(next: PlannedRun[]): void {
    this.latestRuns = next;
    this.runsState.set(next);
  }

  protected select(id: string): void {
    this.picked.set(id);
    this.onSelectedChange.emit(id);
  }

  private place(id: string, offset: number): void {
    const run = this.normalized().find((item) => item.id === id);
    if (!run) return;
    const nowOffset = this.nowOffset();
    const floor = nowOffset === null ? 0 : Math.ceil(nowOffset / SAMPLE) * SAMPLE;
    const at = Math.min(1380, Math.max(floor, Math.round(offset / SAMPLE) * SAMPLE));
    if (this.offsetOfRun(run) === at) return;
    this.commit(
      this.normalized().map((item) =>
        item.id === id ? Object.assign({}, item, { at: (at + this.startMin()) % DAY }) : item,
      ),
    );
  }

  protected edit(id: string): void {
    this.editing.set(id);
  }

  protected closeEditor(restore = true): void {
    const id = this.editing();
    const host = this.hostRef()?.nativeElement;
    const more =
      id && host
        ? [...host.querySelectorAll<HTMLElement>("[data-more]")].find(
            (element) => element.dataset["more"] === id,
          )
        : null;
    this.editing.set(null);
    if (restore && more) window.requestAnimationFrame(() => more.focus());
  }

  protected onEditorChange(open: boolean): void {
    if (!open) this.closeEditor(true);
  }

  protected setStart(run: PlannedRun, value: string): void {
    const parts = value.split(":").map(Number);
    const hours = parts[0];
    const minutes = parts[1];
    if (Number.isFinite(hours) && Number.isFinite(minutes)) {
      this.glide();
      this.place(run.id, offsetOf((hours ?? 0) * 60 + (minutes ?? 0), this.startMin()));
    }
  }

  protected setPeak(id: string, value: string): void {
    this.update(id, { peak: Math.max(1, Number(value) || 1) * 1000 });
  }

  protected setRise(id: string, value: string): void {
    this.update(id, { rise: Math.max(1, Number(value) || 1) });
  }

  protected setHalfLife(id: string, value: string): void {
    this.update(id, { halfLife: Math.max(5, Number(value) || 5) });
  }

  protected spread(): void {
    const normalized = this.normalized();
    const startMin = this.startMin();
    const nowOffset = this.nowOffset();
    const visible = this.visible();
    const positions = new Map(normalized.map((run) => [run.id, run.at]));
    const movable = visible.filter(
      (run) => nowOffset === null || this.offsetOfRun(run) >= nowOffset,
    );
    for (let round = 0; round < 3; round += 1) {
      for (const run of movable) {
        const others = new Float64Array(DAY);
        for (const other of visible) {
          if (other.id === run.id) continue;
          addLoad(
            others,
            other,
            offsetOf(positions.get(other.id) ?? other.at, startMin),
            other.peak,
          );
        }
        const chosen = bestSlot(
          run,
          others,
          nowOffset ?? 0,
          offsetOf(positions.get(run.id) ?? run.at, startMin),
          180,
        );
        positions.set(run.id, (chosen + startMin) % DAY);
      }
    }
    this.glide();
    this.commit(
      normalized.map((run) => Object.assign({}, run, { at: positions.get(run.id) ?? run.at })),
    );
  }

  protected add(): void {
    const startMin = this.startMin();
    const nowOffset = this.nowOffset();
    const safeLimit = this.safeLimit();
    const today = this.today();
    const visible = this.visible();
    const peers = visible.map((run) => run.peak).toSorted((a, b) => a - b);
    const base: PlannedRun = {
      id: `run-${Date.now().toString(36)}`,
      name: "New run",
      at: 0,
      peak: peers[Math.floor(peers.length / 2)] ?? Math.round(safeLimit / 3),
      rise: 40,
      halfLife: 70,
      days: today,
    };
    const from = Math.ceil((nowOffset ?? 0) / 15) * 15;
    const duration = durationOf(base);
    let fit = -1;
    for (let at = from; at <= DAY - duration && fit < 0; at += 15) {
      let ok = true;
      for (let minute = at; minute < at + duration && ok; minute += 1) {
        ok =
          this.load().total[minute]! + loadAt(base, minute - at, base.peak) <=
          safeLimit * this.safeBuffer();
      }
      if (ok) fit = at;
    }
    if (fit < 0) fit = bestSlot(base, this.load().total, from, from);
    const next = { ...base, at: (fit + startMin) % DAY };
    this.glide();
    this.commit([...this.normalized(), next]);
    this.select(next.id);
    this.fresh.set(next.id);
    this.later(() => this.fresh.update((prev) => (prev === next.id ? null : prev)), FRESH_MS);
    this.later(() => this.editing.set(next.id), EDIT_MS);
  }

  protected remove(id: string): void {
    if (this.editing() === id) this.editing.set(null);
    const host = this.hostRef()?.nativeElement;
    const lane = host?.querySelector(`[data-run="${escapeId(id)}"]`);
    const hadFocus = !!lane && lane.contains(document.activeElement);
    this.leaving.update((prev) => [...prev, id]);
    this.later(() => {
      this.leaving.update((prev) => prev.filter((item) => item !== id));
      this.glide();
      this.commit(this.latestRuns.filter((run) => run.id !== id));
      if (hadFocus && host) {
        const ids = this.visible().map((run) => run.id);
        const neighbour = ids[ids.indexOf(id) + 1] ?? ids[ids.indexOf(id) - 1];
        window.requestAnimationFrame(() => {
          (
            host.querySelector<HTMLElement>(
              neighbour ? `[data-run="${escapeId(neighbour)}"] .ui-rlpc__bar` : ".ui-rlpc__add",
            ) ?? host.querySelector<HTMLElement>(".ui-rlpc__add")
          )?.focus();
        });
      }
    }, LEAVE_MS);
  }

  private update(id: string, patch: Partial<PlannedRun>): void {
    this.commit(
      this.latestRuns.map((run) => (run.id === id ? Object.assign({}, run, patch) : run)),
    );
  }

  private pointerMinute(clientX: number): number {
    const track = this.trackRef()?.nativeElement;
    const box = track?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return ((clientX - box.left) / box.width) * DAY;
  }

  protected startDrag(event: PointerEvent, run: PlannedRun): void {
    this.select(run.id);
    const nowOffset = this.nowOffset();
    if (nowOffset !== null && this.offsetOfRun(run) < nowOffset) return;
    this.dragState = {
      id: run.id,
      offset: this.pointerMinute(event.clientX) - this.offsetOfRun(run),
    };
    this.drag.set(run.id);
    event.currentTarget instanceof Element &&
      event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  private dragState: { id: string; offset: number } | null = null;

  protected moveDrag(event: PointerEvent): void {
    if (!this.dragState) return;
    this.place(this.dragState.id, this.pointerMinute(event.clientX) - this.dragState.offset);
  }

  protected endDrag(): void {
    this.dragState = null;
    this.drag.set(null);
  }

  protected keyBar(event: KeyboardEvent, run: PlannedRun): void {
    const nowOffset = this.nowOffset();
    if (nowOffset !== null && this.offsetOfRun(run) < nowOffset) return;
    const offset = this.offsetOfRun(run);
    const step = event.shiftKey ? 60 : 15;
    const key = event.key;
    if (key === "Enter") {
      event.preventDefault();
      this.editing.set(run.id);
      return;
    }
    if (key === "Delete" || key === "Backspace") {
      event.preventDefault();
      this.remove(run.id);
      return;
    }
    let at: number | null = null;
    if (key === "ArrowRight" || key === "ArrowUp") at = offset + step;
    else if (key === "ArrowLeft" || key === "ArrowDown") at = offset - step;
    else if (key === "PageUp") at = offset + 60;
    else if (key === "PageDown") at = offset - 60;
    else if (key === "Home") at = 0;
    else if (key === "End") at = DAY;
    if (at === null) return;
    event.preventDefault();
    this.select(run.id);
    this.place(run.id, at);
  }

  protected applyFix(fix: { run: PlannedRun; at: number }): void {
    this.glide();
    this.place(fix.run.id, offsetOf(fix.at, this.startMin()));
  }

  protected chartMove(event: PointerEvent): void {
    if (this.dragState) {
      this.hover.set(null);
      return;
    }
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    const minute = Math.floor(share * DAY);
    this.hover.set(share >= 0 && share < 1 ? minute : null);
  }

  protected tokens(value: number): string {
    return tokens(value);
  }

  protected clockOf(minute: number): string {
    return clockOf(minute);
  }
}
