/* oxlint-disable */

import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/trace-waterfall/trace-waterfall.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type TraceSpanKind = "agent" | "subagent" | "llm" | "tool";
export type TraceSpanStatus = "running" | "done" | "failed";

export interface TraceSpan {
  id: string;
  name: string;
  kind: TraceSpanKind;
  status: TraceSpanStatus;
  start: number;
  end?: number;
  detail?: string;
  icon?: VNode | string | number | null;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  input?: string;
  output?: string;
  error?: string;
  children?: TraceSpan[];
}

export interface TraceWaterfallProps {
  root: TraceSpan;
  now?: number;
  startedAt?: number;
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, span?: TraceSpan) => void;
  markSlowest?: boolean;
  minRange?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const KIND_LABEL: Record<TraceSpanKind, string> = {
  agent: "Agent run",
  subagent: "Sub-agent",
  llm: "LLM call",
  tool: "Tool call",
};

const STATUS_LABEL: Record<TraceSpanStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const SECOND = 1000;
const RANGE_STEPS = [
  5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 450, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200,
].map((seconds) => seconds * SECOND);
const TICK_STEPS = [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600].map(
  (seconds) => seconds * SECOND,
);
const RANGE_GLIDE_MS = 720;
const TICK_FADE_MS = 520;
const LEAVE_HOLD_MS = 580;
const DRAWER_CLOSE_MS = 170;
const ENTER_BASE_MS = 60;
const ENTER_STEP_MS = 36;
const ENTER_MAX_MS = 400;
const BAR_ENTER_MS = 60;
const NO_IDS: string[] = [];
const NO_LEAVING: LeavingRow[] = [];

/** The site's own formatting: ms under a second, tenths under ten, then whole units. */
function formatSpan(ms: number): string {
  if (ms < SECOND) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10 * SECOND) return `${(ms / SECOND).toFixed(1)}s`;
  const seconds = Math.round(ms / SECOND);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function tickLabel(ms: number): string {
  const seconds = Math.round(ms / SECOND);
  if (seconds < 60) return `${seconds}s`;
  if (seconds >= 3600) {
    return seconds % 3600
      ? `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
      : `${seconds / 3600}h`;
  }
  return seconds % 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds / 60}m`;
}

/** Matches the site's default: exact under a cent, two decimals up to ten dollars. */
function formatDollars(amount: number): string {
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 10) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function formatTokensUp(value: number): string {
  if (value < SECOND) return String(Math.round(value));
  if (value < 100_000) return `${(value / SECOND).toFixed(1)}k`;
  if (value < 999_500) return `${Math.round(value / SECOND)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

function reduceMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function easeOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - (-2 * value + 2) ** 3 / 2;
}

function costOf(span: TraceSpan): number {
  return (
    (span.cost ?? 0) + (span.children ?? []).reduce((total, child) => total + costOf(child), 0)
  );
}

function tokensOf(span: TraceSpan): [number, number] {
  return (span.children ?? []).reduce<[number, number]>(
    (pairs, child) => {
      const [into, out] = tokensOf(child);
      return [pairs[0] + into, pairs[1] + out];
    },
    [span.tokensIn ?? 0, span.tokensOut ?? 0],
  );
}

function allSpans(span: TraceSpan, out: TraceSpan[] = []): TraceSpan[] {
  out.push(span);
  for (const child of span.children ?? []) allSpans(child, out);
  return out;
}

function descendantsOf(span: TraceSpan, out: TraceSpan[] = []): TraceSpan[] {
  for (const child of span.children ?? []) {
    out.push(child);
    descendantsOf(child, out);
  }
  return out;
}

function findSpan(span: TraceSpan, id: string): TraceSpan | undefined {
  if (span.id === id) return span;
  for (const child of span.children ?? []) {
    const found = findSpan(child, id);
    if (found) return found;
  }
  return undefined;
}

function collectIds(span: TraceSpan, out: string[] = []): string[] {
  out.push(span.id);
  for (const child of span.children ?? []) collectIds(child, out);
  return out;
}

function roundRange(value: number): number {
  return RANGE_STEPS.find((step) => step >= value) ?? Math.ceil(value / 3_600_000) * 3_600_000;
}

interface ListedRow {
  span: TraceSpan;
  depth: number;
  parentId?: string;
  hidden: boolean;
}

interface LeavingRow {
  row: ListedRow;
  index: number;
  delay: number;
}

type Side = "after" | "inside" | "before";

function sparkIcon(): VNode {
  return h("svg", { width: "14", height: "14", viewBox: "0 0 14 14", "aria-hidden": "true" }, [
    h("path", {
      d: "M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z",
      fill: "currentColor",
    }),
    h("circle", { cx: "11.6", cy: "11.4", r: "1.1", fill: "currentColor", opacity: "0.55" }),
  ]);
}

function chevronIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function warningGlyph(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2",
      }),
      h("path", {
        d: "M12 9V13",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2.2",
      }),
      h("path", {
        d: "M12 16.8V17",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2.6",
      }),
    ],
  );
}

function spinnerGlyph(): VNode {
  return h(
    "svg",
    {
      class: "ui-trwc__spin",
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("circle", {
        cx: "12",
        cy: "12",
        r: "8.5",
        stroke: "currentColor",
        "stroke-opacity": "0.25",
        "stroke-width": "2.5",
      }),
      h("path", {
        d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "2.5",
      }),
    ],
  );
}

function closeIcon(): VNode {
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M19 5L5 19M5 5L19 19",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

function spanIcon(span: TraceSpan): VNode {
  return h("span", { class: "ui-trwc__icon", "data-logo": span.icon ? "" : undefined }, [
    span.icon ?? h("span", { class: "ui-trwc__swatch" }),
  ]);
}

export const TraceWaterfall = defineComponent({
  name: "TraceWaterfall",
  inheritAttrs: false,
  props: {
    root: { type: Object as PropType<TraceSpan>, required: true },
    now: { type: Number, default: undefined },
    startedAt: { type: Number, default: undefined },
    collapsed: { type: Array as PropType<string[]>, default: undefined },
    defaultCollapsed: { type: Array as PropType<string[]>, default: () => NO_IDS },
    onCollapsedChange: {
      type: Function as PropType<(collapsed: string[]) => void>,
      default: undefined,
    },
    openId: { type: String, default: undefined },
    defaultOpenId: { type: String, default: null },
    onOpenChange: {
      type: Function as PropType<(id: string | null, span?: TraceSpan) => void>,
      default: undefined,
    },
    markSlowest: { type: Boolean, default: true },
    minRange: { type: Number, default: 10 * SECOND },
    renderCost: { type: Function as PropType<(amount: number) => string>, default: formatDollars },
    title: { type: String, default: "Trace" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;
    const spans = computed(() => allSpans(props.root));
    const ids = computed(() => collectIds(props.root));
    const running = computed(() => spans.value.some((span) => span.status === "running"));
    const maxEnd = computed(() =>
      Math.max(0, ...spans.value.map((span) => span.end ?? span.start)),
    );
    const tick = useNow(
      () => running.value && props.now === undefined && props.startedAt !== undefined,
      () => undefined,
      100,
    );
    const clock = computed(
      () =>
        props.now ??
        (running.value && props.startedAt !== undefined ? tick() - props.startedAt : maxEnd.value),
    );

    const byId = computed(() => {
      const map = new Map<string, TraceSpan>();
      for (const id of ids.value) {
        const span = findSpan(props.root, id);
        if (span) map.set(id, span);
      }
      return map;
    });

    const [closedList, setClosed] = useChange<string[]>(
      () => props.collapsed,
      props.defaultCollapsed,
      props.onCollapsedChange,
    );
    const folded = computed(() => new Set(closedList()));

    const focusId = shallowRef(props.root.id);
    const enterDelays = shallowRef<Record<string, number>>({});
    const tickLeaving = shallowRef<number[]>([]);
    const leavingRows = shallowRef<LeavingRow[]>(NO_LEAVING);
    const closingSpan = shallowRef<TraceSpan | null>(null);
    const trackW = shallowRef(0);

    const rootRef = shallowRef<HTMLDivElement | null>(null);
    const bodyRef = shallowRef<HTMLDivElement | null>(null);
    const rowsRef = shallowRef<HTMLDivElement | null>(null);
    const layerRef = shallowRef<HTMLDivElement | null>(null);
    const drawerRef = shallowRef<HTMLDivElement | null>(null);
    const nodes = new Map<string, HTMLElement>();
    let previousRows: ListedRow[] = [];
    let previousTicks: number[] = [];
    const rangeFrame = { current: 0 };
    let firstEnter = true;
    const leaveTimers: number[] = [];
    let previousOpen: TraceSpan | undefined;

    function durationOf(span: TraceSpan): number {
      const end =
        span.end ?? (span.status === "running" ? Math.max(clock.value, span.start) : span.start);
      return Math.max(0, end - span.start);
    }

    const range = computed(() =>
      roundRange(
        Math.max(
          props.minRange,
          Math.max(
            running.value ? clock.value : 0,
            ...spans.value.map(
              (span) =>
                span.end ??
                (span.status === "running" ? Math.max(clock.value, span.start) : span.start),
            ),
          ) * 1.2,
        ),
      ),
    );
    let shownRange = range.value;
    let firstRange = true;

    function openCallback(next: string | null): void {
      props.onOpenChange?.(next, next === null ? undefined : byId.value.get(next));
    }
    const [open, setOpen] = useChange<string | null>(
      () => props.openId,
      props.defaultOpenId,
      openCallback,
    );
    const openSpan = computed(() =>
      open() === null ? undefined : byId.value.get(open() as string),
    );

    const allRows = computed(() => {
      const list: ListedRow[] = [];
      const walk = (
        span: TraceSpan,
        depth: number,
        parentId: string | undefined,
        hidden: boolean,
      ) => {
        list.push({ span, depth, parentId, hidden });
        const childHidden = hidden || folded.value.has(span.id);
        for (const child of span.children ?? []) walk(child, depth + 1, span.id, childHidden);
      };
      walk(props.root, 0, undefined, false);
      return list;
    });

    const visibleRows = computed(() => allRows.value.filter((row) => !row.hidden));
    const visibleIds = computed(() => visibleRows.value.map((row) => row.span.id));
    const currentFocus = computed(() =>
      visibleIds.value.includes(focusId.value)
        ? focusId.value
        : (visibleIds.value[0] ?? props.root.id),
    );

    const aliveIds = computed(() => new Set(allRows.value.map((row) => row.span.id)));
    const shownLeaving = computed(() =>
      leavingRows.value
        .filter((entry) => !aliveIds.value.has(entry.row.span.id))
        .slice()
        .sort((left, right) => left.index - right.index),
    );

    const renderRows = computed(() => {
      const list = allRows.value.slice();
      const rootLeaving = shownLeaving.value.some((entry) => entry.row.depth === 0);
      for (const entry of shownLeaving.value) {
        if (rootLeaving) list.push(entry.row);
        else list.splice(Math.min(entry.index, list.length), 0, entry.row);
      }
      return list;
    });

    const leavingDelay = computed(() => {
      const map = new Map<string, number>();
      for (const entry of shownLeaving.value) map.set(entry.row.span.id, entry.delay);
      return map;
    });

    const slowest = computed(() => {
      if (!props.markSlowest) return undefined;
      const finished = spans.value.filter(
        (span) =>
          (span.kind === "llm" || span.kind === "tool") &&
          span.status !== "running" &&
          span.end !== undefined,
      );
      if (finished.length < 2) return undefined;
      return finished.reduce((best, span) => (durationOf(span) > durationOf(best) ? span : best));
    });

    const tickCount = computed(() =>
      Math.min(8, Math.max(3, Math.round((trackW.value || 600) / 96))),
    );
    const tickStep = computed(
      () =>
        TICK_STEPS.find((step) => range.value / step <= tickCount.value) ??
        range.value / tickCount.value,
    );
    const tickValues = computed(() => {
      const values: number[] = [];
      for (let value = 0; value < range.value - 1; value += tickStep.value) values.push(value);
      return values;
    });

    function setNode(id: string, element: HTMLElement | null): void {
      if (element) nodes.set(id, element);
      else nodes.delete(id);
    }

    function moveTo(id: string | undefined): void {
      if (!id) return;
      focusId.value = id;
      nodes.get(id)?.focus();
    }

    function toggleFold(id: string): void {
      const span = byId.value.get(id);
      if (!span) return;
      const current = closedList();
      setClosed(folded.value.has(id) ? current.filter((item) => item !== id) : [...current, id]);
    }

    function toggleOpen(id: string): void {
      focusId.value = id;
      setOpen(open() === id ? null : id);
    }

    function closeDetails(refocus?: string): void {
      setOpen(null);
      if (refocus) nodes.get(refocus)?.focus();
    }

    function onRowKeyDown(event: KeyboardEvent, row: ListedRow): void {
      if (event.target !== event.currentTarget) return;
      const index = visibleRows.value.findIndex((entry) => entry.span.id === row.span.id);
      if (index < 0) return;
      const hasChildren = (row.span.children ?? []).length > 0;
      const isFolded = folded.value.has(row.span.id);
      const keys: Record<string, () => void> = {
        ArrowDown: () => moveTo(visibleRows.value[index + 1]?.span.id),
        ArrowUp: () => moveTo(visibleRows.value[index - 1]?.span.id),
        Home: () => moveTo(visibleRows.value[0]?.span.id),
        End: () => moveTo(visibleRows.value.at(-1)?.span.id),
        ArrowRight: () => {
          if (hasChildren && isFolded) toggleFold(row.span.id);
          else if (hasChildren) moveTo(visibleRows.value[index + 1]?.span.id);
        },
        ArrowLeft: () => {
          if (hasChildren && !isFolded) toggleFold(row.span.id);
          else moveTo(row.parentId);
        },
        Enter: () => toggleOpen(row.span.id),
        " ": () => toggleOpen(row.span.id),
        Escape: () => {
          if (openSpan.value) closeDetails();
        },
      };
      const action = keys[event.key];
      if (!action) return;
      event.preventDefault();
      if (event.key === "Escape") event.stopPropagation();
      action();
    }

    onScopeDispose(() => {
      for (const timer of leaveTimers) window.clearTimeout(timer);
    });

    let awayCleanup: (() => void) | undefined;
    watch(
      openSpan,
      (span) => {
        awayCleanup?.();
        awayCleanup = undefined;
        if (!span) return;
        const away = (event: PointerEvent) => {
          const target = event.target instanceof Node ? event.target : null;
          if (target && (drawerRef.value?.contains(target) || rowsRef.value?.contains(target)))
            return;
          setOpen(null);
        };
        document.addEventListener("pointerdown", away);
        awayCleanup = () => document.removeEventListener("pointerdown", away);
      },
      { flush: "post" },
    );
    onScopeDispose(() => awayCleanup?.());

    // Every commit records the rows that appeared, so a fresh span keeps its delay.
    function recordEnterDelays(): void {
      const alive = new Set(allRows.value.map((row) => row.span.id));
      const base = firstEnter ? ENTER_BASE_MS : 0;
      firstEnter = false;
      const previous = enterDelays.value;
      const next: Record<string, number> = {};
      let changed = false;
      for (const [id, delay] of Object.entries(previous)) {
        if (alive.has(id)) next[id] = delay;
        else changed = true;
      }
      let fresh = 0;
      for (const row of allRows.value) {
        if (next[row.span.id] !== undefined) continue;
        next[row.span.id] = Math.min(ENTER_MAX_MS, base + fresh * ENTER_STEP_MS);
        fresh += 1;
        changed = true;
      }
      if (changed) enterDelays.value = next;
    }
    onMounted(recordEnterDelays);
    watch(allRows, recordEnterDelays, { flush: "post" });

    // Rows that leave slide out in reverse order, then collapse after the beat.
    watch(
      allRows,
      (rows, _old, onCleanup) => {
        const previous = previousRows;
        previousRows = rows;
        if (reduceMotion()) return;
        const alive = new Set(rows.map((row) => row.span.id));
        const gone = previous.filter((row) => !alive.has(row.span.id));
        if (gone.length === 0) return;
        const entries = gone.map((row, index) => ({
          row,
          index: previous.indexOf(row),
          delay: Math.min(240, (gone.length - 1 - index) * 22),
        }));
        leavingRows.value = [
          ...leavingRows.value.filter((entry) => !alive.has(entry.row.span.id)),
          ...entries,
        ];
        const timer = window.setTimeout(() => {
          leavingRows.value = leavingRows.value.filter(
            (entry) => !entries.some((gone2) => gone2.row.span.id === entry.row.span.id),
          );
        }, LEAVE_HOLD_MS);
        leaveTimers.push(timer);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );
    // Ticks that fall outside the new axis fade where they are before being dropped.
    watch(
      tickValues,
      (values, _old, onCleanup) => {
        const previous = previousTicks.filter((value) => !values.includes(value));
        previousTicks = values;
        if (previous.length === 0 || reduceMotion()) return;
        tickLeaving.value = [
          ...tickLeaving.value.filter(
            (value) => !values.includes(value) && !previous.includes(value),
          ),
          ...previous,
        ];
        const timer = window.setTimeout(() => {
          tickLeaving.value = tickLeaving.value.filter(
            (value) => !previous.includes(value) || previousTicks.includes(value),
          );
        }, TICK_FADE_MS);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    // The range glides to its next round value; bars and ticks rescale with the variable.
    watch(
      range,
      (next, _old, onCleanup) => {
        const host = rootRef.value;
        if (!host) return;
        const apply = (value: number) => host.style.setProperty("--ui-trwc-range", String(value));
        cancelAnimationFrame(rangeFrame.current);
        if (firstRange || reduceMotion()) {
          firstRange = false;
          shownRange = next;
          apply(next);
          onCleanup(() => cancelAnimationFrame(rangeFrame.current));
          return;
        }
        const from = shownRange;
        if (from === next) return;
        const started = performance.now();
        const step = () => {
          const progress = Math.min(1, (performance.now() - started) / RANGE_GLIDE_MS);
          const value = from + (next - from) * easeOutCubic(progress);
          shownRange = progress < 1 ? value : next;
          apply(value);
          if (progress < 1) rangeFrame.current = requestAnimationFrame(step);
        };
        rangeFrame.current = requestAnimationFrame(step);
        onCleanup(() => cancelAnimationFrame(rangeFrame.current));
      },
      { flush: "post" },
    );

    onMounted(() => {
      const layer = layerRef.value;
      if (!layer) return;
      const read = () => {
        trackW.value = layer.offsetWidth;
      };
      if (typeof ResizeObserver === "undefined") {
        read();
        return;
      }
      const observer = new ResizeObserver(read);
      observer.observe(layer);
      read();
      onScopeDispose(() => observer.disconnect());
    });

    // The details window is positioned from the body every commit, like a popover pinned
    // to the row's bar; the row grid is the snap step when it has to sit above.
    function positionDrawer(): void {
      const drawer = drawerRef.value;
      const body = bodyRef.value;
      const span = openSpan.value ?? closingSpan.value;
      if (!drawer || !body || !span) return;
      const node = nodes.get(span.id);
      if (!node) return;
      const bodyRect = body.getBoundingClientRect();
      const scale = body.offsetWidth ? bodyRect.width / body.offsetWidth : 1;
      const rowRect = node.getBoundingClientRect();
      const barRect = node.querySelector<HTMLElement>("[data-bar]")?.getBoundingClientRect();
      const drawerW = drawer.offsetWidth;
      const drawerH = drawer.offsetHeight;
      const rowH = node.offsetHeight || 1;
      const below = (rowRect.bottom - bodyRect.top) / scale + 6;
      const aboveLimit = (rowRect.top - bodyRect.top) / scale - drawerH - 6;
      const firstTop = rowsRef.value
        ? (rowsRef.value.getBoundingClientRect().top - bodyRect.top) / scale + 4
        : 0;
      const snapped = firstTop + Math.floor((aboveLimit - firstTop) / rowH) * rowH;
      const above = snapped >= firstTop ? snapped : aboveLimit;
      const top = below + drawerH > body.offsetHeight + 24 && above > 0 ? above : below;
      const anchor = barRect ? (barRect.left - bodyRect.left) / scale : 8;
      drawer.style.left = `${Math.max(8, Math.min(anchor, body.offsetWidth - drawerW - 8))}px`;
      drawer.style.top = `${top}px`;
      drawer.dataset.side = top === above ? "above" : "below";
    }
    onMounted(positionDrawer);
    watch([openSpan, closingSpan, trackW], positionDrawer, { flush: "post" });

    // A closed window keeps its last frame for the fade, then unmounts.
    let closingTimer: ReturnType<typeof setTimeout> | undefined;
    watch(
      openSpan,
      (span) => {
        const previous = previousOpen;
        previousOpen = span;
        clearTimeout(closingTimer);
        if (previous && !span) {
          closingSpan.value = previous;
          closingTimer = setTimeout(() => {
            closingSpan.value = null;
          }, DRAWER_CLOSE_MS);
          return;
        }
        if (span) closingSpan.value = null;
      },
      { flush: "post" },
    );
    onScopeDispose(() => clearTimeout(closingTimer));

    const shownDrawer = computed(() => openSpan.value ?? closingSpan.value);

    function details(span: TraceSpan): Array<[string, string]> {
      const children = (span.children ?? []).length > 0;
      const cost = children ? costOf(span) : span.cost;
      const [into, out] = tokensOf(span);
      return [
        ["Duration", formatSpan(durationOf(span))],
        ["Started", `+${formatSpan(span.start)}`],
        ...(cost !== undefined && cost > 0
          ? ([["Cost", props.renderCost(cost)]] as Array<[string, string]>)
          : []),
        ...(into > 0 ? ([["Tokens in", formatTokensUp(into)]] as Array<[string, string]>) : []),
        ...(out > 0 ? ([["Tokens out", formatTokensUp(out)]] as Array<[string, string]>) : []),
        ...(children
          ? ([["Spans", formatCount(descendantsOf(span).length)]] as Array<[string, string]>)
          : []),
      ];
    }

    return () => {
      const clockNow = clock.value;
      const rangeNow = range.value;
      const foldedSet = folded.value;
      const rowsNow = allRows.value;
      const visible = visibleRows.value;
      const openNow = open();
      const openSpanNow = openSpan.value;
      const shownDrawerNow = shownDrawer.value;
      const pillStatus = running.value
        ? "running"
        : props.root.status === "failed"
          ? "failed"
          : "done";
      const totalCost = costOf(props.root);
      const [tokensIn, tokensOut] = tokensOf(props.root);
      const counts = {
        llm: spans.value.filter((span) => span.kind === "llm").length,
        tool: spans.value.filter((span) => span.kind === "tool").length,
        errors: spans.value.filter((span) => span.status === "failed").length,
      };
      const shownTicks = [
        ...tickValues.value.map((value) => ({ value, leaving: false })),
        ...tickLeaving.value
          .filter((value) => !tickValues.value.includes(value))
          .map((value) => ({ value, leaving: true })),
      ];

      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-trwc", props.className, attrClass as string | undefined),
          "data-live": pillStatus === "running" ? "" : undefined,
          style: withVars({ "--ui-trwc-at": clockNow, "--ui-trwc-range": rangeNow }),
        },
        [
          h("header", { class: "ui-trwc__bar-head" }, [
            h("span", { class: "ui-trwc__spark" }, [sparkIcon()]),
            h("span", { class: "ui-trwc__heading", title: props.title }, props.title),
            h("span", { class: "ui-trwc__task", dir: "auto" }, props.root.input ?? props.root.name),
            h(
              "span",
              { class: "ui-trwc__pill", "data-status": pillStatus, "aria-live": "polite" },
              [
                pillStatus === "running"
                  ? h("span", { class: "ui-trwc__pulse", "aria-hidden": "true" })
                  : null,
                pillStatus === "running" ? "Live" : STATUS_LABEL[pillStatus],
              ],
            ),
          ]),

          h("div", { class: "ui-trwc__card" }, [
            h(
              "dl",
              { class: "ui-trwc__stats" },
              [
                ["Duration", formatSpan(durationOf(props.root)), pillStatus === "running"],
                ["Cost", props.renderCost(totalCost), pillStatus === "running"],
                ["Tokens", formatTokensUp(tokensIn + tokensOut), pillStatus === "running"],
                ["LLM calls", formatCount(counts.llm), false],
                ["Tool calls", formatCount(counts.tool), false],
                [
                  "Errors",
                  formatCount(counts.errors),
                  false,
                  counts.errors > 0 ? "failed" : undefined,
                ],
              ].map(([label, value, live, kind]) =>
                h("div", { class: "ui-trwc__stat", "data-kind": kind, key: label as string }, [
                  h("dt", {}, label as string),
                  h("dd", {}, [
                    h(
                      "span",
                      { class: "ui-trwc__amount", "data-live": live ? "" : undefined },
                      value as string,
                    ),
                  ]),
                ]),
              ),
            ),

            h("div", { ref: bodyRef, class: "ui-trwc__body" }, [
              h("div", { ref: layerRef, class: "ui-trwc__layer", "aria-hidden": "true" }, [
                shownTicks.map(({ value, leaving }) =>
                  h(
                    "span",
                    {
                      key: value,
                      class: "ui-trwc__tick",
                      "data-zero": value === 0 ? "" : undefined,
                      "data-leaving": leaving ? "" : undefined,
                      style: withVars({ "--v": value }),
                    },
                    [h("span", {}, tickLabel(value))],
                  ),
                ),
                pillStatus === "running" ? h("span", { class: "ui-trwc__now" }) : null,
              ]),

              h("div", { class: "ui-trwc__axis", "aria-hidden": "true" }, [h("span", {}, "Span")]),

              h(
                "div",
                { ref: rowsRef, class: "ui-trwc__rows", role: "tree", "aria-label": props.title },
                renderRows.value.map((row) => {
                  const { span, depth } = row;
                  const children = span.children ?? [];
                  const hasChildren = children.length > 0;
                  const isFolded = hasChildren && foldedSet.has(span.id);
                  const isLeaving = leavingDelay.value.has(span.id);
                  const delay = isLeaving
                    ? (leavingDelay.value.get(span.id) ?? 0)
                    : (enterDelays.value[span.id] ?? 0);
                  const duration = durationOf(span);
                  const branchCost = hasChildren ? costOf(span) : span.cost;
                  const showCost =
                    branchCost !== undefined &&
                    branchCost > 0 &&
                    (span.kind !== "tool" || span.cost !== undefined);
                  const amount = `${formatSpan(duration)}${showCost ? ` · ${props.renderCost(branchCost)}` : ""}`;
                  const tagWidth =
                    amount.length * 6.4 + (slowest.value?.id === span.id ? 58 : 0) + 8;
                  const startPx = (span.start / rangeNow) * trackW.value;
                  const endPx = ((span.start + duration) / rangeNow) * trackW.value;
                  const side: Side =
                    !trackW.value || endPx + 6 + tagWidth <= trackW.value
                      ? "after"
                      : endPx - startPx >= tagWidth + 10
                        ? "inside"
                        : startPx >= tagWidth + 6
                          ? "before"
                          : "inside";
                  const descendants = hasChildren ? descendantsOf(span) : [];
                  const marks = hasChildren
                    ? descendants.filter((child) => child.kind === "llm" || child.kind === "tool")
                    : [];
                  const label = `${span.name}, ${KIND_LABEL[span.kind]}, ${STATUS_LABEL[span.status]}, ${amount}`;

                  return h(
                    "div",
                    {
                      key: isLeaving ? `${span.id}~out` : span.id,
                      ref: (element: unknown) => setNode(span.id, element as HTMLElement | null),
                      class: "ui-trwc__row",
                      role: "treeitem",
                      "aria-level": depth + 1,
                      "aria-selected": openNow === span.id ? "true" : "false",
                      "aria-expanded":
                        hasChildren && !isLeaving ? (isFolded ? "false" : "true") : undefined,
                      "aria-hidden": row.hidden || isLeaving ? "true" : undefined,
                      "aria-label": label,
                      tabindex:
                        !row.hidden && !isLeaving && currentFocus.value === span.id ? 0 : -1,
                      "data-row-id": span.id,
                      "data-kind": span.kind,
                      "data-status": span.status,
                      "data-parent": hasChildren ? "" : undefined,
                      "data-hidden": row.hidden ? "" : undefined,
                      "data-folded": isFolded ? "" : undefined,
                      "data-leaving": isLeaving ? "" : undefined,
                      "data-open": openNow === span.id ? "" : undefined,
                      style: { animationDelay: `${delay}ms` },
                      onClick: () => {
                        if (!isLeaving) toggleOpen(span.id);
                      },
                      onKeydown: (event: KeyboardEvent) => onRowKeyDown(event, row),
                    },
                    [
                      h("div", { class: "ui-trwc__name" }, [
                        depth > 0
                          ? h("span", {
                              class: "ui-trwc__guides",
                              "aria-hidden": "true",
                              style: {
                                width: `calc(min(${depth}, var(--ui-trwc-depth)) * var(--ui-trwc-indent))`,
                              },
                            })
                          : null,
                        h(
                          "span",
                          {
                            class: "ui-trwc__chev",
                            "data-leaf": hasChildren ? undefined : "",
                            "aria-hidden": "true",
                            onClick: (event: MouseEvent) => {
                              if (!hasChildren || isLeaving) return;
                              event.stopPropagation();
                              focusId.value = span.id;
                              toggleFold(span.id);
                            },
                          },
                          [hasChildren ? chevronIcon() : null],
                        ),
                        spanIcon(span),
                        h("span", { class: "ui-trwc__label" }, [
                          h("span", { class: "ui-trwc__title", dir: "auto" }, span.name),
                          (span.detail ?? span.model)
                            ? h(
                                "span",
                                { class: "ui-trwc__detail", dir: "auto" },
                                span.detail ?? span.model,
                              )
                            : null,
                        ]),
                        descendants.length > 0 && isFolded
                          ? h(
                              "span",
                              { class: "ui-trwc__more" },
                              `+${formatCount(descendants.length)}`,
                            )
                          : null,
                        span.status === "running" && !hasChildren
                          ? h("span", { class: "ui-trwc__state", "data-status": "running" }, [
                              spinnerGlyph(),
                            ])
                          : null,
                        span.status === "failed"
                          ? h("span", { class: "ui-trwc__state", "data-status": "failed" }, [
                              warningGlyph(),
                            ])
                          : null,
                        h("span", { class: "ui-trwc__meta" }, [
                          slowest.value?.id === span.id
                            ? h("span", { class: "ui-trwc__slow" }, "Slowest")
                            : null,
                          h(
                            "span",
                            {
                              class: "ui-trwc__amount",
                              "data-live": span.status === "running" ? "" : undefined,
                            },
                            [
                              formatSpan(duration),
                              showCost
                                ? h(
                                    "span",
                                    { class: "ui-trwc__meta-cost" },
                                    ` · ${props.renderCost(branchCost)}`,
                                  )
                                : null,
                            ],
                          ),
                        ]),
                      ]),

                      h("div", { class: "ui-trwc__track" }, [
                        h("span", {
                          class: "ui-trwc__bar",
                          "data-bar": "",
                          "data-kind": span.kind,
                          "data-status": span.status,
                          style: withVars({
                            "--s": span.start,
                            "--d": duration,
                            animationDelay: `${delay + BAR_ENTER_MS}ms`,
                          }),
                        }),
                        marks.map((child) =>
                          h("span", {
                            key: child.id,
                            class: "ui-trwc__mark",
                            "data-kind": child.kind,
                            "data-status": child.status,
                            "aria-hidden": "true",
                            style: withVars({ "--s": child.start, "--d": durationOf(child) }),
                          }),
                        ),
                        h(
                          "span",
                          {
                            class: "ui-trwc__tag",
                            "data-side": side,
                            style: withVars({ "--s": span.start, "--d": duration }),
                          },
                          [
                            h(
                              "span",
                              {
                                class: "ui-trwc__amount",
                                "data-live": span.status === "running" ? "" : undefined,
                              },
                              amount,
                            ),
                            slowest.value?.id === span.id
                              ? h("span", { class: "ui-trwc__slow" }, "Slowest")
                              : null,
                          ],
                        ),
                      ]),
                    ],
                  );
                }),
              ),

              shownDrawerNow
                ? h(
                    "div",
                    {
                      ref: drawerRef,
                      class: "ui-trwc__pop",
                      role: "dialog",
                      "aria-label": `${shownDrawerNow.name} details`,
                      "data-closing": openSpanNow ? undefined : "",
                      "data-kind": shownDrawerNow.kind,
                      "data-status": shownDrawerNow.status,
                      onKeydown: (event: KeyboardEvent) => {
                        if (event.key !== "Escape") return;
                        event.stopPropagation();
                        closeDetails(shownDrawerNow.id);
                      },
                    },
                    [
                      h("div", { class: "ui-trwc__pop-head" }, [
                        spanIcon(shownDrawerNow),
                        h("span", { class: "ui-trwc__pop-who" }, [
                          h(
                            "span",
                            { class: "ui-trwc__pop-name", dir: "auto" },
                            shownDrawerNow.name,
                          ),
                          h(
                            "span",
                            { class: "ui-trwc__pop-kind" },
                            `${KIND_LABEL[shownDrawerNow.kind]}${
                              shownDrawerNow.model
                                ? ` · ${shownDrawerNow.model}`
                                : shownDrawerNow.detail
                                  ? ` · ${shownDrawerNow.detail}`
                                  : ""
                            }`,
                          ),
                        ]),
                        h(
                          "span",
                          { class: "ui-trwc__pill", "data-status": shownDrawerNow.status },
                          STATUS_LABEL[shownDrawerNow.status],
                        ),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            class: "ui-trwc__close",
                            "aria-label": "Close details",
                            onClick: (event: MouseEvent) => {
                              event.stopPropagation();
                              closeDetails(shownDrawerNow.id);
                            },
                          },
                          { default: () => closeIcon() },
                        ),
                      ]),

                      h(
                        "dl",
                        { class: "ui-trwc__pop-stats" },
                        details(shownDrawerNow).map(([key, value]) =>
                          h("div", { key }, [h("dt", {}, key), h("dd", {}, value)]),
                        ),
                      ),

                      shownDrawerNow.error
                        ? h("p", { class: "ui-trwc__pop-error" }, [
                            warningGlyph(),
                            h(
                              "span",
                              { class: "ui-trwc__pop-error-text", dir: "auto" },
                              shownDrawerNow.error,
                            ),
                          ])
                        : null,

                      shownDrawerNow.input
                        ? h("div", { class: "ui-trwc__pop-io" }, [
                            h("span", {}, "Input"),
                            h("p", { dir: "auto" }, shownDrawerNow.input),
                          ])
                        : null,

                      shownDrawerNow.output
                        ? h("div", { class: "ui-trwc__pop-io" }, [
                            h("span", {}, "Output"),
                            h("p", { dir: "auto" }, shownDrawerNow.output),
                          ])
                        : null,
                    ],
                  )
                : null,
            ]),
          ]),
        ],
      );
    };
  },
});
