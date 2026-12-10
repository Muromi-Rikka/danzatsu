import {
  For,
  Repeat,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-queue/agent-queue.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";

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
  icon?: JSX.Element;
  error?: string;
}

export interface QueueWorker {
  id: string;
  name: string;
  detail?: string;
  icon?: JSX.Element;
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
/** The chunk's chart scale ladder: the smallest label that fits the peak. */
const NICE_SCALE_STEPS = [
  4, 6, 8, 10, 12, 16, 20, 24, 30, 40, 50, 60, 80, 100, 120, 160, 200, 300, 400, 500, 600, 800,
  1_000, 1_500, 2_000,
];

type Box = { x: number; y: number; w: number; h: number };
/** One eased readout: where the element shows, and where the render wants it. */
type Tween = {
  el: HTMLElement | null;
  shown: number;
  target: number;
  format: (value: number) => string;
};

/** A readout whose text the frame loop owns; targets are applied after commit. */
function TweenNumber(props: {
  registry: Map<string, Tween>;
  readout: string;
  value: number;
  format: (value: number) => string;
}): JSX.Element {
  let node: HTMLSpanElement | undefined;
  createEffect(
    () => [props.value, props.format, props.readout, props.registry] as const,
    ([value, format, readout, registry]) => {
      let entry = registry.get(readout);
      if (!entry) {
        entry = { el: node ?? null, shown: value, target: value, format };
        registry.set(readout, entry);
      }
      entry.el = node ?? null;
      entry.target = value;
      entry.format = format;
      if (node && !node.textContent) node.textContent = entry.format(entry.shown);
      return undefined;
    },
  );
  return (
    <span
      class="ui-agqc__num"
      ref={(element) => {
        node = element;
      }}
    />
  );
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
  const sorted = [...values].toSorted((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[index]!;
}

/** Queue depth sampled across the window; a job counts while it has no start time. */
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

/** Catmull-Rom through the samples, emitted as cubic beziers in data units. */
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

const MarkIcon = (): JSX.Element => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 18H6C5.05719 18 4.58579 18 4.29289 17.7071C4 17.4142 4 16.9428 4 16C4 15.0572 4 14.5858 4.29289 14.2929C4.58579 14 5.05719 14 6 14H18C18.9428 14 19.4142 14 19.7071 14.2929C20 14.5858 20 15.0572 20 16C20 16.9428 20 17.4142 19.7071 17.7071C19.4142 18 18.9428 18 18 18Z"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.8"
    />
    <path
      d="M4 10H20"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.8"
    />
    <path
      d="M4 6H20"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.8"
    />
  </svg>
);

const PauseIcon = (): JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z"
      stroke="currentColor"
      stroke-width="1.8"
    />
    <path
      d="M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z"
      stroke="currentColor"
      stroke-width="1.8"
    />
  </svg>
);

const PlayIcon = (): JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M6 4.5L18.5 11.4C19.2 11.8 19.2 12.2 18.5 12.6L6 19.5V4.5Z"
      stroke="currentColor"
      stroke-linejoin="round"
      stroke-width="1.8"
    />
  </svg>
);

const MinusIcon = (): JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M20 12L4 12"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.8"
    />
  </svg>
);

const PlusIcon = (): JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 4V20M20 12H4"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.8"
    />
  </svg>
);

const DoneIcon = (): JSX.Element => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5 14L8.5 17.5L19 6.5"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2.4"
    />
  </svg>
);

const FailedIcon = (): JSX.Element => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2.4"
    />
  </svg>
);

const CloseIcon = (): JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M17.999 6.001L6.001 17.999M6.001 6.001L17.999 17.999"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="1.8"
    />
  </svg>
);

const ErrorIcon = (): JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 8V13"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.8"
    />
    <path d="M12 16.5V17" stroke="currentColor" stroke-linecap="round" stroke-width="2" />
    <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" />
  </svg>
);

const SparkleIcon = (): JSX.Element => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z"
      stroke="currentColor"
      stroke-linejoin="round"
      stroke-width="2"
    />
    <path
      d="M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z"
      stroke="currentColor"
      stroke-linejoin="round"
      stroke-width="2"
    />
  </svg>
);

const ToolIcon = (): JSX.Element => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M14.5 4.5C15.6 3.4 17.4 3.4 18.5 4.5C19.6 5.6 19.6 7.4 18.5 8.5L8.5 18.5C7.4 19.6 5.6 19.6 4.5 18.5C3.4 17.4 3.4 15.6 4.5 14.5L14.5 4.5Z"
      stroke="currentColor"
      stroke-linejoin="round"
      stroke-width="1.6"
    />
    <path d="M6 6L9 9" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" />
  </svg>
);

const AgentIcon = (): JSX.Element => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="4" y="7" width="16" height="12" rx="3" stroke="currentColor" stroke-width="1.6" />
    <path d="M12 3V7" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" />
    <path
      d="M9 12.5V13.5M15 12.5V13.5"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="2"
    />
  </svg>
);

const HumanIcon = (): JSX.Element => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="8" r="3.5" stroke="currentColor" stroke-width="1.6" />
    <path
      d="M5 20C5 16.1 8.1 13.5 12 13.5C15.9 13.5 19 16.1 19 20"
      stroke="currentColor"
      stroke-width="1.6"
    />
  </svg>
);

const ArrowUpIcon = (): JSX.Element => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 5.5V19"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2.8"
    />
    <path
      d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2.8"
    />
  </svg>
);

const RetryIcon = (): JSX.Element => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M20 12C20 16.4 16.4 20 12 20C7.6 20 4 16.4 4 12C4 7.6 7.6 4 12 4"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="2.2"
    />
    <path
      d="M12 0.5V7.5M12 0.5H5.5M12 0.5H18.5"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="2.2"
    />
  </svg>
);

/** A Solid node lives in one parent: this builds a fresh glyph for every insertion. */
function KindIcon(props: { kind: QueueKind }): JSX.Element {
  return (
    <Switch fallback={<HumanIcon />}>
      <Match when={props.kind === "llm"}>
        <SparkleIcon />
      </Match>
      <Match when={props.kind === "tool"}>
        <ToolIcon />
      </Match>
      <Match when={props.kind === "agent"}>
        <AgentIcon />
      </Match>
    </Switch>
  );
}

function priorityWeight(job: QueueJob): number {
  return PRIORITY_WEIGHT[job.priority ?? "normal"];
}

export function AgentQueue(props: AgentQueueProps): JSX.Element {
  const jobs = () => props.jobs;
  const workers = () => props.workers;
  const rateLimits = () => props.rateLimits ?? NO_LIMITS;
  const paused = (): boolean => (props.paused === undefined ? false : props.paused);
  const minConcurrency = (): number =>
    props.minConcurrency === undefined ? 1 : props.minConcurrency;
  const maxConcurrency = (): number =>
    props.maxConcurrency === undefined ? 8 : props.maxConcurrency;
  const horizon = (): number => (props.window === undefined ? 120_000 : props.window);
  const title = (): string => (props.title === undefined ? "Queue" : props.title);

  const running = createMemo(() => jobs().filter((job) => job.status === "running"));
  const queued = createMemo(() =>
    jobs()
      .filter((job) => job.status === "queued")
      .map((job, index) => ({ job, index }))
      .toSorted((a, b) => priorityWeight(a.job) - priorityWeight(b.job) || a.index - b.index)
      .map((entry) => entry.job),
  );
  const failed = createMemo(() => jobs().filter((job) => job.status === "failed"));
  const ticking = (): boolean =>
    props.now === undefined &&
    (queued().length > 0 || running().length > 0 || rateLimits().length > 0);
  const clock = useNow(ticking, () => props.now, 100);
  const limit = createMemo(() =>
    rateLimits().find((entry) => entry.from <= clock() && entry.until > clock()),
  );
  const halted = (): boolean => paused() || !!limit();
  const limited = (): boolean => !!limit();

  let rootEl: HTMLDivElement | undefined;
  const [width, setWidth] = createSignal(0);

  onSettled(() => {
    const node = rootEl;
    if (!node) return undefined;
    const measure = () => setWidth(() => node.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  });

  const [uncontrolledOpen, setUncontrolledOpen] = createSignal<string | null>(
    untrack(() => (props.defaultOpenId === undefined ? null : props.defaultOpenId)),
  );
  const open = (): string | null =>
    props.openId !== undefined ? props.openId : uncontrolledOpen();
  const [at, setAt] = createSignal<string | null>(null);
  const [announcement, setAnnouncement] = createSignal("");

  const jobRefs = new Map<string, HTMLButtonElement>();
  const announced = { limited: false, failed: 0, overBackpressure: false };
  const tweens = new Map<string, Tween>();
  const tweenTargets = { ymax: 0 };
  let tweenKick: () => void = () => {};
  let varReady = false;

  const openJob = createMemo(() => jobs().find((job) => job.id === open()) ?? null);

  const setOpen = (next: string | null, job?: QueueJob) => {
    if (props.openId === undefined) setUncontrolledOpen(() => next);
    props.onOpenChange?.(next, job);
  };

  const workerOf = (job: QueueJob | null) =>
    job?.worker ? workers().find((worker) => worker.id === job.worker) : undefined;

  const workerSlot = (job: QueueJob): number => {
    const index = job.worker ? workers().findIndex((worker) => worker.id === job.worker) : -1;
    if (index >= 0) return index;
    const taken = new Set(
      running()
        .filter((other) => other.id !== job.id)
        .map((other) => other.worker ?? ""),
    );
    const free = workers().findIndex((worker) => !taken.has(worker.id));
    return free >= 0 ? free : Math.min(running().indexOf(job), Math.max(0, workers().length - 1));
  };

  const ws = () => workers().length;
  // Only jobs on a worker slot count as running, like the live chunk's `zt`.
  const runningCount = createMemo(
    () =>
      running().filter(
        (job) => job.worker !== undefined && workers().some((worker) => worker.id === job.worker),
      ).length,
  );

  const layout = createMemo(() => {
    const w = width() || 756;
    const narrow = w < NARROW_AT;
    const inner = w - PAD * 2;
    const sortedQueue = queued();
    const moreCount = sortedQueue.length > MAX_CHIPS ? sortedQueue.length - (MAX_CHIPS - 1) : 0;
    const visibleChips = moreCount > 0 ? MAX_CHIPS - 1 : sortedQueue.length;
    const chipRows = visibleChips + (moreCount > 0 ? 1 : 0);
    const chipsH = chipRows === 0 ? 0 : chipRows * CHIP_H + (chipRows - 1) * CHIP_GAP;
    const rows = Math.max(1, ws());
    const slotBlockH = rows * SLOT_H + (rows - 1) * SLOT_GAP;
    const queueW = narrow ? inner : Math.round(w * 0.26);
    const workersX = PAD + queueW + GAP;
    const workersW = narrow ? inner : Math.max(140, inner - queueW - BIN_W - GAP * 2);
    const binX = narrow ? PAD : workersX + workersW + GAP;

    const chips: Box[] = [];
    const boxes = new Map<string, Box>();

    if (!narrow) {
      for (let index = 0; index < visibleChips; index += 1) {
        const box = {
          x: PAD,
          y: BODY_TOP + index * (CHIP_H + CHIP_GAP),
          w: queueW,
          h: CHIP_H,
        };
        chips.push(box);
        boxes.set(sortedQueue[index]!.id, box);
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

    // Narrow: the queue stacks above the workers, marks only, bins share a row.
    for (let index = 0; index < visibleChips; index += 1) {
      const box = { x: PAD, y: BODY_TOP + index * (CHIP_H + CHIP_GAP), w: inner, h: CHIP_H };
      chips.push(box);
      boxes.set(sortedQueue[index]!.id, box);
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

  // Running bars sit exactly on their slot's rail.
  const runningBoxes = createMemo(() => {
    const map = new Map<string, Box>();
    const used = new Set<number>();
    const current = layout();
    for (const job of running()) {
      let slot = workerSlot(job);
      if (used.has(slot)) {
        const free = current.slots.findIndex((_, index) => !used.has(index));
        if (free >= 0) slot = free;
      }
      used.add(slot);
      map.set(job.id, current.rails[slot] ?? current.rails[0]!);
    }
    return map;
  });

  const landing = createMemo(() => {
    let latest: QueueJob | null = null;
    for (const job of jobs()) {
      if (job.status !== "done" && job.status !== "failed") continue;
      if (!latest || (job.endedAt ?? 0) > (latest.endedAt ?? 0)) latest = job;
    }
    return latest;
  });

  const landingBox = (job: QueueJob): Box => {
    const bin = job.status === "failed" ? layout().bins.failed : layout().bins.done;
    return {
      x: bin.x + 22 - SQUARE_SIZE / 2,
      y: bin.y + 22 - SQUARE_SIZE / 2,
      w: SQUARE_SIZE,
      h: SQUARE_SIZE,
    };
  };

  const shapeOf = (job: QueueJob): "chip" | "bar" | "square" | "gone" => {
    if (job.status === "running") return "bar";
    if (job.status === "queued") return "chip";
    const ended = job.endedAt ?? 0;
    const live = clock() - ended < LANDING_MS;
    return live ? "square" : "gone";
  };

  // Roving tab stop walks the running jobs slot by slot, then the queue from the front.
  const flowOrder = createMemo(() => {
    const ids: string[] = [];
    const boxes = runningBoxes();
    for (const rail of layout().rails) {
      const job = running().find((candidate) => boxes.get(candidate.id) === rail);
      if (job) ids.push(job.id);
    }
    for (const job of running()) if (!ids.includes(job.id)) ids.push(job.id);
    for (const job of queued()) ids.push(job.id);
    return ids;
  });

  const atId = (): string | null => {
    const current = at();
    return current && flowOrder().includes(current) ? current : (flowOrder()[0] ?? null);
  };

  const focusJob = (id: string) => {
    setAt(() => id);
    jobRefs.get(id)?.focus();
  };

  const onJobKeyDown = (
    event: KeyboardEvent & { currentTarget: HTMLButtonElement },
    job: QueueJob,
  ) => {
    const index = flowOrder().indexOf(job.id);
    const move = (next: number) => {
      const clamped = Math.max(0, Math.min(flowOrder().length - 1, next));
      focusJob(flowOrder()[clamped]!);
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
        move(flowOrder().length - 1);
        break;
      default:
        break;
    }
  };

  const closeDrawer = () => {
    const target = open();
    setOpen(null);
    if (target) {
      window.setTimeout(() => {
        jobRefs.get(target)?.focus();
      }, 0);
    }
  };

  const depths = createMemo(() => {
    const sample = sampleDepths(jobs(), clock() - horizon(), clock(), SAMPLE_COUNT);
    const peak = Math.max(1, ...sample);
    return { sample, peak, average: sample.reduce((sum, value) => sum + value, 0) / sample.length };
  });

  const scale = () => Math.max(depths().peak * 1.15, (props.backpressure ?? 0) * 1.2, 4);
  const ymax = () =>
    NICE_SCALE_STEPS.find((step) => step >= scale()) ?? Math.ceil(scale() / 500) * 500;

  // One frame loop eases every readout and glides the chart's scale; it sleeps when
  // nothing moves, when the page is hidden, or when the queue is out of view.
  onSettled(() => {
    if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") {
      return undefined;
    }
    const root = rootEl;
    if (!root) return undefined;
    let frame = 0;
    let awake = true;
    let last = typeof performance === "undefined" ? 0 : performance.now();
    let shownY = tweenTargets.ymax;
    const tick = (time: number) => {
      frame = 0;
      const step = Math.min(64, Math.max(0, time - last));
      last = time;
      const still =
        (typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
        !!root.closest('[data-motion="off"]');
      let moving = false;
      for (const entry of tweens.values()) {
        if (entry.shown === entry.target) continue;
        const gap = entry.target - entry.shown;
        entry.shown =
          still || Math.abs(gap) < 0.02 * Math.max(1, Math.abs(entry.target)) * 0.05 + 0.004
            ? entry.target
            : entry.shown + gap * (1 - Math.exp(-step / 110));
        if (entry.el) entry.el.textContent = entry.format(entry.shown);
        moving = true;
      }
      const target = tweenTargets.ymax;
      if (shownY !== target) {
        const gap = target - shownY;
        shownY =
          still || Math.abs(gap) < 0.01 ? target : shownY + gap * (1 - Math.exp(-step / 160));
        root.style.setProperty("--ui-agqc-ymax", String(shownY));
        moving = true;
      }
      if (moving && awake && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (frame || !awake || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    tweenKick = start;
    const observer =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(([entry]) => {
            awake = !!entry?.isIntersecting;
            if (awake) start();
          })
        : null;
    observer?.observe(root);
    const onVisibility = () => {
      if (!document.hidden) start();
    };
    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  });

  createEffect(
    () => ymax(),
    (value) => {
      tweenTargets.ymax = value;
      if (!varReady) {
        varReady = true;
        rootEl?.style.setProperty("--ui-agqc-ymax", String(value));
      }
      tweenKick();
    },
  );

  const waits = createMemo(() =>
    jobs().flatMap((job) =>
      job.startedAt !== undefined && job.startedAt >= job.enqueuedAt
        ? [job.startedAt - job.enqueuedAt]
        : [],
    ),
  );
  const p95 = createMemo(() => percentile(waits(), 0.95));

  const doneCount = () =>
    props.totals?.done ?? jobs().filter((job) => job.status === "done").length;
  const failedCount = () => props.totals?.failed ?? failed().length;
  const finishedInWindow = createMemo(
    () =>
      jobs().filter(
        (job) =>
          (job.status === "done" || job.status === "failed") &&
          job.endedAt !== undefined &&
          job.endedAt >= clock() - horizon(),
      ).length,
  );
  const throughput = () => Math.round((finishedInWindow() * 60_000) / Math.max(1, horizon()));

  const chartW = createMemo(() =>
    Math.max(80, layout().width - 2 * (layout().narrow ? 12 : 16) - CHART_GUTTER),
  );
  const line = createMemo(() => smoothPath(depths().sample, chartW()));
  const area = createMemo(() => (line() ? `${line()} L ${chartW()} 0 L 0 0 Z` : ""));
  const gradientId = `ui-agqc-${createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const bpValue = () => props.backpressure ?? 0;
  const bands = createMemo(() =>
    rateLimits()
      .map((entry) => {
        const from = Math.max(entry.from, clock() - horizon());
        const until = Math.min(entry.until, clock());
        if (until <= from) return null;
        return {
          x: ((from - (clock() - horizon())) / horizon()) * chartW(),
          w: ((until - from) / horizon()) * chartW(),
        };
      })
      .filter((band): band is { x: number; w: number } => band !== null),
  );

  const summary = createMemo(
    () =>
      `Queue depth over the last ${Math.round(horizon() / 1000)}s: ${queued().length} waiting now, ` +
      `peak ${depths().peak}, average ${depths().average.toFixed(1)}` +
      (bpValue() > 0 ? `, backpressure line at ${bpValue()}` : "") +
      (bands().length ? `, rate limited ${bands().length} times` : "") +
      (failedCount() ? `, ${failedCount()} failed in all` : "") +
      ".",
  );

  // Announcements for the shifts a sighted reader catches by watching the flow.
  createEffect(
    () => [limited(), limit()?.label] as const,
    ([isLimited, label]) => {
      if (isLimited && !announced.limited) {
        setAnnouncement(`${label ? `${label} ` : ""}rate limit applies – the queue is holding`);
        announce?.(`${label ? `${label} ` : ""}rate limit applies`);
      } else if (!isLimited && announced.limited) {
        setAnnouncement(() => "Rate limit lifted – the queue is moving again");
      }
      announced.limited = isLimited;
    },
  );

  createEffect(
    () => [failed(), failedCount()] as const,
    ([failedJobs, count]) => {
      if (count > announced.failed) {
        const newest = failedJobs[failedJobs.length - 1];
        setAnnouncement(newest ? `${newest.name} failed` : "A job failed");
      }
      announced.failed = count;
    },
  );

  // Retries: a job coming back with a higher attempt count is announced too.
  let attempts: Map<string, number> | null = null;
  createEffect(
    () => jobs(),
    (list) => {
      if (!attempts) {
        attempts = new Map(list.map((job) => [job.id, job.attempt ?? 1]));
        return;
      }
      let bumped: QueueJob | undefined;
      for (const job of list) {
        const seen = attempts.get(job.id) ?? 0;
        if ((job.attempt ?? 1) > seen) bumped = job;
        attempts.set(job.id, job.attempt ?? 1);
      }
      if (bumped?.attempt && bumped.attempt > 1) {
        setAnnouncement(`${bumped.name} retrying, attempt ${bumped.attempt}`);
      }
    },
  );

  createEffect(
    () => [queued().length, bpValue()] as const,
    ([waiting, bp]) => {
      const over = bp > 0 && waiting >= bp;
      if (over && !announced.overBackpressure) {
        setAnnouncement(`Queue above backpressure: ${waiting} waiting`);
      }
      announced.overBackpressure = over;
    },
  );

  const state = (): "limited" | "paused" | "live" | "idle" =>
    limited()
      ? "limited"
      : paused()
        ? "paused"
        : queued().length || running().length
          ? "live"
          : "idle";
  const limitSeconds = (): number => {
    const entry = limit();
    return entry ? Math.max(0, Math.ceil((entry.until - clock()) / 1000)) : 0;
  };

  const jobBox = (job: QueueJob): Box =>
    runningBoxes().get(job.id) ?? landingBox(job) ?? { x: 0, y: 0, w: 0, h: 0 };

  const chipCapacity = (): number => (layout().narrow ? 2 : 3);

  // Readouts mount once and hand their targets to the frame loop; a span rebuilt
  // every tick would restart its tween and churn the DOM.
  const reads = {
    waiting: (
      <TweenNumber
        registry={tweens}
        readout="waiting"
        value={queued().length}
        format={formatCount}
      />
    ),
    running: (
      <TweenNumber
        registry={tweens}
        readout="running"
        value={runningCount()}
        format={formatCount}
      />
    ),
    rate: (
      <TweenNumber registry={tweens} readout="rate" value={throughput()} format={formatCount} />
    ),
    p95: <TweenNumber registry={tweens} readout="p95" value={p95()} format={waitLabel} />,
    depth: (
      <TweenNumber registry={tweens} readout="depth" value={queued().length} format={formatCount} />
    ),
    done: (
      <TweenNumber registry={tweens} readout="bin-done" value={doneCount()} format={formatCount} />
    ),
    failed: (
      <TweenNumber
        registry={tweens}
        readout="bin-failed"
        value={failedCount()}
        format={formatCount}
      />
    ),
  };

  const visibleJobs = createMemo(() =>
    jobs().filter((job) => {
      if (job.status === "running") return true;
      if (job.status === "queued") return layout().boxes.has(job.id);
      return landing()?.id === job.id;
    }),
  );

  return (
    <Popover
      open={openJob() !== null}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
    >
      <div
        ref={(node) => {
          rootEl = node;
        }}
        class={cn("ui-agqc", props.className)}
        data-state={state()}
      >
        <header class="ui-agqc__head">
          <span class="ui-agqc__mark">{MarkIcon()}</span>
          <span class="ui-agqc__title" title={title()}>
            {title()}
          </span>
          {props.name ? <span class="ui-agqc__name">{props.name}</span> : null}
          <span
            class="ui-agqc__pill"
            data-status={state()}
            role={limited() ? "status" : undefined}
            title={limited() ? limit()?.label : undefined}
          >
            {state() === "live" || state() === "limited" ? (
              <span class="ui-agqc__pulse" aria-hidden="true" />
            ) : null}
            {limited() ? (
              <>
                Rate limited ·{" "}
                <span class="ui-agqc__num">
                  {limitSeconds() < 100 ? `${limitSeconds()}s` : waitLabel(limitSeconds() * 1000)}
                </span>
              </>
            ) : state() === "live" ? (
              "Live"
            ) : state() === "paused" ? (
              "Paused"
            ) : (
              "Idle"
            )}
          </span>
          <span class="ui-agqc__tools">
            {props.onPausedChange ? (
              <Button
                unstyled
                type="button"
                class="ui-agqc__btn"
                aria-pressed={paused() ? "true" : "false"}
                aria-label={paused() ? "Resume the queue" : "Pause the queue"}
                onClick={() => props.onPausedChange?.(!paused())}
              >
                {paused() ? PlayIcon() : PauseIcon()}
                <span class="ui-agqc__btn-text">{paused() ? "Resume" : "Pause"}</span>
              </Button>
            ) : null}
            {props.onConcurrencyChange ? (
              <span class="ui-agqc__stepper" role="group" aria-label="Workers">
                <Button
                  unstyled
                  type="button"
                  aria-label="One worker less"
                  disabled={ws() <= minConcurrency()}
                  onClick={() => props.onConcurrencyChange?.(Math.max(minConcurrency(), ws() - 1))}
                >
                  {MinusIcon()}
                </Button>
                <output
                  class="ui-agqc__stepper-value"
                  aria-live="polite"
                  aria-label={`${ws()} workers`}
                >
                  {ws()}
                </output>
                <Button
                  unstyled
                  type="button"
                  aria-label="One worker more"
                  disabled={ws() >= maxConcurrency()}
                  onClick={() => props.onConcurrencyChange?.(Math.min(maxConcurrency(), ws() + 1))}
                >
                  {PlusIcon()}
                </Button>
              </span>
            ) : null}
          </span>
        </header>

        <div class="ui-agqc__card">
          <dl class="ui-agqc__stats">
            <div
              class="ui-agqc__stat"
              data-kind={bpValue() > 0 && queued().length >= bpValue() ? "warn" : undefined}
            >
              <dt>Waiting</dt>
              <dd>{reads.waiting}</dd>
            </div>
            <div class="ui-agqc__stat">
              <dt>Running</dt>
              <dd>
                {reads.running}
                <span class="ui-agqc__of">/{ws()}</span>
              </dd>
            </div>
            <div class="ui-agqc__stat">
              <dt>Throughput</dt>
              <dd>
                {reads.rate}
                <span class="ui-agqc__of">/min</span>
              </dd>
            </div>
            <div class="ui-agqc__stat">
              <dt>Wait p95</dt>
              <dd>{reads.p95}</dd>
            </div>
          </dl>

          <div
            class="ui-agqc__flow"
            data-narrow={layout().narrow ? "" : undefined}
            style={{ height: `${layout().height}px` }}
          >
            <span
              class="ui-agqc__col-head"
              style={{
                translate: `${layout().queueHead.x}px ${layout().queueHead.y}px`,
                width: `${layout().queueHead.w}px`,
                height: `${layout().queueHead.h}px`,
              }}
            >
              <span>Queue</span>
              <b>{reads.depth}</b>
              {layout().moreCount > 0 ? (
                <span class="ui-agqc__col-more">+{layout().moreCount}</span>
              ) : null}
            </span>
            <span
              class="ui-agqc__col-head"
              style={{
                translate: `${layout().workersHead.x}px ${layout().workersHead.y}px`,
                width: `${layout().workersHead.w}px`,
                height: `${layout().workersHead.h}px`,
              }}
            >
              <span>Workers</span>
              <b>
                {runningCount()}/{ws()}
              </b>
            </span>

            <span
              class="ui-agqc__well"
              aria-hidden="true"
              data-empty={queued().length <= chipCapacity() ? "" : undefined}
              style={{
                translate: `${layout().well.x}px ${layout().well.y}px`,
                width: `${layout().well.w}px`,
                height: `${layout().well.h}px`,
              }}
            />
            {queued().length === 0 ? (
              <span
                class="ui-agqc__empty"
                style={{
                  translate: `${layout().well.x}px ${layout().well.y}px`,
                  width: `${layout().well.w}px`,
                  height: `${layout().well.h}px`,
                }}
              >
                Nothing waiting
              </span>
            ) : null}

            <Repeat count={layout().slots.length}>
              {(index) => {
                const slot = () => layout().slots[index]!;
                const worker = () => workers()[index];
                const busy = () => index < running().length;
                return (
                  <div
                    class="ui-agqc__slot"
                    data-busy={busy() ? "" : undefined}
                    style={{
                      translate: `${slot().x}px ${slot().y}px`,
                      width: `${slot().w}px`,
                      height: `${slot().h}px`,
                    }}
                  >
                    <span class="ui-agqc__who" style={{ width: `${layout().whoW}px` }}>
                      <span class="ui-agqc__logo" data-logo={worker()?.icon ? "" : undefined}>
                        <Show
                          when={worker()?.icon}
                          keyed
                          fallback={(worker()?.name ?? "?").slice(0, 2).toUpperCase()}
                        >
                          {(icon) => icon}
                        </Show>
                      </span>
                      <span class="ui-agqc__who-text">
                        <span class="ui-agqc__who-name">{worker()?.name ?? "Spare worker"}</span>
                      </span>
                    </span>
                    <span
                      class="ui-agqc__rail"
                      style={{
                        left: `${layout().rails[index]!.x - slot().x}px`,
                        top: `${layout().rails[index]!.y - slot().y}px`,
                        width: `${layout().rails[index]!.w}px`,
                        height: `${layout().rails[index]!.h}px`,
                      }}
                    >
                      {busy() ? null : "Idle"}
                    </span>
                  </div>
                );
              }}
            </Repeat>

            <div
              class="ui-agqc__bin"
              data-kind="done"
              style={{
                translate: `${layout().bins.done.x}px ${layout().bins.done.y}px`,
                width: `${layout().bins.done.w}px`,
                height: `${layout().bins.done.h}px`,
              }}
            >
              <span class="ui-agqc__bin-icon">{DoneIcon()}</span>
              <span class="ui-agqc__bin-label">Done</span>
              <span class="ui-agqc__bin-count" title={formatCount(doneCount())}>
                {reads.done}
              </span>
              <span class="ui-agqc__bin-hit" aria-hidden="true" />
            </div>
            <div
              class="ui-agqc__bin"
              data-kind="failed"
              style={{
                translate: `${layout().bins.failed.x}px ${layout().bins.failed.y}px`,
                width: `${layout().bins.failed.w}px`,
                height: `${layout().bins.failed.h}px`,
              }}
            >
              <span class="ui-agqc__bin-icon">{FailedIcon()}</span>
              <span class="ui-agqc__bin-label">Failed</span>
              <span class="ui-agqc__bin-count" title={formatCount(failedCount())}>
                {reads.failed}
              </span>
              <span class="ui-agqc__bin-hit" aria-hidden="true" />
            </div>

            {layout().more ? (
              <span
                class="ui-agqc__more"
                style={{
                  translate: `${layout().more!.x}px ${layout().more!.y}px`,
                  width: `${layout().more!.w}px`,
                  height: `${layout().more!.h}px`,
                }}
              >
                +{layout().moreCount} more
              </span>
            ) : null}

            <div
              class="ui-agqc__jobs"
              role="group"
              aria-label={`Jobs: ${running().length} running, ${queued().length} waiting`}
            >
              <For each={visibleJobs()} keyed={(job) => job.id}>
                {(job) => {
                  const entry = () => job();
                  const id = entry().id;
                  const shape = () => shapeOf(entry());
                  const box = () =>
                    entry().status === "running"
                      ? jobBox(entry())
                      : entry().status === "queued"
                        ? (layout().boxes.get(entry().id) ?? jobBox(entry()))
                        : landingBox(entry());
                  const label = () => {
                    const current = entry();
                    const isRunningJob = current.status === "running";
                    const isQueuedJob = current.status === "queued";
                    const position = isQueuedJob ? queued().indexOf(current) + 1 : 0;
                    const ran = current.startedAt !== undefined ? clock() - current.startedAt : 0;
                    const waited = (current.startedAt ?? clock()) - current.enqueuedAt;
                    const percent =
                      current.progress !== undefined
                        ? Math.round(current.progress * 100)
                        : Math.round((ran / Math.max(1, current.estimate ?? 1500)) * 100);
                    return isRunningJob
                      ? `${current.name}, ${KIND_WORD[current.kind]}, running ${waitLabel(ran)}${percent >= 0 ? `, ${Math.min(100, percent)}%` : ""}${current.priority === "high" ? ", high priority" : ""}${(current.attempt ?? 1) > 1 ? `, attempt ${current.attempt}` : ""}`
                      : isQueuedJob
                        ? `${current.name}, ${KIND_WORD[current.kind]}, waiting ${waitLabel(waited)}, position ${position} of ${queued().length}${current.priority === "high" ? ", high priority" : ""}${(current.attempt ?? 1) > 1 ? `, attempt ${current.attempt}` : ""}`
                        : `${current.name}, ${KIND_WORD[current.kind]}${current.status === "failed" ? `, failed${current.error ? `, ${current.error}` : ""}` : ""}`;
                  };
                  let jobEl: HTMLButtonElement | undefined;
                  onSettled(() => {
                    if (jobEl) jobRefs.set(id, jobEl);
                    return () => jobRefs.delete(id);
                  });
                  return (
                    <Button
                      unstyled
                      ref={(node) => {
                        jobEl = node;
                        jobRefs.set(id, node);
                      }}
                      type="button"
                      class="ui-agqc__job"
                      data-shape={shape()}
                      data-kind={entry().kind}
                      data-status={entry().status}
                      data-priority={entry().priority}
                      data-halted={entry().status === "running" && halted() ? "" : undefined}
                      data-open={open() === id ? "" : undefined}
                      data-flash={
                        entry().status === "failed" && clock() - (entry().endedAt ?? 0) < LANDING_MS
                          ? ""
                          : undefined
                      }
                      tabindex={shape() === "gone" ? -1 : atId() === id ? 0 : -1}
                      aria-hidden={shape() === "gone" ? "true" : undefined}
                      aria-haspopup="dialog"
                      aria-expanded={open() === id ? "true" : "false"}
                      aria-label={label()}
                      style={withVars({
                        translate: `${box().x}px ${box().y}px`,
                        width: `${box().w}px`,
                        height: `${box().h}px`,
                        "--p":
                          shape() === "bar"
                            ? Math.max(0, Math.min(1, entry().progress ?? 0.5))
                            : shape() === "gone"
                              ? 1
                              : 0,
                      })}
                      onClick={() => {
                        setAt(() => id);
                        setOpen(open() === id ? null : id, entry());
                      }}
                      onKeyDown={(event) => onJobKeyDown(event, entry())}
                    >
                      <span class="ui-agqc__fill" aria-hidden="true" />
                      <span class="ui-agqc__job-in" aria-hidden="true">
                        <span class="ui-agqc__job-icon" data-logo={entry().icon ? "" : undefined}>
                          <Show
                            when={entry().icon}
                            keyed
                            fallback={<KindIcon kind={entry().kind} />}
                          >
                            {(icon) => icon}
                          </Show>
                        </span>
                        <span class="ui-agqc__job-name" dir="auto">
                          {entry().name}
                        </span>
                        {entry().priority === "high" ? (
                          <span class="ui-agqc__badge" data-kind="high" title="High priority">
                            {ArrowUpIcon()}
                          </span>
                        ) : null}
                        {(entry().attempt ?? 1) > 1 ? (
                          <span
                            class="ui-agqc__badge"
                            data-kind="retry"
                            title={`Attempt ${entry().attempt}`}
                          >
                            {RetryIcon()}×{entry().attempt}
                          </span>
                        ) : null}
                        <span class="ui-agqc__job-meta">{jobMeta(entry())}</span>
                      </span>
                    </Button>
                  );
                }}
              </For>
            </div>

            {openJob() ? (
              <PopoverContent
                unstyled
                inline
                initialFocus=".ui-agqc__close"
                render={(content) => <div {...content} />}
                class="ui-agqc__pop"
                data-pinned=""
                role="dialog"
                aria-label={openJob()!.name}
                style={{
                  translate: `${Math.min(jobBox(openJob()!).x, Math.max(0, layout().width - 300))}px ${jobBox(openJob()!).y + Math.min(jobBox(openJob()!).h, 40) + 6}px`,
                  width: `${Math.min(280, layout().width - 32)}px`,
                }}
              >
                <div class="ui-agqc__pop-head">
                  <span class="ui-agqc__pop-icon" data-logo={openJob()!.icon ? "" : undefined}>
                    <Show
                      when={openJob()!.icon}
                      keyed
                      fallback={<KindIcon kind={openJob()!.kind} />}
                    >
                      {(icon) => icon}
                    </Show>
                  </span>
                  <span class="ui-agqc__pop-who">
                    <span class="ui-agqc__pop-name">{openJob()!.name}</span>
                    <span class="ui-agqc__pop-kind">
                      {KIND_WORD[openJob()!.kind]}
                      {openJob()!.detail ? ` · ${openJob()!.detail}` : ""}
                    </span>
                  </span>
                  <span
                    class="ui-agqc__pill"
                    data-status={
                      openJob()!.status === "running"
                        ? "running"
                        : openJob()!.status === "done"
                          ? "done"
                          : openJob()!.status === "failed"
                            ? "failed"
                            : "live"
                    }
                  >
                    {openJob()!.status === "queued"
                      ? "Queued"
                      : openJob()!.status === "running"
                        ? "Running"
                        : openJob()!.status === "done"
                          ? "Done"
                          : "Failed"}
                  </span>
                  <Button
                    unstyled
                    type="button"
                    class="ui-agqc__close"
                    aria-label="Close the job card"
                    onClick={closeDrawer}
                  >
                    {CloseIcon()}
                  </Button>
                </div>
                <dl class="ui-agqc__pop-stats">
                  <div>
                    <dt>Waited</dt>
                    <dd>{waitLabel((openJob()!.startedAt ?? clock()) - openJob()!.enqueuedAt)}</dd>
                  </div>
                  <div>
                    <dt>
                      {openJob()!.status === "running" || openJob()!.status === "done"
                        ? "Worker"
                        : "Next"}
                    </dt>
                    <dd>
                      {workerOf(openJob())?.name ??
                        (openJob()!.status === "queued" ? "Free slot" : "—")}
                    </dd>
                  </div>
                  <div>
                    <dt>Attempt</dt>
                    <dd>
                      {openJob()!.attempt ?? 1}
                      {openJob()!.maxAttempts ? ` / ${openJob()!.maxAttempts}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>Priority</dt>
                    <dd>{PRIORITY_WORD[openJob()!.priority ?? "normal"]}</dd>
                  </div>
                </dl>
                {openJob()!.error ? (
                  <p class="ui-agqc__pop-error">
                    {ErrorIcon()}
                    {openJob()!.error}
                  </p>
                ) : null}
                {props.onPromote || props.onCancel ? (
                  <div class="ui-agqc__pop-actions">
                    {props.onPromote && openJob()!.status === "queued" ? (
                      <Button
                        unstyled
                        type="button"
                        class="ui-agqc__btn"
                        onClick={() => {
                          props.onPromote?.(openJob()!);
                          closeDrawer();
                        }}
                      >
                        <span class="ui-agqc__btn-text">Move to front</span>
                      </Button>
                    ) : null}
                    {props.onCancel &&
                    (openJob()!.status === "queued" || openJob()!.status === "running") ? (
                      <Button
                        unstyled
                        type="button"
                        class="ui-agqc__btn"
                        data-kind="danger"
                        onClick={() => {
                          props.onCancel?.(openJob()!);
                          closeDrawer();
                        }}
                      >
                        <span class="ui-agqc__btn-text">Cancel</span>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </PopoverContent>
            ) : null}
          </div>

          <div class="ui-agqc__chart" style={withVars({ "--ui-agqc-gutter": `${CHART_GUTTER}px` })}>
            <div class="ui-agqc__chart-head">
              <span class="ui-agqc__chart-title">Queue depth</span>
            </div>
            <div
              class="ui-agqc__plot"
              role="img"
              aria-label={summary()}
              style={{ height: `${CHART_H}px` }}
            >
              <span
                class="ui-agqc__grid"
                data-zero=""
                aria-hidden="true"
                style={withVars({ "--v": 0 })}
              >
                <span>0</span>
              </span>
              <span class="ui-agqc__grid" aria-hidden="true" style={withVars({ "--v": ymax() })}>
                <span>{ymax()}</span>
              </span>
              <svg
                class="ui-agqc__svg"
                width={chartW()}
                height={CHART_H}
                viewBox={`0 0 ${chartW()} ${CHART_H}`}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0" class="ui-agqc__stop" data-at="top" />
                    <stop offset="1" class="ui-agqc__stop" data-at="bottom" />
                  </linearGradient>
                </defs>
                <For each={bands()}>
                  {(band) => (
                    <g class="ui-agqc__band">
                      <rect x={round(band.x)} y={0} width={round(band.w)} height={CHART_H} />
                    </g>
                  )}
                </For>
                <g class="ui-agqc__scaled" style={withVars({ "--h": CHART_H })}>
                  <path class="ui-agqc__area" d={area()} fill={`url(#${gradientId})`} />
                  <path class="ui-agqc__line" d={line()} />
                  {bpValue() > 0 ? (
                    <line class="ui-agqc__bp" x1={0} y1={bpValue()} x2={chartW()} y2={bpValue()} />
                  ) : null}
                </g>
              </svg>
              {bpValue() > 0 ? (
                <span
                  class="ui-agqc__bp-label"
                  aria-hidden="true"
                  style={withVars({ "--v": bpValue() })}
                >
                  {bpValue()}
                </span>
              ) : null}
              <span
                class="ui-agqc__dot"
                aria-hidden="true"
                style={withVars({ "--v": queued().length })}
              />
            </div>
            <div class="ui-agqc__axis" aria-hidden="true">
              <span>{Math.round(horizon() / 1000)}s ago</span>
              <span>now</span>
            </div>
          </div>
        </div>

        <div class="ui-agqc__sr" aria-live="polite">
          {announcement()}
        </div>
      </div>
    </Popover>
  );

  function jobMeta(job: QueueJob): string {
    const isRunningJob = job.status === "running";
    const isQueuedJob = job.status === "queued";
    const ran = job.startedAt !== undefined ? clock() - job.startedAt : 0;
    const waited = (job.startedAt ?? clock()) - job.enqueuedAt;
    return isRunningJob
      ? halted()
        ? `${Math.max(0, Math.ceil(((limit()?.until ?? clock()) - clock()) / 1000))}s`
        : waitLabel(ran)
      : isQueuedJob
        ? waitLabel(waited)
        : job.status === "done"
          ? "Done"
          : "Failed";
  }
}
