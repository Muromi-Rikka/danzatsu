import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  onUpdated,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import "@danzatsu/agent-ui-core/css/agent-queue/agent-queue.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";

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
  icon?: VNode | string | number | null;
  error?: string;
}

export interface QueueWorker {
  id: string;
  name: string;
  detail?: string;
  icon?: VNode | string | number | null;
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

const TweenNumber = defineComponent({
  name: "TweenNumber",
  props: {
    registry: { type: Object as PropType<Map<string, Tween>>, required: true },
    readout: { type: String, required: true },
    value: { type: Number, required: true },
    format: { type: Function as PropType<(value: number) => string>, required: true },
  },
  setup(props) {
    const nodeRef = shallowRef<HTMLSpanElement | null>(null);

    const sync = (): void => {
      const node = nodeRef.value;
      let entry = props.registry.get(props.readout);
      if (!entry) {
        entry = { el: node, shown: props.value, target: props.value, format: props.format };
        props.registry.set(props.readout, entry);
      }
      entry.el = node;
      entry.target = props.value;
      entry.format = props.format;
      if (node && !node.textContent) node.textContent = entry.format(entry.shown);
    };
    onMounted(sync);
    onUpdated(sync);
    watch([() => props.readout, () => props.value], () => sync(), { flush: "post" });

    return () => h("span", { class: "ui-agqc__num", ref: nodeRef });
  },
});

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

function MarkIcon(): VNode {
  return h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 18H6C5.05719 18 4.58579 18 4.29289 17.7071C4 17.4142 4 16.9428 4 16C4 15.0572 4 14.5858 4.29289 14.2929C4.58579 14 5.05719 14 6 14H18C18.9428 14 19.4142 14 19.7071 14.2929C20 14.5858 20 15.0572 20 16C20 16.9428 20 17.4142 19.7071 17.7071C19.4142 18 18.9428 18 18 18Z",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
      h("path", {
        d: "M4 10H20",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
      h("path", {
        d: "M4 6H20",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function PauseIcon(): VNode {
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z",
        stroke: "currentColor",
        "stroke-width": "1.8",
      }),
      h("path", {
        d: "M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z",
        stroke: "currentColor",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function PlayIcon(): VNode {
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M6 4.5L18.5 11.4C19.2 11.8 19.2 12.2 18.5 12.6L6 19.5V4.5Z",
        stroke: "currentColor",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function MinusIcon(): VNode {
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M20 12L4 12",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function PlusIcon(): VNode {
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M12 4V20M20 12H4",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function DoneIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 14L8.5 17.5L19 6.5",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.4",
      }),
    ],
  );
}

function FailedIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.4",
      }),
    ],
  );
}

function CloseIcon(): VNode {
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M17.999 6.001L6.001 17.999M6.001 6.001L17.999 17.999",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function ErrorIcon(): VNode {
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M12 8V13",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
      h("path", {
        d: "M12 16.5V17",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2",
      }),
      h("circle", { cx: "12", cy: "12", r: "9", stroke: "currentColor", "stroke-width": "1.8" }),
    ],
  );
}

function SparkleIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z",
        stroke: "currentColor",
        "stroke-linejoin": "round",
        "stroke-width": "2",
      }),
      h("path", {
        d: "M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z",
        stroke: "currentColor",
        "stroke-linejoin": "round",
        "stroke-width": "2",
      }),
    ],
  );
}

function ToolIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M14.5 4.5C15.6 3.4 17.4 3.4 18.5 4.5C19.6 5.6 19.6 7.4 18.5 8.5L8.5 18.5C7.4 19.6 5.6 19.6 4.5 18.5C3.4 17.4 3.4 15.6 4.5 14.5L14.5 4.5Z",
        stroke: "currentColor",
        "stroke-linejoin": "round",
        "stroke-width": "1.6",
      }),
      h("path", {
        d: "M6 6L9 9",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "1.6",
      }),
    ],
  );
}

function AgentIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("rect", {
        x: "4",
        y: "7",
        width: "16",
        height: "12",
        rx: "3",
        stroke: "currentColor",
        "stroke-width": "1.6",
      }),
      h("path", {
        d: "M12 3V7",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "1.6",
      }),
      h("path", {
        d: "M9 12.5V13.5M15 12.5V13.5",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2",
      }),
    ],
  );
}

function HumanIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("circle", { cx: "12", cy: "8", r: "3.5", stroke: "currentColor", "stroke-width": "1.6" }),
      h("path", {
        d: "M5 20C5 16.1 8.1 13.5 12 13.5C15.9 13.5 19 16.1 19 20",
        stroke: "currentColor",
        "stroke-width": "1.6",
      }),
    ],
  );
}

function ArrowUpIcon(): VNode {
  return h(
    "svg",
    { width: "10", height: "10", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M12 5.5V19",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.8",
      }),
      h("path", {
        d: "M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.8",
      }),
    ],
  );
}

function RetryIcon(): VNode {
  return h(
    "svg",
    { width: "10", height: "10", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M20 12C20 16.4 16.4 20 12 20C7.6 20 4 16.4 4 12C4 7.6 7.6 4 12 4",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2.2",
      }),
      h("path", {
        d: "M12 0.5V7.5M12 0.5H5.5M12 0.5H18.5",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2.2",
      }),
    ],
  );
}

function kindIcon(kind: QueueKind): VNode {
  if (kind === "llm") return SparkleIcon();
  if (kind === "tool") return ToolIcon();
  if (kind === "agent") return AgentIcon();
  return HumanIcon();
}

function priorityWeight(job: QueueJob): number {
  return PRIORITY_WEIGHT[job.priority ?? "normal"];
}

export const AgentQueue = defineComponent({
  name: "AgentQueue",
  inheritAttrs: false,
  props: {
    jobs: { type: Array as PropType<QueueJob[]>, required: true },
    workers: { type: Array as PropType<QueueWorker[]>, required: true },
    now: { type: Number, default: undefined },
    rateLimits: { type: Array as PropType<QueueRateLimit[]>, default: () => NO_LIMITS },
    paused: { type: Boolean, default: false },
    onPausedChange: { type: Function as PropType<(paused: boolean) => void>, default: undefined },
    onConcurrencyChange: {
      type: Function as PropType<(workers: number) => void>,
      default: undefined,
    },
    minConcurrency: { type: Number, default: 1 },
    maxConcurrency: { type: Number, default: 8 },
    backpressure: { type: Number, default: undefined },
    window: { type: Number, default: 120_000 },
    totals: { type: Object as PropType<QueueTotals>, default: undefined },
    openId: { type: String as PropType<string | null>, default: undefined },
    defaultOpenId: { type: String as PropType<string | null>, default: null },
    onOpenChange: {
      type: Function as PropType<(id: string | null, job?: QueueJob) => void>,
      default: undefined,
    },
    onPromote: { type: Function as PropType<(job: QueueJob) => void>, default: undefined },
    onCancel: { type: Function as PropType<(job: QueueJob) => void>, default: undefined },
    title: { type: String, default: "Queue" },
    name: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const running = computed(() => props.jobs.filter((job) => job.status === "running"));
    const queued = computed(() =>
      props.jobs
        .filter((job) => job.status === "queued")
        .map((job, index) => ({ job, index }))
        .toSorted((a, b) => priorityWeight(a.job) - priorityWeight(b.job) || a.index - b.index)
        .map((entry) => entry.job),
    );
    const failed = computed(() => props.jobs.filter((job) => job.status === "failed"));
    const ticking = computed(
      () =>
        props.now === undefined &&
        (queued.value.length > 0 || running.value.length > 0 || props.rateLimits.length > 0),
    );
    const clock = useNow(
      () => ticking.value,
      () => props.now,
      100,
    );
    const limit = computed(() =>
      props.rateLimits.find((entry) => entry.from <= clock() && entry.until > clock()),
    );
    const halted = computed(() => props.paused || !!limit.value);
    const limited = computed(() => !!limit.value);

    const rootRef = shallowRef<HTMLDivElement | null>(null);
    const width = shallowRef(0);

    onMounted(() => {
      const node = rootRef.value;
      if (!node) return;
      const measure = () => {
        width.value = node.getBoundingClientRect().width;
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      onScopeDispose(() => observer.disconnect());
    });

    const uncontrolledOpen = shallowRef<string | null>(props.defaultOpenId);
    const open = computed(() =>
      props.openId !== undefined ? props.openId : uncontrolledOpen.value,
    );
    const at = shallowRef<string | null>(null);
    const announcement = shallowRef("");
    const drawerRef = shallowRef<HTMLElement | null>(null);
    const drawerCloseRef = shallowRef<HTMLElement | null>(null);
    const jobRefs = new Map<string, HTMLElement>();
    const announced = { limited: false, failed: 0, overBackpressure: false };
    const tweens = new Map<string, Tween>();
    const tweenTargets = { ymax: 0 };
    let tweenKick: () => void = () => {};
    let varReady = false;

    const openJob = computed(() => props.jobs.find((job) => job.id === open.value) ?? null);

    const setOpen = (next: string | null, job?: QueueJob): void => {
      if (props.openId === undefined) uncontrolledOpen.value = next;
      props.onOpenChange?.(next, job);
    };

    const workerOf = (job: QueueJob | null) =>
      job?.worker ? props.workers.find((worker) => worker.id === job.worker) : undefined;

    const workerSlot = (job: QueueJob): number => {
      const index = job.worker ? props.workers.findIndex((worker) => worker.id === job.worker) : -1;
      if (index >= 0) return index;
      const taken = new Set(
        running.value.filter((other) => other.id !== job.id).map((other) => other.worker ?? ""),
      );
      const free = props.workers.findIndex((worker) => !taken.has(worker.id));
      return free >= 0
        ? free
        : Math.min(running.value.indexOf(job), Math.max(0, props.workers.length - 1));
    };

    const ws = computed(() => props.workers.length);
    // Only jobs on a worker slot count as running, like the live chunk's `zt`.
    const runningCount = computed(
      () =>
        running.value.filter(
          (job) =>
            job.worker !== undefined && props.workers.some((worker) => worker.id === job.worker),
        ).length,
    );

    const layout = computed(() => {
      const w = width.value || 756;
      const narrow = w < NARROW_AT;
      const inner = w - PAD * 2;
      const moreCount = queued.value.length > MAX_CHIPS ? queued.value.length - (MAX_CHIPS - 1) : 0;
      const visibleChips = moreCount > 0 ? MAX_CHIPS - 1 : queued.value.length;
      const chipRows = visibleChips + (moreCount > 0 ? 1 : 0);
      const chipsH = chipRows === 0 ? 0 : chipRows * CHIP_H + (chipRows - 1) * CHIP_GAP;
      const rows = Math.max(1, ws.value);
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
          boxes.set(queued.value[index]!.id, box);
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
        boxes.set(queued.value[index]!.id, box);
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
    const runningBoxes = computed(() => {
      const map = new Map<string, Box>();
      const used = new Set<number>();
      for (const job of running.value) {
        let slot = workerSlot(job);
        if (used.has(slot)) {
          const free = layout.value.slots.findIndex((_, index) => !used.has(index));
          if (free >= 0) slot = free;
        }
        used.add(slot);
        map.set(job.id, layout.value.rails[slot] ?? layout.value.rails[0]!);
      }
      return map;
    });

    const landing = computed(() => {
      let latest: QueueJob | null = null;
      for (const job of props.jobs) {
        if (job.status !== "done" && job.status !== "failed") continue;
        if (!latest || (job.endedAt ?? 0) > (latest.endedAt ?? 0)) latest = job;
      }
      return latest;
    });

    const landingBox = (job: QueueJob): Box => {
      const bin = job.status === "failed" ? layout.value.bins.failed : layout.value.bins.done;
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
    const flowOrder = computed(() => {
      const ids: string[] = [];
      for (const rail of layout.value.rails) {
        const job = running.value.find(
          (candidate) => runningBoxes.value.get(candidate.id) === rail,
        );
        if (job) ids.push(job.id);
      }
      for (const job of running.value) if (!ids.includes(job.id)) ids.push(job.id);
      for (const job of queued.value) ids.push(job.id);
      return ids;
    });

    const atId = computed(() =>
      at.value && flowOrder.value.includes(at.value) ? at.value : (flowOrder.value[0] ?? null),
    );

    const focusJob = (id: string): void => {
      at.value = id;
      jobRefs.get(id)?.focus();
    };

    const onJobKeyDown = (event: KeyboardEvent, job: QueueJob): void => {
      const index = flowOrder.value.indexOf(job.id);
      const move = (next: number): void => {
        const clamped = Math.max(0, Math.min(flowOrder.value.length - 1, next));
        focusJob(flowOrder.value[clamped]!);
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
          move(flowOrder.value.length - 1);
          break;
        default:
          break;
      }
    };

    const closeDrawer = (): void => {
      setOpen(null);
    };

    const depths = computed(() => {
      const sample = sampleDepths(props.jobs, clock() - props.window, clock(), SAMPLE_COUNT);
      const peak = Math.max(1, ...sample);
      return {
        sample,
        peak,
        average: sample.reduce((sum, value) => sum + value, 0) / sample.length,
      };
    });

    const scale = computed(() =>
      Math.max(depths.value.peak * 1.15, (props.backpressure ?? 0) * 1.2, 4),
    );
    const ymax = computed(
      () =>
        NICE_SCALE_STEPS.find((step) => step >= scale.value) ?? Math.ceil(scale.value / 500) * 500,
    );

    // One frame loop eases every readout and glides the chart's scale; it sleeps when
    // nothing moves, when the page is hidden, or when the queue is out of view.
    onMounted(() => {
      if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") return;
      const root = rootRef.value;
      if (!root) return;
      let frame = 0;
      let awake = true;
      let last = typeof performance === "undefined" ? 0 : performance.now();
      let shownY = tweenTargets.ymax;
      const tick = (time: number): void => {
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
      const start = (): void => {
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
      const onVisibility = (): void => {
        if (!document.hidden) start();
      };
      document.addEventListener("visibilitychange", onVisibility);
      start();
      onScopeDispose(() => {
        cancelAnimationFrame(frame);
        observer?.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
      });
    });

    // Readouts hand their target to a child that applies it after commit; the loop owns
    // the text, so a re-render never snaps a number.
    const num = (key: string, value: number, format: (value: number) => string): VNode =>
      h(TweenNumber, { registry: tweens, readout: key, value, format });

    onMounted(() => {
      const next = ymax.value;
      tweenTargets.ymax = next;
      varReady = true;
      rootRef.value?.style.setProperty("--ui-agqc-ymax", String(next));
      tweenKick();
    });
    watch(
      ymax,
      (next) => {
        tweenTargets.ymax = next;
        if (!varReady) {
          varReady = true;
          rootRef.value?.style.setProperty("--ui-agqc-ymax", String(next));
        }
        tweenKick();
      },
      { flush: "post" },
    );

    const waits = computed(() =>
      props.jobs.flatMap((job) =>
        job.startedAt !== undefined && job.startedAt >= job.enqueuedAt
          ? [job.startedAt - job.enqueuedAt]
          : [],
      ),
    );
    const p95 = computed(() => percentile(waits.value, 0.95));

    const doneCount = computed(
      () => props.totals?.done ?? props.jobs.filter((job) => job.status === "done").length,
    );
    const failedCount = computed(() => props.totals?.failed ?? failed.value.length);
    const finishedInWindow = computed(
      () =>
        props.jobs.filter(
          (job) =>
            (job.status === "done" || job.status === "failed") &&
            job.endedAt !== undefined &&
            job.endedAt >= clock() - props.window,
        ).length,
    );
    const throughput = computed(() =>
      Math.round((finishedInWindow.value * 60_000) / Math.max(1, props.window)),
    );

    const chartW = computed(() =>
      Math.max(80, layout.value.width - 2 * (layout.value.narrow ? 12 : 16) - CHART_GUTTER),
    );
    const line = computed(() => smoothPath(depths.value.sample, chartW.value));
    const area = computed(() => (line.value ? `${line.value} L ${chartW.value} 0 L 0 0 Z` : ""));
    const gradientId = `ui-agqc-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

    const bpValue = computed(() => props.backpressure ?? 0);
    const bands = computed(() =>
      props.rateLimits
        .map((entry) => {
          const from = Math.max(entry.from, clock() - props.window);
          const until = Math.min(entry.until, clock());
          if (until <= from) return null;
          return {
            x: ((from - (clock() - props.window)) / props.window) * chartW.value,
            w: ((until - from) / props.window) * chartW.value,
          };
        })
        .filter((band): band is { x: number; w: number } => band !== null),
    );

    const summary = computed(
      () =>
        `Queue depth over the last ${Math.round(props.window / 1000)}s: ${queued.value.length} waiting now, ` +
        `peak ${depths.value.peak}, average ${depths.value.average.toFixed(1)}` +
        (bpValue.value > 0 ? `, backpressure line at ${bpValue.value}` : "") +
        (bands.value.length ? `, rate limited ${bands.value.length} times` : "") +
        (failedCount.value ? `, ${failedCount.value} failed in all` : "") +
        ".",
    );

    // Announcements for the shifts a sighted reader catches by watching the flow.
    watch(
      [limited, () => limit.value?.label],
      () => {
        if (limited.value && !announced.limited) {
          announcement.value = `${limit.value?.label ? `${limit.value.label} ` : ""}rate limit applies – the queue is holding`;
          announce?.(`${limit.value?.label ? `${limit.value.label} ` : ""}rate limit applies`);
        } else if (!limited.value && announced.limited) {
          announcement.value = "Rate limit lifted – the queue is moving again";
        }
        announced.limited = limited.value;
      },
      { flush: "post", immediate: true },
    );

    watch(
      [failed, failedCount],
      () => {
        if (failedCount.value > announced.failed) {
          const newest = failed.value[failed.value.length - 1];
          const text = newest ? `${newest.name} failed` : "A job failed";
          announcement.value = text;
        }
        announced.failed = failedCount.value;
      },
      { flush: "post", immediate: true },
    );

    // Retries: a job coming back with a higher attempt count is announced too.
    const attempts = new Map(props.jobs.map((job) => [job.id, job.attempt ?? 1]));
    watch(
      () => props.jobs,
      () => {
        let bumped: QueueJob | undefined;
        for (const job of props.jobs) {
          const seen = attempts.get(job.id) ?? 0;
          if ((job.attempt ?? 1) > seen) bumped = job;
          attempts.set(job.id, job.attempt ?? 1);
        }
        if (bumped?.attempt && bumped.attempt > 1) {
          announcement.value = `${bumped.name} retrying, attempt ${bumped.attempt}`;
        }
      },
      { flush: "post" },
    );

    watch(
      [() => queued.value.length, bpValue],
      ([length, bp]) => {
        const over = bp > 0 && length >= bp;
        if (over && !announced.overBackpressure) {
          announcement.value = `Queue above backpressure: ${length} waiting`;
        }
        announced.overBackpressure = over;
      },
      { flush: "post", immediate: true },
    );

    const state = computed(() =>
      limited.value
        ? "limited"
        : props.paused
          ? "paused"
          : queued.value.length || running.value.length
            ? "live"
            : "idle",
    );
    const limitSeconds = computed(() =>
      limit.value ? Math.max(0, Math.ceil((limit.value.until - clock()) / 1000)) : 0,
    );

    const jobBox = (job: QueueJob): Box =>
      runningBoxes.value.get(job.id) ?? landingBox(job) ?? { x: 0, y: 0, w: 0, h: 0 };

    // The live chunk fades the well while the queue still fits the chip strip.
    const chipCapacity = computed(() => (layout.value.narrow ? 2 : 3));

    const visibleJobs = computed(() =>
      props.jobs.filter((job) => {
        if (job.status === "running") return true;
        if (job.status === "queued") return layout.value.boxes.has(job.id);
        return landing.value?.id === job.id;
      }),
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentLimit = limit.value;
      const bp = bpValue.value;
      const stats = [
        {
          label: "Waiting",
          value: num("waiting", queued.value.length, formatCount),
          kind: bp > 0 && queued.value.length >= bp ? "warn" : undefined,
        },
        {
          label: "Running",
          value: num("running", runningCount.value, formatCount),
          of: `/${ws.value}`,
        },
        { label: "Throughput", value: num("rate", throughput.value, formatCount), of: "/min" },
        { label: "Wait p95", value: num("p95", p95.value, waitLabel) },
      ];

      const currentOpenJob = openJob.value;
      const panelBox = currentOpenJob ? jobBox(currentOpenJob) : null;

      const content = h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-agqc", props.className, attrClass as string | undefined),
          "data-state": state.value,
        },
        [
          h("header", { class: "ui-agqc__head" }, [
            h("span", { class: "ui-agqc__mark" }, [MarkIcon()]),
            h("span", { class: "ui-agqc__title", title: props.title }, props.title),
            props.name ? h("span", { class: "ui-agqc__name" }, props.name) : null,
            h(
              "span",
              {
                class: "ui-agqc__pill",
                "data-status": state.value,
                role: limited.value ? "status" : undefined,
                title: limited.value ? currentLimit?.label : undefined,
              },
              [
                state.value === "live" || state.value === "limited"
                  ? h("span", { class: "ui-agqc__pulse", "aria-hidden": "true" })
                  : null,
                limited.value
                  ? [
                      "Rate limited · ",
                      h(
                        "span",
                        { class: "ui-agqc__num" },
                        limitSeconds.value < 100
                          ? `${limitSeconds.value}s`
                          : waitLabel(limitSeconds.value * 1000),
                      ),
                    ]
                  : state.value === "live"
                    ? "Live"
                    : state.value === "paused"
                      ? "Paused"
                      : "Idle",
              ],
            ),
            h("span", { class: "ui-agqc__tools" }, [
              props.onPausedChange
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-agqc__btn",
                      "aria-pressed": props.paused,
                      "aria-label": props.paused ? "Resume the queue" : "Pause the queue",
                      onClick: () => props.onPausedChange?.(!props.paused),
                      key: "pause",
                    },
                    {
                      default: () => [
                        props.paused ? PlayIcon() : PauseIcon(),
                        h(
                          "span",
                          { class: "ui-agqc__btn-text" },
                          props.paused ? "Resume" : "Pause",
                        ),
                      ],
                    },
                  )
                : null,
              props.onConcurrencyChange
                ? h(
                    "span",
                    {
                      class: "ui-agqc__stepper",
                      role: "group",
                      "aria-label": "Workers",
                      key: "stepper",
                    },
                    [
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          "aria-label": "One worker less",
                          disabled: ws.value <= props.minConcurrency,
                          onClick: () =>
                            props.onConcurrencyChange?.(
                              Math.max(props.minConcurrency, ws.value - 1),
                            ),
                          key: "less",
                        },
                        { default: () => [MinusIcon()] },
                      ),
                      h(
                        "output",
                        {
                          class: "ui-agqc__stepper-value",
                          "aria-live": "polite",
                          "aria-label": `${ws.value} workers`,
                        },
                        ws.value,
                      ),
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          "aria-label": "One worker more",
                          disabled: ws.value >= props.maxConcurrency,
                          onClick: () =>
                            props.onConcurrencyChange?.(
                              Math.min(props.maxConcurrency, ws.value + 1),
                            ),
                          key: "more",
                        },
                        { default: () => [PlusIcon()] },
                      ),
                    ],
                  )
                : null,
            ]),
          ]),
          h("div", { class: "ui-agqc__card" }, [
            h(
              "dl",
              { class: "ui-agqc__stats" },
              stats.map((stat) =>
                h("div", { class: "ui-agqc__stat", key: stat.label, "data-kind": stat.kind }, [
                  h("dt", null, stat.label),
                  h("dd", null, [
                    stat.value,
                    stat.of ? h("span", { class: "ui-agqc__of" }, stat.of) : null,
                  ]),
                ]),
              ),
            ),
            h(
              "div",
              {
                class: "ui-agqc__flow",
                "data-narrow": layout.value.narrow ? "" : undefined,
                style: { height: `${layout.value.height}px` },
              },
              [
                h(
                  "span",
                  {
                    class: "ui-agqc__col-head",
                    style: {
                      translate: `${layout.value.queueHead.x}px ${layout.value.queueHead.y}px`,
                      width: `${layout.value.queueHead.w}px`,
                      height: `${layout.value.queueHead.h}px`,
                    },
                  },
                  [
                    h("span", null, "Queue"),
                    h("b", null, [num("depth", queued.value.length, formatCount)]),
                    layout.value.moreCount > 0
                      ? h("span", { class: "ui-agqc__col-more" }, `+${layout.value.moreCount}`)
                      : null,
                  ],
                ),
                h(
                  "span",
                  {
                    class: "ui-agqc__col-head",
                    style: {
                      translate: `${layout.value.workersHead.x}px ${layout.value.workersHead.y}px`,
                      width: `${layout.value.workersHead.w}px`,
                      height: `${layout.value.workersHead.h}px`,
                    },
                  },
                  [h("span", null, "Workers"), h("b", null, `${runningCount.value}/${ws.value}`)],
                ),
                h("span", {
                  class: "ui-agqc__well",
                  "aria-hidden": "true",
                  "data-empty": queued.value.length <= chipCapacity.value ? "" : undefined,
                  style: {
                    translate: `${layout.value.well.x}px ${layout.value.well.y}px`,
                    width: `${layout.value.well.w}px`,
                    height: `${layout.value.well.h}px`,
                  },
                }),
                queued.value.length === 0
                  ? h(
                      "span",
                      {
                        class: "ui-agqc__empty",
                        style: {
                          translate: `${layout.value.well.x}px ${layout.value.well.y}px`,
                          width: `${layout.value.well.w}px`,
                          height: `${layout.value.well.h}px`,
                        },
                      },
                      "Nothing waiting",
                    )
                  : null,
                ...layout.value.slots.map((slot, index) => {
                  const worker = props.workers[index];
                  const busy = index < running.value.length;
                  const rail = layout.value.rails[index]!;
                  return h(
                    "div",
                    {
                      class: "ui-agqc__slot",
                      key: worker?.id ?? `slot-${index}`,
                      "data-busy": busy ? "" : undefined,
                      style: {
                        translate: `${slot.x}px ${slot.y}px`,
                        width: `${slot.w}px`,
                        height: `${slot.h}px`,
                      },
                    },
                    [
                      h(
                        "span",
                        { class: "ui-agqc__who", style: { width: `${layout.value.whoW}px` } },
                        [
                          h(
                            "span",
                            { class: "ui-agqc__logo", "data-logo": worker?.icon ? "" : undefined },
                            [worker?.icon ?? (worker?.name ?? "?").slice(0, 2).toUpperCase()],
                          ),
                          h("span", { class: "ui-agqc__who-text" }, [
                            h(
                              "span",
                              { class: "ui-agqc__who-name" },
                              worker?.name ?? "Spare worker",
                            ),
                          ]),
                        ],
                      ),
                      h(
                        "span",
                        {
                          class: "ui-agqc__rail",
                          style: {
                            left: `${rail.x - slot.x}px`,
                            top: `${rail.y - slot.y}px`,
                            width: `${rail.w}px`,
                            height: `${rail.h}px`,
                          },
                        },
                        [index < running.value.length ? null : "Idle"],
                      ),
                    ],
                  );
                }),
                h(
                  "div",
                  {
                    class: "ui-agqc__bin",
                    "data-kind": "done",
                    style: {
                      translate: `${layout.value.bins.done.x}px ${layout.value.bins.done.y}px`,
                      width: `${layout.value.bins.done.w}px`,
                      height: `${layout.value.bins.done.h}px`,
                    },
                  },
                  [
                    h("span", { class: "ui-agqc__bin-icon" }, [DoneIcon()]),
                    h("span", { class: "ui-agqc__bin-label" }, "Done"),
                    h(
                      "span",
                      { class: "ui-agqc__bin-count", title: formatCount(doneCount.value) },
                      [num("bin-done", doneCount.value, formatCount)],
                    ),
                    h("span", { class: "ui-agqc__bin-hit", "aria-hidden": "true" }),
                  ],
                ),
                h(
                  "div",
                  {
                    class: "ui-agqc__bin",
                    "data-kind": "failed",
                    style: {
                      translate: `${layout.value.bins.failed.x}px ${layout.value.bins.failed.y}px`,
                      width: `${layout.value.bins.failed.w}px`,
                      height: `${layout.value.bins.failed.h}px`,
                    },
                  },
                  [
                    h("span", { class: "ui-agqc__bin-icon" }, [FailedIcon()]),
                    h("span", { class: "ui-agqc__bin-label" }, "Failed"),
                    h(
                      "span",
                      { class: "ui-agqc__bin-count", title: formatCount(failedCount.value) },
                      [num("bin-failed", failedCount.value, formatCount)],
                    ),
                    h("span", { class: "ui-agqc__bin-hit", "aria-hidden": "true" }),
                  ],
                ),
                layout.value.more
                  ? h(
                      "span",
                      {
                        class: "ui-agqc__more",
                        style: {
                          translate: `${layout.value.more.x}px ${layout.value.more.y}px`,
                          width: `${layout.value.more.w}px`,
                          height: `${layout.value.more.h}px`,
                        },
                      },
                      `+${layout.value.moreCount} more`,
                    )
                  : null,
                h(
                  "div",
                  {
                    class: "ui-agqc__jobs",
                    role: "group",
                    "aria-label": `Jobs: ${running.value.length} running, ${queued.value.length} waiting`,
                  },
                  visibleJobs.value.map((job) => {
                    const isRunning = job.status === "running";
                    const isQueued = job.status === "queued";
                    const box = isRunning
                      ? jobBox(job)
                      : isQueued
                        ? (layout.value.boxes.get(job.id) ?? jobBox(job))
                        : landingBox(job);
                    const shape = shapeOf(job);
                    const position = isQueued ? queued.value.indexOf(job) + 1 : 0;
                    const ran = job.startedAt !== undefined ? clock() - job.startedAt : 0;
                    const waited = (job.startedAt ?? clock()) - job.enqueuedAt;
                    const percent =
                      job.progress !== undefined
                        ? Math.round(job.progress * 100)
                        : Math.round((ran / Math.max(1, job.estimate ?? 1500)) * 100);
                    const label = isRunning
                      ? `${job.name}, ${KIND_WORD[job.kind]}, running ${waitLabel(ran)}${percent >= 0 ? `, ${Math.min(100, percent)}%` : ""}${job.priority === "high" ? ", high priority" : ""}${(job.attempt ?? 1) > 1 ? `, attempt ${job.attempt}` : ""}`
                      : isQueued
                        ? `${job.name}, ${KIND_WORD[job.kind]}, waiting ${waitLabel(waited)}, position ${position} of ${queued.value.length}${job.priority === "high" ? ", high priority" : ""}${(job.attempt ?? 1) > 1 ? `, attempt ${job.attempt}` : ""}`
                        : `${job.name}, ${KIND_WORD[job.kind]}${job.status === "failed" ? `, failed${job.error ? `, ${job.error}` : ""}` : ""}`;
                    const meta = isRunning
                      ? halted.value
                        ? `${Math.max(0, Math.ceil(((currentLimit?.until ?? clock()) - clock()) / 1000))}s`
                        : waitLabel(ran)
                      : isQueued
                        ? waitLabel(waited)
                        : job.status === "done"
                          ? "Done"
                          : "Failed";
                    const flash =
                      job.status === "failed" && clock() - (job.endedAt ?? 0) < LANDING_MS;
                    return h(
                      Button,
                      {
                        unstyled: true,
                        key: job.id,
                        ref: (node: unknown) => {
                          const el =
                            node instanceof Element
                              ? node
                              : (node as { $el?: HTMLElement } | null)?.$el;
                          if (el) jobRefs.set(job.id, el as HTMLElement);
                          else jobRefs.delete(job.id);
                        },
                        type: "button",
                        className: "ui-agqc__job",
                        "data-shape": shape,
                        "data-kind": job.kind,
                        "data-status": job.status,
                        "data-priority": job.priority,
                        "data-halted": isRunning && halted.value ? "" : undefined,
                        "data-open": open.value === job.id ? "" : undefined,
                        "data-flash": flash ? "" : undefined,
                        tabindex: shape === "gone" ? -1 : atId.value === job.id ? 0 : -1,
                        "aria-hidden": shape === "gone" ? "true" : undefined,
                        "aria-haspopup": "dialog",
                        "aria-expanded": open.value === job.id,
                        "aria-label": label,
                        style: {
                          translate: `${box.x}px ${box.y}px`,
                          width: `${box.w}px`,
                          height: `${box.h}px`,
                          "--p": String(
                            shape === "bar"
                              ? Math.max(0, Math.min(1, job.progress ?? 0.5))
                              : shape === "gone"
                                ? 1
                                : 0,
                          ),
                        },
                        onClick: () => {
                          at.value = job.id;
                          setOpen(open.value === job.id ? null : job.id, job);
                        },
                        onKeydown: (event: KeyboardEvent) => onJobKeyDown(event, job),
                      },
                      {
                        default: () => [
                          h("span", { class: "ui-agqc__fill", "aria-hidden": "true" }),
                          h("span", { class: "ui-agqc__job-in", "aria-hidden": "true" }, [
                            h(
                              "span",
                              {
                                class: "ui-agqc__job-icon",
                                "data-logo": job.icon ? "" : undefined,
                              },
                              [job.icon ?? kindIcon(job.kind)],
                            ),
                            h("span", { class: "ui-agqc__job-name", dir: "auto" }, job.name),
                            job.priority === "high"
                              ? h(
                                  "span",
                                  {
                                    class: "ui-agqc__badge",
                                    "data-kind": "high",
                                    title: "High priority",
                                  },
                                  [ArrowUpIcon()],
                                )
                              : null,
                            (job.attempt ?? 1) > 1
                              ? h(
                                  "span",
                                  {
                                    class: "ui-agqc__badge",
                                    "data-kind": "retry",
                                    title: `Attempt ${job.attempt}`,
                                  },
                                  [RetryIcon(), `×${job.attempt}`],
                                )
                              : null,
                            h("span", { class: "ui-agqc__job-meta" }, meta),
                          ]),
                        ],
                      },
                    );
                  }),
                ),
                currentOpenJob
                  ? h(
                      PopoverContent,
                      {
                        unstyled: true,
                        inline: true,
                        initialFocus: ".ui-agqc__close" as never,
                        className: "ui-agqc__pop",
                        "data-pinned": "",
                        role: "dialog",
                        "aria-label": currentOpenJob.name,
                        style: {
                          translate: `${Math.min(panelBox!.x, Math.max(0, layout.value.width - 300))}px ${panelBox!.y + Math.min(panelBox!.h, 40) + 6}px`,
                          width: `${Math.min(280, layout.value.width - 32)}px`,
                        },
                        ref: drawerRef,
                      },
                      {
                        default: () => [
                          h("div", { class: "ui-agqc__pop-head" }, [
                            h(
                              "span",
                              {
                                class: "ui-agqc__pop-icon",
                                "data-logo": currentOpenJob.icon ? "" : undefined,
                              },
                              [currentOpenJob.icon ?? kindIcon(currentOpenJob.kind)],
                            ),
                            h("span", { class: "ui-agqc__pop-who" }, [
                              h("span", { class: "ui-agqc__pop-name" }, currentOpenJob.name),
                              h("span", { class: "ui-agqc__pop-kind" }, [
                                KIND_WORD[currentOpenJob.kind],
                                currentOpenJob.detail ? ` · ${currentOpenJob.detail}` : "",
                              ]),
                            ]),
                            h(
                              "span",
                              {
                                class: "ui-agqc__pill",
                                "data-status":
                                  currentOpenJob.status === "running"
                                    ? "running"
                                    : currentOpenJob.status === "done"
                                      ? "done"
                                      : currentOpenJob.status === "failed"
                                        ? "failed"
                                        : "live",
                              },
                              currentOpenJob.status === "queued"
                                ? "Queued"
                                : currentOpenJob.status === "running"
                                  ? "Running"
                                  : currentOpenJob.status === "done"
                                    ? "Done"
                                    : "Failed",
                            ),
                            h(
                              Button,
                              {
                                unstyled: true,
                                ref: drawerCloseRef,
                                type: "button",
                                className: "ui-agqc__close",
                                "aria-label": "Close the job card",
                                onClick: closeDrawer,
                              },
                              { default: () => [CloseIcon()] },
                            ),
                          ]),
                          h("dl", { class: "ui-agqc__pop-stats" }, [
                            h("div", null, [
                              h("dt", null, "Waited"),
                              h(
                                "dd",
                                null,
                                waitLabel(
                                  (currentOpenJob.startedAt ?? clock()) - currentOpenJob.enqueuedAt,
                                ),
                              ),
                            ]),
                            h("div", null, [
                              h(
                                "dt",
                                null,
                                currentOpenJob.status === "running" ||
                                  currentOpenJob.status === "done"
                                  ? "Worker"
                                  : "Next",
                              ),
                              h(
                                "dd",
                                null,
                                workerOf(currentOpenJob)?.name ??
                                  (currentOpenJob.status === "queued" ? "Free slot" : "—"),
                              ),
                            ]),
                            h("div", null, [
                              h("dt", null, "Attempt"),
                              h("dd", null, [
                                currentOpenJob.attempt ?? 1,
                                currentOpenJob.maxAttempts
                                  ? ` / ${currentOpenJob.maxAttempts}`
                                  : "",
                              ]),
                            ]),
                            h("div", null, [
                              h("dt", null, "Priority"),
                              h("dd", null, PRIORITY_WORD[currentOpenJob.priority ?? "normal"]),
                            ]),
                          ]),
                          currentOpenJob.error
                            ? h("p", { class: "ui-agqc__pop-error" }, [
                                ErrorIcon(),
                                currentOpenJob.error,
                              ])
                            : null,
                          props.onPromote || props.onCancel
                            ? h("div", { class: "ui-agqc__pop-actions" }, [
                                props.onPromote && currentOpenJob.status === "queued"
                                  ? h(
                                      Button,
                                      {
                                        unstyled: true,
                                        type: "button",
                                        className: "ui-agqc__btn",
                                        onClick: () => {
                                          props.onPromote?.(currentOpenJob);
                                          closeDrawer();
                                        },
                                        key: "promote",
                                      },
                                      {
                                        default: () => [
                                          h(
                                            "span",
                                            { class: "ui-agqc__btn-text" },
                                            "Move to front",
                                          ),
                                        ],
                                      },
                                    )
                                  : null,
                                props.onCancel &&
                                (currentOpenJob.status === "queued" ||
                                  currentOpenJob.status === "running")
                                  ? h(
                                      Button,
                                      {
                                        unstyled: true,
                                        type: "button",
                                        className: "ui-agqc__btn",
                                        "data-kind": "danger",
                                        onClick: () => {
                                          props.onCancel?.(currentOpenJob);
                                          closeDrawer();
                                        },
                                        key: "cancel",
                                      },
                                      {
                                        default: () => [
                                          h("span", { class: "ui-agqc__btn-text" }, "Cancel"),
                                        ],
                                      },
                                    )
                                  : null,
                              ])
                            : null,
                        ],
                      },
                    )
                  : null,
              ],
            ),
            h(
              "div",
              { class: "ui-agqc__chart", style: { "--ui-agqc-gutter": `${CHART_GUTTER}px` } },
              [
                h("div", { class: "ui-agqc__chart-head" }, [
                  h("span", { class: "ui-agqc__chart-title" }, "Queue depth"),
                ]),
                h(
                  "div",
                  {
                    class: "ui-agqc__plot",
                    role: "img",
                    "aria-label": summary.value,
                    style: { height: `${CHART_H}px` },
                  },
                  [
                    h(
                      "span",
                      {
                        class: "ui-agqc__grid",
                        "data-zero": "",
                        "aria-hidden": "true",
                        style: { "--v": 0 },
                      },
                      [h("span", null, "0")],
                    ),
                    h(
                      "span",
                      {
                        class: "ui-agqc__grid",
                        "aria-hidden": "true",
                        style: { "--v": ymax.value },
                      },
                      [h("span", null, ymax.value)],
                    ),
                    h(
                      "svg",
                      {
                        class: "ui-agqc__svg",
                        width: chartW.value,
                        height: CHART_H,
                        viewBox: `0 0 ${chartW.value} ${CHART_H}`,
                        "aria-hidden": "true",
                      },
                      [
                        h("defs", null, [
                          h(
                            "linearGradient",
                            { id: gradientId, x1: "0", y1: "1", x2: "0", y2: "0" },
                            [
                              h("stop", { offset: "0", class: "ui-agqc__stop", "data-at": "top" }),
                              h("stop", {
                                offset: "1",
                                class: "ui-agqc__stop",
                                "data-at": "bottom",
                              }),
                            ],
                          ),
                        ]),
                        ...bands.value.map((band) =>
                          h("g", { class: "ui-agqc__band", key: `${band.x}-${band.w}` }, [
                            h("rect", {
                              x: round(band.x),
                              y: 0,
                              width: round(band.w),
                              height: CHART_H,
                            }),
                          ]),
                        ),
                        h("g", { class: "ui-agqc__scaled", style: { "--h": CHART_H } }, [
                          h("path", {
                            class: "ui-agqc__area",
                            d: area.value,
                            fill: `url(#${gradientId})`,
                          }),
                          h("path", { class: "ui-agqc__line", d: line.value }),
                          bp > 0
                            ? h("line", {
                                class: "ui-agqc__bp",
                                x1: 0,
                                y1: bp,
                                x2: chartW.value,
                                y2: bp,
                              })
                            : null,
                        ]),
                      ],
                    ),
                    bp > 0
                      ? h(
                          "span",
                          {
                            class: "ui-agqc__bp-label",
                            "aria-hidden": "true",
                            style: { "--v": bp },
                          },
                          bp,
                        )
                      : null,
                    h("span", {
                      class: "ui-agqc__dot",
                      "aria-hidden": "true",
                      style: { "--v": queued.value.length },
                    }),
                  ],
                ),
                h("div", { class: "ui-agqc__axis", "aria-hidden": "true" }, [
                  h("span", null, `${Math.round(props.window / 1000)}s ago`),
                  h("span", null, "now"),
                ]),
              ],
            ),
          ]),
          h("div", { class: "ui-agqc__sr", "aria-live": "polite" }, announcement.value),
        ],
      );

      return h(
        Popover,
        {
          open: currentOpenJob !== null,
          onOpenChange: (next: boolean) => {
            if (!next) closeDrawer();
          },
        },
        { default: () => content },
      );
    };
  },
});
