import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  useId,
  watch,
  type CSSProperties,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/rate-limit-planner/rate-limit-planner.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";
import { withVars } from "../lib/css";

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

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape(value)
    : value.replace(/["\\]/g, "\\$&");
}

const Num = defineComponent({
  name: "Num",
  props: {
    value: { type: String, required: true },
    width: { type: Number, required: true },
  },
  setup(props) {
    return () =>
      h("span", { className: "ui-rlpc__n", style: withVars({ "--w": props.width }) }, props.value);
  },
});

export const RateLimitPlanner = defineComponent({
  name: "RateLimitPlanner",
  inheritAttrs: false,
  props: {
    runs: { type: Array as PropType<PlannedRun[]>, default: undefined },
    defaultRuns: { type: Array as PropType<PlannedRun[]>, default: () => NO_RUNS },
    onRunsChange: { type: Function as PropType<(runs: PlannedRun[]) => void>, default: undefined },
    limit: { type: Number, required: true },
    buffer: { type: Number, default: DEFAULT_BUFFER },
    startHour: { type: Number, default: 6 },
    checkpoint: { type: Object as PropType<{ at: number; label: string }>, default: undefined },
    now: { type: Number, default: undefined },
    actual: { type: Array as PropType<number[]>, default: undefined },
    today: { type: String as PropType<Today>, default: "weekdays" },
    selected: { type: String, default: undefined },
    onSelectedChange: { type: Function as PropType<(id: string) => void>, default: undefined },
    title: { type: String, default: "Rate limit" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const safeLimit = computed(() =>
      Number.isFinite(props.limit) && props.limit > 0 ? props.limit : 1,
    );
    const safeBuffer = computed(() =>
      Math.min(1, Math.max(0.1, sane(props.buffer, DEFAULT_BUFFER))),
    );
    const startMin = computed(() => sane(props.startHour, 6) * 60);
    const offsetOfRun = (run: PlannedRun) => offsetOf(run.at, startMin.value);

    const internal = shallowRef<PlannedRun[]>(props.defaultRuns ?? NO_RUNS);
    const picked = shallowRef<string | undefined>(undefined);
    const editing = shallowRef<string | null>(null);
    const fresh = shallowRef<string | null>(null);
    const leaving = shallowRef<string[]>([]);
    const gliding = shallowRef(false);
    const drag = shallowRef<string | null>(null);
    const hover = shallowRef<number | null>(null);
    const size = shallowRef({ width: 0, height: 0 });
    const shape = shallowRef<{ total: Float32Array; sel: Float32Array }>({
      total: new Float32Array(0),
      sel: new Float32Array(0),
    });

    const hostRef = ref<HTMLDivElement | null>(null);
    const chartRef = ref<HTMLDivElement | null>(null);
    const trackRef = ref<HTMLDivElement | null>(null);
    const dragRef = shallowRef<{ id: string; offset: number } | null>(null);
    const glideTimer = shallowRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const latestRuns = shallowRef<PlannedRun[]>([]);
    const anim = {
      total: new Float32Array(0),
      sel: new Float32Array(0),
    };

    const later = (run: () => void, ms: number) => {
      setTimeout(run, ms);
    };

    const raw = computed(() => props.runs ?? internal.value);
    const normalized = computed(() => raw.value.map(normalizeRun));
    const visible = computed(() =>
      normalized.value.filter((run) => startsWithin(run, props.today)),
    );

    const nowOffset = computed(() =>
      props.now === undefined ? null : offsetOf(props.now, startMin.value),
    );
    const choice = computed(() => props.selected ?? picked.value);
    const fallback = computed(
      () =>
        visible.value.find(
          (run) => nowOffset.value === null || offsetOfRun(run) >= nowOffset.value,
        ) ?? visible.value[0],
    );
    const selectedId = computed(() =>
      visible.value.some((run) => run.id === choice.value) ? choice.value : fallback.value?.id,
    );
    const selectedRun = computed(() => visible.value.find((run) => run.id === selectedId.value));
    const accent = computed(() => {
      const run = selectedRun.value;
      if (!run) return COLORS[0]!;
      return (
        run.color ??
        COLORS[
          Math.max(
            0,
            normalized.value.findIndex((item) => item.id === run.id),
          ) % COLORS.length
        ]!
      );
    });

    const load = computed(() => {
      const total = new Float64Array(DAY);
      const sel = new Float64Array(DAY);
      const without = new Float64Array(DAY);
      for (const run of visible.value) {
        const offset = offsetOfRun(run);
        addLoad(total, run, offset, run.peak);
        addLoad(run.id === selectedId.value ? sel : without, run, offset, run.peak);
      }
      return { total, sel, without };
    });

    const plan = computed(() => {
      let amount = 0;
      let peakIndex = 0;
      for (let minute = 0; minute < DAY; minute += 1) {
        amount += load.value.total[minute]!;
        if (load.value.total[minute]! > load.value.total[peakIndex]!) peakIndex = minute;
      }
      const overRanges: Array<[number, number]> = [];
      for (let minute = 0; minute < DAY; minute += 1) {
        if (load.value.total[minute]! <= safeLimit.value) continue;
        const last = overRanges[overRanges.length - 1];
        if (last && last[1] === minute - 1) last[1] = minute;
        else overRanges.push([minute, minute]);
      }
      let overWithout = false;
      for (let minute = 0; minute < DAY; minute += 1) {
        if (load.value.without[minute]! > safeLimit.value) {
          overWithout = true;
          break;
        }
      }
      return {
        amount,
        peak: load.value.total[peakIndex]!,
        peakIndex,
        overRanges,
        overWithout,
      };
    });

    const isOver = computed(() => plan.value.overRanges.length > 0);
    const isClose = computed(
      () => !isOver.value && plan.value.peak > safeLimit.value * safeBuffer.value,
    );
    const peakPct = computed(() => Math.round((plan.value.peak / safeLimit.value) * 100));

    const actualValues = computed(() => {
      const actual = props.actual;
      if (!actual || actual.length === 0 || nowOffset.value === null) return null;
      const values = actual.map((value) => (Number.isFinite(value) && value >= 0 ? value : -1));
      let carry = 0;
      for (let index = 0; index < values.length; index += 1) {
        if (values[index]! < 0) values[index] = carry;
        else carry = values[index]!;
      }
      return values;
    });

    const forecast = computed(() => {
      const values = actualValues.value;
      const nowOff = nowOffset.value;
      if (!values || nowOff === null || nowOff < 30) return null;
      let measured = 0;
      let planned = 0;
      for (
        let minute = Math.max(0, nowOff - 60);
        minute < Math.min(nowOff, values.length);
        minute += 1
      ) {
        measured += values[minute]!;
        planned += load.value.total[minute]!;
      }
      if (planned < 1) return null;
      const ratio = measured / planned;
      let peakIndex = nowOff;
      for (let minute = nowOff; minute < DAY; minute += 1) {
        if (load.value.total[minute]! > load.value.total[peakIndex]!) peakIndex = minute;
      }
      return { ratio, peak: load.value.total[peakIndex]! * ratio, at: peakIndex };
    });

    const fix = computed(() => {
      const run = selectedRun.value;
      if (!run || !selectedId.value) return null;
      if (nowOffset.value !== null && offsetOfRun(run) < nowOffset.value) return null;
      if (plan.value.overRanges.length === 0 || plan.value.overWithout) return null;
      const peak = run.peak;
      const fits = (offset: number) => {
        for (let minute = offset; minute < DAY; minute += 1) {
          const value = loadAt(run, minute - offset, peak);
          if (value < 1 && minute - offset > 60) return true;
          if (load.value.without[minute]! + value > safeLimit.value) return false;
        }
        return true;
      };
      const origin = offsetOfRun(run);
      const earliest = nowOffset.value ?? 0;
      for (let distance = SAMPLE; distance < DAY; distance += SAMPLE) {
        for (const at of [origin - distance, origin + distance]) {
          if (at >= earliest && at < 1380 && fits(at))
            return { run, at: (at + startMin.value) % DAY };
        }
      }
      return null;
    });

    let observer: ResizeObserver | undefined;
    onMounted(() => {
      const node = chartRef.value;
      if (!node) return;
      const read = () => {
        const width = node.clientWidth;
        const height = node.clientHeight;
        const prev = size.value;
        if (prev.width === width && prev.height === height) return;
        size.value = { width, height };
      };
      read();
      observer = new ResizeObserver(read);
      observer.observe(node);
    });

    onUnmounted(() => {
      observer?.disconnect();
      clearTimeout(glideTimer.value);
    });

    watch(
      normalized,
      (next) => {
        latestRuns.value = next;
      },
      { immediate: true, flush: "post" },
    );

    watch(
      editing,
      (id) => {
        if (!id) return;
        requestAnimationFrame(() => {
          hostRef.value?.querySelector<HTMLInputElement>(".ui-rlpc__editor input")?.focus();
        });
      },
      { flush: "post" },
    );

    const glide = () => {
      gliding.value = true;
      clearTimeout(glideTimer.value);
      glideTimer.value = setTimeout(() => {
        gliding.value = false;
      }, GLIDE_MS);
    };

    const commit = (next: PlannedRun[]) => {
      latestRuns.value = next;
      if (props.runs === undefined) internal.value = next;
      props.onRunsChange?.(next);
    };

    const select = (id: string) => {
      picked.value = id;
      props.onSelectedChange?.(id);
    };

    const place = (id: string, offset: number) => {
      const run = normalized.value.find((item) => item.id === id);
      if (!run) return;
      const floor = nowOffset.value === null ? 0 : Math.ceil(nowOffset.value / SAMPLE) * SAMPLE;
      const at = Math.min(1380, Math.max(floor, Math.round(offset / SAMPLE) * SAMPLE));
      if (offsetOfRun(run) === at) return;
      commit(
        normalized.value.map((item) =>
          item.id === id ? Object.assign({}, item, { at: (at + startMin.value) % DAY }) : item,
        ),
      );
    };

    const closeEditor = (restore = true) => {
      const id = editing.value;
      const more =
        id && hostRef.value
          ? hostRef.value.querySelector<HTMLElement>(`[data-more="${cssEscape(id)}"]`)
          : null;
      editing.value = null;
      if (restore && more) requestAnimationFrame(() => more.focus());
    };

    const spread = () => {
      const positions = new Map(normalized.value.map((run) => [run.id, run.at]));
      const movable = visible.value.filter(
        (run) => nowOffset.value === null || offsetOfRun(run) >= nowOffset.value,
      );
      for (let round = 0; round < 3; round += 1) {
        for (const run of movable) {
          const others = new Float64Array(DAY);
          for (const other of visible.value) {
            if (other.id === run.id) continue;
            addLoad(
              others,
              other,
              offsetOf(positions.get(other.id) ?? other.at, startMin.value),
              other.peak,
            );
          }
          const chosen = bestSlot(
            run,
            others,
            nowOffset.value ?? 0,
            offsetOf(positions.get(run.id) ?? run.at, startMin.value),
            180,
          );
          positions.set(run.id, (chosen + startMin.value) % DAY);
        }
      }
      glide();
      commit(
        normalized.value.map((run) =>
          Object.assign({}, run, { at: positions.get(run.id) ?? run.at }),
        ),
      );
    };

    const add = () => {
      const peaks = visible.value.map((run) => run.peak).toSorted((a, b) => a - b);
      const base: PlannedRun = {
        id: `run-${Date.now().toString(36)}`,
        name: "New run",
        at: 0,
        peak: peaks[Math.floor(peaks.length / 2)] ?? Math.round(safeLimit.value / 3),
        rise: 40,
        halfLife: 70,
        days: props.today,
      };
      const from = Math.ceil((nowOffset.value ?? 0) / 15) * 15;
      const duration = durationOf(base);
      let fit = -1;
      for (let at = from; at <= DAY - duration && fit < 0; at += 15) {
        let ok = true;
        for (let minute = at; minute < at + duration && ok; minute += 1) {
          ok =
            load.value.total[minute]! + loadAt(base, minute - at, base.peak) <=
            safeLimit.value * safeBuffer.value;
        }
        if (ok) fit = at;
      }
      if (fit < 0) fit = bestSlot(base, load.value.total, from, from);
      const next = { ...base, at: (fit + startMin.value) % DAY };
      glide();
      commit([...normalized.value, next]);
      select(next.id);
      fresh.value = next.id;
      later(() => {
        if (fresh.value === next.id) fresh.value = null;
      }, FRESH_MS);
      later(() => {
        editing.value = next.id;
      }, EDIT_MS);
    };

    const remove = (id: string) => {
      if (editing.value === id) editing.value = null;
      const host = hostRef.value;
      const lane = host?.querySelector(`[data-run="${cssEscape(id)}"]`);
      const hadFocus = !!lane && lane.contains(document.activeElement);
      leaving.value = [...leaving.value, id];
      later(() => {
        leaving.value = leaving.value.filter((item) => item !== id);
        glide();
        commit(latestRuns.value.filter((run) => run.id !== id));
        if (hadFocus && host) {
          const ids = visible.value.map((run) => run.id);
          const neighbour = ids[ids.indexOf(id) + 1] ?? ids[ids.indexOf(id) - 1];
          requestAnimationFrame(() => {
            (
              host.querySelector<HTMLElement>(
                neighbour ? `[data-run="${cssEscape(neighbour)}"] .ui-rlpc__bar` : ".ui-rlpc__add",
              ) ?? host.querySelector<HTMLElement>(".ui-rlpc__add")
            )?.focus();
          });
        }
      }, LEAVE_MS);
    };

    const update = (id: string, patch: Partial<PlannedRun>) => {
      commit(latestRuns.value.map((run) => (run.id === id ? Object.assign({}, run, patch) : run)));
    };

    const pointerMinute = (clientX: number) => {
      const box = trackRef.value?.getBoundingClientRect();
      if (!box || box.width === 0) return 0;
      return ((clientX - box.left) / box.width) * DAY;
    };

    const startDrag = (event: PointerEvent, run: PlannedRun) => {
      select(run.id);
      if (nowOffset.value !== null && offsetOfRun(run) < nowOffset.value) return;
      dragRef.value = {
        id: run.id,
        offset: pointerMinute(event.clientX) - offsetOfRun(run),
      };
      drag.value = run.id;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    };

    const moveDrag = (event: PointerEvent) => {
      const dragState = dragRef.value;
      if (!dragState) return;
      place(dragState.id, pointerMinute(event.clientX) - dragState.offset);
    };

    const endDrag = () => {
      dragRef.value = null;
      drag.value = null;
    };

    const keyBar = (event: KeyboardEvent, run: PlannedRun) => {
      if (nowOffset.value !== null && offsetOfRun(run) < nowOffset.value) return;
      const offset = offsetOfRun(run);
      const step = event.shiftKey ? 60 : 15;
      const key = event.key;
      if (key === "Enter") {
        event.preventDefault();
        editing.value = run.id;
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

    const width = computed(() => size.value.width);
    const height = computed(() => size.value.height);
    const samples = computed(() => Math.max(2, Math.round(width.value / 4) + 1));

    const targets = computed(() => {
      const total = new Float32Array(samples.value);
      const sel = new Float32Array(samples.value);
      for (let index = 0; index < samples.value; index += 1) {
        const minute = minuteAt(index, samples.value);
        total[index] = load.value.total[minute]! / safeLimit.value;
        sel[index] = load.value.sel[minute]! / safeLimit.value;
      }
      return { total, sel };
    });

    watch(
      [targets, samples, width],
      (_next, _prev, onCleanup) => {
        if (width.value === 0) return;
        let current = anim;
        if (current.total.length !== samples.value) {
          current = {
            total: new Float32Array(samples.value),
            sel: new Float32Array(samples.value),
          };
          anim.total = current.total;
          anim.sel = current.sel;
        }
        const reduced =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const canAnimate = !reduced && typeof requestAnimationFrame === "function";
        let frame = 0;
        const step = () => {
          let changed = false;
          for (let index = 0; index < samples.value; index += 1) {
            for (const key of ["total", "sel"] as const) {
              const target = targets.value[key][index]!;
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
          shape.value = { total: current.total, sel: current.sel };
          if (changed) frame = requestAnimationFrame(step);
        };
        if (canAnimate) {
          frame = requestAnimationFrame(step);
        } else {
          for (let index = 0; index < samples.value; index += 1) {
            current.total[index] = targets.value.total[index]!;
            current.sel[index] = targets.value.sel[index]!;
          }
          shape.value = { total: current.total, sel: current.sel };
        }
        onCleanup(() => cancelAnimationFrame(frame));
      },
      { immediate: true, flush: "post" },
    );

    const zeroShape = computed(() => ({
      total: new Float32Array(samples.value),
      sel: new Float32Array(samples.value),
    }));
    const view = computed(() =>
      shape.value.total.length === samples.value ? shape.value : zeroShape.value,
    );

    const xAt = (index: number) => (index / (samples.value - 1)) * width.value;
    const yAt = (fraction: number) =>
      height.value * (1 - Math.min(HEADROOM, Math.max(0, fraction)) / HEADROOM);

    const sampleNow = computed(() =>
      nowOffset.value === null ? -1 : sampleAt(nowOffset.value, samples.value),
    );
    const measured = computed(() => {
      const values = actualValues.value;
      if (!values || nowOffset.value === null || values.length === 0) return null;
      return values[Math.min(nowOffset.value, values.length) - 1]! / safeLimit.value;
    });

    const displayTotal = computed(() => {
      const total = view.value.total;
      const at = sampleNow.value;
      const measure = measured.value;
      if (measure === null || at < 0) return total;
      const adjusted = Float32Array.from(total);
      const delta = measure - adjusted[at]!;
      for (let index = at; index < samples.value; index += 1) {
        adjusted[index] = Math.max(
          0,
          adjusted[index]! + delta * Math.exp(-(((index - at) / (samples.value - 1)) * DAY) / 40),
        );
      }
      return adjusted;
    });

    const curve = (values: Float32Array) => {
      if (width.value === 0) return "";
      const points: Point[] = [];
      for (let index = 0; index < samples.value; index += 1) {
        points.push([xAt(index), yAt(values[index] ?? 0)]);
      }
      return curveOf(points);
    };

    const planCurve = computed(() => curve(displayTotal.value));
    const selCurve = computed(() => curve(view.value.sel));
    const areaOf = (path: string) =>
      path ? `${path} L ${width.value} ${height.value} L 0 ${height.value} Z` : "";
    const planArea = computed(() => areaOf(planCurve.value));
    const selArea = computed(() => areaOf(selCurve.value));
    const limitY = computed(() => yAt(1));
    const bufferY = computed(() => yAt(safeBuffer.value));
    const nowX = computed(() =>
      nowOffset.value === null ? null : (nowOffset.value / DAY) * width.value,
    );

    const displayPeakIndex = computed(() => {
      let index = 0;
      for (let at = 1; at < samples.value; at += 1) {
        if (displayTotal.value[at]! > displayTotal.value[index]!) index = at;
      }
      return index;
    });

    const displayOver = computed(() => {
      const ranges: Array<[number, number]> = [];
      for (let index = 0; index < samples.value; index += 1) {
        if (displayTotal.value[index]! <= 1) continue;
        const last = ranges[ranges.length - 1];
        if (last && last[1] === index - 1) last[1] = index;
        else ranges.push([index, index]);
      }
      return ranges;
    });

    const actualCurve = computed(() => {
      const values = actualValues.value;
      const nowOff = nowOffset.value;
      if (!values || nowOff === null || width.value === 0) return "";
      const points: Point[] = [];
      const end = sampleAt(Math.min(nowOff, values.length) - 1, samples.value);
      for (let index = 0; index <= end; index += 1) {
        const minute = Math.min(
          values.length - 1,
          Math.round((index / (samples.value - 1)) * (DAY - 1)),
        );
        points.push([xAt(index), yAt((values[minute] ?? 0) / safeLimit.value)]);
      }
      points.push([
        (nowOff / DAY) * width.value,
        yAt((values[Math.min(nowOff, values.length) - 1] ?? 0) / safeLimit.value),
      ]);
      return curveOf(points);
    });

    const hovered = computed(() => {
      const at = hover.value;
      if (at === null) return 0;
      const values = actualValues.value;
      const nowOff = nowOffset.value;
      if (values && nowOff !== null && at < nowOff) return values[at] ?? 0;
      return load.value.total[at] ?? 0;
    });

    const checkpointInfo = computed(() =>
      props.checkpoint
        ? {
            ...props.checkpoint,
            offset: offsetOf(props.checkpoint.at, startMin.value),
            load: load.value.total[offsetOf(props.checkpoint.at, startMin.value)]!,
          }
        : null,
    );

    const axis = computed(() =>
      Array.from({ length: 8 }, (_, index) => ({
        minute: index * 180,
        label: `${String((props.startHour + index * 3) % 24).padStart(2, "0")}:00`,
      })),
    );

    const overLabel = computed(() =>
      isOver.value
        ? `${clockOf(plan.value.overRanges[0]![0] + startMin.value)}–${clockOf(
            plan.value.overRanges[plan.value.overRanges.length - 1]![1] + startMin.value + 1,
          )}`
        : "",
    );

    const result = computed<VNodeChild>(() => {
      if (isOver.value) {
        return plan.value.overWithout
          ? `Over the limit even without ${selectedRun.value?.name ?? "this run"} – try Spread out, or move another run`
          : [
              `${selectedRun.value?.name ?? "This run"} takes the day over the limit at ${clockOf(
                plan.value.overRanges[0]![0] + startMin.value,
              )}.`,
              fix.value ? ` It fits at ${clockOf(fix.value.at)}.` : null,
            ];
      }
      if (forecast.value && Math.abs(forecast.value.ratio - 1) >= 0.03) {
        return [
          "Today runs ",
          h(Num, { value: `${Math.round(Math.abs(forecast.value.ratio - 1) * 100)}%`, width: 3.9 }),
          ` ${forecast.value.ratio > 1 ? "above" : "below"} plan – at this pace the peak reaches `,
          h(Num, {
            value: `${Math.round((forecast.value.peak / safeLimit.value) * 100)}%`,
            width: 4.9,
          }),
          ` of the limit at ${clockOf(forecast.value.at + startMin.value)}`,
        ];
      }
      if (checkpointInfo.value) {
        const info = checkpointInfo.value;
        if (info.load >= safeLimit.value / 100) {
          return [
            h(Num, { value: tokens(info.load), width: 3.9 }),
            ` / min still running when the ${info.label.toLowerCase()} starts at ${clockOf(info.at)}`,
          ];
        }
        return `All quiet by the ${info.label.toLowerCase()} at ${clockOf(info.at)}`;
      }
      return "Stays under the limit all day";
    });

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-rlpc", props.className, attrClass as string | undefined);

      return h(
        "div",
        {
          ...rest,
          ref: hostRef,
          className: classValue,
          "data-over": isOver.value ? "" : undefined,
          "data-gliding": gliding.value ? "" : undefined,
          style: selectedRun.value
            ? withVars({ "--ui-rlpc-accent": accent.value } as Vars)
            : undefined,
        },
        [
          h("header", { className: "ui-rlpc__head" }, [
            h("div", { className: "ui-rlpc__heading" }, [
              h("h3", { className: "ui-rlpc__title" }, props.title),
              h(
                "p",
                { className: "ui-rlpc__sub" },
                `${visible.value.length} ${visible.value.length === 1 ? "run" : "runs"} · ${tokens(
                  plan.value.amount,
                )} tokens · ${tokens(safeLimit.value)} / min`,
              ),
            ]),
            h("div", { className: "ui-rlpc__head-end" }, [
              h(
                "span",
                {
                  className: "ui-rlpc__badge",
                  "data-state": isOver.value ? "over" : isClose.value ? "close" : "ok",
                },
                isOver.value
                  ? `Over limit · ${overLabel.value}`
                  : `${isClose.value ? "Close to limit" : "Under limit"} · peak ${peakPct.value}%`,
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-rlpc__btn",
                  onClick: spread,
                  disabled: !visible.value.some(
                    (run) => nowOffset.value === null || offsetOfRun(run) >= nowOffset.value,
                  ),
                },
                {
                  default: () => [
                    h(
                      "svg",
                      {
                        viewBox: "0 0 16 16",
                        fill: "none",
                        stroke: "currentColor",
                        "stroke-width": "1.4",
                        "stroke-linecap": "round",
                        "stroke-linejoin": "round",
                        "aria-hidden": "true",
                      },
                      [
                        h("path", {
                          d: "M2.5 11.5c1.6 0 2-6 3.5-6s1.9 6 3.5 6 1.9-6 3.5-6",
                        }),
                        h("path", { d: "M2.5 13.5h11" }),
                      ],
                    ),
                    "Spread out",
                  ],
                },
              ),
            ]),
          ]),
          h("div", { className: "ui-rlpc__body" }, [
            h("div", { className: "ui-rlpc__row ui-rlpc__row--chart" }, [
              h("div", { className: "ui-rlpc__scale", "aria-hidden": "true" }, [
                h(
                  "span",
                  { "data-limit": "", style: { top: `${limitY.value}px` } },
                  tokens(safeLimit.value),
                ),
                h(
                  "span",
                  { style: { top: `${bufferY.value}px` } },
                  tokens(safeLimit.value * safeBuffer.value),
                ),
              ]),
              h(
                "div",
                {
                  ref: chartRef,
                  className: "ui-rlpc__chart",
                  onPointermove: (event: PointerEvent) => {
                    if (dragRef.value) {
                      hover.value = null;
                      return;
                    }
                    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
                    const share = (event.clientX - box.left) / box.width;
                    const minute = Math.floor(share * DAY);
                    hover.value = share >= 0 && share < 1 ? minute : null;
                  },
                  onPointerleave: () => {
                    hover.value = null;
                  },
                },
                [
                  h(
                    "svg",
                    {
                      class: "ui-rlpc__svg",
                      width: width.value,
                      height: height.value,
                      "aria-hidden": "true",
                    },
                    [
                      h("defs", {}, [
                        h(
                          "linearGradient",
                          { id: `${uid}-gray`, x1: "0", y1: "0", x2: "0", y2: "1" },
                          [
                            h("stop", { offset: "0", class: "ui-rlpc__stop-gray" }),
                            h("stop", {
                              offset: "1",
                              class: "ui-rlpc__stop-gray",
                              stopOpacity: "0",
                            }),
                          ],
                        ),
                        h(
                          "linearGradient",
                          { id: `${uid}-blue`, x1: "0", y1: "0", x2: "0", y2: "1" },
                          [
                            h("stop", { offset: "0", class: "ui-rlpc__stop-blue" }),
                            h("stop", {
                              offset: "1",
                              class: "ui-rlpc__stop-blue",
                              stopOpacity: "0",
                            }),
                          ],
                        ),
                        h(
                          "pattern",
                          {
                            id: `${uid}-hatch`,
                            width: "6",
                            height: "6",
                            patternUnits: "userSpaceOnUse",
                            patternTransform: "rotate(45)",
                          },
                          [
                            h("rect", {
                              class: "ui-rlpc__hatch-bg",
                              width: "6",
                              height: "6",
                            }),
                            h("line", {
                              class: "ui-rlpc__hatch-line",
                              x1: "0",
                              y1: "0",
                              x2: "0",
                              y2: "6",
                            }),
                          ],
                        ),
                        h("clipPath", { id: `${uid}-over` }, [
                          h("rect", {
                            x: "0",
                            y: "0",
                            width: width.value,
                            height: Math.max(0, limitY.value),
                          }),
                        ]),
                        h("clipPath", { id: `${uid}-future` }, [
                          h("rect", {
                            x: nowX.value ?? 0,
                            y: "-20",
                            width: Math.max(0, width.value - (nowX.value ?? 0)),
                            height: height.value + 40,
                          }),
                        ]),
                      ]),
                      h("line", {
                        class: "ui-rlpc__buffer",
                        x1: "0",
                        x2: width.value,
                        y1: Math.round(bufferY.value) + 0.5,
                        y2: Math.round(bufferY.value) + 0.5,
                      }),
                      ...displayOver.value.map(([from, to]) => {
                        const left = xAt(Math.max(0, from - 0.5));
                        const right = xAt(Math.min(samples.value - 1, to + 0.5));
                        return h("rect", {
                          key: from,
                          fill: `url(#${uid}-hatch)`,
                          x: left,
                          y: "0",
                          width: Math.max(2, right - left),
                          height: height.value,
                        });
                      }),
                      planArea.value
                        ? h("path", {
                            d: planArea.value,
                            fill: `url(#${uid}-gray)`,
                            "clip-path": actualValues.value ? `url(#${uid}-future)` : undefined,
                          })
                        : null,
                      selArea.value
                        ? h("path", { d: selArea.value, fill: `url(#${uid}-blue)` })
                        : null,
                      h("line", {
                        class: "ui-rlpc__limit",
                        x1: "0",
                        x2: width.value,
                        y1: limitY.value,
                        y2: limitY.value,
                      }),
                      planCurve.value
                        ? h("path", {
                            class: "ui-rlpc__line",
                            "data-plan": actualValues.value ? "" : undefined,
                            d: planCurve.value,
                            "clip-path": actualValues.value ? `url(#${uid}-future)` : undefined,
                          })
                        : null,
                      actualCurve.value
                        ? h("path", {
                            class: "ui-rlpc__line",
                            "data-actual": "",
                            d: actualCurve.value,
                          })
                        : null,
                      selCurve.value
                        ? h("path", {
                            class: "ui-rlpc__line",
                            "data-sel": "",
                            d: selCurve.value,
                          })
                        : null,
                      planCurve.value
                        ? h("path", {
                            class: "ui-rlpc__line",
                            "data-over": "",
                            d: planCurve.value,
                            "clip-path": `url(#${uid}-over)`,
                          })
                        : null,
                      checkpointInfo.value
                        ? h("line", {
                            class: "ui-rlpc__checkpoint",
                            x1: (checkpointInfo.value.offset / DAY) * width.value,
                            x2: (checkpointInfo.value.offset / DAY) * width.value,
                            y1: "0",
                            y2: height.value,
                          })
                        : null,
                      nowX.value !== null
                        ? h("line", {
                            class: "ui-rlpc__now",
                            x1: nowX.value,
                            x2: nowX.value,
                            y1: "0",
                            y2: height.value,
                          })
                        : null,
                      hover.value !== null
                        ? h("line", {
                            class: "ui-rlpc__guide",
                            x1: (hover.value / DAY) * width.value,
                            x2: (hover.value / DAY) * width.value,
                            y1: "0",
                            y2: height.value,
                          })
                        : null,
                    ],
                  ),
                  nowX.value !== null
                    ? h(
                        "span",
                        {
                          className: "ui-rlpc__flag",
                          "data-now": "",
                          "data-quiet":
                            plan.value.peak > 0 &&
                            Math.abs((plan.value.peakIndex / DAY) * width.value - nowX.value) < 110
                              ? ""
                              : undefined,
                          style: { left: `${nowX.value}px` },
                          "aria-hidden": "true",
                        },
                        `Now ${clockOf(props.now ?? 0)}`,
                      )
                    : null,
                  checkpointInfo.value
                    ? h(
                        "span",
                        {
                          className: "ui-rlpc__flag",
                          "data-side":
                            (checkpointInfo.value.offset / DAY) * width.value + 170 > width.value
                              ? "left"
                              : undefined,
                          "data-quiet":
                            plan.value.peak > 0 &&
                            Math.abs(
                              ((plan.value.peakIndex - checkpointInfo.value.offset) / DAY) *
                                width.value,
                            ) < 110
                              ? ""
                              : undefined,
                          style: { left: `${(checkpointInfo.value.offset / DAY) * 100}%` },
                          "aria-hidden": "true",
                        },
                        `${checkpointInfo.value.label} ${clockOf(checkpointInfo.value.at)}`,
                      )
                    : null,
                  plan.value.peak > 0
                    ? h(
                        "span",
                        {
                          className: "ui-rlpc__peak",
                          "data-over":
                            displayTotal.value[displayPeakIndex.value]! > 1 ? "" : undefined,
                          "data-side":
                            displayPeakIndex.value > (samples.value - 1) * 0.72
                              ? "left"
                              : undefined,
                          style: {
                            left: `${xAt(displayPeakIndex.value)}px`,
                            top: `${yAt(displayTotal.value[displayPeakIndex.value] ?? 0)}px`,
                          },
                          "aria-hidden": "true",
                        },
                        [
                          h("i"),
                          h(
                            "b",
                            {},
                            `Peak ${tokens(plan.value.peak)} · ${clockOf(
                              plan.value.peakIndex + startMin.value,
                            )}`,
                          ),
                        ],
                      )
                    : null,
                  hover.value !== null
                    ? h(
                        "span",
                        {
                          className: "ui-rlpc__tip",
                          "data-side": hover.value > DAY * 0.72 ? "left" : undefined,
                          style: {
                            left: `${(hover.value / DAY) * 100}%`,
                            top: `${yAt(hovered.value / safeLimit.value)}px`,
                          },
                          "aria-hidden": "true",
                        },
                        `${clockOf(hover.value + startMin.value)} · ${tokens(hovered.value)} / min${
                          actualValues.value &&
                          nowOffset.value !== null &&
                          hover.value < nowOffset.value
                            ? " measured"
                            : ""
                        }`,
                      )
                    : null,
                ],
              ),
            ]),
            h("div", { className: "ui-rlpc__row ui-rlpc__row--axis", "aria-hidden": "true" }, [
              h("span"),
              h(
                "div",
                { className: "ui-rlpc__axis" },
                axis.value.map((entry) =>
                  h(
                    "span",
                    { key: entry.minute, style: { left: `${(entry.minute / DAY) * 100}%` } },
                    entry.label,
                  ),
                ),
              ),
            ]),
            h(
              "div",
              { className: "ui-rlpc__lanes", role: "group", "aria-label": "Scheduled runs" },
              [
                h(
                  "div",
                  {
                    ref: trackRef,
                    className: "ui-rlpc__lanes-track",
                    "aria-hidden": "true",
                  },
                  [
                    ...axis.value.slice(1).map((entry) =>
                      h("i", {
                        key: entry.minute,
                        className: "ui-rlpc__vline",
                        style: { left: `${(entry.minute / DAY) * 100}%` },
                      }),
                    ),
                    checkpointInfo.value
                      ? h("i", {
                          className: "ui-rlpc__vline",
                          "data-dashed": "",
                          style: { left: `${(checkpointInfo.value.offset / DAY) * 100}%` },
                        })
                      : null,
                    nowOffset.value !== null
                      ? h("i", {
                          className: "ui-rlpc__vline",
                          "data-now": "",
                          style: { left: `${(nowOffset.value / DAY) * 100}%` },
                        })
                      : null,
                  ],
                ),
                ...visible.value.map((run) => {
                  const offset = offsetOfRun(run);
                  const span = Math.min(durationOf(run), DAY - offset);
                  const started = nowOffset.value !== null && offset < nowOffset.value;
                  const laneState = started
                    ? nowOffset.value !== null && nowOffset.value < offset + span
                      ? "running"
                      : "done"
                    : undefined;
                  const isPicked = run.id === selectedId.value;
                  const isEditing = editing.value === run.id;
                  const marks = marksOf(run.id);
                  const overSegments = plan.value.overRanges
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
                        normalized.value.findIndex((item) => item.id === run.id),
                      ) % COLORS.length
                    ]!;
                  return h(
                    "div",
                    {
                      key: run.id,
                      className: "ui-rlpc__row ui-rlpc__lane",
                      "data-on": isPicked ? "" : undefined,
                      "data-state": laneState,
                      "data-fresh": fresh.value === run.id ? "" : undefined,
                      "data-leaving": leaving.value.includes(run.id) ? "" : undefined,
                      "data-editing": isEditing ? "" : undefined,
                      "data-run": run.id,
                      style: withVars({ "--k": color } as Vars),
                      onPointerdown: () => select(run.id),
                    },
                    [
                      h("div", { className: "ui-rlpc__who" }, [
                        h(
                          "span",
                          { className: "ui-rlpc__mark", "aria-hidden": "true" },
                          marks.map((on, slot) =>
                            h("i", { key: slot, "data-on": on ? "" : undefined }),
                          ),
                        ),
                        h("span", { className: "ui-rlpc__name", title: run.name }, run.name),
                        h(
                          "span",
                          { className: "ui-rlpc__at" },
                          laneState === "running" ? "Running" : clockOf(run.at),
                        ),
                      ]),
                      h("div", { className: "ui-rlpc__slot" }, [
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            role: "slider",
                            className: "ui-rlpc__bar",
                            "data-on": isPicked ? "" : undefined,
                            "data-state": laneState,
                            "data-drag": drag.value === run.id ? "" : undefined,
                            "data-tight": (span / DAY) * width.value < 38 ? "" : undefined,
                            "aria-label": run.name,
                            "aria-valuemin": nowOffset.value ?? 0,
                            "aria-valuemax": 1380,
                            "aria-valuenow": offset,
                            "aria-valuetext": `${run.name} starts at ${clockOf(
                              run.at,
                            )}, up to ${tokens(run.peak)} tokens a minute${
                              started ? ", already started" : ""
                            }`,
                            "aria-disabled": started || undefined,
                            "aria-describedby": `${uid}-verdict`,
                            style: {
                              left: `min(${(offset / DAY) * 100}%, calc(100% - 18px))`,
                              width: `${(span / DAY) * 100}%`,
                            },
                            onPointerdown: (event: PointerEvent) => startDrag(event, run),
                            onPointermove: moveDrag,
                            onPointerup: endDrag,
                            onPointercancel: endDrag,
                            onFocusin: () => select(run.id),
                            onKeydown: (event: KeyboardEvent) => keyBar(event, run),
                          },
                          {
                            default: () => [
                              ...overSegments.map((segment) =>
                                h("span", {
                                  key: segment.left,
                                  className: "ui-rlpc__bar-over",
                                  style: {
                                    left: `${segment.left * 100}%`,
                                    width: `${segment.width * 100}%`,
                                  },
                                }),
                              ),
                              h("span", { className: "ui-rlpc__bar-peak" }, tokens(run.peak)),
                            ],
                          },
                        ),
                        !started
                          ? h("span", { className: "ui-rlpc__row-tools" }, [
                              h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-rlpc__square",
                                  "aria-label": `Remove ${run.name}`,
                                  title: "Remove",
                                  onClick: () => remove(run.id),
                                },
                                {
                                  default: () =>
                                    h(
                                      "svg",
                                      {
                                        viewBox: "0 0 16 16",
                                        fill: "none",
                                        stroke: "currentColor",
                                        "stroke-width": "1.5",
                                        "stroke-linecap": "round",
                                        "aria-hidden": "true",
                                      },
                                      [h("path", { d: "m4.5 4.5 7 7m0-7-7 7" })],
                                    ),
                                },
                              ),
                              h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-rlpc__square",
                                  "data-more": run.id,
                                  "aria-label": `Edit ${run.name}`,
                                  "aria-haspopup": "dialog",
                                  "aria-expanded": isEditing,
                                  title: "Edit",
                                  onClick: () =>
                                    isEditing ? closeEditor() : (editing.value = run.id),
                                },
                                {
                                  default: () =>
                                    h(
                                      "svg",
                                      {
                                        viewBox: "0 0 16 16",
                                        fill: "currentColor",
                                        "aria-hidden": "true",
                                      },
                                      [
                                        h("circle", { cx: "3.5", cy: "8", r: "1.25" }),
                                        h("circle", { cx: "8", cy: "8", r: "1.25" }),
                                        h("circle", { cx: "12.5", cy: "8", r: "1.25" }),
                                      ],
                                    ),
                                },
                              ),
                            ])
                          : null,
                        isEditing
                          ? h(
                              Popover,
                              {
                                open: true,
                                onOpenChange: (next: boolean) => {
                                  if (!next) closeEditor(true);
                                },
                              },
                              {
                                default: () =>
                                  h(
                                    PopoverContent,
                                    {
                                      unstyled: true,
                                      inline: true,
                                      initialFocus: ".ui-rlpc__field input" as never,
                                      className: "ui-rlpc__editor",
                                      role: "dialog",
                                      "aria-label": `Edit ${run.name}`,
                                      onPointerdown: (event: Event) => event.stopPropagation(),
                                    },
                                    {
                                      default: () => [
                                        h(
                                          "label",
                                          {
                                            className: "ui-rlpc__field ui-rlpc__field--wide",
                                            for: `${uid}-edit-name`,
                                          },
                                          [
                                            h("span", {}, "Name"),
                                            h(Input, {
                                              unstyled: true,
                                              id: `${uid}-edit-name`,
                                              autoFocus: true,
                                              type: "text",
                                              value: run.name,
                                              onInput: (event: Event) => {
                                                const target = event.target as HTMLInputElement;
                                                update(run.id, { name: target.value });
                                              },
                                            }),
                                          ],
                                        ),
                                        h(
                                          "label",
                                          { className: "ui-rlpc__field", for: `${uid}-edit-start` },
                                          [
                                            h("span", {}, "Starts"),
                                            h(Input, {
                                              unstyled: true,
                                              id: `${uid}-edit-start`,
                                              type: "time",
                                              step: 300,
                                              value: clockOf(run.at),
                                              onInput: (event: Event) => {
                                                const value = (event.target as HTMLInputElement)
                                                  .value;
                                                const parts = value.split(":").map(Number);
                                                const hours = parts[0];
                                                const minutes = parts[1];
                                                if (
                                                  Number.isFinite(hours) &&
                                                  Number.isFinite(minutes)
                                                ) {
                                                  glide();
                                                  place(
                                                    run.id,
                                                    offsetOf(
                                                      (hours ?? 0) * 60 + (minutes ?? 0),
                                                      startMin.value,
                                                    ),
                                                  );
                                                }
                                              },
                                            }),
                                          ],
                                        ),
                                        h(
                                          "label",
                                          { className: "ui-rlpc__field", for: `${uid}-edit-peak` },
                                          [
                                            h("span", {}, "Peak"),
                                            h("span", { className: "ui-rlpc__input-unit" }, [
                                              h(Input, {
                                                unstyled: true,
                                                id: `${uid}-edit-peak`,
                                                type: "number",
                                                min: "1",
                                                step: 1,
                                                value: String(Math.round(run.peak / 1000)),
                                                onInput: (event: Event) => {
                                                  const value = Number(
                                                    (event.target as HTMLInputElement).value,
                                                  );
                                                  update(run.id, {
                                                    peak: Math.max(1, value || 1) * 1000,
                                                  });
                                                },
                                              }),
                                              h("i", {}, "k / min"),
                                            ]),
                                          ],
                                        ),
                                        h(
                                          "label",
                                          { className: "ui-rlpc__field", for: `${uid}-edit-rise` },
                                          [
                                            h("span", {}, "Climbs for"),
                                            h("span", { className: "ui-rlpc__input-unit" }, [
                                              h(Input, {
                                                unstyled: true,
                                                id: `${uid}-edit-rise`,
                                                type: "number",
                                                min: "1",
                                                step: 5,
                                                value: String(run.rise ?? 30),
                                                onInput: (event: Event) => {
                                                  const value = Number(
                                                    (event.target as HTMLInputElement).value,
                                                  );
                                                  update(run.id, {
                                                    rise: Math.max(1, value || 1),
                                                  });
                                                },
                                              }),
                                              h("i", {}, "min"),
                                            ]),
                                          ],
                                        ),
                                        h(
                                          "label",
                                          {
                                            className: "ui-rlpc__field",
                                            for: `${uid}-edit-half-life`,
                                          },
                                          [
                                            h("span", {}, "Halves every"),
                                            h("span", { className: "ui-rlpc__input-unit" }, [
                                              h(Input, {
                                                unstyled: true,
                                                id: `${uid}-edit-half-life`,
                                                type: "number",
                                                min: "5",
                                                step: 5,
                                                value: String(run.halfLife ?? 45),
                                                onInput: (event: Event) => {
                                                  const value = Number(
                                                    (event.target as HTMLInputElement).value,
                                                  );
                                                  update(run.id, {
                                                    halfLife: Math.max(5, value || 5),
                                                  });
                                                },
                                              }),
                                              h("i", {}, "min"),
                                            ]),
                                          ],
                                        ),
                                        h("div", { className: "ui-rlpc__editor-foot" }, [
                                          h(
                                            Button,
                                            {
                                              unstyled: true,
                                              type: "button",
                                              className: "ui-rlpc__done",
                                              onClick: () => closeEditor(true),
                                            },
                                            { default: () => "Done" },
                                          ),
                                        ]),
                                      ],
                                    },
                                  ),
                              },
                            )
                          : null,
                      ]),
                    ],
                  );
                }),
                visible.value.length === 0
                  ? h("div", { className: "ui-rlpc__row ui-rlpc__lane ui-rlpc__empty" }, [
                      h("span"),
                      h("p", {}, "No runs planned for today yet"),
                    ])
                  : null,
                h("div", { className: "ui-rlpc__row ui-rlpc__add-row" }, [
                  h("div", { className: "ui-rlpc__who" }, [
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rlpc__add",
                        onClick: add,
                      },
                      {
                        default: () => [
                          h(
                            "svg",
                            {
                              viewBox: "0 0 16 16",
                              fill: "none",
                              stroke: "currentColor",
                              "stroke-width": "1.5",
                              "stroke-linecap": "round",
                              "aria-hidden": "true",
                            },
                            [h("path", { d: "M8 3.5v9M3.5 8h9" })],
                          ),
                          "Add run",
                        ],
                      },
                    ),
                  ]),
                ]),
              ],
            ),
          ]),
          h("footer", { className: "ui-rlpc__foot" }, [
            h(
              "p",
              {
                id: `${uid}-verdict`,
                className: "ui-rlpc__verdict",
                "aria-live": "polite",
              },
              result.value as never,
            ),
            fix.value
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-rlpc__fix",
                    onClick: () => {
                      glide();
                      place(fix.value!.run.id, offsetOf(fix.value!.at, startMin.value));
                    },
                  },
                  { default: () => `Move to ${clockOf(fix.value!.at)}` },
                )
              : null,
          ]),
        ],
      );
    };
  },
});
