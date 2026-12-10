"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/trace-waterfall/trace-waterfall.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  icon?: ReactNode;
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

function SparkIcon() {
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

function ChevronIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function WarningGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <path d="M12 9V13" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2" />
      <path d="M12 16.8V17" stroke="currentColor" strokeLinecap="round" strokeWidth="2.6" />
    </svg>
  );
}

function SpinnerGlyph() {
  return (
    <svg
      className="ui-trwc__spin"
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
        strokeOpacity="0.25"
        strokeWidth="2.5"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.5"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19 5L5 19M5 5L19 19"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function spanIcon(span: TraceSpan) {
  return (
    <span className="ui-trwc__icon" data-logo={span.icon ? "" : undefined}>
      {span.icon ?? <span className="ui-trwc__swatch" />}
    </span>
  );
}

export function TraceWaterfall({
  root,
  now,
  startedAt,
  collapsed,
  defaultCollapsed = NO_IDS,
  onCollapsedChange,
  openId,
  defaultOpenId = null,
  onOpenChange,
  markSlowest = true,
  minRange = 10 * SECOND,
  renderCost = formatDollars,
  title = "Trace",
  className,
}: TraceWaterfallProps) {
  const spans = useMemo(() => allSpans(root), [root]);
  const ids = useMemo(() => collectIds(root), [root]);
  const running = spans.some((span) => span.status === "running");
  const maxEnd = Math.max(0, ...spans.map((span) => span.end ?? span.start));
  const tick = useNow(running && now === undefined && startedAt !== undefined, undefined, 100);
  const clock = now ?? (running && startedAt !== undefined ? tick - startedAt : maxEnd);

  const byId = useMemo(() => {
    const map = new Map<string, TraceSpan>();
    for (const id of ids) {
      const span = findSpan(root, id);
      if (span) map.set(id, span);
    }
    return map;
  }, [root, ids]);

  const [closedList, setClosed] = useChange<string[]>(
    collapsed,
    defaultCollapsed,
    onCollapsedChange,
  );
  const folded = useMemo(() => new Set(closedList), [closedList]);

  const [focusId, setFocusId] = useState(root.id);
  const [enterDelays, setEnterDelays] = useState<Record<string, number>>({});
  const [tickLeaving, setTickLeaving] = useState<number[]>([]);
  const [leavingRows, setLeavingRows] = useState<LeavingRow[]>(NO_LEAVING);
  const [closingSpan, setClosingSpan] = useState<TraceSpan | null>(null);
  const [trackW, setTrackW] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const previousRows = useRef<ListedRow[]>(NO_ROWS);
  const previousTicks = useRef<number[]>([]);
  const shownRange = useRef(rangeOf());
  const firstRange = useRef(true);
  const rangeFrame = useRef(0);
  const firstEnter = useRef(true);
  const leaveTimers = useRef<number[]>([]);
  const previousOpen = useRef<TraceSpan | undefined>(undefined);

  function durationOf(span: TraceSpan): number {
    const end = span.end ?? (span.status === "running" ? Math.max(clock, span.start) : span.start);
    return Math.max(0, end - span.start);
  }

  function rangeOf(): number {
    return roundRange(
      Math.max(
        minRange,
        Math.max(
          running ? clock : 0,
          ...spans.map(
            (span) =>
              span.end ?? (span.status === "running" ? Math.max(clock, span.start) : span.start),
          ),
        ) * 1.2,
      ),
    );
  }

  const range = rangeOf();

  const openCallback = useCallback(
    (next: string | null) => {
      onOpenChange?.(next, next === null ? undefined : byId.get(next));
    },
    [byId, onOpenChange],
  );
  const [open, setOpen] = useChange<string | null>(openId, defaultOpenId, openCallback);
  const openSpan = open === null ? undefined : byId.get(open);

  const allRows = useMemo(() => {
    const list: ListedRow[] = [];
    const walk = (
      span: TraceSpan,
      depth: number,
      parentId: string | undefined,
      hidden: boolean,
    ) => {
      list.push({ span, depth, parentId, hidden });
      const childHidden = hidden || folded.has(span.id);
      for (const child of span.children ?? []) walk(child, depth + 1, span.id, childHidden);
    };
    walk(root, 0, undefined, false);
    return list;
  }, [root, folded]);

  const visibleRows = useMemo(() => allRows.filter((row) => !row.hidden), [allRows]);
  const visibleIds = useMemo(() => visibleRows.map((row) => row.span.id), [visibleRows]);
  const currentFocus = visibleIds.includes(focusId) ? focusId : (visibleIds[0] ?? root.id);

  const aliveIds = useMemo(() => new Set(allRows.map((row) => row.span.id)), [allRows]);
  const shownLeaving = useMemo(
    () =>
      leavingRows
        .filter((entry) => !aliveIds.has(entry.row.span.id))
        .toSorted((left, right) => left.index - right.index),
    [aliveIds, leavingRows],
  );

  const renderRows = useMemo(() => {
    const list = allRows.slice();
    const rootLeaving = shownLeaving.some((entry) => entry.row.depth === 0);
    for (const entry of shownLeaving) {
      if (rootLeaving) list.push(entry.row);
      else list.splice(Math.min(entry.index, list.length), 0, entry.row);
    }
    return list;
  }, [allRows, shownLeaving]);

  const leavingDelay = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of shownLeaving) map.set(entry.row.span.id, entry.delay);
    return map;
  }, [shownLeaving]);

  const slowest = useMemo(() => {
    if (!markSlowest) return undefined;
    const finished = spans.filter(
      (span) =>
        (span.kind === "llm" || span.kind === "tool") &&
        span.status !== "running" &&
        span.end !== undefined,
    );
    if (finished.length < 2) return undefined;
    return finished.reduce((best, span) => (durationOf(span) > durationOf(best) ? span : best));
    // durationOf closes over the clock; the finished set only changes with the tree and clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spans, markSlowest, clock]);

  const tickCount = Math.min(8, Math.max(3, Math.round((trackW || 600) / 96)));
  const tickStep = TICK_STEPS.find((step) => range / step <= tickCount) ?? range / tickCount;
  const tickValues = useMemo(() => {
    const values: number[] = [];
    for (let value = 0; value < range - 1; value += tickStep) values.push(value);
    return values;
  }, [range, tickStep]);

  const setNode = (id: string, element: HTMLElement | null) => {
    if (element) nodes.current.set(id, element);
    else nodes.current.delete(id);
  };

  const moveTo = (id: string | undefined) => {
    if (!id) return;
    setFocusId(id);
    nodes.current.get(id)?.focus();
  };

  const toggleFold = (id: string) => {
    const span = byId.get(id);
    if (!span) return;
    setClosed(folded.has(id) ? closedList.filter((item) => item !== id) : [...closedList, id]);
  };

  const toggleOpen = useCallback(
    (id: string) => {
      setFocusId(id);
      setOpen(open === id ? null : id);
    },
    [open, setOpen],
  );

  const closeDetails = useCallback(
    (refocus?: string) => {
      setOpen(null);
      if (refocus) nodes.current.get(refocus)?.focus();
    },
    [setOpen],
  );

  const onRowKeyDown = (event: KeyboardEvent<HTMLDivElement>, row: ListedRow) => {
    if (event.target !== event.currentTarget) return;
    const index = visibleRows.findIndex((entry) => entry.span.id === row.span.id);
    if (index < 0) return;
    const hasChildren = (row.span.children ?? []).length > 0;
    const isFolded = folded.has(row.span.id);
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveTo(visibleRows[index + 1]?.span.id),
      ArrowUp: () => moveTo(visibleRows[index - 1]?.span.id),
      Home: () => moveTo(visibleRows[0]?.span.id),
      End: () => moveTo(visibleRows.at(-1)?.span.id),
      ArrowRight: () => {
        if (hasChildren && isFolded) toggleFold(row.span.id);
        else if (hasChildren) moveTo(visibleRows[index + 1]?.span.id);
      },
      ArrowLeft: () => {
        if (hasChildren && !isFolded) toggleFold(row.span.id);
        else moveTo(row.parentId);
      },
      Enter: () => toggleOpen(row.span.id),
      " ": () => toggleOpen(row.span.id),
      Escape: () => {
        if (openSpan) closeDetails();
      },
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    if (event.key === "Escape") event.stopPropagation();
    action();
  };

  useEffect(() => {
    const timers = leaveTimers.current;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!openSpan) return undefined;
    const away = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (target && (drawerRef.current?.contains(target) || rowsRef.current?.contains(target)))
        return;
      setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [openSpan, setOpen]);

  // Every commit records the rows that appeared, so a fresh span keeps its delay.
  // eslint-disable-next-line react/set-state-in-effect -- the delays are recorded before the next paint
  useLayoutEffect(() => {
    const alive = new Set(allRows.map((row) => row.span.id));
    const base = firstEnter.current ? ENTER_BASE_MS : 0;
    firstEnter.current = false;
    setEnterDelays((previous) => {
      const next: Record<string, number> = {};
      let changed = false;
      for (const [id, delay] of Object.entries(previous)) {
        if (alive.has(id)) next[id] = delay;
        else changed = true;
      }
      let fresh = 0;
      for (const row of allRows) {
        if (next[row.span.id] !== undefined) continue;
        next[row.span.id] = Math.min(ENTER_MAX_MS, base + fresh * ENTER_STEP_MS);
        fresh += 1;
        changed = true;
      }
      return changed ? next : previous;
    });
  }, [allRows]);

  // Rows that leave slide out in reverse order, then collapse after the beat.
  // eslint-disable-next-line react/set-state-in-effect -- the leavers are this effect's job
  // react-doctor-disable-next-line effect-needs-cleanup -- the timer is cleared on unmount, not on the next frame
  useLayoutEffect(() => {
    const previous = previousRows.current;
    previousRows.current = allRows;
    if (reduceMotion()) return;
    const alive = new Set(allRows.map((row) => row.span.id));
    const gone = previous.filter((row) => !alive.has(row.span.id));
    if (gone.length === 0) return;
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
    leaveTimers.current.push(timer);
  }, [allRows]);

  // Ticks that fall outside the new axis fade where they are before being dropped.
  // eslint-disable-next-line react/set-state-in-effect -- the departing ticks are this effect's job
  useLayoutEffect(() => {
    const previous = previousTicks.current.filter((value) => !tickValues.includes(value));
    previousTicks.current = tickValues;
    if (previous.length === 0 || reduceMotion()) return;
    setTickLeaving((current) => [
      ...current.filter((value) => !tickValues.includes(value) && !previous.includes(value)),
      ...previous,
    ]);
    const timer = window.setTimeout(() => {
      setTickLeaving((current) =>
        current.filter(
          (value) => !previous.includes(value) || previousTicks.current.includes(value),
        ),
      );
    }, TICK_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [tickValues]);

  // The range glides to its next round value; bars and ticks rescale with the variable.
  useLayoutEffect(() => {
    const host = rootRef.current;
    if (!host) return undefined;
    const cancel = () => cancelAnimationFrame(rangeFrame.current);
    const apply = (value: number) => host.style.setProperty("--ui-trwc-range", String(value));
    cancelAnimationFrame(rangeFrame.current);
    if (firstRange.current || reduceMotion()) {
      firstRange.current = false;
      shownRange.current = range;
      apply(range);
      return cancel;
    }
    const from = shownRange.current;
    if (from === range) return cancel;
    const started = performance.now();
    const step = () => {
      const progress = Math.min(1, (performance.now() - started) / RANGE_GLIDE_MS);
      const value = from + (range - from) * easeOutCubic(progress);
      shownRange.current = progress < 1 ? value : range;
      apply(value);
      if (progress < 1) rangeFrame.current = requestAnimationFrame(step);
    };
    rangeFrame.current = requestAnimationFrame(step);
    return cancel;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the range is the only input; the rest are refs
  }, [range]);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return undefined;
    const observer = new ResizeObserver(() => setTrackW(layer.offsetWidth));
    observer.observe(layer);
    setTrackW(layer.offsetWidth);
    return () => observer.disconnect();
  }, []);

  // The details window is positioned from the body every commit, like a popover pinned
  // to the row's bar; the row grid is the snap step when it has to sit above.
  useLayoutEffect(() => {
    const drawer = drawerRef.current;
    const body = bodyRef.current;
    const span = openSpan ?? closingSpan;
    if (!drawer || !body || !span) return;
    const node = nodes.current.get(span.id);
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
    const firstTop = rowsRef.current
      ? (rowsRef.current.getBoundingClientRect().top - bodyRect.top) / scale + 4
      : 0;
    const snapped = firstTop + Math.floor((aboveLimit - firstTop) / rowH) * rowH;
    const above = snapped >= firstTop ? snapped : aboveLimit;
    const top = below + drawerH > body.offsetHeight + 24 && above > 0 ? above : below;
    const anchor = barRect ? (barRect.left - bodyRect.left) / scale : 8;
    drawer.style.left = `${Math.max(8, Math.min(anchor, body.offsetWidth - drawerW - 8))}px`;
    drawer.style.top = `${top}px`;
    drawer.dataset.side = top === above ? "above" : "below";
  });

  // A closed window keeps its last frame for the fade, then unmounts.
  // eslint-disable-next-line react/set-state-in-effect -- the closing frame is this effect's job
  useLayoutEffect(() => {
    const previous = previousOpen.current;
    previousOpen.current = openSpan;
    if (previous && !openSpan) {
      setClosingSpan(previous);
      const timer = window.setTimeout(() => setClosingSpan(null), DRAWER_CLOSE_MS);
      return () => window.clearTimeout(timer);
    }
    if (openSpan) setClosingSpan(null);
    return undefined;
  }, [openSpan]);

  const shownDrawer = openSpan ?? closingSpan;
  const pillStatus = running ? "running" : root.status === "failed" ? "failed" : "done";
  const totalCost = costOf(root);
  const [tokensIn, tokensOut] = tokensOf(root);
  const counts = {
    llm: spans.filter((span) => span.kind === "llm").length,
    tool: spans.filter((span) => span.kind === "tool").length,
    errors: spans.filter((span) => span.status === "failed").length,
  };
  const details = (span: TraceSpan) => {
    const children = (span.children ?? []).length > 0;
    const cost = children ? costOf(span) : span.cost;
    const [into, out] = tokensOf(span);
    const rows: Array<[string, string]> = [
      ["Duration", formatSpan(durationOf(span))],
      ["Started", `+${formatSpan(span.start)}`],
      ...(cost !== undefined && cost > 0
        ? ([["Cost", renderCost(cost)]] as Array<[string, string]>)
        : []),
      ...(into > 0 ? ([["Tokens in", formatTokensUp(into)]] as Array<[string, string]>) : []),
      ...(out > 0 ? ([["Tokens out", formatTokensUp(out)]] as Array<[string, string]>) : []),
      ...(children
        ? ([["Spans", formatCount(descendantsOf(span).length)]] as Array<[string, string]>)
        : []),
    ];
    return rows;
  };
  const shownTicks = useMemo(
    () => [
      ...tickValues.map((value) => ({ value, leaving: false })),
      ...tickLeaving
        .filter((value) => !tickValues.includes(value))
        .map((value) => ({ value, leaving: true })),
    ],
    [tickLeaving, tickValues],
  );

  return (
    <div
      ref={rootRef}
      className={cn("ui-trwc", className)}
      data-live={pillStatus === "running" ? "" : undefined}
      style={withVars({
        "--ui-trwc-at": clock,
        "--ui-trwc-range": range,
      })}
    >
      <header className="ui-trwc__bar-head">
        <span className="ui-trwc__spark">
          <SparkIcon />
        </span>
        <span className="ui-trwc__heading" title={title}>
          {title}
        </span>
        <span className="ui-trwc__task" dir="auto">
          {root.input ?? root.name}
        </span>
        <span className="ui-trwc__pill" data-status={pillStatus} aria-live="polite">
          {pillStatus === "running" && <span className="ui-trwc__pulse" aria-hidden="true" />}
          {pillStatus === "running" ? "Live" : STATUS_LABEL[pillStatus]}
        </span>
      </header>

      <div className="ui-trwc__card">
        <dl className="ui-trwc__stats">
          {(
            [
              ["Duration", formatSpan(durationOf(root)), pillStatus === "running"],
              ["Cost", renderCost(totalCost), pillStatus === "running"],
              ["Tokens", formatTokensUp(tokensIn + tokensOut), pillStatus === "running"],
              ["LLM calls", formatCount(counts.llm), false],
              ["Tool calls", formatCount(counts.tool), false],
              [
                "Errors",
                formatCount(counts.errors),
                false,
                counts.errors > 0 ? "failed" : undefined,
              ],
            ] as Array<[string, string, boolean, string?]>
          ).map(([label, value, live, kind]) => (
            <div className="ui-trwc__stat" data-kind={kind} key={label}>
              <dt>{label}</dt>
              <dd>
                <span className="ui-trwc__amount" data-live={live ? "" : undefined}>
                  {value}
                </span>
              </dd>
            </div>
          ))}
        </dl>

        <div ref={bodyRef} className="ui-trwc__body">
          <div ref={layerRef} className="ui-trwc__layer" aria-hidden="true">
            {shownTicks.map(({ value, leaving }) => (
              <span
                key={value}
                className="ui-trwc__tick"
                data-zero={value === 0 ? "" : undefined}
                data-leaving={leaving ? "" : undefined}
                style={withVars({ "--v": value })}
              >
                <span>{tickLabel(value)}</span>
              </span>
            ))}
            {pillStatus === "running" && <span className="ui-trwc__now" />}
          </div>

          <div className="ui-trwc__axis" aria-hidden="true">
            <span>Span</span>
          </div>

          <div ref={rowsRef} className="ui-trwc__rows" role="tree" aria-label={title}>
            {renderRows.map((row) => {
              const { span, depth } = row;
              const children = span.children ?? [];
              const hasChildren = children.length > 0;
              const isFolded = hasChildren && folded.has(span.id);
              const isLeaving = leavingDelay.has(span.id);
              const delay = isLeaving
                ? (leavingDelay.get(span.id) ?? 0)
                : (enterDelays[span.id] ?? 0);
              const duration = durationOf(span);
              const branchCost = hasChildren ? costOf(span) : span.cost;
              const showCost =
                branchCost !== undefined &&
                branchCost > 0 &&
                (span.kind !== "tool" || span.cost !== undefined);
              const amount = `${formatSpan(duration)}${showCost ? ` · ${renderCost(branchCost)}` : ""}`;
              const tagWidth = amount.length * 6.4 + (slowest?.id === span.id ? 58 : 0) + 8;
              const startPx = (span.start / range) * trackW;
              const endPx = ((span.start + duration) / range) * trackW;
              const side: Side =
                !trackW || endPx + 6 + tagWidth <= trackW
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

              return (
                <div
                  key={isLeaving ? `${span.id}~out` : span.id}
                  ref={(element) => setNode(span.id, element)}
                  className="ui-trwc__row"
                  role="treeitem"
                  aria-level={depth + 1}
                  aria-selected={open === span.id}
                  aria-expanded={hasChildren && !isLeaving ? !isFolded : undefined}
                  aria-hidden={row.hidden || isLeaving ? true : undefined}
                  aria-label={label}
                  tabIndex={!row.hidden && !isLeaving && currentFocus === span.id ? 0 : -1}
                  data-row-id={span.id}
                  data-kind={span.kind}
                  data-status={span.status}
                  data-parent={hasChildren ? "" : undefined}
                  data-hidden={row.hidden ? "" : undefined}
                  data-folded={isFolded ? "" : undefined}
                  data-leaving={isLeaving ? "" : undefined}
                  data-open={open === span.id ? "" : undefined}
                  style={{ animationDelay: `${delay}ms` }}
                  onClick={() => !isLeaving && toggleOpen(span.id)}
                  onKeyDown={(event) => onRowKeyDown(event, row)}
                >
                  <div className="ui-trwc__name">
                    {depth > 0 && (
                      <span
                        className="ui-trwc__guides"
                        aria-hidden="true"
                        style={{
                          width: `calc(min(${depth}, var(--ui-trwc-depth)) * var(--ui-trwc-indent))`,
                        }}
                      />
                    )}
                    <span
                      className="ui-trwc__chev"
                      data-leaf={hasChildren ? undefined : ""}
                      aria-hidden="true"
                      onClick={(event) => {
                        if (!hasChildren || isLeaving) return;
                        event.stopPropagation();
                        setFocusId(span.id);
                        toggleFold(span.id);
                      }}
                    >
                      {hasChildren && <ChevronIcon />}
                    </span>
                    {spanIcon(span)}
                    <span className="ui-trwc__label">
                      <span className="ui-trwc__title" dir="auto">
                        {span.name}
                      </span>
                      {(span.detail ?? span.model) && (
                        <span className="ui-trwc__detail" dir="auto">
                          {span.detail ?? span.model}
                        </span>
                      )}
                    </span>
                    {descendants.length > 0 && isFolded && (
                      <span className="ui-trwc__more">{`+${formatCount(descendants.length)}`}</span>
                    )}
                    {span.status === "running" && !hasChildren && (
                      <span className="ui-trwc__state" data-status="running">
                        <SpinnerGlyph />
                      </span>
                    )}
                    {span.status === "failed" && (
                      <span className="ui-trwc__state" data-status="failed">
                        <WarningGlyph />
                      </span>
                    )}
                    <span className="ui-trwc__meta">
                      {slowest?.id === span.id && <span className="ui-trwc__slow">Slowest</span>}
                      <span
                        className="ui-trwc__amount"
                        data-live={span.status === "running" ? "" : undefined}
                      >
                        {formatSpan(duration)}
                        {showCost && (
                          <span className="ui-trwc__meta-cost">{` · ${renderCost(branchCost)}`}</span>
                        )}
                      </span>
                    </span>
                  </div>

                  <div className="ui-trwc__track">
                    <span
                      className="ui-trwc__bar"
                      data-bar=""
                      data-kind={span.kind}
                      data-status={span.status}
                      style={withVars({
                        "--s": span.start,
                        "--d": duration,
                        animationDelay: `${delay + BAR_ENTER_MS}ms`,
                      })}
                    />
                    {marks.map((child) => (
                      <span
                        key={child.id}
                        className="ui-trwc__mark"
                        data-kind={child.kind}
                        data-status={child.status}
                        aria-hidden="true"
                        style={withVars({
                          "--s": child.start,
                          "--d": durationOf(child),
                        })}
                      />
                    ))}
                    <span
                      className="ui-trwc__tag"
                      data-side={side}
                      style={withVars({
                        "--s": span.start,
                        "--d": duration,
                      })}
                    >
                      <span
                        className="ui-trwc__amount"
                        data-live={span.status === "running" ? "" : undefined}
                      >
                        {amount}
                      </span>
                      {slowest?.id === span.id && <span className="ui-trwc__slow">Slowest</span>}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {shownDrawer && (
            <div
              ref={drawerRef}
              className="ui-trwc__pop"
              role="dialog"
              aria-label={`${shownDrawer.name} details`}
              data-closing={openSpan ? undefined : ""}
              data-kind={shownDrawer.kind}
              data-status={shownDrawer.status}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.stopPropagation();
                closeDetails(shownDrawer.id);
              }}
            >
              <div className="ui-trwc__pop-head">
                {spanIcon(shownDrawer)}
                <span className="ui-trwc__pop-who">
                  <span className="ui-trwc__pop-name" dir="auto">
                    {shownDrawer.name}
                  </span>
                  <span className="ui-trwc__pop-kind">
                    {`${KIND_LABEL[shownDrawer.kind]}${
                      shownDrawer.model
                        ? ` · ${shownDrawer.model}`
                        : shownDrawer.detail
                          ? ` · ${shownDrawer.detail}`
                          : ""
                    }`}
                  </span>
                </span>
                <span className="ui-trwc__pill" data-status={shownDrawer.status}>
                  {STATUS_LABEL[shownDrawer.status]}
                </span>
                <Button
                  unstyled
                  type="button"
                  className="ui-trwc__close"
                  aria-label="Close details"
                  onClick={(event) => {
                    event.stopPropagation();
                    closeDetails(shownDrawer.id);
                  }}
                >
                  <CloseIcon />
                </Button>
              </div>

              <dl className="ui-trwc__pop-stats">
                {details(shownDrawer).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>

              {shownDrawer.error && (
                <p className="ui-trwc__pop-error">
                  <WarningGlyph />
                  <span className="ui-trwc__pop-error-text" dir="auto">
                    {shownDrawer.error}
                  </span>
                </p>
              )}

              {shownDrawer.input && (
                <div className="ui-trwc__pop-io">
                  <span>Input</span>
                  <p dir="auto">{shownDrawer.input}</p>
                </div>
              )}

              {shownDrawer.output && (
                <div className="ui-trwc__pop-io">
                  <span>Output</span>
                  <p dir="auto">{shownDrawer.output}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
