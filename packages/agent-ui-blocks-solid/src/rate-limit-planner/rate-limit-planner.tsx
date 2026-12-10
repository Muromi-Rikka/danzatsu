import {
  For,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/rate-limit-planner/rate-limit-planner.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";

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

export function RateLimitPlanner(props: RateLimitPlannerProps) {
  const uid = createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "");
  const safeLimit = () => (Number.isFinite(props.limit) && props.limit > 0 ? props.limit : 1);
  const safeBuffer = () =>
    Math.min(1, Math.max(0.1, sane(props.buffer ?? DEFAULT_BUFFER, DEFAULT_BUFFER)));
  const startMin = () => sane(props.startHour ?? 6, 6) * 60;
  const today = (): Today => props.today ?? "weekdays";
  const title = () => props.title ?? "Rate limit";
  const offsetOfRun = (run: PlannedRun) => offsetOf(run.at, startMin());

  const [internal, setInternal] = createSignal<PlannedRun[]>(
    untrack(() => props.defaultRuns ?? NO_RUNS),
  );
  const [picked, setPicked] = createSignal<string | undefined>(undefined);
  const [editing, setEditing] = createSignal<string | null>(null);
  const [fresh, setFresh] = createSignal<string | null>(null);
  const [leaving, setLeaving] = createSignal<string[]>([]);
  const [gliding, setGliding] = createSignal(false);
  const [drag, setDrag] = createSignal<string | null>(null);
  const [hover, setHover] = createSignal<number | null>(null);
  const [size, setSize] = createSignal({ width: 0, height: 0 });
  const [shape, setShape] = createSignal<{ total: Float32Array; sel: Float32Array }>({
    total: new Float32Array(0),
    sel: new Float32Array(0),
  });

  let host: HTMLDivElement | undefined;
  let chart: HTMLDivElement | undefined;
  let track: HTMLDivElement | undefined;
  let editor: HTMLDivElement | undefined;
  let dragRef: { id: string; offset: number } | null = null;
  let glideTimer = 0;
  let anim: { total: Float32Array; sel: Float32Array } = {
    total: new Float32Array(0),
    sel: new Float32Array(0),
  };
  const timers = new Set<number>();
  let latestRuns: PlannedRun[] = [];

  function later(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  }

  const runs = () => props.runs ?? internal();
  const normalized = createMemo(() => runs().map(normalizeRun));
  const visible = createMemo(() => normalized().filter((run) => startsWithin(run, today())));

  createEffect(
    () => normalized(),
    (next) => {
      latestRuns = next;
    },
  );

  const nowOffset = () => (props.now === undefined ? null : offsetOf(props.now, startMin()));
  const choice = () => props.selected ?? picked();
  const fallback = () =>
    visible().find((run) => nowOffset() === null || offsetOfRun(run) >= nowOffset()!) ??
    visible()[0];
  const selectedId = () => {
    const candidate = choice();
    return visible().some((run) => run.id === candidate) ? candidate : fallback()?.id;
  };
  const selectedRun = () => visible().find((run) => run.id === selectedId());
  const accent = () => {
    const run = selectedRun();
    if (!run) return COLORS[0]!;
    return (
      run.color ??
      COLORS[
        Math.max(
          0,
          normalized().findIndex((item) => item.id === run.id),
        ) % COLORS.length
      ]!
    );
  };

  const load = createMemo(() => {
    const total = new Float64Array(DAY);
    const sel = new Float64Array(DAY);
    const without = new Float64Array(DAY);
    for (const run of visible()) {
      const offset = offsetOfRun(run);
      addLoad(total, run, offset, run.peak);
      addLoad(run.id === selectedId() ? sel : without, run, offset, run.peak);
    }
    return { total, sel, without };
  });

  const plan = createMemo(() => {
    let amount = 0;
    let peakIndex = 0;
    for (let minute = 0; minute < DAY; minute += 1) {
      amount += load().total[minute]!;
      if (load().total[minute]! > load().total[peakIndex]!) peakIndex = minute;
    }
    const overRanges: Array<[number, number]> = [];
    for (let minute = 0; minute < DAY; minute += 1) {
      if (load().total[minute]! <= safeLimit()) continue;
      const last = overRanges[overRanges.length - 1];
      if (last && last[1] === minute - 1) last[1] = minute;
      else overRanges.push([minute, minute]);
    }
    const overWithout = (() => {
      for (let minute = 0; minute < DAY; minute += 1) {
        if (load().without[minute]! > safeLimit()) return true;
      }
      return false;
    })();
    return { amount, peak: load().total[peakIndex]!, peakIndex, overRanges, overWithout };
  });

  const isOver = () => plan().overRanges.length > 0;
  const isClose = () => !isOver() && plan().peak > safeLimit() * safeBuffer();
  const peakPct = () => Math.round((plan().peak / safeLimit()) * 100);

  const actualValues = createMemo(() => {
    const values = props.actual;
    if (!values || values.length === 0 || nowOffset() === null) return null;
    const list = values.map((value) => (Number.isFinite(value) && value >= 0 ? value : -1));
    let carry = 0;
    for (let index = 0; index < list.length; index += 1) {
      if (list[index]! < 0) list[index] = carry;
      else carry = list[index]!;
    }
    return list;
  });

  const forecast = createMemo(() => {
    const measuredValues = actualValues();
    const at = nowOffset();
    if (!measuredValues || at === null || at < 30) return null;
    let measured = 0;
    let planned = 0;
    for (
      let minute = Math.max(0, at - 60);
      minute < Math.min(at, measuredValues.length);
      minute += 1
    ) {
      measured += measuredValues[minute]!;
      planned += load().total[minute]!;
    }
    if (planned < 1) return null;
    const ratio = measured / planned;
    let peakIndex = at;
    for (let minute = at; minute < DAY; minute += 1) {
      if (load().total[minute]! > load().total[peakIndex]!) peakIndex = minute;
    }
    return { ratio, peak: load().total[peakIndex]! * ratio, at: peakIndex };
  });

  const fix = createMemo(() => {
    const run = selectedRun();
    if (!run || !selectedId()) return null;
    const at = nowOffset();
    if (at !== null && offsetOfRun(run) < at) return null;
    if (plan().overRanges.length === 0 || plan().overWithout) return null;
    const peak = run.peak;
    const fits = (offset: number) => {
      for (let minute = offset; minute < DAY; minute += 1) {
        const value = loadAt(run, minute - offset, peak);
        if (value < 1 && minute - offset > 60) return true;
        if (load().without[minute]! + value > safeLimit()) return false;
      }
      return true;
    };
    const origin = offsetOfRun(run);
    const earliest = at ?? 0;
    for (let distance = SAMPLE; distance < DAY; distance += SAMPLE) {
      for (const candidate of [origin - distance, origin + distance]) {
        if (candidate >= earliest && candidate < 1380 && fits(candidate))
          return { run, at: (candidate + startMin()) % DAY };
      }
    }
    return null;
  });

  onSettled(() => {
    const node = chart;
    if (node) {
      const read = () => {
        const width = node.clientWidth;
        const height = node.clientHeight;
        setSize((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height },
        );
      };
      read();
      const observer = new ResizeObserver(read);
      observer.observe(node);
      return () => observer.disconnect();
    }
    return undefined;
  });

  onSettled(() => () => {
    window.clearTimeout(glideTimer);
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
  });

  function glide(): void {
    setGliding(true);
    window.clearTimeout(glideTimer);
    glideTimer = window.setTimeout(() => setGliding(false), GLIDE_MS);
  }

  function commit(next: PlannedRun[]): void {
    latestRuns = next;
    if (props.runs === undefined) setInternal(() => next);
    props.onRunsChange?.(next);
  }

  function select(id: string): void {
    setPicked(id);
    props.onSelectedChange?.(id);
  }

  function place(id: string, offset: number): void {
    const run = normalized().find((item) => item.id === id);
    if (!run) return;
    const now = nowOffset();
    const floor = now === null ? 0 : Math.ceil(now / SAMPLE) * SAMPLE;
    const at = Math.min(1380, Math.max(floor, Math.round(offset / SAMPLE) * SAMPLE));
    if (offsetOfRun(run) === at) return;
    commit(
      normalized().map((item) =>
        item.id === id ? Object.assign({}, item, { at: (at + startMin()) % DAY }) : item,
      ),
    );
  }

  function closeEditor(restore = true): void {
    const id = editing();
    const more = id
      ? editor
          ?.closest(".ui-rlpc")
          ?.querySelector<HTMLButtonElement>(`[data-more="${CSS.escape(id)}"]`)
      : null;
    setEditing(null);
    if (restore && more) window.requestAnimationFrame(() => more.focus());
  }

  createEffect(
    () => editing(),
    (id) => {
      if (!id) return;
      queueMicrotask(() => {
        editor?.querySelector("input")?.focus();
      });
    },
  );

  function spread(): void {
    const positions = new Map(normalized().map((run) => [run.id, run.at]));
    const now = nowOffset();
    const movable = visible().filter((run) => now === null || offsetOfRun(run) >= now);
    for (let round = 0; round < 3; round += 1) {
      for (const run of movable) {
        const others = new Float64Array(DAY);
        for (const other of visible()) {
          if (other.id === run.id) continue;
          addLoad(
            others,
            other,
            offsetOf(positions.get(other.id) ?? other.at, startMin()),
            other.peak,
          );
        }
        const chosen = bestSlot(
          run,
          others,
          nowOffset() ?? 0,
          offsetOf(positions.get(run.id) ?? run.at, startMin()),
          180,
        );
        positions.set(run.id, (chosen + startMin()) % DAY);
      }
    }
    glide();
    commit(
      normalized().map((run) => Object.assign({}, run, { at: positions.get(run.id) ?? run.at })),
    );
  }

  function add(): void {
    const peaks = visible()
      .map((run) => run.peak)
      .toSorted((a, b) => a - b);
    const base: PlannedRun = {
      id: `run-${Date.now().toString(36)}`,
      name: "New run",
      at: 0,
      peak: peaks[Math.floor(peaks.length / 2)] ?? Math.round(safeLimit() / 3),
      rise: 40,
      halfLife: 70,
      days: today(),
    };
    const from = Math.ceil((nowOffset() ?? 0) / 15) * 15;
    const duration = durationOf(base);
    let fit = -1;
    for (let at = from; at <= DAY - duration && fit < 0; at += 15) {
      let ok = true;
      for (let minute = at; minute < at + duration && ok; minute += 1) {
        ok =
          load().total[minute]! + loadAt(base, minute - at, base.peak) <=
          safeLimit() * safeBuffer();
      }
      if (ok) fit = at;
    }
    if (fit < 0) fit = bestSlot(base, load().total, from, from);
    const next = { ...base, at: (fit + startMin()) % DAY };
    glide();
    commit([...normalized(), next]);
    select(next.id);
    setFresh(next.id);
    later(() => setFresh((prev) => (prev === next.id ? null : prev)), FRESH_MS);
    later(() => setEditing(next.id), EDIT_MS);
  }

  function remove(id: string): void {
    if (editing() === id) setEditing(null);
    const lane = host?.querySelector(`[data-run="${CSS.escape(id)}"]`);
    const hadFocus = Boolean(lane) && lane!.contains(document.activeElement);
    setLeaving((prev) => [...prev, id]);
    later(() => {
      setLeaving((prev) => prev.filter((item) => item !== id));
      glide();
      commit(latestRuns.filter((run) => run.id !== id));
      if (hadFocus && host) {
        const ids = visible().map((run) => run.id);
        const neighbour = ids[ids.indexOf(id) + 1] ?? ids[ids.indexOf(id) - 1];
        window.requestAnimationFrame(() => {
          (
            host!.querySelector<HTMLElement>(
              neighbour ? `[data-run="${CSS.escape(neighbour)}"] .ui-rlpc__bar` : ".ui-rlpc__add",
            ) ?? host!.querySelector<HTMLElement>(".ui-rlpc__add")
          )?.focus();
        });
      }
    }, LEAVE_MS);
  }

  function update(id: string, patch: Partial<PlannedRun>): void {
    commit(latestRuns.map((run) => (run.id === id ? Object.assign({}, run, patch) : run)));
  }

  function pointerMinute(clientX: number): number {
    const box = track?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return ((clientX - box.left) / box.width) * DAY;
  }

  function startDrag(
    event: PointerEvent & { currentTarget: HTMLButtonElement },
    run: PlannedRun,
  ): void {
    select(run.id);
    const now = nowOffset();
    if (now !== null && offsetOfRun(run) < now) return;
    dragRef = { id: run.id, offset: pointerMinute(event.clientX) - offsetOfRun(run) };
    setDrag(run.id);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent & { currentTarget: HTMLButtonElement }): void {
    const state = dragRef;
    if (!state) return;
    place(state.id, pointerMinute(event.clientX) - state.offset);
  }

  function endDrag(): void {
    dragRef = null;
    setDrag(null);
  }

  function keyBar(
    event: KeyboardEvent & { currentTarget: HTMLButtonElement },
    run: PlannedRun,
  ): void {
    const now = nowOffset();
    if (now !== null && offsetOfRun(run) < now) return;
    const offset = offsetOfRun(run);
    const step = event.shiftKey ? 60 : 15;
    const key = event.key;
    if (key === "Enter") {
      event.preventDefault();
      setEditing(run.id);
      return;
    }
    if (key === "Delete" || key === "Backspace") {
      event.preventDefault();
      remove(run.id);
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
    select(run.id);
    place(run.id, at);
  }

  const width = () => size().width;
  const height = () => size().height;
  const samples = () => Math.max(2, Math.round(width() / 4) + 1);

  const targets = createMemo(() => {
    const count = samples();
    const total = new Float32Array(count);
    const sel = new Float32Array(count);
    for (let index = 0; index < count; index += 1) {
      const minute = minuteAt(index, count);
      total[index] = load().total[minute]! / safeLimit();
      sel[index] = load().sel[minute]! / safeLimit();
    }
    return { total, sel };
  });

  createEffect(
    () => [targets(), samples(), width()] as const,
    ([next, count, measuredWidth]) => {
      if (measuredWidth === 0) return undefined;
      let current = anim;
      if (current.total.length !== count) {
        current = {
          total: new Float32Array(count),
          sel: new Float32Array(count),
        };
        anim = current;
      }
      const reduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const canAnimate = !reduced && typeof requestAnimationFrame === "function";
      let frame = 0;
      const step = () => {
        let changed = false;
        for (let index = 0; index < count; index += 1) {
          for (const key of ["total", "sel"] as const) {
            const target = next[key][index]!;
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
        setShape({ total: current.total, sel: current.sel });
        if (changed) frame = requestAnimationFrame(step);
      };
      if (canAnimate) {
        frame = requestAnimationFrame(step);
      } else {
        for (let index = 0; index < count; index += 1) {
          current.total[index] = next.total[index]!;
          current.sel[index] = next.sel[index]!;
        }
        setShape({ total: current.total, sel: current.sel });
      }
      return () => cancelAnimationFrame(frame);
    },
  );

  const zeroShape = createMemo(() => ({
    total: new Float32Array(samples()),
    sel: new Float32Array(samples()),
  }));
  const view = createMemo(() => (shape().total.length === samples() ? shape() : zeroShape()));

  const xAt = (index: number) => (index / (samples() - 1)) * width();
  const yAt = (fraction: number) =>
    height() * (1 - Math.min(HEADROOM, Math.max(0, fraction)) / HEADROOM);

  const measured = createMemo(() => {
    const values = actualValues();
    const now = nowOffset();
    return values && now !== null && values.length > 0
      ? values[Math.min(now, values.length) - 1]! / safeLimit()
      : null;
  });
  const sampleNow = () => (nowOffset() === null ? -1 : sampleAt(nowOffset()!, samples()));

  const displayTotal = createMemo(() => {
    const values = view().total;
    const at = sampleNow();
    const seen = measured();
    if (seen === null || at < 0) return values;
    const adjusted = Float32Array.from(values);
    const delta = seen - adjusted[at]!;
    for (let index = at; index < samples(); index += 1) {
      adjusted[index] = Math.max(
        0,
        adjusted[index]! + delta * Math.exp(-(((index - at) / (samples() - 1)) * DAY) / 40),
      );
    }
    return adjusted;
  });

  function curve(values: Float32Array): string {
    if (width() === 0) return "";
    const points: Point[] = [];
    for (let index = 0; index < samples(); index += 1) {
      points.push([xAt(index), yAt(values[index] ?? 0)]);
    }
    return curveOf(points);
  }

  const planCurve = createMemo(() => curve(displayTotal()));
  const selCurve = createMemo(() => curve(view().sel));
  const areaOf = (path: string) =>
    path ? `${path} L ${width()} ${height()} L 0 ${height()} Z` : "";
  const planArea = createMemo(() => areaOf(planCurve()));
  const selArea = createMemo(() => areaOf(selCurve()));
  const limitY = () => yAt(1);
  const bufferY = () => yAt(safeBuffer());
  const nowX = () => (nowOffset() === null ? null : (nowOffset()! / DAY) * width());

  const displayPeakIndex = createMemo(() => {
    const values = displayTotal();
    let peak = 0;
    for (let index = 1; index < samples(); index += 1) {
      if (values[index]! > values[peak]!) peak = index;
    }
    return peak;
  });

  const displayOver = createMemo(() => {
    const values = displayTotal();
    const ranges: Array<[number, number]> = [];
    for (let index = 0; index < samples(); index += 1) {
      if (values[index]! <= 1) continue;
      const last = ranges[ranges.length - 1];
      if (last && last[1] === index - 1) last[1] = index;
      else ranges.push([index, index]);
    }
    return ranges;
  });

  const actualCurve = createMemo(() => {
    const values = actualValues();
    const now = nowOffset();
    if (!values || now === null || width() === 0) return "";
    const points: Point[] = [];
    const end = sampleAt(Math.min(now, values.length) - 1, samples());
    for (let index = 0; index <= end; index += 1) {
      const minute = Math.min(values.length - 1, Math.round((index / (samples() - 1)) * (DAY - 1)));
      points.push([xAt(index), yAt((values[minute] ?? 0) / safeLimit())]);
    }
    points.push([
      (now / DAY) * width(),
      yAt((values[Math.min(now, values.length) - 1] ?? 0) / safeLimit()),
    ]);
    return curveOf(points);
  });

  const hovered = createMemo(() => {
    const minute = hover();
    if (minute === null) return 0;
    const values = actualValues();
    const now = nowOffset();
    return values && now !== null && minute < now
      ? (values[minute] ?? 0)
      : (load().total[minute] ?? 0);
  });

  const checkpointInfo = createMemo(() => {
    const checkpoint = props.checkpoint;
    if (!checkpoint) return null;
    const offset = offsetOf(checkpoint.at, startMin());
    return {
      ...checkpoint,
      offset,
      load: load().total[offset]!,
    };
  });

  const axis = createMemo(() =>
    Array.from({ length: 8 }, (_, index) => ({
      minute: index * 180,
      label: `${String(((props.startHour ?? 6) + index * 3) % 24).padStart(2, "0")}:00`,
    })),
  );

  const overLabel = () =>
    isOver()
      ? `${clockOf(plan().overRanges[0]![0] + startMin())}–${clockOf(
          plan().overRanges[plan().overRanges.length - 1]![1] + startMin() + 1,
        )}`
      : "";

  const result = (): JSX.Element => {
    if (isOver()) {
      if (plan().overWithout) {
        return (
          <>
            Over the limit even without {selectedRun()?.name ?? "this run"} – try Spread out, or
            move another run
          </>
        );
      }
      const fixAt = fix();
      return (
        <>
          {selectedRun()?.name ?? "This run"} takes the day over the limit at{" "}
          {clockOf(plan().overRanges[0]![0] + startMin())}.
          {fixAt ? ` It fits at ${clockOf(fixAt.at)}.` : null}
        </>
      );
    }
    const pace = forecast();
    if (pace && Math.abs(pace.ratio - 1) >= 0.03) {
      return (
        <>
          Today runs <Num value={`${Math.round(Math.abs(pace.ratio - 1) * 100)}%`} width={3.9} />{" "}
          {pace.ratio > 1 ? "above" : "below"} plan – at this pace the peak reaches{" "}
          <Num value={`${Math.round((pace.peak / safeLimit()) * 100)}%`} width={4.9} /> of the limit
          at {clockOf(pace.at + startMin())}
        </>
      );
    }
    const checkpoint = checkpointInfo();
    if (checkpoint) {
      if (checkpoint.load >= safeLimit() / 100) {
        return (
          <>
            <Num value={tokens(checkpoint.load)} width={3.9} /> / min still running when the{" "}
            {checkpoint.label.toLowerCase()} starts at {clockOf(checkpoint.at)}
          </>
        );
      }
      return (
        <>
          All quiet by the {checkpoint.label.toLowerCase()} at {clockOf(checkpoint.at)}
        </>
      );
    }
    return <>Stays under the limit all day</>;
  };

  return (
    <div
      ref={(node) => {
        host = node;
      }}
      class={cn("ui-rlpc", props.className)}
      data-over={isOver() ? "" : undefined}
      data-gliding={gliding() ? "" : undefined}
      style={selectedRun() ? withVars({ "--ui-rlpc-accent": accent() }) : undefined}
    >
      <header class="ui-rlpc__head">
        <div class="ui-rlpc__heading">
          <h3 class="ui-rlpc__title">{title()}</h3>
          <p class="ui-rlpc__sub">
            {visible().length} {visible().length === 1 ? "run" : "runs"} · {tokens(plan().amount)}{" "}
            tokens · {tokens(safeLimit())} / min
          </p>
        </div>
        <div class="ui-rlpc__head-end">
          <span class="ui-rlpc__badge" data-state={isOver() ? "over" : isClose() ? "close" : "ok"}>
            {isOver()
              ? `Over limit · ${overLabel()}`
              : `${isClose() ? "Close to limit" : "Under limit"} · peak ${peakPct()}%`}
          </span>
          <Button
            unstyled
            type="button"
            class="ui-rlpc__btn"
            onClick={spread}
            disabled={
              !visible().some((run) => nowOffset() === null || offsetOfRun(run) >= nowOffset()!)
            }
          >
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
          </Button>
        </div>
      </header>

      <div class="ui-rlpc__body">
        <div class="ui-rlpc__row ui-rlpc__row--chart">
          <div class="ui-rlpc__scale" aria-hidden="true">
            <span data-limit="" style={{ top: `${limitY()}px` }}>
              {tokens(safeLimit())}
            </span>
            <span style={{ top: `${bufferY()}px` }}>{tokens(safeLimit() * safeBuffer())}</span>
          </div>
          <div
            ref={(node) => {
              chart = node;
            }}
            class="ui-rlpc__chart"
            onPointerMove={(event) => {
              if (dragRef) {
                setHover(null);
                return;
              }
              const box = event.currentTarget.getBoundingClientRect();
              const share = (event.clientX - box.left) / box.width;
              const minute = Math.floor(share * DAY);
              setHover(share >= 0 && share < 1 ? minute : null);
            }}
            onPointerLeave={() => setHover(null)}
          >
            <svg class="ui-rlpc__svg" width={width()} height={height()} aria-hidden="true">
              <defs>
                <linearGradient id={`${uid}-gray`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-rlpc__stop-gray"></stop>
                  <stop offset="1" class="ui-rlpc__stop-gray" stop-opacity="0"></stop>
                </linearGradient>
                <linearGradient id={`${uid}-blue`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" class="ui-rlpc__stop-blue"></stop>
                  <stop offset="1" class="ui-rlpc__stop-blue" stop-opacity="0"></stop>
                </linearGradient>
                <pattern
                  id={`${uid}-hatch`}
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect class="ui-rlpc__hatch-bg" width="6" height="6"></rect>
                  <line class="ui-rlpc__hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                </pattern>
                <clipPath id={`${uid}-over`}>
                  <rect x="0" y="0" width={width()} height={Math.max(0, limitY())}></rect>
                </clipPath>
                <clipPath id={`${uid}-future`}>
                  <rect
                    x={nowX() ?? 0}
                    y="-20"
                    width={Math.max(0, width() - (nowX() ?? 0))}
                    height={height() + 40}
                  ></rect>
                </clipPath>
              </defs>
              <line
                class="ui-rlpc__buffer"
                x1="0"
                x2={width()}
                y1={Math.round(bufferY()) + 0.5}
                y2={Math.round(bufferY()) + 0.5}
              ></line>
              <For each={displayOver()}>
                {([from, to]) => {
                  const left = xAt(Math.max(0, from - 0.5));
                  const right = xAt(Math.min(samples() - 1, to + 0.5));
                  return (
                    <rect
                      fill={`url(#${uid}-hatch)`}
                      x={left}
                      y="0"
                      width={Math.max(2, right - left)}
                      height={height()}
                    ></rect>
                  );
                }}
              </For>
              {planArea() ? (
                <path
                  d={planArea()}
                  fill={`url(#${uid}-gray)`}
                  clip-path={actualValues() ? `url(#${uid}-future)` : undefined}
                ></path>
              ) : null}
              {selArea() ? <path d={selArea()} fill={`url(#${uid}-blue)`}></path> : null}
              <line class="ui-rlpc__limit" x1="0" x2={width()} y1={limitY()} y2={limitY()}></line>
              {planCurve() ? (
                <path
                  class="ui-rlpc__line"
                  data-plan={actualValues() ? "" : undefined}
                  d={planCurve()}
                  clip-path={actualValues() ? `url(#${uid}-future)` : undefined}
                ></path>
              ) : null}
              {actualCurve() ? (
                <path class="ui-rlpc__line" data-actual="" d={actualCurve()}></path>
              ) : null}
              {selCurve() ? <path class="ui-rlpc__line" data-sel="" d={selCurve()}></path> : null}
              {planCurve() ? (
                <path
                  class="ui-rlpc__line"
                  data-over=""
                  d={planCurve()}
                  clip-path={`url(#${uid}-over)`}
                ></path>
              ) : null}
              {checkpointInfo() ? (
                <line
                  class="ui-rlpc__checkpoint"
                  x1={(checkpointInfo()!.offset / DAY) * width()}
                  x2={(checkpointInfo()!.offset / DAY) * width()}
                  y1="0"
                  y2={height()}
                ></line>
              ) : null}
              {nowX() !== null ? (
                <line class="ui-rlpc__now" x1={nowX()!} x2={nowX()!} y1="0" y2={height()}></line>
              ) : null}
              {hover() !== null ? (
                <line
                  class="ui-rlpc__guide"
                  x1={(hover()! / DAY) * width()}
                  x2={(hover()! / DAY) * width()}
                  y1="0"
                  y2={height()}
                ></line>
              ) : null}
            </svg>
            {nowX() !== null ? (
              <span
                class="ui-rlpc__flag"
                data-now=""
                data-quiet={
                  plan().peak > 0 && Math.abs((plan().peakIndex / DAY) * width() - nowX()!) < 110
                    ? ""
                    : undefined
                }
                style={{ left: `${nowX()}px` }}
                aria-hidden="true"
              >
                {`Now ${clockOf(props.now ?? 0)}`}
              </span>
            ) : null}
            {checkpointInfo() ? (
              <span
                class="ui-rlpc__flag"
                data-side={
                  (checkpointInfo()!.offset / DAY) * width() + 170 > width() ? "left" : undefined
                }
                data-quiet={
                  plan().peak > 0 &&
                  Math.abs(((plan().peakIndex - checkpointInfo()!.offset) / DAY) * width()) < 110
                    ? ""
                    : undefined
                }
                style={{ left: `${(checkpointInfo()!.offset / DAY) * 100}%` }}
                aria-hidden="true"
              >
                {`${checkpointInfo()!.label} ${clockOf(checkpointInfo()!.at)}`}
              </span>
            ) : null}
            {plan().peak > 0 ? (
              <span
                class="ui-rlpc__peak"
                data-over={displayTotal()[displayPeakIndex()]! > 1 ? "" : undefined}
                data-side={displayPeakIndex() > (samples() - 1) * 0.72 ? "left" : undefined}
                style={{
                  left: `${xAt(displayPeakIndex())}px`,
                  top: `${yAt(displayTotal()[displayPeakIndex()] ?? 0)}px`,
                }}
                aria-hidden="true"
              >
                <i></i>
                <b>{`Peak ${tokens(plan().peak)} · ${clockOf(plan().peakIndex + startMin())}`}</b>
              </span>
            ) : null}
            {hover() !== null ? (
              <span
                class="ui-rlpc__tip"
                data-side={hover()! > DAY * 0.72 ? "left" : undefined}
                style={{
                  left: `${(hover()! / DAY) * 100}%`,
                  top: `${yAt(hovered() / safeLimit())}px`,
                }}
                aria-hidden="true"
              >
                {`${clockOf(hover()! + startMin())} · ${tokens(hovered())} / min${
                  actualValues() && nowOffset() !== null && hover()! < nowOffset()!
                    ? " measured"
                    : ""
                }`}
              </span>
            ) : null}
          </div>
        </div>

        <div class="ui-rlpc__row ui-rlpc__row--axis" aria-hidden="true">
          <span></span>
          <div class="ui-rlpc__axis">
            <For each={axis()} keyed={(entry) => entry.minute}>
              {(entry) => (
                <span style={{ left: `${(entry().minute / DAY) * 100}%` }}>{entry().label}</span>
              )}
            </For>
          </div>
        </div>

        <div class="ui-rlpc__lanes" role="group" aria-label="Scheduled runs">
          <div
            ref={(node) => {
              track = node;
            }}
            class="ui-rlpc__lanes-track"
            aria-hidden="true"
          >
            <For each={axis().slice(1)} keyed={(entry) => entry.minute}>
              {(entry) => (
                <i class="ui-rlpc__vline" style={{ left: `${(entry().minute / DAY) * 100}%` }}></i>
              )}
            </For>
            {checkpointInfo() ? (
              <i
                class="ui-rlpc__vline"
                data-dashed=""
                style={{ left: `${(checkpointInfo()!.offset / DAY) * 100}%` }}
              ></i>
            ) : null}
            {nowOffset() !== null ? (
              <i
                class="ui-rlpc__vline"
                data-now=""
                style={{ left: `${(nowOffset()! / DAY) * 100}%` }}
              ></i>
            ) : null}
          </div>

          <For each={visible()} keyed={(run) => run.id}>
            {(run) => {
              const offset = () => offsetOfRun(run());
              const span = () => Math.min(durationOf(run()), DAY - offset());
              const started = () => nowOffset() !== null && offset() < nowOffset()!;
              const laneState = () => {
                if (!started()) return undefined;
                return nowOffset() !== null && nowOffset()! < offset() + span()
                  ? "running"
                  : "done";
              };
              const isPicked = () => run().id === selectedId();
              const isEditing = () => editing() === run().id;
              const marks = createMemo(() => marksOf(run().id));
              const overSegments = createMemo(() =>
                plan()
                  .overRanges.map(([from, to]): [number, number] => [
                    Math.max(from, offset()),
                    Math.min(to + 1, offset() + span()),
                  ])
                  .filter(([from, to]) => to > from)
                  .map(([from, to]) => ({
                    left: (from - offset()) / span(),
                    width: (to - from) / span(),
                  })),
              );
              const color = createMemo(() => {
                const own = run().color;
                if (own) return own;
                return COLORS[
                  Math.max(
                    0,
                    normalized().findIndex((item) => item.id === run().id),
                  ) % COLORS.length
                ]!;
              });
              return (
                <div
                  class="ui-rlpc__row ui-rlpc__lane"
                  data-on={isPicked() ? "" : undefined}
                  data-state={laneState()}
                  data-fresh={fresh() === run().id ? "" : undefined}
                  data-leaving={leaving().includes(run().id) ? "" : undefined}
                  data-editing={isEditing() ? "" : undefined}
                  data-run={run().id}
                  style={withVars({ "--k": color() })}
                  onPointerDown={() => select(run().id)}
                >
                  <div class="ui-rlpc__who">
                    <span class="ui-rlpc__mark" aria-hidden="true">
                      <For each={marks()}>{(on) => <i data-on={on ? "" : undefined}></i>}</For>
                    </span>
                    <span class="ui-rlpc__name" title={run().name}>
                      {run().name}
                    </span>
                    <span class="ui-rlpc__at">
                      {laneState() === "running" ? "Running" : clockOf(run().at)}
                    </span>
                  </div>
                  <div class="ui-rlpc__slot">
                    <Button
                      unstyled
                      type="button"
                      role="slider"
                      class="ui-rlpc__bar"
                      data-on={isPicked() ? "" : undefined}
                      data-state={laneState()}
                      data-drag={drag() === run().id ? "" : undefined}
                      data-tight={(span() / DAY) * width() < 38 ? "" : undefined}
                      aria-label={run().name}
                      aria-valuemin={nowOffset() ?? 0}
                      aria-valuemax={1380}
                      aria-valuenow={offset()}
                      aria-valuetext={`${run().name} starts at ${clockOf(run().at)}, up to ${tokens(
                        run().peak,
                      )} tokens a minute${started() ? ", already started" : ""}`}
                      aria-disabled={started() ? "true" : undefined}
                      aria-describedby={`${uid}-verdict`}
                      style={{
                        left: `min(${(offset() / DAY) * 100}%, calc(100% - 18px))`,
                        width: `${(span() / DAY) * 100}%`,
                      }}
                      onPointerDown={(event) => startDrag(event, run())}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onFocusIn={() => select(run().id)}
                      onKeyDown={(event) => keyBar(event, run())}
                    >
                      <For each={overSegments()}>
                        {(segment) => (
                          <span
                            class="ui-rlpc__bar-over"
                            style={{
                              left: `${segment.left * 100}%`,
                              width: `${segment.width * 100}%`,
                            }}
                          ></span>
                        )}
                      </For>
                      <span class="ui-rlpc__bar-peak">{tokens(run().peak)}</span>
                    </Button>
                    {!started() ? (
                      <span class="ui-rlpc__row-tools">
                        <Button
                          unstyled
                          type="button"
                          class="ui-rlpc__square"
                          aria-label={`Remove ${run().name}`}
                          title="Remove"
                          onClick={() => remove(run().id)}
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
                        </Button>
                        <Button
                          unstyled
                          type="button"
                          class="ui-rlpc__square"
                          data-more={run().id}
                          aria-label={`Edit ${run().name}`}
                          aria-haspopup="dialog"
                          aria-expanded={isEditing() ? "true" : "false"}
                          title="Edit"
                          onClick={() => (isEditing() ? closeEditor() : setEditing(run().id))}
                        >
                          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                            <circle cx="3.5" cy="8" r="1.25"></circle>
                            <circle cx="8" cy="8" r="1.25"></circle>
                            <circle cx="12.5" cy="8" r="1.25"></circle>
                          </svg>
                        </Button>
                      </span>
                    ) : null}
                    {isEditing() ? (
                      <Popover
                        open
                        onOpenChange={(next) => {
                          if (!next) closeEditor(true);
                        }}
                      >
                        <PopoverContent
                          unstyled
                          inline
                          render={(contentProps) => (
                            <div
                              {...contentProps}
                              ref={(node) => {
                                editor = node;
                              }}
                            />
                          )}
                          initialFocus=".ui-rlpc__field input"
                          class="ui-rlpc__editor"
                          role="dialog"
                          aria-label={`Edit ${run().name}`}
                          onPointerDown={(event) => event.stopPropagation()}
                        >
                          <label
                            class="ui-rlpc__field ui-rlpc__field--wide"
                            for={`${uid}-edit-name`}
                          >
                            <span>Name</span>
                            <Input
                              unstyled
                              id={`${uid}-edit-name`}
                              autofocus
                              type="text"
                              value={run().name}
                              onInput={(event) => update(run().id, { name: event.target.value })}
                            />
                          </label>
                          <label class="ui-rlpc__field" for={`${uid}-edit-start`}>
                            <span>Starts</span>
                            <Input
                              unstyled
                              id={`${uid}-edit-start`}
                              type="time"
                              step={300}
                              value={clockOf(run().at)}
                              onInput={(event) => {
                                const parts = event.target.value.split(":").map(Number);
                                const hours = parts[0];
                                const minutes = parts[1];
                                if (Number.isFinite(hours) && Number.isFinite(minutes)) {
                                  glide();
                                  place(
                                    run().id,
                                    offsetOf((hours ?? 0) * 60 + (minutes ?? 0), startMin()),
                                  );
                                }
                              }}
                            />
                          </label>
                          <label class="ui-rlpc__field" for={`${uid}-edit-peak`}>
                            <span>Peak</span>
                            <span class="ui-rlpc__input-unit">
                              <Input
                                unstyled
                                id={`${uid}-edit-peak`}
                                type="number"
                                min="1"
                                step={1}
                                value={String(Math.round(run().peak / 1000))}
                                onInput={(event) =>
                                  update(run().id, {
                                    peak: Math.max(1, Number(event.target.value) || 1) * 1000,
                                  })
                                }
                              />
                              <i>k / min</i>
                            </span>
                          </label>
                          <label class="ui-rlpc__field" for={`${uid}-edit-rise`}>
                            <span>Climbs for</span>
                            <span class="ui-rlpc__input-unit">
                              <Input
                                unstyled
                                id={`${uid}-edit-rise`}
                                type="number"
                                min="1"
                                step={5}
                                value={String(run().rise ?? 30)}
                                onInput={(event) =>
                                  update(run().id, {
                                    rise: Math.max(1, Number(event.target.value) || 1),
                                  })
                                }
                              />
                              <i>min</i>
                            </span>
                          </label>
                          <label class="ui-rlpc__field" for={`${uid}-edit-half-life`}>
                            <span>Halves every</span>
                            <span class="ui-rlpc__input-unit">
                              <Input
                                unstyled
                                id={`${uid}-edit-half-life`}
                                type="number"
                                min="5"
                                step={5}
                                value={String(run().halfLife ?? 45)}
                                onInput={(event) =>
                                  update(run().id, {
                                    halfLife: Math.max(5, Number(event.target.value) || 5),
                                  })
                                }
                              />
                              <i>min</i>
                            </span>
                          </label>
                          <div class="ui-rlpc__editor-foot">
                            <Button
                              unstyled
                              type="button"
                              class="ui-rlpc__done"
                              onClick={() => closeEditor(true)}
                            >
                              Done
                            </Button>
                          </div>
                        </PopoverContent>
                      </Popover>
                    ) : null}
                  </div>
                </div>
              );
            }}
          </For>

          {visible().length === 0 ? (
            <div class="ui-rlpc__row ui-rlpc__lane ui-rlpc__empty">
              <span></span>
              <p>No runs planned for today yet</p>
            </div>
          ) : null}

          <div class="ui-rlpc__row ui-rlpc__add-row">
            <div class="ui-rlpc__who">
              <Button unstyled type="button" class="ui-rlpc__add" onClick={add}>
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
              </Button>
            </div>
          </div>
        </div>
      </div>

      <footer class="ui-rlpc__foot">
        <p id={`${uid}-verdict`} class="ui-rlpc__verdict" aria-live="polite">
          {result()}
        </p>
        {fix() ? (
          <Button
            unstyled
            type="button"
            class="ui-rlpc__fix"
            onClick={() => {
              glide();
              place(fix()!.run.id, offsetOf(fix()!.at, startMin()));
            }}
          >
            {`Move to ${clockOf(fix()!.at)}`}
          </Button>
        ) : null}
      </footer>
    </div>
  );
}

function Num(props: { value: string; width: number }) {
  return (
    <span class="ui-rlpc__n" style={withVars({ "--w": props.width })}>
      {props.value}
    </span>
  );
}
