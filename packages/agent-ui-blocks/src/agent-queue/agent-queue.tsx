"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import "@danzatsu/agent-ui-core/css/agent-queue/agent-queue.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";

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
  icon?: ReactNode;
  error?: string;
}

export interface QueueWorker {
  id: string;
  name: string;
  detail?: string;
  icon?: ReactNode;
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

type Vars = CSSProperties & Record<string, string | number>;
type Box = { x: number; y: number; w: number; h: number };
/** One eased readout: where the element shows, and where the render wants it. */
type Tween = {
  el: HTMLElement | null;
  shown: number;
  target: number;
  format: (value: number) => string;
};
/** A readout whose text the frame loop owns; targets are applied after commit. */
function TweenNumber({
  registry,
  readout,
  value,
  format,
}: {
  registry: { current: Map<string, Tween> };
  readout: string;
  value: number;
  format: (value: number) => string;
}) {
  const nodeRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = nodeRef.current;
    let entry = registry.current.get(readout);
    if (!entry) {
      entry = { el: node, shown: value, target: value, format };
      registry.current.set(readout, entry);
    }
    entry.el = node;
    entry.target = value;
    entry.format = format;
    if (node && !node.textContent) node.textContent = entry.format(entry.shown);
  }, [registry, readout, value, format]);
  return <span className="ui-agqc__num" ref={nodeRef} />;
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

const MarkIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 18H6C5.05719 18 4.58579 18 4.29289 17.7071C4 17.4142 4 16.9428 4 16C4 15.0572 4 14.5858 4.29289 14.2929C4.58579 14 5.05719 14 6 14H18C18.9428 14 19.4142 14 19.7071 14.2929C20 14.5858 20 15.0572 20 16C20 16.9428 20 17.4142 19.7071 17.7071C19.4142 18 18.9428 18 18 18Z"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
    <path
      d="M4 10H20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
    <path
      d="M4 6H20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
  </svg>
);

const PauseIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path
      d="M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z"
      stroke="currentColor"
      strokeWidth="1.8"
    />
  </svg>
);

const PlayIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M6 4.5L18.5 11.4C19.2 11.8 19.2 12.2 18.5 12.6L6 19.5V4.5Z"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
  </svg>
);

const MinusIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M20 12L4 12"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
  </svg>
);

const PlusIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 4V20M20 12H4"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
  </svg>
);

const DoneIcon = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5 14L8.5 17.5L19 6.5"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.4"
    />
  </svg>
);

const FailedIcon = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.4"
    />
  </svg>
);

const CloseIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M17.999 6.001L6.001 17.999M6.001 6.001L17.999 17.999"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.8"
    />
  </svg>
);

const ErrorIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 8V13"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
    <path d="M12 16.5V17" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

const SparkleIcon = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="2"
    />
    <path
      d="M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="2"
    />
  </svg>
);

const ToolIcon = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M14.5 4.5C15.6 3.4 17.4 3.4 18.5 4.5C19.6 5.6 19.6 7.4 18.5 8.5L8.5 18.5C7.4 19.6 5.6 19.6 4.5 18.5C3.4 17.4 3.4 15.6 4.5 14.5L14.5 4.5Z"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.6"
    />
    <path d="M6 6L9 9" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
  </svg>
);

const AgentIcon = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="4" y="7" width="16" height="12" rx="3" stroke="currentColor" strokeWidth="1.6" />
    <path d="M12 3V7" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    <path
      d="M9 12.5V13.5M15 12.5V13.5"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="2"
    />
  </svg>
);

const HumanIcon = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.6" />
    <path
      d="M5 20C5 16.1 8.1 13.5 12 13.5C15.9 13.5 19 16.1 19 20"
      stroke="currentColor"
      strokeWidth="1.6"
    />
  </svg>
);

const ArrowUpIcon = (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 5.5V19"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.8"
    />
    <path
      d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.8"
    />
  </svg>
);

const RetryIcon = (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M20 12C20 16.4 16.4 20 12 20C7.6 20 4 16.4 4 12C4 7.6 7.6 4 12 4"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="2.2"
    />
    <path
      d="M12 0.5V7.5M12 0.5H5.5M12 0.5H18.5"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="2.2"
    />
  </svg>
);

function kindIcon(kind: QueueKind): ReactNode {
  if (kind === "llm") return SparkleIcon;
  if (kind === "tool") return ToolIcon;
  if (kind === "agent") return AgentIcon;
  return HumanIcon;
}

function priorityWeight(job: QueueJob): number {
  return PRIORITY_WEIGHT[job.priority ?? "normal"];
}

export function AgentQueue({
  jobs,
  workers,
  now,
  rateLimits = NO_LIMITS,
  paused = false,
  onPausedChange,
  onConcurrencyChange,
  minConcurrency = 1,
  maxConcurrency = 8,
  backpressure,
  window: horizon = 120_000,
  totals,
  openId,
  defaultOpenId = null,
  onOpenChange,
  onPromote,
  onCancel,
  title = "Queue",
  name,
  className,
}: AgentQueueProps) {
  const running = jobs.filter((job) => job.status === "running");
  const queued = useMemo(
    () =>
      jobs
        .filter((job) => job.status === "queued")
        .map((job, index) => ({ job, index }))
        .toSorted((a, b) => priorityWeight(a.job) - priorityWeight(b.job) || a.index - b.index)
        .map((entry) => entry.job),
    [jobs],
  );
  const failed = jobs.filter((job) => job.status === "failed");
  const ticking =
    now === undefined && (queued.length > 0 || running.length > 0 || rateLimits.length > 0);
  const clock = useNow(ticking, now, 100);
  const limit = rateLimits.find((entry) => entry.from <= clock && entry.until > clock);
  const halted = paused || !!limit;
  const limited = !!limit;

  const rootRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return undefined;
    const measure = () => setWidth(node.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const [uncontrolledOpen, setUncontrolledOpen] = useState<string | null>(defaultOpenId);
  const open = openId !== undefined ? openId : uncontrolledOpen;
  const [at, setAt] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const jobRefs = useRef(new Map<string, HTMLButtonElement>());
  const announced = useRef({ limited: false, failed: 0, overBackpressure: false });
  const tweens = useRef(new Map<string, Tween>());
  const tweenTargets = useRef({ ymax: 0 });
  const tweenKick = useRef<() => void>(() => {});
  const varReady = useRef(false);

  const openJob = jobs.find((job) => job.id === open) ?? null;

  const setOpen = (next: string | null, job?: QueueJob) => {
    if (openId === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next, job);
  };

  const workerOf = (job: QueueJob | null) =>
    job?.worker ? workers.find((worker) => worker.id === job.worker) : undefined;

  const workerSlot = useCallback(
    (job: QueueJob): number => {
      const index = job.worker ? workers.findIndex((worker) => worker.id === job.worker) : -1;
      if (index >= 0) return index;
      const taken = new Set(
        running.filter((other) => other.id !== job.id).map((other) => other.worker ?? ""),
      );
      const free = workers.findIndex((worker) => !taken.has(worker.id));
      return free >= 0 ? free : Math.min(running.indexOf(job), Math.max(0, workers.length - 1));
    },
    [running, workers],
  );

  const ws = workers.length;
  // Only jobs on a worker slot count as running, like the live chunk's `zt`.
  const runningCount = running.filter(
    (job) => job.worker !== undefined && workers.some((worker) => worker.id === job.worker),
  ).length;

  const layout = useMemo(() => {
    const w = width || 756;
    const narrow = w < NARROW_AT;
    const inner = w - PAD * 2;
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
        const box = {
          x: PAD,
          y: BODY_TOP + index * (CHIP_H + CHIP_GAP),
          w: queueW,
          h: CHIP_H,
        };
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

    // Narrow: the queue stacks above the workers, marks only, bins share a row.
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
  }, [width, queued, ws]);

  // Running bars sit exactly on their slot's rail.
  const runningBoxes = useMemo(() => {
    const map = new Map<string, Box>();
    const used = new Set<number>();
    for (const job of running) {
      let slot = workerSlot(job);
      if (used.has(slot)) {
        const free = layout.slots.findIndex((_, index) => !used.has(index));
        if (free >= 0) slot = free;
      }
      used.add(slot);
      map.set(job.id, layout.rails[slot] ?? layout.rails[0]!);
    }
    return map;
  }, [running, layout, workerSlot]);

  const landing = useMemo(() => {
    let latest: QueueJob | null = null;
    for (const job of jobs) {
      if (job.status !== "done" && job.status !== "failed") continue;
      if (!latest || (job.endedAt ?? 0) > (latest.endedAt ?? 0)) latest = job;
    }
    return latest;
  }, [jobs]);

  const landingBox = (job: QueueJob): Box => {
    const bin = job.status === "failed" ? layout.bins.failed : layout.bins.done;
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
    const live = clock - ended < LANDING_MS;
    return live ? "square" : "gone";
  };

  // Roving tab stop walks the running jobs slot by slot, then the queue from the front.
  const flowOrder = useMemo(() => {
    const ids: string[] = [];
    for (const rail of layout.rails) {
      const job = running.find((candidate) => runningBoxes.get(candidate.id) === rail);
      if (job) ids.push(job.id);
    }
    for (const job of running) if (!ids.includes(job.id)) ids.push(job.id);
    for (const job of queued) ids.push(job.id);
    return ids;
  }, [running, queued, runningBoxes, layout.rails]);

  const atId = at && flowOrder.includes(at) ? at : (flowOrder[0] ?? null);

  const focusJob = (id: string) => {
    setAt(id);
    jobRefs.current.get(id)?.focus();
  };

  const onJobKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, job: QueueJob) => {
    const index = flowOrder.indexOf(job.id);
    const move = (next: number) => {
      const clamped = Math.max(0, Math.min(flowOrder.length - 1, next));
      focusJob(flowOrder[clamped]!);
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
  };

  const closeDrawer = () => {
    setOpen(null);
  };

  const depths = useMemo(() => {
    const sample = sampleDepths(jobs, clock - horizon, clock, SAMPLE_COUNT);
    const peak = Math.max(1, ...sample);
    return { sample, peak, average: sample.reduce((sum, value) => sum + value, 0) / sample.length };
  }, [jobs, clock, horizon]);

  const scale = Math.max(depths.peak * 1.15, (backpressure ?? 0) * 1.2, 4);
  const ymax = NICE_SCALE_STEPS.find((step) => step >= scale) ?? Math.ceil(scale / 500) * 500;

  // One frame loop eases every readout and glides the chart's scale; it sleeps when
  // nothing moves, when the page is hidden, or when the queue is out of view.
  useEffect(() => {
    if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") {
      return undefined;
    }
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    let awake = true;
    let last = typeof performance === "undefined" ? 0 : performance.now();
    let shownY = tweenTargets.current.ymax;
    const tick = (time: number) => {
      frame = 0;
      const step = Math.min(64, Math.max(0, time - last));
      last = time;
      const still =
        (typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
        !!root.closest('[data-motion="off"]');
      let moving = false;
      for (const entry of tweens.current.values()) {
        if (entry.shown === entry.target) continue;
        const gap = entry.target - entry.shown;
        entry.shown =
          still || Math.abs(gap) < 0.02 * Math.max(1, Math.abs(entry.target)) * 0.05 + 0.004
            ? entry.target
            : entry.shown + gap * (1 - Math.exp(-step / 110));
        if (entry.el) entry.el.textContent = entry.format(entry.shown);
        moving = true;
      }
      const target = tweenTargets.current.ymax;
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
    tweenKick.current = start;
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
  }, []);

  // Readouts hand their target to a child that applies it after commit; the loop owns
  // the text, so a re-render never snaps a number.
  const num = (key: string, value: number, format: (value: number) => string): ReactNode => (
    <TweenNumber registry={tweens} readout={key} value={value} format={format} />
  );

  useLayoutEffect(() => {
    tweenTargets.current.ymax = ymax;
    if (!varReady.current) {
      varReady.current = true;
      rootRef.current?.style.setProperty("--ui-agqc-ymax", String(ymax));
    }
    tweenKick.current();
  });

  const waits = useMemo(
    () =>
      jobs.flatMap((job) =>
        job.startedAt !== undefined && job.startedAt >= job.enqueuedAt
          ? [job.startedAt - job.enqueuedAt]
          : [],
      ),
    [jobs],
  );
  const p95 = percentile(waits, 0.95);

  const doneCount = totals?.done ?? jobs.filter((job) => job.status === "done").length;
  const failedCount = totals?.failed ?? failed.length;
  const finishedInWindow = jobs.filter(
    (job) =>
      (job.status === "done" || job.status === "failed") &&
      job.endedAt !== undefined &&
      job.endedAt >= clock - horizon,
  ).length;
  const throughput = Math.round((finishedInWindow * 60_000) / Math.max(1, horizon));

  const chartW = Math.max(80, layout.width - 2 * (layout.narrow ? 12 : 16) - CHART_GUTTER);
  const line = smoothPath(depths.sample, chartW);
  const area = line ? `${line} L ${chartW} 0 L 0 0 Z` : "";
  const gradientId = `ui-agqc-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const bpValue = backpressure ?? 0;
  const bands = rateLimits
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

  const summary =
    `Queue depth over the last ${Math.round(horizon / 1000)}s: ${queued.length} waiting now, ` +
    `peak ${depths.peak}, average ${depths.average.toFixed(1)}` +
    (bpValue > 0 ? `, backpressure line at ${bpValue}` : "") +
    (bands.length ? `, rate limited ${bands.length} times` : "") +
    (failedCount ? `, ${failedCount} failed in all` : "") +
    ".";

  // Announcements for the shifts a sighted reader catches by watching the flow.
  useEffect(() => {
    if (limited && !announced.current.limited) {
      setAnnouncement(
        `${limit?.label ? `${limit.label} ` : ""}rate limit applies – the queue is holding`,
      );
      announce?.(`${limit?.label ? `${limit.label} ` : ""}rate limit applies`);
    } else if (!limited && announced.current.limited) {
      setAnnouncement("Rate limit lifted – the queue is moving again");
    }
    announced.current.limited = limited;
  }, [limited, limit?.label]);

  useEffect(() => {
    if (failedCount > announced.current.failed) {
      const newest = failed[failed.length - 1];
      const text = newest ? `${newest.name} failed` : "A job failed";
      setAnnouncement(text);
    }
    announced.current.failed = failedCount;
  }, [failed, failedCount]);

  // Retries: a job coming back with a higher attempt count is announced too.
  const attempts = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    if (!attempts.current) {
      attempts.current = new Map(jobs.map((job) => [job.id, job.attempt ?? 1]));
      return;
    }
    let bumped: QueueJob | undefined;
    for (const job of jobs) {
      const seen = attempts.current.get(job.id) ?? 0;
      if ((job.attempt ?? 1) > seen) bumped = job;
      attempts.current.set(job.id, job.attempt ?? 1);
    }
    if (bumped?.attempt && bumped.attempt > 1) {
      setAnnouncement(`${bumped.name} retrying, attempt ${bumped.attempt}`);
    }
  }, [jobs]);

  useEffect(() => {
    const over = bpValue > 0 && queued.length >= bpValue;
    if (over && !announced.current.overBackpressure) {
      setAnnouncement(`Queue above backpressure: ${queued.length} waiting`);
    }
    announced.current.overBackpressure = over;
  }, [queued.length, bpValue]);

  const state = limited
    ? "limited"
    : paused
      ? "paused"
      : queued.length || running.length
        ? "live"
        : "idle";
  const limitSeconds = limit ? Math.max(0, Math.ceil((limit.until - clock) / 1000)) : 0;

  const stats: Array<{ label: string; value: ReactNode; of?: string; kind?: string }> = [
    {
      label: "Waiting",
      value: num("waiting", queued.length, formatCount),
      kind: bpValue > 0 && queued.length >= bpValue ? "warn" : undefined,
    },
    { label: "Running", value: num("running", runningCount, formatCount), of: `/${ws}` },
    { label: "Throughput", value: num("rate", throughput, formatCount), of: "/min" },
    { label: "Wait p95", value: num("p95", p95, waitLabel) },
  ];

  const jobBox = (job: QueueJob): Box =>
    runningBoxes.get(job.id) ?? landingBox(job) ?? { x: 0, y: 0, w: 0, h: 0 };

  // The live chunk fades the well while the queue still fits the chip strip.
  const chipCapacity = layout.narrow ? 2 : 3;

  const visibleJobs = jobs.filter((job) => {
    if (job.status === "running") return true;
    if (job.status === "queued") return layout.boxes.has(job.id);
    return landing?.id === job.id;
  });

  return (
    <Popover
      open={openJob !== null}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
    >
      <div ref={rootRef} className={cn("ui-agqc", className)} data-state={state}>
        <header className="ui-agqc__head">
          <span className="ui-agqc__mark">{MarkIcon}</span>
          <span className="ui-agqc__title" title={title}>
            {title}
          </span>
          {name ? <span className="ui-agqc__name">{name}</span> : null}
          <span
            className="ui-agqc__pill"
            data-status={state}
            role={limited ? "status" : undefined}
            title={limited ? limit?.label : undefined}
          >
            {state === "live" || state === "limited" ? (
              <span className="ui-agqc__pulse" aria-hidden="true" />
            ) : null}
            {limited ? (
              <>
                Rate limited ·{" "}
                <span className="ui-agqc__num">
                  {limitSeconds < 100 ? `${limitSeconds}s` : waitLabel(limitSeconds * 1000)}
                </span>
              </>
            ) : state === "live" ? (
              "Live"
            ) : state === "paused" ? (
              "Paused"
            ) : (
              "Idle"
            )}
          </span>
          <span className="ui-agqc__tools">
            {onPausedChange ? (
              <Button
                unstyled
                type="button"
                className="ui-agqc__btn"
                aria-pressed={paused}
                aria-label={paused ? "Resume the queue" : "Pause the queue"}
                onClick={() => onPausedChange(!paused)}
              >
                {paused ? PlayIcon : PauseIcon}
                <span className="ui-agqc__btn-text">{paused ? "Resume" : "Pause"}</span>
              </Button>
            ) : null}
            {onConcurrencyChange ? (
              <span className="ui-agqc__stepper" role="group" aria-label="Workers">
                <Button
                  unstyled
                  type="button"
                  aria-label="One worker less"
                  disabled={ws <= minConcurrency}
                  onClick={() => onConcurrencyChange(Math.max(minConcurrency, ws - 1))}
                >
                  {MinusIcon}
                </Button>
                <output
                  className="ui-agqc__stepper-value"
                  aria-live="polite"
                  aria-label={`${ws} workers`}
                >
                  {ws}
                </output>
                <Button
                  unstyled
                  type="button"
                  aria-label="One worker more"
                  disabled={ws >= maxConcurrency}
                  onClick={() => onConcurrencyChange(Math.min(maxConcurrency, ws + 1))}
                >
                  {PlusIcon}
                </Button>
              </span>
            ) : null}
          </span>
        </header>

        <div className="ui-agqc__card">
          <dl className="ui-agqc__stats">
            {stats.map((stat) => (
              <div className="ui-agqc__stat" key={stat.label} data-kind={stat.kind}>
                <dt>{stat.label}</dt>
                <dd>
                  {stat.value}
                  {stat.of ? <span className="ui-agqc__of">{stat.of}</span> : null}
                </dd>
              </div>
            ))}
          </dl>

          <div
            className="ui-agqc__flow"
            data-narrow={layout.narrow ? "" : undefined}
            style={{ height: layout.height }}
          >
            <span
              className="ui-agqc__col-head"
              style={{
                translate: `${layout.queueHead.x}px ${layout.queueHead.y}px`,
                width: layout.queueHead.w,
                height: layout.queueHead.h,
              }}
            >
              <span>Queue</span>
              <b>{num("depth", queued.length, formatCount)}</b>
              {layout.moreCount > 0 ? (
                <span className="ui-agqc__col-more">+{layout.moreCount}</span>
              ) : null}
            </span>
            <span
              className="ui-agqc__col-head"
              style={{
                translate: `${layout.workersHead.x}px ${layout.workersHead.y}px`,
                width: layout.workersHead.w,
                height: layout.workersHead.h,
              }}
            >
              <span>Workers</span>
              <b>
                {runningCount}/{ws}
              </b>
            </span>

            <span
              className="ui-agqc__well"
              aria-hidden="true"
              data-empty={queued.length <= chipCapacity ? "" : undefined}
              style={{
                translate: `${layout.well.x}px ${layout.well.y}px`,
                width: layout.well.w,
                height: layout.well.h,
              }}
            />
            {queued.length === 0 ? (
              <span
                className="ui-agqc__empty"
                style={{
                  translate: `${layout.well.x}px ${layout.well.y}px`,
                  width: layout.well.w,
                  height: layout.well.h,
                }}
              >
                Nothing waiting
              </span>
            ) : null}

            {layout.slots.map((slot, index) => {
              const worker = workers[index];
              const busy = index < running.length;
              return (
                <div
                  className="ui-agqc__slot"
                  key={worker?.id ?? `slot-${index}`}
                  data-busy={busy ? "" : undefined}
                  style={{
                    translate: `${slot.x}px ${slot.y}px`,
                    width: slot.w,
                    height: slot.h,
                  }}
                >
                  <span className="ui-agqc__who" style={{ width: layout.whoW }}>
                    <span className="ui-agqc__logo" data-logo={worker?.icon ? "" : undefined}>
                      {worker?.icon ?? (worker?.name ?? "?").slice(0, 2).toUpperCase()}
                    </span>
                    <span className="ui-agqc__who-text">
                      <span className="ui-agqc__who-name">{worker?.name ?? "Spare worker"}</span>
                    </span>
                  </span>
                  <span
                    className="ui-agqc__rail"
                    style={{
                      left: layout.rails[index]!.x - slot.x,
                      top: layout.rails[index]!.y - slot.y,
                      width: layout.rails[index]!.w,
                      height: layout.rails[index]!.h,
                    }}
                  >
                    {index < running.length ? null : "Idle"}
                  </span>
                </div>
              );
            })}

            <div
              className="ui-agqc__bin"
              data-kind="done"
              style={{
                translate: `${layout.bins.done.x}px ${layout.bins.done.y}px`,
                width: layout.bins.done.w,
                height: layout.bins.done.h,
              }}
            >
              <span className="ui-agqc__bin-icon">{DoneIcon}</span>
              <span className="ui-agqc__bin-label">Done</span>
              <span className="ui-agqc__bin-count" title={formatCount(doneCount)}>
                {num("bin-done", doneCount, formatCount)}
              </span>
              <span className="ui-agqc__bin-hit" aria-hidden="true" />
            </div>
            <div
              className="ui-agqc__bin"
              data-kind="failed"
              style={{
                translate: `${layout.bins.failed.x}px ${layout.bins.failed.y}px`,
                width: layout.bins.failed.w,
                height: layout.bins.failed.h,
              }}
            >
              <span className="ui-agqc__bin-icon">{FailedIcon}</span>
              <span className="ui-agqc__bin-label">Failed</span>
              <span className="ui-agqc__bin-count" title={formatCount(failedCount)}>
                {num("bin-failed", failedCount, formatCount)}
              </span>
              <span className="ui-agqc__bin-hit" aria-hidden="true" />
            </div>

            {layout.more ? (
              <span
                className="ui-agqc__more"
                style={{
                  translate: `${layout.more.x}px ${layout.more.y}px`,
                  width: layout.more.w,
                  height: layout.more.h,
                }}
              >
                +{layout.moreCount} more
              </span>
            ) : null}

            <div
              className="ui-agqc__jobs"
              role="group"
              aria-label={`Jobs: ${running.length} running, ${queued.length} waiting`}
            >
              {visibleJobs.map((job) => {
                const isRunning = job.status === "running";
                const isQueued = job.status === "queued";
                const box = isRunning
                  ? jobBox(job)
                  : isQueued
                    ? (layout.boxes.get(job.id) ?? jobBox(job))
                    : landingBox(job);
                const shape = shapeOf(job);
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
                  ? halted
                    ? `${Math.max(0, Math.ceil(((limit?.until ?? clock) - clock) / 1000))}s`
                    : waitLabel(ran)
                  : isQueued
                    ? waitLabel(waited)
                    : job.status === "done"
                      ? "Done"
                      : "Failed";
                const flash = job.status === "failed" && clock - (job.endedAt ?? 0) < LANDING_MS;
                return (
                  <Button
                    unstyled
                    key={job.id}
                    ref={(node) => {
                      if (node) jobRefs.current.set(job.id, node);
                      else jobRefs.current.delete(job.id);
                    }}
                    type="button"
                    className="ui-agqc__job"
                    data-shape={shape}
                    data-kind={job.kind}
                    data-status={job.status}
                    data-priority={job.priority}
                    data-halted={isRunning && halted ? "" : undefined}
                    data-open={open === job.id ? "" : undefined}
                    data-flash={flash ? "" : undefined}
                    tabIndex={shape === "gone" ? -1 : atId === job.id ? 0 : -1}
                    aria-hidden={shape === "gone" ? true : undefined}
                    aria-haspopup="dialog"
                    aria-expanded={open === job.id}
                    aria-label={label}
                    style={
                      {
                        translate: `${box.x}px ${box.y}px`,
                        width: box.w,
                        height: box.h,
                        "--p":
                          shape === "bar"
                            ? Math.max(0, Math.min(1, job.progress ?? 0.5))
                            : shape === "gone"
                              ? 1
                              : 0,
                      } as Vars
                    }
                    onClick={() => {
                      setAt(job.id);
                      setOpen(open === job.id ? null : job.id, job);
                    }}
                    onKeyDown={(event) => onJobKeyDown(event, job)}
                  >
                    <span className="ui-agqc__fill" aria-hidden="true" />
                    <span className="ui-agqc__job-in" aria-hidden="true">
                      <span className="ui-agqc__job-icon" data-logo={job.icon ? "" : undefined}>
                        {job.icon ?? kindIcon(job.kind)}
                      </span>
                      <span className="ui-agqc__job-name" dir="auto">
                        {job.name}
                      </span>
                      {job.priority === "high" ? (
                        <span className="ui-agqc__badge" data-kind="high" title="High priority">
                          {ArrowUpIcon}
                        </span>
                      ) : null}
                      {(job.attempt ?? 1) > 1 ? (
                        <span
                          className="ui-agqc__badge"
                          data-kind="retry"
                          title={`Attempt ${job.attempt}`}
                        >
                          {RetryIcon}×{job.attempt}
                        </span>
                      ) : null}
                      <span className="ui-agqc__job-meta">{meta}</span>
                    </span>
                  </Button>
                );
              })}
            </div>

            {openJob ? (
              <PopoverContent
                unstyled
                inline
                initialFocus=".ui-agqc__close"
                render={(props) => <div {...props} />}
                ref={drawerRef}
                className="ui-agqc__pop"
                data-pinned=""
                role="dialog"
                aria-label={openJob.name}
                style={{
                  translate: `${Math.min(jobBox(openJob).x, Math.max(0, layout.width - 300))}px ${jobBox(openJob).y + Math.min(jobBox(openJob).h, 40) + 6}px`,
                  width: Math.min(280, layout.width - 32),
                }}
              >
                <div className="ui-agqc__pop-head">
                  <span className="ui-agqc__pop-icon" data-logo={openJob.icon ? "" : undefined}>
                    {openJob.icon ?? kindIcon(openJob.kind)}
                  </span>
                  <span className="ui-agqc__pop-who">
                    <span className="ui-agqc__pop-name">{openJob.name}</span>
                    <span className="ui-agqc__pop-kind">
                      {KIND_WORD[openJob.kind]}
                      {openJob.detail ? ` · ${openJob.detail}` : ""}
                    </span>
                  </span>
                  <span
                    className="ui-agqc__pill"
                    data-status={
                      openJob.status === "running"
                        ? "running"
                        : openJob.status === "done"
                          ? "done"
                          : openJob.status === "failed"
                            ? "failed"
                            : "live"
                    }
                  >
                    {openJob.status === "queued"
                      ? "Queued"
                      : openJob.status === "running"
                        ? "Running"
                        : openJob.status === "done"
                          ? "Done"
                          : "Failed"}
                  </span>
                  <Button
                    unstyled
                    ref={drawerCloseRef}
                    type="button"
                    className="ui-agqc__close"
                    aria-label="Close the job card"
                    onClick={closeDrawer}
                  >
                    {CloseIcon}
                  </Button>
                </div>
                <dl className="ui-agqc__pop-stats">
                  <div>
                    <dt>Waited</dt>
                    <dd>{waitLabel((openJob.startedAt ?? clock) - openJob.enqueuedAt)}</dd>
                  </div>
                  <div>
                    <dt>
                      {openJob.status === "running" || openJob.status === "done"
                        ? "Worker"
                        : "Next"}
                    </dt>
                    <dd>
                      {workerOf(openJob)?.name ?? (openJob.status === "queued" ? "Free slot" : "—")}
                    </dd>
                  </div>
                  <div>
                    <dt>Attempt</dt>
                    <dd>
                      {openJob.attempt ?? 1}
                      {openJob.maxAttempts ? ` / ${openJob.maxAttempts}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>Priority</dt>
                    <dd>{PRIORITY_WORD[openJob.priority ?? "normal"]}</dd>
                  </div>
                </dl>
                {openJob.error ? (
                  <p className="ui-agqc__pop-error">
                    {ErrorIcon}
                    {openJob.error}
                  </p>
                ) : null}
                {onPromote || onCancel ? (
                  <div className="ui-agqc__pop-actions">
                    {onPromote && openJob.status === "queued" ? (
                      <Button
                        unstyled
                        type="button"
                        className="ui-agqc__btn"
                        onClick={() => {
                          onPromote(openJob);
                          closeDrawer();
                        }}
                      >
                        <span className="ui-agqc__btn-text">Move to front</span>
                      </Button>
                    ) : null}
                    {onCancel && (openJob.status === "queued" || openJob.status === "running") ? (
                      <Button
                        unstyled
                        type="button"
                        className="ui-agqc__btn"
                        data-kind="danger"
                        onClick={() => {
                          onCancel(openJob);
                          closeDrawer();
                        }}
                      >
                        <span className="ui-agqc__btn-text">Cancel</span>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </PopoverContent>
            ) : null}
          </div>

          <div
            className="ui-agqc__chart"
            style={{ "--ui-agqc-gutter": `${CHART_GUTTER}px` } as Vars}
          >
            <div className="ui-agqc__chart-head">
              <span className="ui-agqc__chart-title">Queue depth</span>
            </div>
            <div
              className="ui-agqc__plot"
              role="img"
              aria-label={summary}
              style={{ height: CHART_H }}
            >
              <span
                className="ui-agqc__grid"
                data-zero=""
                aria-hidden="true"
                style={{ "--v": 0 } as Vars}
              >
                <span>0</span>
              </span>
              <span className="ui-agqc__grid" aria-hidden="true" style={{ "--v": ymax } as Vars}>
                <span>{ymax}</span>
              </span>
              <svg
                className="ui-agqc__svg"
                width={chartW}
                height={CHART_H}
                viewBox={`0 0 ${chartW} ${CHART_H}`}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0" className="ui-agqc__stop" data-at="top" />
                    <stop offset="1" className="ui-agqc__stop" data-at="bottom" />
                  </linearGradient>
                </defs>
                {bands.map((band) => (
                  <g className="ui-agqc__band" key={`${band.x}-${band.w}`}>
                    <rect x={round(band.x)} y={0} width={round(band.w)} height={CHART_H} />
                  </g>
                ))}
                <g className="ui-agqc__scaled" style={{ "--h": CHART_H } as Vars}>
                  <path className="ui-agqc__area" d={area} fill={`url(#${gradientId})`} />
                  <path className="ui-agqc__line" d={line} />
                  {bpValue > 0 ? (
                    <line className="ui-agqc__bp" x1={0} y1={bpValue} x2={chartW} y2={bpValue} />
                  ) : null}
                </g>
              </svg>
              {bpValue > 0 ? (
                <span
                  className="ui-agqc__bp-label"
                  aria-hidden="true"
                  style={{ "--v": bpValue } as Vars}
                >
                  {bpValue}
                </span>
              ) : null}
              <span
                className="ui-agqc__dot"
                aria-hidden="true"
                style={{ "--v": queued.length } as Vars}
              />
            </div>
            <div className="ui-agqc__axis" aria-hidden="true">
              <span>{Math.round(horizon / 1000)}s ago</span>
              <span>now</span>
            </div>
          </div>
        </div>

        <div className="ui-agqc__sr" aria-live="polite">
          {announcement}
        </div>
      </div>
    </Popover>
  );
}
