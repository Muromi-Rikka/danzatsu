"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/rate-limit-planner/rate-limit-planner.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";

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

type Vars = CSSProperties & Record<`--${string}`, string | number>;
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

export function RateLimitPlanner({
  runs,
  defaultRuns = NO_RUNS,
  onRunsChange,
  limit,
  buffer = DEFAULT_BUFFER,
  startHour = 6,
  checkpoint,
  now,
  actual,
  today = "weekdays",
  selected,
  onSelectedChange,
  title = "Rate limit",
  className,
}: RateLimitPlannerProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const safeLimit = Number.isFinite(limit) && limit > 0 ? limit : 1;
  const safeBuffer = Math.min(1, Math.max(0.1, sane(buffer, DEFAULT_BUFFER)));
  const startMin = sane(startHour, 6) * 60;
  const offsetOfRun = useCallback((run: PlannedRun) => offsetOf(run.at, startMin), [startMin]);

  const [internal, setInternal] = useState<PlannedRun[]>(defaultRuns);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [editing, setEditing] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);
  const [gliding, setGliding] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [shape, setShape] = useState<{ total: Float32Array; sel: Float32Array }>(() => ({
    total: new Float32Array(0),
    sel: new Float32Array(0),
  }));

  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef(new Map<string, HTMLButtonElement>());
  const dragRef = useRef<{ id: string; offset: number } | null>(null);
  const glideTimer = useRef(0);
  const latestRuns = useRef<PlannedRun[]>([]);
  const anim = useRef<{ total: Float32Array; sel: Float32Array }>({
    total: new Float32Array(0),
    sel: new Float32Array(0),
  });

  const later = useCallback((run: () => void, ms: number) => {
    window.setTimeout(run, ms);
  }, []);

  const raw = runs ?? internal;
  const normalized = useMemo(() => raw.map(normalizeRun), [raw]);
  const visible = useMemo(
    () => normalized.filter((run) => startsWithin(run, today)),
    [normalized, today],
  );

  const nowOffset = now === undefined ? null : offsetOf(now, startMin);
  const choice = selected ?? picked;
  const fallback =
    visible.find((run) => nowOffset === null || offsetOfRun(run) >= nowOffset) ?? visible[0];
  const selectedId = visible.some((run) => run.id === choice) ? choice : fallback?.id;
  const selectedRun = visible.find((run) => run.id === selectedId);
  const accent = selectedRun
    ? (selectedRun.color ??
      COLORS[
        Math.max(
          0,
          normalized.findIndex((run) => run.id === selectedRun.id),
        ) % COLORS.length
      ]!)
    : COLORS[0]!;

  const load = useMemo(() => {
    const total = new Float64Array(DAY);
    const sel = new Float64Array(DAY);
    const without = new Float64Array(DAY);
    for (const run of visible) {
      const offset = offsetOfRun(run);
      addLoad(total, run, offset, run.peak);
      addLoad(run.id === selectedId ? sel : without, run, offset, run.peak);
    }
    return { total, sel, without };
  }, [visible, selectedId, offsetOfRun]);

  const plan = useMemo(() => {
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
    const overWithout = (() => {
      for (let minute = 0; minute < DAY; minute += 1) {
        if (load.without[minute]! > safeLimit) return true;
      }
      return false;
    })();
    return { amount, peak: load.total[peakIndex]!, peakIndex, overRanges, overWithout };
  }, [load, safeLimit]);

  const isOver = plan.overRanges.length > 0;
  const isClose = !isOver && plan.peak > safeLimit * safeBuffer;
  const peakPct = Math.round((plan.peak / safeLimit) * 100);

  const actualValues = useMemo(() => {
    if (!actual || actual.length === 0 || nowOffset === null) return null;
    const values = actual.map((value) => (Number.isFinite(value) && value >= 0 ? value : -1));
    let carry = 0;
    for (let index = 0; index < values.length; index += 1) {
      if (values[index]! < 0) values[index] = carry;
      else carry = values[index]!;
    }
    return values;
  }, [actual, nowOffset]);

  const forecast = useMemo(() => {
    if (!actualValues || nowOffset === null || nowOffset < 30) return null;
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
  }, [actualValues, nowOffset, load]);

  const fix = useMemo(() => {
    if (!selectedRun || !selectedId) return null;
    if (nowOffset !== null && offsetOfRun(selectedRun) < nowOffset) return null;
    if (plan.overRanges.length === 0 || plan.overWithout) return null;
    const peak = selectedRun.peak;
    const fits = (offset: number) => {
      for (let minute = offset; minute < DAY; minute += 1) {
        const value = loadAt(selectedRun, minute - offset, peak);
        if (value < 1 && minute - offset > 60) return true;
        if (load.without[minute]! + value > safeLimit) return false;
      }
      return true;
    };
    const origin = offsetOfRun(selectedRun);
    const earliest = nowOffset ?? 0;
    for (let distance = SAMPLE; distance < DAY; distance += SAMPLE) {
      for (const at of [origin - distance, origin + distance]) {
        if (at >= earliest && at < 1380 && fits(at))
          return { run: selectedRun, at: (at + startMin) % DAY };
      }
    }
    return null;
  }, [selectedRun, selectedId, nowOffset, offsetOfRun, plan, safeLimit, startMin, load]);

  useLayoutEffect(() => {
    const node = chartRef.current;
    if (!node) return undefined;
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
  }, []);

  useEffect(() => () => window.clearTimeout(glideTimer.current), []);

  useEffect(() => {
    latestRuns.current = normalized;
  }, [normalized]);

  const glide = useCallback(() => {
    setGliding(true);
    window.clearTimeout(glideTimer.current);
    glideTimer.current = window.setTimeout(() => setGliding(false), GLIDE_MS);
  }, []);

  const commit = (next: PlannedRun[]) => {
    latestRuns.current = next;
    if (runs === undefined) setInternal(next);
    onRunsChange?.(next);
  };

  const select = (id: string) => {
    setPicked(id);
    onSelectedChange?.(id);
  };

  const place = (id: string, offset: number) => {
    const run = normalized.find((item) => item.id === id);
    if (!run) return;
    const floor = nowOffset === null ? 0 : Math.ceil(nowOffset / SAMPLE) * SAMPLE;
    const at = Math.min(1380, Math.max(floor, Math.round(offset / SAMPLE) * SAMPLE));
    if (offsetOfRun(run) === at) return;
    commit(
      normalized.map((item) =>
        item.id === id ? Object.assign({}, item, { at: (at + startMin) % DAY }) : item,
      ),
    );
  };

  const closeEditor = (restore = true) => {
    const id = editing;
    const more = id
      ? editorRef.current
          ?.closest(".ui-rlpc")
          ?.querySelector<HTMLButtonElement>(`[data-more="${CSS.escape(id)}"]`)
      : null;
    setEditing(null);
    if (restore && more) window.requestAnimationFrame(() => more.focus());
  };

  const spread = () => {
    const positions = new Map(normalized.map((run) => [run.id, run.at]));
    const movable = visible.filter((run) => nowOffset === null || offsetOfRun(run) >= nowOffset);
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
    glide();
    commit(
      normalized.map((run) => Object.assign({}, run, { at: positions.get(run.id) ?? run.at })),
    );
  };

  const add = () => {
    const peaks = visible.map((run) => run.peak).toSorted((a, b) => a - b);
    const base: PlannedRun = {
      id: `run-${Date.now().toString(36)}`,
      name: "New run",
      at: 0,
      peak: peaks[Math.floor(peaks.length / 2)] ?? Math.round(safeLimit / 3),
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
        ok = load.total[minute]! + loadAt(base, minute - at, base.peak) <= safeLimit * safeBuffer;
      }
      if (ok) fit = at;
    }
    if (fit < 0) fit = bestSlot(base, load.total, from, from);
    const next = { ...base, at: (fit + startMin) % DAY };
    glide();
    commit([...normalized, next]);
    select(next.id);
    setFresh(next.id);
    later(() => setFresh((prev) => (prev === next.id ? null : prev)), FRESH_MS);
    later(() => setEditing(next.id), EDIT_MS);
  };

  const remove = (id: string) => {
    if (editing === id) setEditing(null);
    const host = hostRef.current;
    const lane = host?.querySelector(`[data-run="${CSS.escape(id)}"]`);
    const hadFocus = !!lane && lane.contains(document.activeElement);
    setLeaving((prev) => [...prev, id]);
    later(() => {
      setLeaving((prev) => prev.filter((item) => item !== id));
      glide();
      commit(latestRuns.current.filter((run) => run.id !== id));
      if (hadFocus && host) {
        const ids = visible.map((run) => run.id);
        const neighbour = ids[ids.indexOf(id) + 1] ?? ids[ids.indexOf(id) - 1];
        window.requestAnimationFrame(() => {
          (
            host.querySelector<HTMLElement>(
              neighbour ? `[data-run="${CSS.escape(neighbour)}"] .ui-rlpc__bar` : ".ui-rlpc__add",
            ) ?? host.querySelector<HTMLElement>(".ui-rlpc__add")
          )?.focus();
        });
      }
    }, LEAVE_MS);
  };

  const update = (id: string, patch: Partial<PlannedRun>) => {
    commit(latestRuns.current.map((run) => (run.id === id ? Object.assign({}, run, patch) : run)));
  };

  const pointerMinute = (clientX: number) => {
    const box = trackRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return ((clientX - box.left) / box.width) * DAY;
  };

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>, run: PlannedRun) => {
    select(run.id);
    if (nowOffset !== null && offsetOfRun(run) < nowOffset) return;
    dragRef.current = { id: run.id, offset: pointerMinute(event.clientX) - offsetOfRun(run) };
    setDrag(run.id);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const dragState = dragRef.current;
    if (!dragState) return;
    place(dragState.id, pointerMinute(event.clientX) - dragState.offset);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDrag(null);
  };

  const keyBar = (event: KeyboardEvent<HTMLButtonElement>, run: PlannedRun) => {
    if (nowOffset !== null && offsetOfRun(run) < nowOffset) return;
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
  };

  const width = size.width;
  const height = size.height;
  const samples = Math.max(2, Math.round(width / 4) + 1);

  const targets = useMemo(() => {
    const total = new Float32Array(samples);
    const sel = new Float32Array(samples);
    for (let index = 0; index < samples; index += 1) {
      const minute = minuteAt(index, samples);
      total[index] = load.total[minute]! / safeLimit;
      sel[index] = load.sel[minute]! / safeLimit;
    }
    return { total, sel };
  }, [load, samples, safeLimit]);

  useEffect(() => {
    if (width === 0) return undefined;
    let current = anim.current;
    if (current.total.length !== samples) {
      current = {
        total: new Float32Array(samples),
        sel: new Float32Array(samples),
      };
      anim.current = current;
    }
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
      setShape({ total: current.total, sel: current.sel });
      if (changed) frame = requestAnimationFrame(step);
    };
    if (canAnimate) {
      frame = requestAnimationFrame(step);
    } else {
      for (let index = 0; index < samples; index += 1) {
        current.total[index] = targets.total[index]!;
        current.sel[index] = targets.sel[index]!;
      }
      // eslint-disable-next-line react/set-state-in-effect -- snapping the chart is this effect's job
      setShape({ total: current.total, sel: current.sel });
    }
    return () => cancelAnimationFrame(frame);
  }, [targets, samples, width]);

  const zeroShape = useMemo(
    () => ({ total: new Float32Array(samples), sel: new Float32Array(samples) }),
    [samples],
  );
  const view = shape.total.length === samples ? shape : zeroShape;

  const xAt = (index: number) => (index / (samples - 1)) * width;
  const yAt = (fraction: number) =>
    height * (1 - Math.min(HEADROOM, Math.max(0, fraction)) / HEADROOM);

  const measured =
    actualValues && nowOffset !== null && actualValues.length > 0
      ? actualValues[Math.min(nowOffset, actualValues.length) - 1]! / safeLimit
      : null;
  const sampleNow = nowOffset === null ? -1 : sampleAt(nowOffset, samples);

  let displayTotal = view.total;
  if (measured !== null && sampleNow >= 0) {
    const adjusted = Float32Array.from(view.total);
    const delta = measured - adjusted[sampleNow]!;
    for (let index = sampleNow; index < samples; index += 1) {
      adjusted[index] = Math.max(
        0,
        adjusted[index]! + delta * Math.exp(-(((index - sampleNow) / (samples - 1)) * DAY) / 40),
      );
    }
    displayTotal = adjusted;
  }

  const curve = (values: Float32Array) => {
    if (width === 0) return "";
    const points: Point[] = [];
    for (let index = 0; index < samples; index += 1) {
      points.push([xAt(index), yAt(values[index] ?? 0)]);
    }
    return curveOf(points);
  };

  const planCurve = curve(displayTotal);
  const selCurve = curve(view.sel);
  const areaOf = (path: string) => (path ? `${path} L ${width} ${height} L 0 ${height} Z` : "");
  const planArea = areaOf(planCurve);
  const selArea = areaOf(selCurve);
  const limitY = yAt(1);
  const bufferY = yAt(safeBuffer);
  const nowX = nowOffset === null ? null : (nowOffset / DAY) * width;

  let displayPeakIndex = 0;
  for (let index = 1; index < samples; index += 1) {
    if (displayTotal[index]! > displayTotal[displayPeakIndex]!) displayPeakIndex = index;
  }

  const displayOver: Array<[number, number]> = [];
  for (let index = 0; index < samples; index += 1) {
    if (displayTotal[index]! <= 1) continue;
    const last = displayOver[displayOver.length - 1];
    if (last && last[1] === index - 1) last[1] = index;
    else displayOver.push([index, index]);
  }

  const actualCurve = (() => {
    if (!actualValues || nowOffset === null || width === 0) return "";
    const points: Point[] = [];
    const end = sampleAt(Math.min(nowOffset, actualValues.length) - 1, samples);
    for (let index = 0; index <= end; index += 1) {
      const minute = Math.min(
        actualValues.length - 1,
        Math.round((index / (samples - 1)) * (DAY - 1)),
      );
      points.push([xAt(index), yAt((actualValues[minute] ?? 0) / safeLimit)]);
    }
    points.push([
      (nowOffset / DAY) * width,
      yAt((actualValues[Math.min(nowOffset, actualValues.length) - 1] ?? 0) / safeLimit),
    ]);
    return curveOf(points);
  })();

  const hovered =
    hover === null
      ? 0
      : actualValues && nowOffset !== null && hover < nowOffset
        ? (actualValues[hover] ?? 0)
        : (load.total[hover] ?? 0);

  const checkpointInfo = checkpoint
    ? {
        ...checkpoint,
        offset: offsetOf(checkpoint.at, startMin),
        load: load.total[offsetOf(checkpoint.at, startMin)]!,
      }
    : null;

  const axis = Array.from({ length: 8 }, (_, index) => ({
    minute: index * 180,
    label: `${String((startHour + index * 3) % 24).padStart(2, "0")}:00`,
  }));

  const overLabel = isOver
    ? `${clockOf(plan.overRanges[0]![0] + startMin)}–${clockOf(
        plan.overRanges[plan.overRanges.length - 1]![1] + startMin + 1,
      )}`
    : "";

  const result = isOver ? (
    plan.overWithout ? (
      <>
        Over the limit even without {selectedRun?.name ?? "this run"} – try Spread out, or move
        another run
      </>
    ) : (
      <>
        {selectedRun?.name ?? "This run"} takes the day over the limit at{" "}
        {clockOf(plan.overRanges[0]![0] + startMin)}.
        {fix ? ` It fits at ${clockOf(fix.at)}.` : null}
      </>
    )
  ) : forecast && Math.abs(forecast.ratio - 1) >= 0.03 ? (
    <>
      Today runs <Num value={`${Math.round(Math.abs(forecast.ratio - 1) * 100)}%`} width={3.9} />{" "}
      {forecast.ratio > 1 ? "above" : "below"} plan – at this pace the peak reaches{" "}
      <Num value={`${Math.round((forecast.peak / safeLimit) * 100)}%`} width={4.9} /> of the limit
      at {clockOf(forecast.at + startMin)}
    </>
  ) : checkpointInfo ? (
    checkpointInfo.load >= safeLimit / 100 ? (
      <>
        <Num value={tokens(checkpointInfo.load)} width={3.9} /> / min still running when the{" "}
        {checkpointInfo.label.toLowerCase()} starts at {clockOf(checkpointInfo.at)}
      </>
    ) : (
      <>
        All quiet by the {checkpointInfo.label.toLowerCase()} at {clockOf(checkpointInfo.at)}
      </>
    )
  ) : (
    <>Stays under the limit all day</>
  );

  return (
    <div
      ref={hostRef}
      className={cn("ui-rlpc", className)}
      data-over={isOver ? "" : undefined}
      data-gliding={gliding ? "" : undefined}
      style={selectedRun ? ({ "--ui-rlpc-accent": accent } as Vars) : undefined}
    >
      <header className="ui-rlpc__head">
        <div className="ui-rlpc__heading">
          <h3 className="ui-rlpc__title">{title}</h3>
          <p className="ui-rlpc__sub">
            {visible.length} {visible.length === 1 ? "run" : "runs"} · {tokens(plan.amount)} tokens
            · {tokens(safeLimit)} / min
          </p>
        </div>
        <div className="ui-rlpc__head-end">
          <span className="ui-rlpc__badge" data-state={isOver ? "over" : isClose ? "close" : "ok"}>
            {isOver
              ? `Over limit · ${overLabel}`
              : `${isClose ? "Close to limit" : "Under limit"} · peak ${peakPct}%`}
          </span>
          <Button
            unstyled
            type="button"
            className="ui-rlpc__btn"
            onClick={spread}
            disabled={!visible.some((run) => nowOffset === null || offsetOfRun(run) >= nowOffset)}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2.5 11.5c1.6 0 2-6 3.5-6s1.9 6 3.5 6 1.9-6 3.5-6"></path>
              <path d="M2.5 13.5h11"></path>
            </svg>
            Spread out
          </Button>
        </div>
      </header>

      <div className="ui-rlpc__body">
        <div className="ui-rlpc__row ui-rlpc__row--chart">
          <div className="ui-rlpc__scale" aria-hidden="true">
            <span data-limit="" style={{ top: `${limitY}px` }}>
              {tokens(safeLimit)}
            </span>
            <span style={{ top: `${bufferY}px` }}>{tokens(safeLimit * safeBuffer)}</span>
          </div>
          <div
            ref={chartRef}
            className="ui-rlpc__chart"
            onPointerMove={(event) => {
              if (dragRef.current) {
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
            <svg className="ui-rlpc__svg" width={width} height={height} aria-hidden="true">
              <defs>
                <linearGradient id={`${uid}-gray`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" className="ui-rlpc__stop-gray"></stop>
                  <stop offset="1" className="ui-rlpc__stop-gray" stopOpacity="0"></stop>
                </linearGradient>
                <linearGradient id={`${uid}-blue`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" className="ui-rlpc__stop-blue"></stop>
                  <stop offset="1" className="ui-rlpc__stop-blue" stopOpacity="0"></stop>
                </linearGradient>
                <pattern
                  id={`${uid}-hatch`}
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect className="ui-rlpc__hatch-bg" width="6" height="6"></rect>
                  <line className="ui-rlpc__hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                </pattern>
                <clipPath id={`${uid}-over`}>
                  <rect x="0" y="0" width={width} height={Math.max(0, limitY)}></rect>
                </clipPath>
                <clipPath id={`${uid}-future`}>
                  <rect
                    x={nowX ?? 0}
                    y="-20"
                    width={Math.max(0, width - (nowX ?? 0))}
                    height={height + 40}
                  ></rect>
                </clipPath>
              </defs>
              <line
                className="ui-rlpc__buffer"
                x1="0"
                x2={width}
                y1={Math.round(bufferY) + 0.5}
                y2={Math.round(bufferY) + 0.5}
              ></line>
              {displayOver.map(([from, to]) => {
                const left = xAt(Math.max(0, from - 0.5));
                const right = xAt(Math.min(samples - 1, to + 0.5));
                return (
                  <rect
                    key={from}
                    fill={`url(#${uid}-hatch)`}
                    x={left}
                    y="0"
                    width={Math.max(2, right - left)}
                    height={height}
                  ></rect>
                );
              })}
              {planArea ? (
                <path
                  d={planArea}
                  fill={`url(#${uid}-gray)`}
                  clipPath={actualValues ? `url(#${uid}-future)` : undefined}
                ></path>
              ) : null}
              {selArea ? <path d={selArea} fill={`url(#${uid}-blue)`}></path> : null}
              <line className="ui-rlpc__limit" x1="0" x2={width} y1={limitY} y2={limitY}></line>
              {planCurve ? (
                <path
                  className="ui-rlpc__line"
                  data-plan={actualValues ? "" : undefined}
                  d={planCurve}
                  clipPath={actualValues ? `url(#${uid}-future)` : undefined}
                ></path>
              ) : null}
              {actualCurve ? (
                <path className="ui-rlpc__line" data-actual="" d={actualCurve}></path>
              ) : null}
              {selCurve ? <path className="ui-rlpc__line" data-sel="" d={selCurve}></path> : null}
              {planCurve ? (
                <path
                  className="ui-rlpc__line"
                  data-over=""
                  d={planCurve}
                  clipPath={`url(#${uid}-over)`}
                ></path>
              ) : null}
              {checkpointInfo ? (
                <line
                  className="ui-rlpc__checkpoint"
                  x1={(checkpointInfo.offset / DAY) * width}
                  x2={(checkpointInfo.offset / DAY) * width}
                  y1="0"
                  y2={height}
                ></line>
              ) : null}
              {nowX !== null ? (
                <line className="ui-rlpc__now" x1={nowX} x2={nowX} y1="0" y2={height}></line>
              ) : null}
              {hover !== null ? (
                <line
                  className="ui-rlpc__guide"
                  x1={(hover / DAY) * width}
                  x2={(hover / DAY) * width}
                  y1="0"
                  y2={height}
                ></line>
              ) : null}
            </svg>
            {nowX !== null ? (
              <span
                className="ui-rlpc__flag"
                data-now=""
                data-quiet={
                  plan.peak > 0 && Math.abs((plan.peakIndex / DAY) * width - nowX) < 110
                    ? ""
                    : undefined
                }
                style={{ left: nowX }}
                aria-hidden="true"
              >
                {`Now ${clockOf(now ?? 0)}`}
              </span>
            ) : null}
            {checkpointInfo ? (
              <span
                className="ui-rlpc__flag"
                data-side={(checkpointInfo.offset / DAY) * width + 170 > width ? "left" : undefined}
                data-quiet={
                  plan.peak > 0 &&
                  Math.abs(((plan.peakIndex - checkpointInfo.offset) / DAY) * width) < 110
                    ? ""
                    : undefined
                }
                style={{ left: `${(checkpointInfo.offset / DAY) * 100}%` }}
                aria-hidden="true"
              >
                {`${checkpointInfo.label} ${clockOf(checkpointInfo.at)}`}
              </span>
            ) : null}
            {plan.peak > 0 ? (
              <span
                className="ui-rlpc__peak"
                data-over={displayTotal[displayPeakIndex]! > 1 ? "" : undefined}
                data-side={displayPeakIndex > (samples - 1) * 0.72 ? "left" : undefined}
                style={{
                  left: xAt(displayPeakIndex),
                  top: yAt(displayTotal[displayPeakIndex] ?? 0),
                }}
                aria-hidden="true"
              >
                <i></i>
                <b>{`Peak ${tokens(plan.peak)} · ${clockOf(plan.peakIndex + startMin)}`}</b>
              </span>
            ) : null}
            {hover !== null ? (
              <span
                className="ui-rlpc__tip"
                data-side={hover > DAY * 0.72 ? "left" : undefined}
                style={{
                  left: `${(hover / DAY) * 100}%`,
                  top: yAt(hovered / safeLimit),
                }}
                aria-hidden="true"
              >
                {`${clockOf(hover + startMin)} · ${tokens(hovered)} / min${
                  actualValues && nowOffset !== null && hover < nowOffset ? " measured" : ""
                }`}
              </span>
            ) : null}
          </div>
        </div>

        <div className="ui-rlpc__row ui-rlpc__row--axis" aria-hidden="true">
          <span></span>
          <div className="ui-rlpc__axis">
            {axis.map((entry) => (
              <span key={entry.minute} style={{ left: `${(entry.minute / DAY) * 100}%` }}>
                {entry.label}
              </span>
            ))}
          </div>
        </div>

        <div className="ui-rlpc__lanes" role="group" aria-label="Scheduled runs">
          <div ref={trackRef} className="ui-rlpc__lanes-track" aria-hidden="true">
            {axis.slice(1).map((entry) => (
              <i
                key={entry.minute}
                className="ui-rlpc__vline"
                style={{ left: `${(entry.minute / DAY) * 100}%` }}
              ></i>
            ))}
            {checkpointInfo ? (
              <i
                className="ui-rlpc__vline"
                data-dashed=""
                style={{ left: `${(checkpointInfo.offset / DAY) * 100}%` }}
              ></i>
            ) : null}
            {nowOffset !== null ? (
              <i
                className="ui-rlpc__vline"
                data-now=""
                style={{ left: `${(nowOffset / DAY) * 100}%` }}
              ></i>
            ) : null}
          </div>

          {visible.map((run) => {
            const offset = offsetOfRun(run);
            const span = Math.min(durationOf(run), DAY - offset);
            const started = nowOffset !== null && offset < nowOffset;
            const laneState = started
              ? nowOffset !== null && nowOffset < offset + span
                ? "running"
                : "done"
              : undefined;
            const isPicked = run.id === selectedId;
            const isEditing = editing === run.id;
            const marks = marksOf(run.id);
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
                  normalized.findIndex((item) => item.id === run.id),
                ) % COLORS.length
              ]!;
            return (
              <div
                key={run.id}
                className="ui-rlpc__row ui-rlpc__lane"
                data-on={isPicked ? "" : undefined}
                data-state={laneState}
                data-fresh={fresh === run.id ? "" : undefined}
                data-leaving={leaving.includes(run.id) ? "" : undefined}
                data-editing={isEditing ? "" : undefined}
                data-run={run.id}
                style={{ "--k": color } as Vars}
                onPointerDown={() => select(run.id)}
              >
                <div className="ui-rlpc__who">
                  <span className="ui-rlpc__mark" aria-hidden="true">
                    {marks.map((on, slot) => (
                      // oxlint-disable-next-line react/no-array-index-key -- the dot's slot is its identity
                      <i key={slot} data-on={on ? "" : undefined}></i>
                    ))}
                  </span>
                  <span className="ui-rlpc__name" title={run.name}>
                    {run.name}
                  </span>
                  <span className="ui-rlpc__at">
                    {laneState === "running" ? "Running" : clockOf(run.at)}
                  </span>
                </div>
                <div className="ui-rlpc__slot">
                  <Button
                    unstyled
                    type="button"
                    role="slider"
                    className="ui-rlpc__bar"
                    data-on={isPicked ? "" : undefined}
                    data-state={laneState}
                    data-drag={drag === run.id ? "" : undefined}
                    data-tight={(span / DAY) * width < 38 ? "" : undefined}
                    aria-label={run.name}
                    aria-valuemin={nowOffset ?? 0}
                    aria-valuemax={1380}
                    aria-valuenow={offset}
                    aria-valuetext={`${run.name} starts at ${clockOf(run.at)}, up to ${tokens(
                      run.peak,
                    )} tokens a minute${started ? ", already started" : ""}`}
                    aria-disabled={started || undefined}
                    aria-describedby={`${uid}-verdict`}
                    ref={(element) => {
                      if (element) barRefs.current.set(run.id, element);
                      else barRefs.current.delete(run.id);
                    }}
                    style={{
                      left: `min(${(offset / DAY) * 100}%, calc(100% - 18px))`,
                      width: `${(span / DAY) * 100}%`,
                    }}
                    onPointerDown={(event) => startDrag(event, run)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onFocus={() => select(run.id)}
                    onKeyDown={(event) => keyBar(event, run)}
                  >
                    {overSegments.map((segment) => (
                      <span
                        key={segment.left}
                        className="ui-rlpc__bar-over"
                        style={{
                          left: `${segment.left * 100}%`,
                          width: `${segment.width * 100}%`,
                        }}
                      ></span>
                    ))}
                    <span className="ui-rlpc__bar-peak">{tokens(run.peak)}</span>
                  </Button>
                  {!started ? (
                    <span className="ui-rlpc__row-tools">
                      <Button
                        unstyled
                        type="button"
                        className="ui-rlpc__square"
                        aria-label={`Remove ${run.name}`}
                        title="Remove"
                        onClick={() => remove(run.id)}
                      >
                        <svg
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="m4.5 4.5 7 7m0-7-7 7"></path>
                        </svg>
                      </Button>
                      <Button
                        unstyled
                        type="button"
                        className="ui-rlpc__square"
                        data-more={run.id}
                        aria-label={`Edit ${run.name}`}
                        aria-haspopup="dialog"
                        aria-expanded={isEditing}
                        title="Edit"
                        onClick={() => (isEditing ? closeEditor() : setEditing(run.id))}
                      >
                        <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                          <circle cx="3.5" cy="8" r="1.25"></circle>
                          <circle cx="8" cy="8" r="1.25"></circle>
                          <circle cx="12.5" cy="8" r="1.25"></circle>
                        </svg>
                      </Button>
                    </span>
                  ) : null}
                  {isEditing ? (
                    <Popover
                      open
                      onOpenChange={(next) => {
                        if (!next) closeEditor(true);
                      }}
                    >
                      <PopoverContent
                        unstyled
                        inline
                        render={<div />}
                        ref={editorRef}
                        initialFocus=".ui-rlpc__field input"
                        className="ui-rlpc__editor"
                        role="dialog"
                        aria-label={`Edit ${run.name}`}
                        onPointerDown={(event) => event.stopPropagation()}
                      >
                        <label
                          className="ui-rlpc__field ui-rlpc__field--wide"
                          htmlFor={`${uid}-edit-name`}
                        >
                          <span>Name</span>
                          <Input
                            unstyled
                            id={`${uid}-edit-name`}
                            autoFocus
                            type="text"
                            value={run.name}
                            onChange={(event) => update(run.id, { name: event.target.value })}
                          />
                        </label>
                        <label className="ui-rlpc__field" htmlFor={`${uid}-edit-start`}>
                          <span>Starts</span>
                          <Input
                            unstyled
                            id={`${uid}-edit-start`}
                            type="time"
                            step={300}
                            value={clockOf(run.at)}
                            onChange={(event) => {
                              const parts = event.target.value.split(":").map(Number);
                              const hours = parts[0];
                              const minutes = parts[1];
                              if (Number.isFinite(hours) && Number.isFinite(minutes)) {
                                glide();
                                place(
                                  run.id,
                                  offsetOf((hours ?? 0) * 60 + (minutes ?? 0), startMin),
                                );
                              }
                            }}
                          />
                        </label>
                        <label className="ui-rlpc__field" htmlFor={`${uid}-edit-peak`}>
                          <span>Peak</span>
                          <span className="ui-rlpc__input-unit">
                            <Input
                              unstyled
                              id={`${uid}-edit-peak`}
                              type="number"
                              min="1"
                              step={1}
                              value={String(Math.round(run.peak / 1000))}
                              onChange={(event) =>
                                update(run.id, {
                                  peak: Math.max(1, Number(event.target.value) || 1) * 1000,
                                })
                              }
                            />
                            <i>k / min</i>
                          </span>
                        </label>
                        <label className="ui-rlpc__field" htmlFor={`${uid}-edit-rise`}>
                          <span>Climbs for</span>
                          <span className="ui-rlpc__input-unit">
                            <Input
                              unstyled
                              id={`${uid}-edit-rise`}
                              type="number"
                              min="1"
                              step={5}
                              value={String(run.rise ?? 30)}
                              onChange={(event) =>
                                update(run.id, {
                                  rise: Math.max(1, Number(event.target.value) || 1),
                                })
                              }
                            />
                            <i>min</i>
                          </span>
                        </label>
                        <label className="ui-rlpc__field" htmlFor={`${uid}-edit-half-life`}>
                          <span>Halves every</span>
                          <span className="ui-rlpc__input-unit">
                            <Input
                              unstyled
                              id={`${uid}-edit-half-life`}
                              type="number"
                              min="5"
                              step={5}
                              value={String(run.halfLife ?? 45)}
                              onChange={(event) =>
                                update(run.id, {
                                  halfLife: Math.max(5, Number(event.target.value) || 5),
                                })
                              }
                            />
                            <i>min</i>
                          </span>
                        </label>
                        <div className="ui-rlpc__editor-foot">
                          <Button
                            unstyled
                            type="button"
                            className="ui-rlpc__done"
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
          })}

          {visible.length === 0 ? (
            <div className="ui-rlpc__row ui-rlpc__lane ui-rlpc__empty">
              <span></span>
              <p>No runs planned for today yet</p>
            </div>
          ) : null}

          <div className="ui-rlpc__row ui-rlpc__add-row">
            <div className="ui-rlpc__who">
              <Button unstyled type="button" className="ui-rlpc__add" onClick={add}>
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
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

      <footer className="ui-rlpc__foot">
        <p id={`${uid}-verdict`} className="ui-rlpc__verdict" aria-live="polite">
          {result}
        </p>
        {fix ? (
          <Button
            unstyled
            type="button"
            className="ui-rlpc__fix"
            onClick={() => {
              glide();
              place(fix.run.id, offsetOf(fix.at, startMin));
            }}
          >
            {`Move to ${clockOf(fix.at)}`}
          </Button>
        ) : null}
      </footer>
    </div>
  );
}

function Num({ value, width }: { value: string; width: number }) {
  return (
    <span className="ui-rlpc__n" style={{ "--w": width } as Vars}>
      {value}
    </span>
  );
}
