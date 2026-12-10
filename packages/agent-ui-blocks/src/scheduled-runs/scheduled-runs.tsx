"use client";

import {
  type CSSProperties,
  Fragment,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import {
  ScheduledGlyphIcon,
  ScheduledMark,
  type ScheduledGlyph,
  type ScheduledMarkName,
} from "./scheduled-runs-icons";
import "@danzatsu/agent-ui-core/css/scheduled-runs/scheduled-runs.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface SessionSlot {
  day: number;
  session: number;
}

export interface ScheduledStat {
  label: string;
  value: string | number;
  glyph?: ScheduledGlyph;
}

export interface ScheduledTask {
  id: string;
  title: string;
  usage: number;
  agent?: string;
  detail?: string;
  logo?: ReactNode;
  at?: SessionSlot;
  stats?: readonly ScheduledStat[];
}

export interface ScheduledPart {
  task: ScheduledTask;
  day: number;
  session: number;
  usage: number;
  part: number;
  parts: number;
}

export interface ScheduledAgent {
  name: string;
  logo?: ReactNode;
}

export interface WeekPlan {
  parts: ScheduledPart[];
  stack: ScheduledTask[];
}

export interface ScheduledRunsProps {
  tasks: ScheduledTask[];
  days?: (string | { name: string; date?: string })[];
  sessions?: string[];
  now?: SessionSlot;
  limit?: number;
  minPiece?: number;
  agents?: ScheduledAgent[];
  defaultMode?: "auto" | "manual";
  autoRun?: boolean | number;
  loop?: boolean;
  title?: string;
  note?: string;
  onScheduled?: (parts: ScheduledPart[]) => void;
  onPlace?: (task: ScheduledTask, parts: ScheduledPart[]) => void;
  onMove?: (part: ScheduledPart, to: SessionSlot) => void;
  className?: string;
}

type StyleVars = CSSProperties & Record<`--ui-srn-${string}`, string | number>;

interface CellState {
  used: number[];
  count: number[];
}

interface Piece {
  cell: number;
  usage: number;
}

interface Part {
  key: string;
  task: ScheduledTask;
  cell: number;
  usage: number;
  part: number;
  parts: number;
  booked?: boolean;
  manual?: boolean;
}

type Target =
  | { kind: "task"; id: string }
  | { kind: "card"; key: string; from: number; usage: number };

interface Flight {
  id: string;
  key: string;
  rest: Part[];
}

interface DragState {
  of: Target;
}

const DEFAULT_DAYS = ["Mon", "Tue", "Wed"];
const DEFAULT_SESSIONS = ["07:00", "12:00", "17:00"];
const START_SLOT: SessionSlot = { day: 0, session: 0 };
const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const MAX_CARDS = 2;
const FLIGHT_MS = 640;
const FLIGHT_FALLBACK_MS = 1040;
const FOLLOW_MS = 160;
const AUTO_MS = 800;
const RESET_MS = 3200;
const INFO_WIDTH = 264;
const HOLD_PX = 4;
const MODES = ["auto", "manual"] as const;
const MARK_NAMES: Record<string, true> = {
  claude: true,
  openai: true,
  gemini: true,
  github: true,
  notion: true,
  slack: true,
  linear: true,
  drive: true,
};

function dayName(day: (string | { name: string; date?: string }) | undefined): string {
  if (day === undefined) return "";
  return typeof day === "string" ? day : day.name;
}

function dayDate(day: (string | { name: string; date?: string }) | undefined): string | undefined {
  return typeof day === "object" ? day.date : undefined;
}

function dayLabel(days: (string | { name: string; date?: string })[], index: number): string {
  const day = days[index];
  if (day === undefined) return "";
  if (typeof day === "string") return day;
  return [day.name, day.date].filter((part) => part !== undefined).join(" ");
}

function usageOf(task: ScheduledTask): number {
  return Number.isFinite(task.usage) ? Math.max(1, task.usage) : 0;
}

function pct(value: number): string {
  return `${Math.round(value)}%`;
}

function shareText(task: ScheduledTask, limit: number): string {
  if (!Number.isFinite(task.usage)) return "–";
  return pct((Math.max(1, task.usage) / limit) * 100);
}

function formatValue(value: string | number): string {
  if (typeof value === "number" && value >= 10_000) {
    return COMPACT.format(value);
  }
  return String(value);
}

function cellIndex(slot: SessionSlot, sessionCount: number): number {
  return slot.day * sessionCount + slot.session;
}

function cellSlot(cell: number, sessionCount: number): SessionSlot {
  return {
    day: Math.floor(cell / sessionCount),
    session: cell % sessionCount,
  };
}

function piecesFor(
  task: ScheduledTask,
  target: number,
  state: CellState,
  limit: number,
  minPiece: number,
  mode?: "booked" | "drop",
  from = target,
): Piece[] | null {
  let need = usageOf(task);
  if (need <= 0) return null;
  const whole = need <= limit && mode !== "drop";
  const cells: number[] = [];
  for (let cell = target; cell < state.used.length; cell += 1) cells.push(cell);
  if (mode === "drop") {
    for (let cell = from; cell < target; cell += 1) cells.push(cell);
  }
  const pieces: Piece[] = [];
  for (const cell of cells) {
    if (need <= 0) break;
    const room = limit - (state.used[cell] ?? 0);
    let take = 0;
    if (mode === "booked" && cell === target) {
      take = whole ? need : Math.min(need, Math.max(room, minPiece));
    } else if ((state.count[cell] ?? 0) < MAX_CARDS && room > 0) {
      take = whole
        ? room >= need
          ? need
          : 0
        : room >= Math.min(minPiece, need)
          ? Math.min(room, need)
          : 0;
    }
    if (take === 0) {
      if (mode === "drop" && cell === target) return null;
      continue;
    }
    pieces.push({ cell, usage: take });
    need -= take;
  }
  if (need > 0 && mode !== "booked") return null;
  return pieces;
}

function addPieces(state: CellState, pieces: Piece[]): void {
  for (const piece of pieces) {
    state.used[piece.cell] = (state.used[piece.cell] ?? 0) + piece.usage;
    state.count[piece.cell] = (state.count[piece.cell] ?? 0) + 1;
  }
}

function makeParts(task: ScheduledTask, pieces: Piece[], prefix: string): Part[] {
  return pieces.map((piece, index) => ({
    key: `${prefix}${index + 1}`,
    task,
    cell: piece.cell,
    usage: piece.usage,
    part: index + 1,
    parts: pieces.length,
  }));
}

function publicPart(part: Part, sessionCount: number): ScheduledPart {
  const slot = cellSlot(part.cell, sessionCount);
  return {
    task: part.task,
    day: slot.day,
    session: slot.session,
    usage: part.usage,
    part: part.part,
    parts: part.parts,
  };
}

function usedState(parts: Part[], cells: number, excludeKey?: string): CellState {
  const state: CellState = {
    used: Array<number>(cells).fill(0),
    count: Array<number>(cells).fill(0),
  };
  for (const part of parts) {
    if (part.key === excludeKey) continue;
    state.used[part.cell] = (state.used[part.cell] ?? 0) + part.usage;
    state.count[part.cell] = (state.count[part.cell] ?? 0) + 1;
  }
  return state;
}

function mergeTaskParts(parts: Part[], task: ScheduledTask): { list: Part[]; made: Part[] } {
  const own = parts.filter((part) => part.task.id === task.id);
  const byCell = new Map<number, Part>();
  for (const part of own) {
    const existing = byCell.get(part.cell);
    if (existing) {
      existing.usage += part.usage;
      existing.booked = existing.booked || part.booked;
    } else {
      byCell.set(part.cell, Object.assign({}, part));
    }
  }
  const made = [...byCell.values()].toSorted((a, b) => a.cell - b.cell);
  made.forEach((part, index) => {
    part.key = `${task.id}@${part.cell}`;
    part.part = index + 1;
    part.parts = made.length;
    part.manual = true;
  });
  return {
    list: [...parts.filter((part) => part.task.id !== task.id), ...made],
    made,
  };
}

export function planWeek(
  tasks: ScheduledTask[],
  options: {
    days?: number;
    sessions?: number;
    now?: SessionSlot;
    limit?: number;
    minPiece?: number;
  } = {},
): WeekPlan {
  const dayCount = options.days ?? DEFAULT_DAYS.length;
  const sessionCount = options.sessions ?? DEFAULT_SESSIONS.length;
  const limit = options.limit ?? 100;
  const minPiece = options.minPiece ?? 15;
  const now = options.now ?? { day: 0, session: 0 };
  const cells = dayCount * sessionCount;
  const state: CellState = { used: Array(cells).fill(0), count: Array(cells).fill(0) };
  const parts: ScheduledPart[] = [];
  const stack: ScheduledTask[] = [];

  for (const task of tasks) {
    const at = task.at;
    if (!at) continue;
    const cell = cellIndex(at, sessionCount);
    if (cell < 0 || cell >= cells) continue;
    const pieces = piecesFor(task, cell, state, limit, minPiece, "booked");
    if (!pieces) continue;
    addPieces(state, pieces);
    parts.push(...makeParts(task, pieces, `booked-`).map((part) => publicPart(part, sessionCount)));
  }

  const start = Math.max(0, cellIndex(now, sessionCount));
  for (const task of tasks) {
    if (task.at) continue;
    const pieces = piecesFor(task, start, state, limit, minPiece, undefined, start);
    if (!pieces) {
      stack.push(task);
      continue;
    }
    addPieces(state, pieces);
    parts.push(
      ...makeParts(task, pieces, `${task.id}#`).map((part) => publicPart(part, sessionCount)),
    );
  }

  return {
    parts: parts.toSorted(
      (a, b) => cellIndex(a, sessionCount) - cellIndex(b, sessionCount) || a.part - b.part,
    ),
    stack,
  };
}

function fitsTarget(
  parts: Part[],
  cell: number,
  of: Target,
  cells: number,
  nowCell: number,
  limit: number,
  minPiece: number,
  stackTasks: ScheduledTask[],
): boolean {
  if (cell < nowCell || cell >= cells) return false;
  if (of.kind === "card") {
    const part = parts.find((item) => item.key === of.key);
    if (!part || cell === of.from) return false;
    return (
      piecesFor(
        Object.assign({}, part.task, { usage: part.usage }),
        cell,
        usedState(parts, cells, of.key),
        limit,
        minPiece,
        "drop",
        nowCell,
      ) !== null
    );
  }
  const task = stackTasks.find((item) => item.id === of.id);
  if (!task) return false;
  return piecesFor(task, cell, usedState(parts, cells), limit, minPiece, "drop", nowCell) !== null;
}

function isMarkName(value: string): value is ScheduledMarkName {
  return MARK_NAMES[value] === true;
}

function Mark({ logo, title }: { logo?: ReactNode; title: string }) {
  if (typeof logo === "string" && isMarkName(logo)) return <ScheduledMark name={logo} />;
  if (logo !== undefined && logo !== null) return <>{logo}</>;
  return <>{Array.from(title.trim())[0]?.toUpperCase()}</>;
}

function TileStats({
  task,
  limit,
  part,
}: {
  task: ScheduledTask;
  limit: number;
  part: Part | null;
}) {
  return (
    <span className="ui-srn__tile-stats">
      {(task.stats ?? []).slice(0, 2).map((stat) => (
        <span
          key={`${stat.label}:${stat.glyph ?? ""}`}
          className="ui-srn__stat"
          aria-label={`${stat.value} ${stat.label || stat.glyph || ""}`}
        >
          {stat.glyph && <ScheduledGlyphIcon glyph={stat.glyph} />}
          {formatValue(stat.value)}
        </span>
      ))}
      <span className="ui-srn__tag">
        {part ? pct((part.usage / limit) * 100) : shareText(task, limit)}
      </span>
    </span>
  );
}

function TileBody({
  task,
  part,
  limit,
  noRoom,
  metaTitle,
}: {
  task: ScheduledTask;
  part: Part | null;
  limit: number;
  noRoom?: boolean;
  metaTitle?: boolean;
}) {
  const noUsage = noRoom && !Number.isFinite(task.usage);
  const meta = noRoom
    ? noUsage
      ? "No usage set – can't schedule"
      : "No room this week"
    : [task.agent, task.detail].filter(Boolean).join(" · ");
  return (
    <>
      <span className="ui-srn__tile-top">
        <span className="ui-srn__mark" aria-hidden="true">
          <Mark logo={task.logo} title={task.title} />
        </span>
        <span className="ui-srn__tile-title" title={task.title}>
          {task.title}
        </span>
        {part && part.parts > 1 && (
          <span className="ui-srn__tile-part">{`${part.part}/${part.parts}`}</span>
        )}
      </span>
      <span
        className="ui-srn__tile-meta"
        data-nope={noRoom ? "true" : undefined}
        title={metaTitle ? task.detail : undefined}
      >
        {meta}
      </span>
      <TileStats task={task} limit={limit} part={part} />
    </>
  );
}

function sameTarget(a: Target, b: Target): boolean {
  if (a.kind === "card" && b.kind === "card") return a.key === b.key;
  return a.kind === "task" && b.kind === "task" && a.id === b.id;
}

/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- booked cards are list items with role="button" */
export function ScheduledRuns({
  tasks,
  days = DEFAULT_DAYS,
  sessions = DEFAULT_SESSIONS,
  now = START_SLOT,
  limit = 100,
  minPiece = 15,
  agents,
  defaultMode = "auto",
  autoRun = false,
  loop = false,
  title = "This week",
  note,
  onScheduled,
  onPlace,
  onMove,
  className,
}: ScheduledRunsProps) {
  const uid = useId();
  const helpId = `${uid}-help`;
  const helpPastId = `${uid}-help-past`;
  const sessionCount = sessions.length;
  const dayCount = days.length;
  const cells = dayCount * sessionCount;
  const nowCell = Math.max(0, cellIndex(now, sessionCount));

  const bookedParts = useMemo<Part[]>(() => {
    const state: CellState = { used: Array(cells).fill(0), count: Array(cells).fill(0) };
    const list: Part[] = [];
    for (const task of tasks) {
      const at = task.at;
      if (!at) continue;
      const cell = cellIndex(at, sessionCount);
      if (cell < 0 || cell >= cells) continue;
      const pieces = piecesFor(task, cell, state, limit, minPiece, "booked");
      if (!pieces) continue;
      addPieces(state, pieces);
      for (const part of makeParts(task, pieces, "")) {
        part.key = `booked-${list.length}`;
        part.booked = true;
        list.push(part);
      }
    }
    return list;
  }, [tasks, cells, sessionCount, limit, minPiece]);

  const stackTasks = useMemo(() => tasks.filter((task) => !task.at), [tasks]);
  const team = useMemo<ScheduledAgent[]>(() => {
    if (agents) return agents;
    const names = [
      ...new Set(tasks.map((task) => task.agent).filter((name): name is string => Boolean(name))),
    ];
    return names.map((name) => ({ name }));
  }, [agents, tasks]);

  const [parts, setParts] = useState<Part[]>(bookedParts);
  const [unplaced, setUnplaced] = useState<string[]>([]);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [fresh, setFresh] = useState<string[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [interacted, setInteracted] = useState(false);
  const [hover, setHover] = useState(false);
  const [mode, setMode] = useState<"auto" | "manual">(defaultMode);
  const [agent, setAgent] = useState<string | null>(null);
  const [open, setOpen] = useState<{ of: Target; left: number; top: number } | null>(null);
  const [picked, setPicked] = useState<{ of: Target; at: number } | null>(null);
  const [live, setLive] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<number>());
  const partsRef = useRef(parts);
  const unplacedRef = useRef(unplaced);
  const schedulingRef = useRef(scheduling);
  const pausedRef = useRef(false);
  const modeRef = useRef(mode);
  const pickedRef = useRef<{ of: Target; at: number } | null>(null);
  const pickedFrom = useRef<HTMLElement | null>(null);
  const focusKey = useRef<string | null>(null);
  const dragCleanup = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    partsRef.current = parts;
    unplacedRef.current = unplaced;
    schedulingRef.current = scheduling;
    modeRef.current = mode;
    pickedRef.current = picked;
  }, [parts, unplaced, scheduling, mode, picked]);

  const later = useCallback((fn: () => void, ms: number) => {
    // react-doctor-disable-next-line effect-needs-cleanup -- every timer is tracked in `timers` and cleared on unmount.
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
    return id;
  }, []);

  const cancelLater = useCallback((id: number) => {
    window.clearTimeout(id);
    timers.current.delete(id);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current.clear();
  }, []);

  const scheduleRef = useRef<() => void>(() => {});

  const scheduleOne = useCallback(() => {
    if (pausedRef.current) {
      setScheduling(false);
      schedulingRef.current = false;
      return;
    }
    const currentParts = partsRef.current;
    const bookedIds = new Set(currentParts.map((part) => part.task.id));
    const skipped = new Set(unplacedRef.current);
    const skipNow: string[] = [];
    for (const task of stackTasks) {
      if (bookedIds.has(task.id) || skipped.has(task.id)) continue;
      const state = usedState(currentParts, cells);
      const pieces = piecesFor(task, nowCell, state, limit, minPiece, undefined, nowCell);
      if (!pieces) {
        skipNow.push(task.id);
        continue;
      }
      if (skipNow.length > 0) {
        setUnplaced((current) => [...current, ...skipNow]);
        unplacedRef.current = [...unplacedRef.current, ...skipNow];
      }
      const made = makeParts(task, pieces, `${task.id}#`);
      const first = made[0];
      if (!first) return;
      const pending: Flight = { id: task.id, key: first.key, rest: made.slice(1) };
      setParts((current) => [...current, first]);
      setFlight(pending);
      return;
    }
    if (skipNow.length > 0) {
      setUnplaced((current) => [...current, ...skipNow]);
      unplacedRef.current = [...unplacedRef.current, ...skipNow];
    }
    setScheduling(false);
    schedulingRef.current = false;
    onScheduled?.(partsRef.current.map((part) => publicPart(part, sessionCount)));
    setLive("Auto-schedule is done");
  }, [stackTasks, cells, nowCell, limit, minPiece, onScheduled, sessionCount]);

  useLayoutEffect(() => {
    scheduleRef.current = scheduleOne;
  }, [scheduleOne]);

  const reset = useCallback(() => {
    clearTimers();
    setScheduling(false);
    schedulingRef.current = false;
    pausedRef.current = false;
    setFlight(null);
    setParts(bookedParts);
    setUnplaced([]);
    unplacedRef.current = [];
    setFresh([]);
    setPicked(null);
    pickedRef.current = null;
    setOver(null);
    setDrag(null);
    setInteracted(false);
  }, [bookedParts, clearTimers]);

  /* eslint-disable react/set-state-in-effect -- a new task set reseeds the booked week */
  useEffect(() => {
    reset();
  }, [reset]);
  /* eslint-enable react/set-state-in-effect */

  const bookedIds = useMemo(() => new Set(parts.map((part) => part.task.id)), [parts]);
  const remaining = useMemo(
    () =>
      stackTasks.filter((task) => !bookedIds.has(task.id) && !unplaced.includes(task.id)).length,
    [stackTasks, bookedIds, unplaced],
  );
  const hasPlaced = useMemo(
    () => stackTasks.some((task) => bookedIds.has(task.id)),
    [stackTasks, bookedIds],
  );

  useEffect(() => {
    if (mode !== "auto" || autoRun === false || scheduling || hasPlaced || interacted) {
      return undefined;
    }
    const delay = autoRun === true ? AUTO_MS : autoRun;
    const id = window.setTimeout(() => {
      if (pausedRef.current) return;
      schedulingRef.current = true;
      setScheduling(true);
      scheduleRef.current();
    }, delay);
    return () => window.clearTimeout(id);
  }, [mode, autoRun, scheduling, hasPlaced, interacted]);

  useEffect(() => {
    if (!loop || mode !== "auto" || scheduling || interacted || hover) return undefined;
    if (remaining > 0 || !hasPlaced) return undefined;
    const id = window.setTimeout(() => reset(), RESET_MS);
    return () => window.clearTimeout(id);
  }, [loop, mode, scheduling, interacted, hover, remaining, hasPlaced, reset]);

  useLayoutEffect(() => {
    if (!flight) return undefined;
    const root = rootRef.current;
    const card = root?.querySelector<HTMLElement>(`[data-card="${CSS.escape(flight.id)}"]`);
    const chip = root?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(flight.key)}"]`);
    let done = false;
    let cleanupAnimation = () => {};
    const finish = () => {
      if (done) return;
      done = true;
      setParts((current) => [...current, ...flight.rest]);
      setFresh(flight.rest.map((part) => part.key));
      setFlight(null);
      later(() => scheduleRef.current(), FOLLOW_MS);
    };
    if (!root || !card || !chip || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = later(finish, 120);
      return () => {
        cancelLater(id);
      };
    }
    const rootRect = root.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    const flier = document.createElement("div");
    flier.className = "ui-srn__tile ui-srn__flier";
    flier.innerHTML = card.innerHTML;
    root.append(flier);
    if (typeof flier.animate !== "function") {
      flier.remove();
      const id = later(finish, 0);
      return () => {
        cancelLater(id);
      };
    }
    const box = (rect: DOMRect) => ({
      left: `${rect.left - rootRect.left}px`,
      top: `${rect.top - rootRect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    const animation = flier.animate(
      [
        {
          ...box(cardRect),
          opacity: 1,
          borderRadius: "7px",
          boxShadow:
            "0 12px 28px -10px rgba(166, 81, 240, 0.28), 0 0 0 1px rgba(166, 81, 240, 0.06)",
        },
        { offset: 0.55, borderRadius: "7px", opacity: 1 },
        {
          ...box(chipRect),
          opacity: 1,
          borderRadius: "7px",
          boxShadow: "0 0 0 0.5px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.05)",
        },
      ],
      {
        duration: FLIGHT_MS,
        easing: "cubic-bezier(0.32, 0.72, 0.24, 1)",
        fill: "forwards",
      },
    );
    animation.onfinish = finish;
    const fallback = later(finish, FLIGHT_FALLBACK_MS);
    cleanupAnimation = () => {
      animation.cancel();
      flier.remove();
      cancelLater(fallback);
    };
    return () => {
      done = true;
      cleanupAnimation();
    };
  }, [flight, later, cancelLater]);

  useEffect(() => {
    const key = focusKey.current;
    if (!key) return;
    const node = rootRef.current?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(key)}"]`);
    if (node) {
      focusKey.current = null;
      node.focus();
    }
  });

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: globalThis.PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(".ui-srn__tile")) return;
      setOpen(null);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(
    () => () => {
      clearTimers();
      dragCleanup.current?.();
    },
    [clearTimers],
  );

  const byCell = useMemo(() => {
    const list = Array.from({ length: cells }, () => [] as Part[]);
    for (const part of parts) list[part.cell]?.push(part);
    return list;
  }, [parts, cells]);

  const cellUsed = useCallback(
    (cell: number) => {
      let sum = 0;
      for (const part of parts) {
        if (part.cell === cell && part.key !== flight?.key) sum += part.usage;
      }
      return Math.min(100, (sum / limit) * 100);
    },
    [parts, flight, limit],
  );

  const fits = useCallback(
    (cell: number, of: Target | null): boolean => {
      if (!of) return false;
      return fitsTarget(partsRef.current, cell, of, cells, nowCell, limit, minPiece, stackTasks);
    },
    [nowCell, cells, limit, minPiece, stackTasks],
  );

  const blockedReason = useCallback(
    (cell: number, of: Target): string => {
      if (of.kind === "card" && cell === of.from) return "it's already here";
      if (cell < nowCell) return "that session is over";
      const own = of.kind === "card" ? of.key : null;
      const count = byCell[cell]?.filter((part) => part.key !== own).length ?? 0;
      if (count >= MAX_CARDS) return "it's full";
      return "not enough of its limit left";
    },
    [nowCell, byCell],
  );

  const taskOf = useCallback(
    (of: Target): ScheduledTask | undefined => {
      if (of.kind === "card") return parts.find((part) => part.key === of.key)?.task;
      return stackTasks.find((task) => task.id === of.id);
    },
    [parts, stackTasks],
  );

  function openDetails(el: HTMLElement, of: Target) {
    if (open && sameTarget(open.of, of)) {
      setOpen(null);
      return;
    }
    const root = rootRef.current;
    if (!root) return;
    setInteracted(true);
    const rootRect = root.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    setOpen({
      of,
      left: Math.max(0, Math.min(rect.left - rootRect.left, rootRect.width - INFO_WIDTH)),
      top: rect.bottom - rootRect.top + 6,
    });
  }

  const clearHold = useCallback(() => {
    pickedRef.current = null;
    setPicked(null);
    pickedFrom.current = null;
  }, []);

  const drop = useCallback(
    (cell: number, of: Target) => {
      const currentParts = partsRef.current;
      if (of.kind === "card") {
        const part = currentParts.find((item) => item.key === of.key);
        if (!part) return;
        const pieces = piecesFor(
          Object.assign({}, part.task, { usage: part.usage }),
          cell,
          usedState(currentParts, cells, of.key),
          limit,
          minPiece,
          "drop",
          nowCell,
        );
        if (!pieces) return;
        const moved = pieces.map((piece, index) =>
          Object.assign({}, part, {
            key: `${part.key}~${index}`,
            cell: piece.cell,
            usage: piece.usage,
          }),
        );
        const merged = mergeTaskParts(
          [...currentParts.filter((item) => item.key !== of.key), ...moved],
          part.task,
        );
        setParts(merged.list);
        setFresh(
          merged.made
            .filter((item) => pieces.some((piece) => piece.cell === item.cell))
            .map((item) => item.key),
        );
        onMove?.(publicPart(part, sessionCount), cellSlot(cell, sessionCount));
        return;
      }
      const task = stackTasks.find((item) => item.id === of.id);
      if (!task || currentParts.some((part) => part.task.id === task.id)) return;
      const pieces = piecesFor(
        task,
        cell,
        usedState(currentParts, cells),
        limit,
        minPiece,
        "drop",
        nowCell,
      );
      if (!pieces) return;
      const made = makeParts(task, pieces, `${task.id}#`);
      const merged = mergeTaskParts([...currentParts, ...made], task);
      setParts(merged.list);
      setFresh(merged.made.map((item) => item.key));
      onPlace?.(
        task,
        made.map((part) => publicPart(part, sessionCount)),
      );
    },
    [cells, limit, minPiece, nowCell, onMove, onPlace, sessionCount, stackTasks],
  );

  const clearPick = useCallback(() => {
    clearHold();
    setOver(null);
    setDrag(null);
  }, [clearHold]);

  function pick(of: Target, el: HTMLElement) {
    if (schedulingRef.current) {
      pausedRef.current = true;
      setMode("manual");
      modeRef.current = "manual";
    }
    setInteracted(true);
    setOpen(null);
    let aim = Math.max(0, nowCell);
    if (of.kind === "card") {
      aim = of.from;
    } else {
      for (let cell = nowCell; cell < cells; cell += 1) {
        if (fits(cell, of)) {
          aim = cell;
          break;
        }
      }
    }
    const next = { of, at: aim };
    pickedRef.current = next;
    pickedFrom.current = el;
    setPicked(next);
    setOver(null);
    setDrag(null);
    setLive(
      `Picked up ${taskOf(of)?.title ?? "the task"}. Arrow keys choose a session, Space drops it, Escape cancels. ${dayLabel(days, Math.floor(aim / sessionCount))}, ${sessions[aim % sessionCount]}.`,
    );
  }

  useEffect(() => {
    if (!picked) return undefined;
    const onKey = (event: globalThis.KeyboardEvent) => {
      const current = pickedRef.current;
      if (!current) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const step = event.key === "ArrowRight" ? sessionCount : -sessionCount;
        const next = current.at + step;
        if (next >= 0 && next < cells) {
          const updated = { of: current.of, at: next };
          pickedRef.current = updated;
          setPicked(updated);
          setOver(null);
          setLive(
            `${dayLabel(days, Math.floor(next / sessionCount))}, ${sessions[next % sessionCount]} – ${
              fits(next, current.of)
                ? "room to drop"
                : `can't drop, ${blockedReason(next, current.of)}`
            }`,
          );
        }
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = current.at + step;
        if (next >= 0 && next < cells) {
          const updated = { of: current.of, at: next };
          pickedRef.current = updated;
          setPicked(updated);
          setOver(null);
          setLive(
            `${dayLabel(days, Math.floor(next / sessionCount))}, ${sessions[next % sessionCount]} – ${
              fits(next, current.of)
                ? "room to drop"
                : `can't drop, ${blockedReason(next, current.of)}`
            }`,
          );
        }
      } else if (event.key === " " || event.key === "Enter") {
        if (fits(current.at, current.of)) {
          const label = `${dayLabel(days, Math.floor(current.at / sessionCount))}, ${sessions[current.at % sessionCount]}`;
          drop(current.at, current.of);
          if (current.of.kind === "card") {
            focusKey.current = `${taskOf(current.of)?.id}@${current.at}`;
          } else {
            focusKey.current = `${current.of.id}@${current.at}`;
          }
          setLive(`Moved to ${label}`);
          clearPick();
        } else {
          setLive(`Can't drop here – ${blockedReason(current.at, current.of)}`);
        }
      } else if (event.key === "Escape" || event.key === "Tab") {
        if (event.key === "Escape") {
          pickedFrom.current?.focus();
          setLive("Cancelled – it's back where it was");
        }
        clearPick();
        if (event.key === "Tab") return;
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [picked, fits, blockedReason, drop, clearPick, cells, sessionCount, days, sessions, taskOf]);

  function onCardKey(event: KeyboardEvent<HTMLElement>, of: Target, movable: boolean) {
    if (event.target !== event.currentTarget || pickedRef.current) return;
    if (event.key === "Enter") {
      event.preventDefault();
      openDetails(event.currentTarget, of);
      return;
    }
    if (event.key === " " && movable) {
      event.preventDefault();
      pick(of, event.currentTarget);
    }
  }

  function beginDrag(event: ReactPointerEvent<HTMLElement>, of: Target, movable: boolean) {
    if (event.button !== 0) return;
    const root = rootRef.current;
    if (!root) return;
    dragCleanup.current?.();
    event.preventDefault();
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const autoHold = of.kind === "task" && schedulingRef.current && !pausedRef.current;
    if (autoHold) pausedRef.current = true;
    const startX = event.clientX;
    const startY = event.clientY;
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;
    let ghost: HTMLElement | null = null;
    let dragging = false;
    let lastOver: number | null = null;

    const onPointerMove = (moveEvent: globalThis.PointerEvent) => {
      if (!dragging) {
        if (
          !movable ||
          Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < HOLD_PX
        ) {
          return;
        }
        setOpen(null);
        if (schedulingRef.current || autoHold) {
          pausedRef.current = true;
          setMode("manual");
          modeRef.current = "manual";
        }
        const clone = el.cloneNode(true);
        if (!(clone instanceof HTMLElement)) return;
        ghost = clone;
        ghost.removeAttribute("data-chip");
        ghost.removeAttribute("data-card");
        ghost.classList.add("ui-srn__ghost");
        ghost.style.width = `${rect.width}px`;
        root.append(ghost);
        setInteracted(true);
        setDrag({ of });
        dragging = true;
      }
      if (!ghost) return;
      moveEvent.preventDefault();
      const rootRect = root.getBoundingClientRect();
      ghost.style.transform = `translate(${moveEvent.clientX - rootRect.left - offsetX}px, ${
        moveEvent.clientY - rootRect.top - offsetY
      }px) rotate(-1.5deg)`;
      const hit = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
      const cell = hit?.closest<HTMLElement>("[data-cell]");
      const next =
        cell && root.contains(cell) && cell.dataset.cell !== undefined
          ? Number(cell.dataset.cell)
          : null;
      lastOver = next;
      setOver(next);
    };

    const finish = (upEvent: globalThis.PointerEvent | null) => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", onCancel);
      dragCleanup.current = null;
      if (!dragging) {
        if (autoHold && modeRef.current === "auto" && pausedRef.current) {
          pausedRef.current = false;
          if (!schedulingRef.current && remaining > 0) {
            schedulingRef.current = true;
            setScheduling(true);
            scheduleRef.current();
          }
        }
        if (upEvent) openDetails(el, of);
        return;
      }
      if (ghost) {
        if (upEvent && lastOver !== null && fits(lastOver, of)) {
          ghost.remove();
          drop(lastOver, of);
        } else {
          const rootRect = root.getBoundingClientRect();
          const back = el.getBoundingClientRect();
          const node = ghost;
          if (typeof node.animate === "function") {
            node.animate(
              [
                { transform: node.style.transform },
                {
                  transform: `translate(${back.left - rootRect.left}px, ${
                    back.top - rootRect.top
                  }px)`,
                },
              ],
              {
                duration: 260,
                easing: "cubic-bezier(0.32, 0.72, 0.24, 1)",
                fill: "forwards",
              },
            ).onfinish = () => node.remove();
          } else {
            node.remove();
          }
          later(() => node.remove(), 400);
        }
      }
      setDrag(null);
      setOver(null);
      clearPick();
    };

    const onUp = (upEvent: globalThis.PointerEvent) => finish(upEvent);
    const onCancel = () => finish(null);
    const onEscape = (keyEvent: globalThis.KeyboardEvent) => {
      if (keyEvent.key === "Escape") finish(null);
    };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onCancel);
    document.addEventListener("keydown", onEscape);
    window.addEventListener("blur", onCancel);
    dragCleanup.current = () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", onCancel);
      dragCleanup.current = null;
    };
  }

  function switchMode(next: "auto" | "manual") {
    if (next === mode) return;
    setInteracted(true);
    setMode(next);
    modeRef.current = next;
    if (next === "auto") {
      pausedRef.current = false;
      if (!schedulingRef.current && remaining > 0) {
        schedulingRef.current = true;
        setScheduling(true);
        scheduleRef.current();
      }
      return;
    }
    pausedRef.current = true;
    clearTimers();
    setScheduling(false);
    schedulingRef.current = false;
    setFlight(null);
    clearPick();
    setUnplaced([]);
    unplacedRef.current = [];
    setFresh([]);
    setParts((current) => current.filter((part) => part.booked || part.manual));
  }

  const total = agent ? tasks.filter((task) => task.agent === agent).length : tasks.length;
  const dimmed = (task: ScheduledTask) => Boolean(agent && task.agent !== agent);
  const stackRemaining = stackTasks.filter((task) => !bookedIds.has(task.id)).length;
  const openTarget = open?.of;
  const openTask = openTarget ? taskOf(openTarget) : undefined;
  const openPart =
    openTarget?.kind === "card" ? parts.find((part) => part.key === openTarget.key) : undefined;
  const heldOf = picked?.of ?? drag?.of ?? null;
  const heldTaskId = heldOf?.kind === "task" ? heldOf.id : null;
  const heldCardKey = heldOf?.kind === "card" ? heldOf.key : null;
  const activeDrag = drag !== null;
  const dragTarget = drag?.of ?? null;
  const fitsHere = (cell: number) =>
    dragTarget !== null &&
    fitsTarget(parts, cell, dragTarget, cells, nowCell, limit, minPiece, stackTasks);

  return (
    <div
      ref={rootRef}
      className={cn("ui-srn", className)}
      style={{ "--ui-srn-days": dayCount } as StyleVars}
      data-dragging={drag ? "true" : undefined}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <p className="ui-srn__sr" aria-live="polite">
        {live}
      </p>
      <p id={helpId} hidden>
        Enter shows the details. Space picks it up to move it.
      </p>
      <p id={helpPastId} hidden>
        Enter shows the details. This session is over, so it can&apos;t be moved.
      </p>

      <div className="ui-srn__bar">
        <div className="ui-srn__heading">
          <span className="ui-srn__title">{title}</span>
          {note && <span className="ui-srn__note">{note}</span>}
        </div>
        <div className="ui-srn__tools">
          {team.length > 0 && (
            <div
              className="ui-srn__crew"
              data-open={agent !== null ? "true" : undefined}
              role="group"
              aria-label="Show one agent's tasks"
            >
              {team.map((member, index) => (
                <Button
                  unstyled
                  key={member.name}
                  type="button"
                  className="ui-srn__agent"
                  data-on={agent === member.name ? "true" : undefined}
                  aria-pressed={agent === member.name}
                  aria-label={member.name}
                  title={agent === member.name ? undefined : member.name}
                  style={{ zIndex: team.length - index }}
                  onClick={() => {
                    setInteracted(true);
                    setAgent((current) => (current === member.name ? null : member.name));
                  }}
                >
                  <span className="ui-srn__agent-logo" aria-hidden="true">
                    {typeof member.logo === "string" && isMarkName(member.logo) ? (
                      <ScheduledMark name={member.logo} />
                    ) : (
                      (member.logo ?? Array.from(member.name.trim())[0]?.toUpperCase())
                    )}
                  </span>
                  <span className="ui-srn__agent-name" aria-hidden="true">
                    {member.name}
                  </span>
                </Button>
              ))}
            </div>
          )}
          <span className="ui-srn__total">{`${total} ${total === 1 ? "task" : "tasks"}`}</span>
          <div
            className="ui-srn__modes"
            role="radiogroup"
            aria-label="Scheduling"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (
                event.key !== "ArrowLeft" &&
                event.key !== "ArrowRight" &&
                event.key !== "ArrowUp" &&
                event.key !== "ArrowDown"
              ) {
                return;
              }
              event.preventDefault();
              const next = mode === "auto" ? "manual" : "auto";
              switchMode(next);
              event.currentTarget
                .querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)
                ?.focus();
            }}
          >
            {MODES.map((option) => (
              <Button
                unstyled
                key={option}
                type="button"
                role="radio"
                data-mode={option}
                aria-checked={mode === option}
                tabIndex={mode === option ? 0 : -1}
                onClick={() => switchMode(option)}
              >
                {option === "auto" && (
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path
                      d="M8 1.75c.3 2.9 1.35 3.95 4.25 4.25C9.35 6.3 8.3 7.35 8 10.25 7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z"
                      fill="currentColor"
                    ></path>
                    <path
                      d="M12.25 9.5c.15 1.3.6 1.75 1.9 1.9-1.3.15-1.75.6-1.9 1.9-.15-1.3-.6-1.75-1.9-1.9 1.3-.15 1.75-.6 1.9-1.9Z"
                      fill="currentColor"
                    ></path>
                  </svg>
                )}
                {option === "auto" ? "Auto" : "Manual"}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="ui-srn__body">
        <section className="ui-srn__stack" aria-label="To schedule">
          <header className="ui-srn__stack-head">
            <span>To schedule</span>
            <span className="ui-srn__count">{stackRemaining}</span>
          </header>
          <ul className="ui-srn__cards">
            {stackTasks.map((task) => {
              const gone = bookedIds.has(task.id) || flight?.id === task.id;
              const held = heldTaskId === task.id;
              const opened = open?.of.kind === "task" && open.of.id === task.id;
              return (
                <li key={task.id} className="ui-srn__slot" data-gone={gone ? "true" : undefined}>
                  <div
                    className={cn("ui-srn__tile", "ui-srn__card")}
                    data-card={task.id}
                    data-dim={dimmed(task) ? "true" : undefined}
                    data-flying={flight?.id === task.id ? "true" : undefined}
                    data-held={held ? "true" : undefined}
                    data-movable={gone ? undefined : "true"}
                    data-open={opened ? "true" : undefined}
                    tabIndex={gone ? -1 : 0}
                    role="button"
                    aria-describedby={helpId}
                    aria-expanded={opened}
                    onPointerDown={(event) =>
                      !gone && beginDrag(event, { kind: "task", id: task.id }, true)
                    }
                    onKeyDown={(event) =>
                      !gone && onCardKey(event, { kind: "task", id: task.id }, true)
                    }
                  >
                    <TileBody
                      task={task}
                      part={null}
                      limit={limit}
                      noRoom={unplaced.includes(task.id)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <p
            className="ui-srn__empty"
            data-show={stackRemaining === 0 ? "true" : undefined}
            aria-hidden={stackRemaining > 0}
          >
            Everything&apos;s scheduled
          </p>
        </section>

        <div className="ui-srn__scroll">
          <div className="ui-srn__week" role="grid" aria-label={title}>
            <div role="row" className="ui-srn__row ui-srn__row--head">
              <span aria-hidden="true"></span>
              {days.map((day, index) => {
                const date = dayDate(day);
                return (
                  <span
                    key={`${dayName(day)}-${date ?? "day"}`}
                    role="columnheader"
                    className="ui-srn__day"
                    data-today={index === now.day ? "true" : undefined}
                  >
                    {dayName(day)}
                    {date !== undefined && (
                      <>
                        {" "}
                        <b>{date}</b>
                      </>
                    )}
                  </span>
                );
              })}
            </div>
            {sessions.map((session, sessionIndex) => (
              <div key={session} role="row" className="ui-srn__row">
                <span role="rowheader" className="ui-srn__time">
                  {session}
                </span>
                {days.map((day, dayIndex) => {
                  const cell = dayIndex * sessionCount + sessionIndex;
                  const cellParts = byCell[cell] ?? [];
                  const used = cellUsed(cell);
                  const shown = cellParts.length > MAX_CARDS ? cellParts.slice(0, 1) : cellParts;
                  const extra = cellParts.length > MAX_CARDS ? cellParts.length - 1 : 0;
                  const past = cell < nowCell;
                  const source = drag?.of.kind === "card" && drag.of.from === cell;
                  const liveCell = activeDrag && !source;
                  const blocked = liveCell && !fitsHere(cell);
                  const isOver = liveCell && over === cell && fitsHere(cell);
                  const remainingPct = Math.max(0, 100 - used);
                  const why = blocked
                    ? past
                      ? "Over"
                      : cellParts.length >= MAX_CARDS || remainingPct < 1
                        ? "Full"
                        : `Only ${pct(remainingPct)} left`
                    : null;
                  return (
                    <div
                      key={`${dayName(day)}-${session}`}
                      role="gridcell"
                      className="ui-srn__cell"
                      data-cell={cell}
                      data-past={past ? "true" : undefined}
                      data-blocked={blocked ? "true" : undefined}
                      data-over={isOver ? "true" : undefined}
                      title={`${pct(used)} of the session limit booked`}
                    >
                      <ul className="ui-srn__chips">
                        {shown.map((part) => {
                          const chipTask = part.task;
                          const held = heldCardKey === part.key;
                          const opened = open?.of.kind === "card" && open.of.key === part.key;
                          const movable = cell >= nowCell;
                          return (
                            <li
                              key={`${part.key}:${sessionIndex}`}
                              className={cn("ui-srn__tile", "ui-srn__chip")}
                              data-chip={part.key}
                              data-dim={dimmed(chipTask) ? "true" : undefined}
                              data-landing={part.key === flight?.key ? "true" : undefined}
                              data-fresh={fresh.includes(part.key) ? "true" : undefined}
                              data-held={held ? "true" : undefined}
                              data-movable={movable ? "true" : undefined}
                              data-open={opened ? "true" : undefined}
                              tabIndex={part.key === flight?.key ? -1 : 0}
                              role="button"
                              aria-describedby={movable ? helpId : helpPastId}
                              aria-expanded={opened}
                              onPointerDown={(event) =>
                                beginDrag(
                                  event,
                                  { kind: "card", key: part.key, from: cell, usage: part.usage },
                                  movable,
                                )
                              }
                              onKeyDown={(event) =>
                                onCardKey(
                                  event,
                                  { kind: "card", key: part.key, from: cell, usage: part.usage },
                                  movable,
                                )
                              }
                              title={`${chipTask.title}${
                                part.parts > 1 ? ` – part ${part.part} of ${part.parts}` : ""
                              } · ${pct((part.usage / limit) * 100)}`}
                            >
                              <TileBody task={chipTask} part={part} limit={limit} metaTitle />
                            </li>
                          );
                        })}
                        {extra > 0 && <li className="ui-srn__more">{`+${extra} more`}</li>}
                      </ul>
                      {why && (
                        <span className="ui-srn__why" aria-hidden="true">
                          {why}
                        </span>
                      )}
                      {cell === nowCell && <span className="ui-srn__now" aria-hidden="true"></span>}
                      <span className="ui-srn__use" aria-hidden="true">
                        <i style={{ width: `${used}%` }}></i>
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {open && openTask && (
        <div
          className="ui-srn__info"
          role="dialog"
          aria-label={openTask.title}
          style={{ left: open.left, top: open.top, width: INFO_WIDTH }}
        >
          <div className="ui-srn__info-head">
            <span className="ui-srn__mark" aria-hidden="true">
              <Mark logo={openTask.logo} title={openTask.title} />
            </span>
            <span className="ui-srn__info-title">{openTask.title}</span>
          </div>
          {openTask.detail && <p className="ui-srn__info-text">{openTask.detail}</p>}
          <dl className="ui-srn__info-rows">
            {openTask.agent && (
              <>
                <dt>Agent</dt>
                <dd>{openTask.agent}</dd>
              </>
            )}
            <dt>Session</dt>
            <dd>
              {openPart
                ? `${dayLabel(days, Math.floor(openPart.cell / sessionCount))} · ${
                    sessions[openPart.cell % sessionCount]
                  }`
                : "Not scheduled yet"}
            </dd>
            {(openTask.stats ?? []).slice(0, 2).map((stat) => {
              const label = stat.label || stat.glyph || "";
              const key = stat.label || stat.glyph;
              return (
                <Fragment key={key}>
                  <dt>{label.charAt(0).toUpperCase() + label.slice(1)}</dt>
                  <dd>{formatValue(stat.value)}</dd>
                </Fragment>
              );
            })}
            <dt>Needs</dt>
            <dd>
              {openPart
                ? openPart.parts > 1
                  ? `Part ${openPart.part} of ${openPart.parts} · ${pct(
                      (openPart.usage / limit) * 100,
                    )} of the session`
                  : `${pct((openPart.usage / limit) * 100)} of the session`
                : (() => {
                    const need = usageOf(openTask) / limit;
                    return need > 1
                      ? `${pct(need * 100)} · split over ${Math.ceil(need)} sessions`
                      : `${pct(need * 100)} of a session`;
                  })()}
            </dd>
          </dl>
          <p className="ui-srn__info-hint">
            {openPart
              ? openPart.cell < nowCell
                ? "This session is over"
                : "Drag it to another session to move it"
              : unplaced.includes(openTask.id)
                ? "No session has room for it this week"
                : "Drag it into a session to book it"}
          </p>
        </div>
      )}
    </div>
  );
}
