import { For, Show, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/trace-waterfall/trace-waterfall.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  icon?: JSX.Element;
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
const NO_ROWS: ListedRow[] = [];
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

function SparkIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      />
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function ChevronIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

function WarningGlyph(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2"
      />
      <path d="M12 9V13" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" />
      <path d="M12 16.8V17" stroke="currentColor" stroke-linecap="round" stroke-width="2.6" />
    </svg>
  );
}

function SpinnerGlyph(): JSX.Element {
  return (
    <svg
      class="ui-trwc__spin"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        stroke-opacity="0.25"
        stroke-width="2.5"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="2.5"
      />
    </svg>
  );
}

function CloseIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19 5L5 19M5 5L19 19"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

function spanIcon(span: TraceSpan): JSX.Element {
  return (
    <span class="ui-trwc__icon" data-logo={span.icon ? "" : undefined}>
      {span.icon ?? <span class="ui-trwc__swatch" />}
    </span>
  );
}

export function TraceWaterfall(props: TraceWaterfallProps): JSX.Element {
  let rootRef: HTMLDivElement | undefined;
  let bodyRef: HTMLDivElement | undefined;
  let rowsRef: HTMLDivElement | undefined;
  let layerRef: HTMLDivElement | undefined;
  let drawerRef: HTMLDivElement | undefined;
  const nodes = new Map<string, HTMLElement>();
  let previousRows = NO_ROWS;
  let previousTicks: number[] = [];
  let shownRange: number | undefined;
  let firstRange = true;
  let rangeFrame = 0;
  let firstEnter = true;
  let previousOpen: TraceSpan | undefined;
  const leaveTimers: number[] = [];

  const spans = createMemo(() => allSpans(props.root));
  const ids = createMemo(() => collectIds(props.root));
  const running = createMemo(() => spans().some((span) => span.status === "running"));
  const maxEnd = createMemo(() => Math.max(0, ...spans().map((span) => span.end ?? span.start)));
  const tick = useNow(
    () => running() && props.now === undefined && props.startedAt !== undefined,
    () => undefined,
    100,
  );
  const clock = createMemo(() => {
    const fixed = props.now;
    if (fixed !== undefined) return fixed;
    return running() && props.startedAt !== undefined ? tick() - props.startedAt : maxEnd();
  });

  const byId = createMemo(() => {
    const map = new Map<string, TraceSpan>();
    for (const id of ids()) {
      const span = findSpan(props.root, id);
      if (span) map.set(id, span);
    }
    return map;
  });

  const title = (): string => (props.title === undefined ? "Trace" : props.title);
  const markSlowest = (): boolean => (props.markSlowest === undefined ? true : props.markSlowest);
  const minRange = (): number => (props.minRange === undefined ? 10 * SECOND : props.minRange);
  const renderCost = (): ((amount: number) => string) =>
    props.renderCost === undefined ? formatDollars : props.renderCost;

  const [closedList, setClosed] = useChange(
    () => props.collapsed,
    props.defaultCollapsed === undefined ? NO_IDS : props.defaultCollapsed,
    props.onCollapsedChange,
  );
  const folded = createMemo(() => new Set(closedList()));

  const [focusId, setFocusId] = createSignal(untrack(() => props.root.id));
  const [enterDelays, setEnterDelays] = createSignal<Record<string, number>>({});
  const [tickLeaving, setTickLeaving] = createSignal<number[]>([]);
  const [leavingRows, setLeavingRows] = createSignal<LeavingRow[]>(NO_LEAVING);
  const [closingSpan, setClosingSpan] = createSignal<TraceSpan | null>(null);
  const [trackW, setTrackW] = createSignal(0);

  const durationOf = (span: TraceSpan): number => {
    const end =
      span.end ?? (span.status === "running" ? Math.max(clock(), span.start) : span.start);
    return Math.max(0, end - span.start);
  };

  const rangeOf = (): number =>
    roundRange(
      Math.max(
        minRange(),
        Math.max(
          running() ? clock() : 0,
          ...spans().map(
            (span) =>
              span.end ?? (span.status === "running" ? Math.max(clock(), span.start) : span.start),
          ),
        ) * 1.2,
      ),
    );

  const range = createMemo(() => rangeOf());

  const [open, setOpen] = useChange<string | null>(
    () => props.openId,
    props.defaultOpenId === undefined ? null : props.defaultOpenId,
    (next) => props.onOpenChange?.(next, next === null ? undefined : byId().get(next)),
  );
  const openSpan = createMemo(() => {
    const id = open();
    return id === null ? undefined : byId().get(id);
  });
  const shownDrawer = (): TraceSpan | undefined => openSpan() ?? closingSpan() ?? undefined;

  const allRows = createMemo(() => {
    const list: ListedRow[] = [];
    const fold = folded();
    const walk = (
      span: TraceSpan,
      depth: number,
      parentId: string | undefined,
      hidden: boolean,
    ) => {
      list.push({ span, depth, parentId, hidden });
      const childHidden = hidden || fold.has(span.id);
      for (const child of span.children ?? []) walk(child, depth + 1, span.id, childHidden);
    };
    walk(props.root, 0, undefined, false);
    return list;
  });

  const visibleRows = createMemo(() => allRows().filter((row) => !row.hidden));
  const visibleIds = createMemo(() => visibleRows().map((row) => row.span.id));
  const currentFocus = createMemo(() => {
    const idsNow = visibleIds();
    const focus = focusId();
    return idsNow.includes(focus) ? focus : (idsNow[0] ?? props.root.id);
  });

  const aliveIds = createMemo(() => new Set(allRows().map((row) => row.span.id)));
  const shownLeaving = createMemo(() =>
    leavingRows()
      .filter((entry) => !aliveIds().has(entry.row.span.id))
      .toSorted((left, right) => left.index - right.index),
  );

  const renderRows = createMemo(() => {
    const list = allRows().slice();
    const rootLeaving = shownLeaving().some((entry) => entry.row.depth === 0);
    for (const entry of shownLeaving()) {
      if (rootLeaving) list.push(entry.row);
      else list.splice(Math.min(entry.index, list.length), 0, entry.row);
    }
    return list;
  });

  const leavingDelay = createMemo(() => {
    const map = new Map<string, number>();
    for (const entry of shownLeaving()) map.set(entry.row.span.id, entry.delay);
    return map;
  });

  const slowest = createMemo(() => {
    if (!markSlowest()) return undefined;
    const finished = spans().filter(
      (span) =>
        (span.kind === "llm" || span.kind === "tool") &&
        span.status !== "running" &&
        span.end !== undefined,
    );
    if (finished.length < 2) return undefined;
    return finished.reduce((best, span) => (durationOf(span) > durationOf(best) ? span : best));
  });

  const tickCount = (): number => Math.min(8, Math.max(3, Math.round((trackW() || 600) / 96)));
  const tickStepOf = (): number =>
    TICK_STEPS.find((step) => range() / step <= tickCount()) ?? range() / tickCount();
  const tickValues = createMemo(() => {
    const values: number[] = [];
    const step = tickStepOf();
    for (let value = 0; value < range() - 1; value += step) values.push(value);
    return values;
  });

  const setNode = (id: string, element: HTMLElement | null): void => {
    if (element) nodes.set(id, element);
    else nodes.delete(id);
  };

  const moveTo = (id: string | undefined): void => {
    if (!id) return;
    setFocusId(id);
    nodes.get(id)?.focus();
  };

  const toggleFold = (id: string): void => {
    if (!byId().has(id)) return;
    setClosed(
      folded().has(id) ? closedList().filter((item) => item !== id) : [...closedList(), id],
    );
  };

  const toggleOpen = (id: string): void => {
    setFocusId(id);
    setOpen(open() === id ? null : id);
  };

  const closeDetails = (refocus?: string): void => {
    setOpen(null);
    if (refocus) nodes.get(refocus)?.focus();
  };

  const onRowKeyDown = (
    event: KeyboardEvent & { currentTarget: HTMLDivElement; target: EventTarget | null },
    row: ListedRow,
  ): void => {
    if (event.target !== event.currentTarget) return;
    const list = visibleRows();
    const index = list.findIndex((entry) => entry.span.id === row.span.id);
    if (index < 0) return;
    const hasChildren = (row.span.children ?? []).length > 0;
    const isFolded = folded().has(row.span.id);
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveTo(list[index + 1]?.span.id),
      ArrowUp: () => moveTo(list[index - 1]?.span.id),
      Home: () => moveTo(list[0]?.span.id),
      End: () => moveTo(list.at(-1)?.span.id),
      ArrowRight: () => {
        if (hasChildren && isFolded) toggleFold(row.span.id);
        else if (hasChildren) moveTo(list[index + 1]?.span.id);
      },
      ArrowLeft: () => {
        if (hasChildren && !isFolded) toggleFold(row.span.id);
        else moveTo(row.parentId);
      },
      Enter: () => toggleOpen(row.span.id),
      " ": () => toggleOpen(row.span.id),
      Escape: () => {
        if (openSpan()) closeDetails();
      },
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    if (event.key === "Escape") event.stopPropagation();
    action();
  };

  onSettled(() => {
    const timers = leaveTimers;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  });

  createEffect(
    () => [openSpan()] as const,
    ([span]) => {
      if (!span) return undefined;
      const away = (event: PointerEvent) => {
        const target = event.target instanceof Node ? event.target : null;
        if (target && (drawerRef?.contains(target) || rowsRef?.contains(target))) return;
        setOpen(null);
      };
      document.addEventListener("pointerdown", away);
      return () => document.removeEventListener("pointerdown", away);
    },
  );

  // Every commit records the rows that appeared, so a fresh span keeps its delay.
  createEffect(
    () => [allRows()] as const,
    ([rows]) => {
      const alive = new Set(rows.map((row) => row.span.id));
      const base = firstEnter ? ENTER_BASE_MS : 0;
      firstEnter = false;
      setEnterDelays((previous) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [id, delay] of Object.entries(previous)) {
          if (alive.has(id)) next[id] = delay;
          else changed = true;
        }
        let fresh = 0;
        for (const row of rows) {
          if (next[row.span.id] !== undefined) continue;
          next[row.span.id] = Math.min(ENTER_MAX_MS, base + fresh * ENTER_STEP_MS);
          fresh += 1;
          changed = true;
        }
        return changed ? next : previous;
      });
      return undefined;
    },
  );

  // Rows that leave slide out in reverse order, then collapse after the beat.
  createEffect(
    () => [allRows()] as const,
    ([rows]) => {
      const previous = previousRows;
      previousRows = rows;
      if (reduceMotion()) return undefined;
      const alive = new Set(rows.map((row) => row.span.id));
      const gone = previous.filter((row) => !alive.has(row.span.id));
      if (gone.length === 0) return undefined;
      const entries = gone.map((row, index) => ({
        row,
        index: previous.indexOf(row),
        delay: Math.min(240, (gone.length - 1 - index) * 22),
      }));
      setLeavingRows((current) => [
        ...current.filter((entry) => !alive.has(entry.row.span.id)),
        ...entries,
      ]);
      const timer = window.setTimeout(() => {
        setLeavingRows((current) =>
          current.filter(
            (entry) => !entries.some((gone2) => gone2.row.span.id === entry.row.span.id),
          ),
        );
      }, LEAVE_HOLD_MS);
      leaveTimers.push(timer);
      return undefined;
    },
  );

  // Ticks that fall outside the new axis fade where they are before being dropped.
  createEffect(
    () => [tickValues()] as const,
    ([values]) => {
      const previous = previousTicks.filter((value) => !values.includes(value));
      previousTicks = values;
      if (previous.length === 0 || reduceMotion()) return undefined;
      setTickLeaving((current) => [
        ...current.filter((value) => !values.includes(value) && !previous.includes(value)),
        ...previous,
      ]);
      const timer = window.setTimeout(() => {
        setTickLeaving((current) =>
          current.filter((value) => !previous.includes(value) || previousTicks.includes(value)),
        );
      }, TICK_FADE_MS);
      return () => window.clearTimeout(timer);
    },
  );

  // The range glides to its next round value; bars and ticks rescale with the variable.
  createEffect(
    () => [range()] as const,
    ([next]) => {
      const host = rootRef;
      if (!host) return undefined;
      const cancel = () => cancelAnimationFrame(rangeFrame);
      const apply = (value: number) => host.style.setProperty("--ui-trwc-range", String(value));
      cancelAnimationFrame(rangeFrame);
      if (firstRange || reduceMotion()) {
        firstRange = false;
        shownRange = next;
        apply(next);
        return cancel;
      }
      const from = shownRange ?? next;
      if (from === next) {
        shownRange = next;
        return cancel;
      }
      const started = performance.now();
      const step = () => {
        const progress = Math.min(1, (performance.now() - started) / RANGE_GLIDE_MS);
        const value = from + (next - from) * easeOutCubic(progress);
        shownRange = progress < 1 ? value : next;
        apply(value);
        if (progress < 1) rangeFrame = requestAnimationFrame(step);
      };
      rangeFrame = requestAnimationFrame(step);
      return cancel;
    },
  );

  onSettled(() => {
    const layer = layerRef;
    if (!layer) return undefined;
    const measure = () => setTrackW(layer.offsetWidth);
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(layer);
    return () => observer.disconnect();
  });

  // The details window is positioned from the body every commit, like a popover pinned
  // to the row's bar; the row grid is the snap step when it has to sit above.
  createEffect(
    () => [shownDrawer(), trackW(), visibleRows()] as const,
    () => {
      const drawer = drawerRef;
      const body = bodyRef;
      const current = shownDrawer();
      if (!drawer || !body || !current) return undefined;
      const node = nodes.get(current.id);
      if (!node || !node.isConnected) return undefined;
      const bodyRect = body.getBoundingClientRect();
      const scale = body.offsetWidth ? bodyRect.width / body.offsetWidth : 1;
      const rowRect = node.getBoundingClientRect();
      const barRect = node.querySelector<HTMLElement>("[data-bar]")?.getBoundingClientRect();
      const drawerW = drawer.offsetWidth;
      const drawerH = drawer.offsetHeight;
      const rowH = node.offsetHeight || 1;
      const below = (rowRect.bottom - bodyRect.top) / scale + 6;
      const aboveLimit = (rowRect.top - bodyRect.top) / scale - drawerH - 6;
      const firstTop = rowsRef
        ? (rowsRef.getBoundingClientRect().top - bodyRect.top) / scale + 4
        : 0;
      const snapped = firstTop + Math.floor((aboveLimit - firstTop) / rowH) * rowH;
      const above = snapped >= firstTop ? snapped : aboveLimit;
      const top = below + drawerH > body.offsetHeight + 24 && above > 0 ? above : below;
      const anchor = barRect ? (barRect.left - bodyRect.left) / scale : 8;
      drawer.style.left = `${Math.max(8, Math.min(anchor, body.offsetWidth - drawerW - 8))}px`;
      drawer.style.top = `${top}px`;
      drawer.dataset.side = top === above ? "above" : "below";
      return undefined;
    },
  );

  // A closed window keeps its last frame for the fade, then unmounts.
  createEffect(
    () => [openSpan()] as const,
    ([span]) => {
      const previous = previousOpen;
      previousOpen = span;
      if (previous && !span) {
        setClosingSpan(previous);
        const timer = window.setTimeout(() => setClosingSpan(null), DRAWER_CLOSE_MS);
        return () => window.clearTimeout(timer);
      }
      if (span) setClosingSpan(null);
      return undefined;
    },
  );

  const pillStatus = createMemo(() =>
    running() ? "running" : props.root.status === "failed" ? "failed" : "done",
  );
  const totalCost = createMemo(() => costOf(props.root));
  const tokenTotals = createMemo(() => tokensOf(props.root));
  const counts = createMemo(() => ({
    llm: spans().filter((span) => span.kind === "llm").length,
    tool: spans().filter((span) => span.kind === "tool").length,
    errors: spans().filter((span) => span.status === "failed").length,
  }));
  const stats = createMemo((): Array<[string, string, boolean, string?]> => [
    ["Duration", formatSpan(durationOf(props.root)), pillStatus() === "running"],
    ["Cost", renderCost()(totalCost()), pillStatus() === "running"],
    ["Tokens", formatTokensUp(tokenTotals()[0] + tokenTotals()[1]), pillStatus() === "running"],
    ["LLM calls", formatCount(counts().llm), false],
    ["Tool calls", formatCount(counts().tool), false],
    ["Errors", formatCount(counts().errors), false, counts().errors > 0 ? "failed" : undefined],
  ]);

  const details = (span: TraceSpan): Array<[string, string]> => {
    const children = (span.children ?? []).length > 0;
    const cost = children ? costOf(span) : span.cost;
    const [into, out] = tokensOf(span);
    return [
      ["Duration", formatSpan(durationOf(span))],
      ["Started", `+${formatSpan(span.start)}`],
      ...(cost !== undefined && cost > 0
        ? ([["Cost", renderCost()(cost)]] as Array<[string, string]>)
        : []),
      ...(into > 0 ? ([["Tokens in", formatTokensUp(into)]] as Array<[string, string]>) : []),
      ...(out > 0 ? ([["Tokens out", formatTokensUp(out)]] as Array<[string, string]>) : []),
      ...(children
        ? ([["Spans", formatCount(descendantsOf(span).length)]] as Array<[string, string]>)
        : []),
    ];
  };

  const shownTicks = createMemo(() => [
    ...tickValues().map((value) => ({ value, leaving: false })),
    ...tickLeaving()
      .filter((value) => !tickValues().includes(value))
      .map((value) => ({ value, leaving: true })),
  ]);

  return (
    <div
      ref={(element) => {
        rootRef = element;
      }}
      class={cn("ui-trwc", props.className)}
      data-live={pillStatus() === "running" ? "" : undefined}
      style={withVars({
        "--ui-trwc-at": clock(),
        "--ui-trwc-range": range(),
      })}
    >
      <header class="ui-trwc__bar-head">
        <span class="ui-trwc__spark">
          <SparkIcon />
        </span>
        <span class="ui-trwc__heading" title={title()}>
          {title()}
        </span>
        <span class="ui-trwc__task" dir="auto">
          {props.root.input ?? props.root.name}
        </span>
        <span class="ui-trwc__pill" data-status={pillStatus()} aria-live="polite">
          {pillStatus() === "running" && <span class="ui-trwc__pulse" aria-hidden="true" />}
          {pillStatus() === "running" ? "Live" : STATUS_LABEL[pillStatus()]}
        </span>
      </header>

      <div class="ui-trwc__card">
        <dl class="ui-trwc__stats">
          <For each={stats()}>
            {(stat) => (
              <div class="ui-trwc__stat" data-kind={stat[3]}>
                <dt>{stat[0]}</dt>
                <dd>
                  <span class="ui-trwc__amount" data-live={stat[2] ? "" : undefined}>
                    {stat[1]}
                  </span>
                </dd>
              </div>
            )}
          </For>
        </dl>

        <div
          ref={(element) => {
            bodyRef = element;
          }}
          class="ui-trwc__body"
        >
          <div
            ref={(element) => {
              layerRef = element;
            }}
            class="ui-trwc__layer"
            aria-hidden="true"
          >
            <For each={shownTicks()} keyed={(entry) => entry.value}>
              {(entry) => (
                <span
                  class="ui-trwc__tick"
                  data-zero={entry().value === 0 ? "" : undefined}
                  data-leaving={entry().leaving ? "" : undefined}
                  style={withVars({ "--v": entry().value })}
                >
                  <span>{tickLabel(entry().value)}</span>
                </span>
              )}
            </For>
            <Show when={pillStatus() === "running"}>
              <span class="ui-trwc__now" />
            </Show>
          </div>

          <div class="ui-trwc__axis" aria-hidden="true">
            <span>Span</span>
          </div>

          <div
            ref={(element) => {
              rowsRef = element;
            }}
            class="ui-trwc__rows"
            role="tree"
            aria-label={title()}
          >
            <For
              each={renderRows()}
              keyed={(row) =>
                leavingDelay().has(row.span.id) ? `${row.span.id}~out` : row.span.id
              }
            >
              {(row) => {
                const span = () => row().span;
                const kids = () => span().children ?? [];
                const hasChildren = () => kids().length > 0;
                const isFolded = () => hasChildren() && folded().has(span().id);
                const isLeaving = () => leavingDelay().has(span().id);
                const delay = () =>
                  isLeaving()
                    ? (leavingDelay().get(span().id) ?? 0)
                    : (enterDelays()[span().id] ?? 0);
                const duration = () => durationOf(span());
                const branchCost = () => (hasChildren() ? costOf(span()) : span().cost);
                const showCost = () => {
                  const value = branchCost();
                  return (
                    value !== undefined &&
                    value > 0 &&
                    (span().kind !== "tool" || span().cost !== undefined)
                  );
                };
                const amount = () =>
                  `${formatSpan(duration())}${
                    showCost() ? ` · ${renderCost()(branchCost()!)}` : ""
                  }`;
                const tagWidth = () =>
                  amount().length * 6.4 + (slowest()?.id === span().id ? 58 : 0) + 8;
                const startPx = () => (span().start / range()) * trackW();
                const endPx = () => ((span().start + duration()) / range()) * trackW();
                const side = (): Side => {
                  const width = trackW();
                  const start = startPx();
                  const end = endPx();
                  if (!width || end + 6 + tagWidth() <= width) return "after";
                  if (end - start >= tagWidth() + 10) return "inside";
                  return start >= tagWidth() + 6 ? "before" : "inside";
                };
                const descendants = () => (hasChildren() ? descendantsOf(span()) : []);
                const marks = () =>
                  descendants().filter((child) => child.kind === "llm" || child.kind === "tool");
                const label = () =>
                  `${span().name}, ${KIND_LABEL[span().kind]}, ${STATUS_LABEL[span().status]}, ${amount()}`;
                return (
                  <div
                    ref={(element) => setNode(span().id, element)}
                    class="ui-trwc__row"
                    role="treeitem"
                    aria-level={row().depth + 1}
                    aria-selected={open() === span().id ? "true" : "false"}
                    aria-expanded={
                      hasChildren() && !isLeaving() ? (isFolded() ? "false" : "true") : undefined
                    }
                    aria-hidden={row().hidden || isLeaving() ? "true" : undefined}
                    aria-label={label()}
                    tabindex={
                      !row().hidden && !isLeaving() && currentFocus() === span().id ? 0 : -1
                    }
                    data-row-id={span().id}
                    data-kind={span().kind}
                    data-status={span().status}
                    data-parent={hasChildren() ? "" : undefined}
                    data-hidden={row().hidden ? "" : undefined}
                    data-folded={isFolded() ? "" : undefined}
                    data-leaving={isLeaving() ? "" : undefined}
                    data-open={open() === span().id ? "" : undefined}
                    style={{ "animation-delay": `${delay()}ms` }}
                    onClick={() => {
                      if (!isLeaving()) toggleOpen(span().id);
                    }}
                    onKeyDown={(event) => onRowKeyDown(event, row())}
                  >
                    <div class="ui-trwc__name">
                      {row().depth > 0 && (
                        <span
                          class="ui-trwc__guides"
                          aria-hidden="true"
                          style={{
                            width: `calc(min(${row().depth}, var(--ui-trwc-depth)) * var(--ui-trwc-indent))`,
                          }}
                        />
                      )}
                      <span
                        class="ui-trwc__chev"
                        data-leaf={hasChildren() ? undefined : ""}
                        aria-hidden="true"
                        onClick={(event) => {
                          if (!hasChildren() || isLeaving()) return;
                          event.stopPropagation();
                          setFocusId(span().id);
                          toggleFold(span().id);
                        }}
                      >
                        {hasChildren() && <ChevronIcon />}
                      </span>
                      {spanIcon(span())}
                      <span class="ui-trwc__label">
                        <span class="ui-trwc__title" dir="auto">
                          {span().name}
                        </span>
                        {(span().detail ?? span().model) && (
                          <span class="ui-trwc__detail" dir="auto">
                            {span().detail ?? span().model}
                          </span>
                        )}
                      </span>
                      {descendants().length > 0 && isFolded() && (
                        <span class="ui-trwc__more">{`+${formatCount(descendants().length)}`}</span>
                      )}
                      {span().status === "running" && !hasChildren() && (
                        <span class="ui-trwc__state" data-status="running">
                          <SpinnerGlyph />
                        </span>
                      )}
                      {span().status === "failed" && (
                        <span class="ui-trwc__state" data-status="failed">
                          <WarningGlyph />
                        </span>
                      )}
                      <span class="ui-trwc__meta">
                        {slowest()?.id === span().id && <span class="ui-trwc__slow">Slowest</span>}
                        <span
                          class="ui-trwc__amount"
                          data-live={span().status === "running" ? "" : undefined}
                        >
                          {formatSpan(duration())}
                          {showCost() && (
                            <span class="ui-trwc__meta-cost">{` · ${renderCost()(branchCost()!)}`}</span>
                          )}
                        </span>
                      </span>
                    </div>

                    <div class="ui-trwc__track">
                      <span
                        class="ui-trwc__bar"
                        data-bar=""
                        data-kind={span().kind}
                        data-status={span().status}
                        style={withVars({
                          "--s": span().start,
                          "--d": duration(),
                          "animation-delay": `${delay() + BAR_ENTER_MS}ms`,
                        })}
                      />
                      <For each={marks()}>
                        {(child) => (
                          <span
                            class="ui-trwc__mark"
                            data-kind={child.kind}
                            data-status={child.status}
                            aria-hidden="true"
                            style={withVars({
                              "--s": child.start,
                              "--d": durationOf(child),
                            })}
                          />
                        )}
                      </For>
                      <span
                        class="ui-trwc__tag"
                        data-side={side()}
                        style={withVars({
                          "--s": span().start,
                          "--d": duration(),
                        })}
                      >
                        <span
                          class="ui-trwc__amount"
                          data-live={span().status === "running" ? "" : undefined}
                        >
                          {amount()}
                        </span>
                        {slowest()?.id === span().id && <span class="ui-trwc__slow">Slowest</span>}
                      </span>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>

          <Show when={shownDrawer()}>
            {(shown) => (
              <div
                ref={(element) => {
                  drawerRef = element;
                }}
                class="ui-trwc__pop"
                role="dialog"
                aria-label={`${shown().name} details`}
                data-closing={openSpan() ? undefined : ""}
                data-kind={shown().kind}
                data-status={shown().status}
                onKeyDown={(event) => {
                  if (event.key !== "Escape") return;
                  event.stopPropagation();
                  closeDetails(shown().id);
                }}
              >
                <div class="ui-trwc__pop-head">
                  {spanIcon(shown())}
                  <span class="ui-trwc__pop-who">
                    <span class="ui-trwc__pop-name" dir="auto">
                      {shown().name}
                    </span>
                    <span class="ui-trwc__pop-kind">
                      {`${KIND_LABEL[shown().kind]}${
                        shown().model
                          ? ` · ${shown().model}`
                          : shown().detail
                            ? ` · ${shown().detail}`
                            : ""
                      }`}
                    </span>
                  </span>
                  <span class="ui-trwc__pill" data-status={shown().status}>
                    {STATUS_LABEL[shown().status]}
                  </span>
                  <Button
                    unstyled
                    type="button"
                    class="ui-trwc__close"
                    aria-label="Close details"
                    onClick={(event) => {
                      event.stopPropagation();
                      closeDetails(shown().id);
                    }}
                  >
                    <CloseIcon />
                  </Button>
                </div>

                <dl class="ui-trwc__pop-stats">
                  <For each={details(shown())}>
                    {(entry) => (
                      <div>
                        <dt>{entry[0]}</dt>
                        <dd>{entry[1]}</dd>
                      </div>
                    )}
                  </For>
                </dl>

                {shown().error && (
                  <p class="ui-trwc__pop-error">
                    <WarningGlyph />
                    <span class="ui-trwc__pop-error-text" dir="auto">
                      {shown().error}
                    </span>
                  </p>
                )}

                {shown().input && (
                  <div class="ui-trwc__pop-io">
                    <span>Input</span>
                    <p dir="auto">{shown().input}</p>
                  </div>
                )}

                {shown().output && (
                  <div class="ui-trwc__pop-io">
                    <span>Output</span>
                    <p dir="auto">{shown().output}</p>
                  </div>
                )}
              </div>
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
