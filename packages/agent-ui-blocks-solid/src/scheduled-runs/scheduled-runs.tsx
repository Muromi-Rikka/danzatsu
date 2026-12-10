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
import {
  ScheduledGlyphIcon,
  ScheduledMark,
  type ScheduledGlyph,
  type ScheduledMarkName,
} from "./scheduled-runs-icons";
import "@danzatsu/agent-ui-core/css/scheduled-runs/scheduled-runs.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  logo?: JSX.Element;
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
  logo?: JSX.Element;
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

function Mark(props: { logo?: JSX.Element | string; title: string }) {
  const logo = untrack(() => props.logo);
  const title = untrack(() => props.title);
  if (typeof logo === "string" && isMarkName(logo)) return <ScheduledMark name={logo} />;
  if (logo !== undefined && logo !== null) return logo;
  return Array.from(title.trim())[0]?.toUpperCase();
}

function TileStats(props: { task: ScheduledTask; limit: number; part: Part | null }) {
  const stats = createMemo(() => (props.task.stats ?? []).slice(0, 2));
  return (
    <span class="ui-srn__tile-stats">
      <For each={stats()} keyed={(stat) => `${stat.label}:${stat.glyph ?? ""}`}>
        {(stat) => (
          <span
            class="ui-srn__stat"
            aria-label={`${stat().value} ${stat().label || stat().glyph || ""}`}
          >
            {stat().glyph ? <ScheduledGlyphIcon glyph={stat().glyph!} /> : null}
            {formatValue(stat().value)}
          </span>
        )}
      </For>
      <span class="ui-srn__tag">
        {props.part
          ? pct((props.part.usage / props.limit) * 100)
          : shareText(props.task, props.limit)}
      </span>
    </span>
  );
}

function TileBody(props: {
  task: ScheduledTask;
  part: Part | null;
  limit: number;
  noRoom?: boolean;
  metaTitle?: boolean;
}) {
  const noUsage = () => Boolean(props.noRoom) && !Number.isFinite(props.task.usage);
  const meta = () =>
    props.noRoom
      ? noUsage()
        ? "No usage set – can't schedule"
        : "No room this week"
      : [props.task.agent, props.task.detail].filter(Boolean).join(" · ");
  return (
    <>
      <span class="ui-srn__tile-top">
        <span class="ui-srn__mark" aria-hidden="true">
          <Mark logo={props.task.logo} title={props.task.title} />
        </span>
        <span class="ui-srn__tile-title" title={props.task.title}>
          {props.task.title}
        </span>
        {props.part && props.part.parts > 1 ? (
          <span class="ui-srn__tile-part">{`${props.part.part}/${props.part.parts}`}</span>
        ) : null}
      </span>
      <span
        class="ui-srn__tile-meta"
        data-nope={props.noRoom ? "true" : undefined}
        title={props.metaTitle ? props.task.detail : undefined}
      >
        {meta()}
      </span>
      <TileStats task={props.task} limit={props.limit} part={props.part} />
    </>
  );
}

function sameTarget(a: Target, b: Target): boolean {
  if (a.kind === "card" && b.kind === "card") return a.key === b.key;
  return a.kind === "task" && b.kind === "task" && a.id === b.id;
}

/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- booked cards are list items with role="button" */
export function ScheduledRuns(props: ScheduledRunsProps) {
  const uid = createUniqueId();
  const helpId = `${uid}-help`;
  const helpPastId = `${uid}-help-past`;

  const days = () => props.days ?? DEFAULT_DAYS;
  const sessions = () => props.sessions ?? DEFAULT_SESSIONS;
  const now = () => props.now ?? START_SLOT;
  const limit = () => props.limit ?? 100;
  const minPiece = () => props.minPiece ?? 15;
  const title = () => props.title ?? "This week";
  const autoRun = () => (props.autoRun === undefined ? false : props.autoRun);
  const loop = () => (props.loop === undefined ? false : props.loop);
  const sessionCount = () => sessions().length;
  const dayCount = () => days().length;
  const cells = () => dayCount() * sessionCount();
  const nowCell = () => Math.max(0, cellIndex(now(), sessionCount()));

  const bookedParts = createMemo<Part[]>(() => {
    const state: CellState = { used: Array(cells()).fill(0), count: Array(cells()).fill(0) };
    const list: Part[] = [];
    for (const task of props.tasks) {
      const at = task.at;
      if (!at) continue;
      const cell = cellIndex(at, sessionCount());
      if (cell < 0 || cell >= cells()) continue;
      const pieces = piecesFor(task, cell, state, limit(), minPiece(), "booked");
      if (!pieces) continue;
      addPieces(state, pieces);
      for (const part of makeParts(task, pieces, "")) {
        part.key = `booked-${list.length}`;
        part.booked = true;
        list.push(part);
      }
    }
    return list;
  });

  const stackTasks = createMemo(() => props.tasks.filter((task) => !task.at));
  const team = createMemo<ScheduledAgent[]>(() => {
    if (props.agents) return props.agents;
    const names = [
      ...new Set(
        props.tasks.map((task) => task.agent).filter((name): name is string => Boolean(name)),
      ),
    ];
    return names.map((name) => ({ name }));
  });

  const [parts, setParts] = createSignal<Part[]>(untrack(() => bookedParts()));
  const [unplaced, setUnplaced] = createSignal<string[]>([]);
  const [flight, setFlight] = createSignal<Flight | null>(null);
  const [scheduling, setScheduling] = createSignal(false);
  const [fresh, setFresh] = createSignal<string[]>([]);
  const [drag, setDrag] = createSignal<DragState | null>(null);
  const [over, setOver] = createSignal<number | null>(null);
  const [interacted, setInteracted] = createSignal(false);
  const [hover, setHover] = createSignal(false);
  const [mode, setMode] = createSignal<"auto" | "manual">(
    untrack(() => props.defaultMode ?? "auto"),
  );
  const [agent, setAgent] = createSignal<string | null>(null);
  const [open, setOpen] = createSignal<{ of: Target; left: number; top: number } | null>(null);
  const [picked, setPicked] = createSignal<{ of: Target; at: number } | null>(null);
  const [live, setLive] = createSignal("");

  let root: HTMLDivElement | undefined;
  const timers = new Set<number>();
  let paused = false;
  let schedulingNow = false;
  let modeNow: "auto" | "manual" = untrack(() => props.defaultMode ?? "auto");
  let pickedFrom: HTMLElement | undefined;
  let focusKey: string | null = null;
  let dragCleanup: (() => void) | null = null;

  function later(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function cancelLater(id: number): void {
    window.clearTimeout(id);
    timers.delete(id);
  }

  function clearTimers(): void {
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
  }

  function scheduleOne(): void {
    if (paused) {
      setScheduling(false);
      schedulingNow = false;
      return;
    }
    const currentParts = parts();
    const bookedIds = new Set(currentParts.map((part) => part.task.id));
    const skipped = new Set(unplaced());
    const skipNow: string[] = [];
    for (const task of stackTasks()) {
      if (bookedIds.has(task.id) || skipped.has(task.id)) continue;
      const state = usedState(currentParts, cells());
      const pieces = piecesFor(task, nowCell(), state, limit(), minPiece(), undefined, nowCell());
      if (!pieces) {
        skipNow.push(task.id);
        continue;
      }
      if (skipNow.length > 0) setUnplaced((current) => [...current, ...skipNow]);
      const made = makeParts(task, pieces, `${task.id}#`);
      const first = made[0];
      if (!first) return;
      const pending: Flight = { id: task.id, key: first.key, rest: made.slice(1) };
      setParts((current) => [...current, first]);
      setFlight(pending);
      return;
    }
    if (skipNow.length > 0) setUnplaced((current) => [...current, ...skipNow]);
    setScheduling(false);
    schedulingNow = false;
    props.onScheduled?.(parts().map((part) => publicPart(part, sessionCount())));
    setLive("Auto-schedule is done");
  }

  function reset(): void {
    clearTimers();
    setScheduling(false);
    schedulingNow = false;
    paused = false;
    setFlight(null);
    setParts(() => bookedParts());
    setUnplaced([]);
    setFresh([]);
    setPicked(null);
    setOver(null);
    setDrag(null);
    setInteracted(false);
    pickedFrom = undefined;
  }

  /* A new task set reseeds the booked week. */
  createEffect(
    () => bookedParts(),
    () => {
      reset();
    },
  );

  const bookedIds = createMemo(() => new Set(parts().map((part) => part.task.id)));
  const remaining = createMemo(
    () =>
      stackTasks().filter((task) => !bookedIds().has(task.id) && !unplaced().includes(task.id))
        .length,
  );
  const hasPlaced = createMemo(() => stackTasks().some((task) => bookedIds().has(task.id)));

  createEffect(
    () => [mode(), autoRun(), scheduling(), hasPlaced(), interacted()] as const,
    ([nextMode, auto, isScheduling, placed, touched]) => {
      if (nextMode !== "auto" || auto === false || isScheduling || placed || touched)
        return undefined;
      const delay = auto === true ? AUTO_MS : auto;
      const id = window.setTimeout(() => {
        if (paused) return;
        schedulingNow = true;
        setScheduling(true);
        scheduleOne();
      }, delay);
      return () => window.clearTimeout(id);
    },
  );

  createEffect(
    () => [loop(), mode(), scheduling(), interacted(), hover(), remaining(), hasPlaced()] as const,
    ([shouldLoop, nextMode, isScheduling, touched, isHover, left, placed]) => {
      if (!shouldLoop || nextMode !== "auto" || isScheduling || touched || isHover)
        return undefined;
      if (left > 0 || !placed) return undefined;
      const id = window.setTimeout(() => reset(), RESET_MS);
      return () => window.clearTimeout(id);
    },
  );

  createEffect(
    () => flight(),
    (fly) => {
      if (!fly) return undefined;
      const node = root;
      const card = node?.querySelector<HTMLElement>(`[data-card="${CSS.escape(fly.id)}"]`);
      const chip = node?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(fly.key)}"]`);
      let done = false;
      let cleanupAnimation: (() => void) | undefined;
      const finish = () => {
        if (done) return;
        done = true;
        setParts((current) => [...current, ...fly.rest]);
        setFresh(fly.rest.map((part) => part.key));
        setFlight(null);
        later(() => scheduleOne(), FOLLOW_MS);
      };
      if (
        !node ||
        !card ||
        !chip ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        const id = later(finish, 120);
        return () => {
          cancelLater(id);
        };
      }
      const rootRect = node.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const chipRect = chip.getBoundingClientRect();
      const flier = document.createElement("div");
      flier.className = "ui-srn__tile ui-srn__flier";
      flier.innerHTML = card.innerHTML;
      node.append(flier);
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
        cleanupAnimation?.();
      };
    },
  );

  createEffect(
    () => [parts(), open()] as const,
    () => {
      const key = focusKey;
      if (!key) return;
      const node = root?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(key)}"]`);
      if (node) {
        focusKey = null;
        node.focus();
      }
    },
  );

  function closeInfoOnOutside(event: globalThis.PointerEvent): void {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(".ui-srn__tile")) return;
    setOpen(null);
  }

  function closeInfoOnEscape(event: globalThis.KeyboardEvent): void {
    if (event.key === "Escape") setOpen(null);
  }

  createEffect(
    () => open(),
    (value) => {
      if (!value) return undefined;
      document.addEventListener("pointerdown", closeInfoOnOutside);
      document.addEventListener("keydown", closeInfoOnEscape);
      return () => {
        document.removeEventListener("pointerdown", closeInfoOnOutside);
        document.removeEventListener("keydown", closeInfoOnEscape);
      };
    },
  );

  onSettled(() => () => {
    clearTimers();
    dragCleanup?.();
  });

  const byCell = createMemo(() => {
    const list = Array.from({ length: cells() }, () => [] as Part[]);
    for (const part of parts()) list[part.cell]?.push(part);
    return list;
  });

  function cellUsed(cell: number): number {
    let sum = 0;
    for (const part of parts()) {
      if (part.cell === cell && part.key !== flight()?.key) sum += part.usage;
    }
    return Math.min(100, (sum / limit()) * 100);
  }

  function fits(cell: number, of: Target | null): boolean {
    if (!of) return false;
    return fitsTarget(parts(), cell, of, cells(), nowCell(), limit(), minPiece(), stackTasks());
  }

  function blockedReason(cell: number, of: Target): string {
    if (of.kind === "card" && cell === of.from) return "it's already here";
    if (cell < nowCell()) return "that session is over";
    const own = of.kind === "card" ? of.key : null;
    const count = byCell()[cell]?.filter((part) => part.key !== own).length ?? 0;
    if (count >= MAX_CARDS) return "it's full";
    return "not enough of its limit left";
  }

  function taskOf(of: Target): ScheduledTask | undefined {
    if (of.kind === "card") return parts().find((part) => part.key === of.key)?.task;
    return stackTasks().find((task) => task.id === of.id);
  }

  function openDetails(el: HTMLElement, of: Target): void {
    const current = open();
    if (current && sameTarget(current.of, of)) {
      setOpen(null);
      return;
    }
    const node = root;
    if (!node) return;
    setInteracted(true);
    const rootRect = node.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    setOpen({
      of,
      left: Math.max(0, Math.min(rect.left - rootRect.left, rootRect.width - INFO_WIDTH)),
      top: rect.bottom - rootRect.top + 6,
    });
  }

  function clearHold(): void {
    setPicked(null);
    pickedFrom = undefined;
  }

  function drop(cell: number, of: Target): void {
    const currentParts = parts();
    if (of.kind === "card") {
      const part = currentParts.find((item) => item.key === of.key);
      if (!part) return;
      const pieces = piecesFor(
        Object.assign({}, part.task, { usage: part.usage }),
        cell,
        usedState(currentParts, cells(), of.key),
        limit(),
        minPiece(),
        "drop",
        nowCell(),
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
      setParts(() => merged.list);
      setFresh(
        merged.made
          .filter((item) => pieces.some((piece) => piece.cell === item.cell))
          .map((item) => item.key),
      );
      props.onMove?.(publicPart(part, sessionCount()), cellSlot(cell, sessionCount()));
      return;
    }
    const task = stackTasks().find((item) => item.id === of.id);
    if (!task || currentParts.some((part) => part.task.id === task.id)) return;
    const pieces = piecesFor(
      task,
      cell,
      usedState(currentParts, cells()),
      limit(),
      minPiece(),
      "drop",
      nowCell(),
    );
    if (!pieces) return;
    const made = makeParts(task, pieces, `${task.id}#`);
    const merged = mergeTaskParts([...currentParts, ...made], task);
    setParts(() => merged.list);
    setFresh(merged.made.map((item) => item.key));
    props.onPlace?.(
      task,
      made.map((part) => publicPart(part, sessionCount())),
    );
  }

  function clearPick(): void {
    clearHold();
    setOver(null);
    setDrag(null);
  }

  function pick(of: Target, el: HTMLElement): void {
    if (schedulingNow) {
      paused = true;
      setMode("manual");
      modeNow = "manual";
    }
    setInteracted(true);
    setOpen(null);
    let aim = Math.max(0, nowCell());
    if (of.kind === "card") {
      aim = of.from;
    } else {
      for (let cell = nowCell(); cell < cells(); cell += 1) {
        if (fits(cell, of)) {
          aim = cell;
          break;
        }
      }
    }
    const next = { of, at: aim };
    pickedFrom = el;
    setPicked(next);
    setOver(null);
    setDrag(null);
    setLive(
      `Picked up ${taskOf(of)?.title ?? "the task"}. Arrow keys choose a session, Space drops it, Escape cancels. ${dayLabel(days(), Math.floor(aim / sessionCount()))}, ${sessions()[aim % sessionCount()]}.`,
    );
  }

  function fitsLabel(next: number, of: Target): string {
    return `${dayLabel(days(), Math.floor(next / sessionCount()))}, ${sessions()[next % sessionCount()]} – ${
      fits(next, of) ? "room to drop" : `can't drop, ${blockedReason(next, of)}`
    }`;
  }

  function pickedKey(event: globalThis.KeyboardEvent): void {
    const livePicked = picked();
    if (!livePicked) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      const step = event.key === "ArrowRight" ? sessionCount() : -sessionCount();
      const next = livePicked.at + step;
      if (next >= 0 && next < cells()) {
        const updated = { of: livePicked.of, at: next };
        setPicked(updated);
        setOver(null);
        setLive(fitsLabel(next, livePicked.of));
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = livePicked.at + step;
      if (next >= 0 && next < cells()) {
        const updated = { of: livePicked.of, at: next };
        setPicked(updated);
        setOver(null);
        setLive(fitsLabel(next, livePicked.of));
      }
    } else if (event.key === " " || event.key === "Enter") {
      if (fits(livePicked.at, livePicked.of)) {
        const label = `${dayLabel(days(), Math.floor(livePicked.at / sessionCount()))}, ${sessions()[livePicked.at % sessionCount()]}`;
        drop(livePicked.at, livePicked.of);
        if (livePicked.of.kind === "card") {
          focusKey = `${taskOf(livePicked.of)?.id}@${livePicked.at}`;
        } else {
          focusKey = `${livePicked.of.id}@${livePicked.at}`;
        }
        setLive(`Moved to ${label}`);
        clearPick();
      } else {
        setLive(`Can't drop here – ${blockedReason(livePicked.at, livePicked.of)}`);
      }
    } else if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") {
        pickedFrom?.focus();
        setLive("Cancelled – it's back where it was");
      }
      clearPick();
      if (event.key === "Tab") return;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  createEffect(
    () => picked(),
    (current) => {
      if (!current) return undefined;
      document.addEventListener("keydown", pickedKey, true);
      return () => document.removeEventListener("keydown", pickedKey, true);
    },
  );

  function onCardKey(
    event: KeyboardEvent & { currentTarget: HTMLElement },
    of: Target,
    movable: boolean,
  ): void {
    if (event.target !== event.currentTarget || picked()) return;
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

  function beginDrag(
    event: PointerEvent & { currentTarget: HTMLElement },
    of: Target,
    movable: boolean,
  ): void {
    if (event.button !== 0) return;
    const node = root;
    if (!node) return;
    dragCleanup?.();
    event.preventDefault();
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const autoHold = of.kind === "task" && schedulingNow && !paused;
    if (autoHold) paused = true;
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
        if (schedulingNow || autoHold) {
          paused = true;
          setMode("manual");
          modeNow = "manual";
        }
        const clone = el.cloneNode(true);
        if (!(clone instanceof HTMLElement)) return;
        ghost = clone;
        ghost.removeAttribute("data-chip");
        ghost.removeAttribute("data-card");
        ghost.classList.add("ui-srn__ghost");
        ghost.style.width = `${rect.width}px`;
        node.append(ghost);
        setInteracted(true);
        setDrag({ of });
        dragging = true;
      }
      if (!ghost) return;
      moveEvent.preventDefault();
      const rootRect = node.getBoundingClientRect();
      ghost.style.transform = `translate(${moveEvent.clientX - rootRect.left - offsetX}px, ${
        moveEvent.clientY - rootRect.top - offsetY
      }px) rotate(-1.5deg)`;
      const hit = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
      const cell = hit?.closest<HTMLElement>("[data-cell]");
      const next =
        cell && node.contains(cell) && cell.dataset.cell !== undefined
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
      dragCleanup = null;
      if (!dragging) {
        if (autoHold && modeNow === "auto" && paused) {
          paused = false;
          if (!schedulingNow && remaining() > 0) {
            schedulingNow = true;
            setScheduling(true);
            scheduleOne();
          }
        }
        if (upEvent) openDetails(el, of);
        return;
      }
      if (ghost) {
        const landed = ghost;
        if (upEvent && lastOver !== null && fits(lastOver, of)) {
          landed.remove();
          drop(lastOver, of);
        } else {
          const rootRect = node.getBoundingClientRect();
          const back = el.getBoundingClientRect();
          if (typeof landed.animate === "function") {
            landed.animate(
              [
                { transform: landed.style.transform },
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
            ).onfinish = () => landed.remove();
          } else {
            landed.remove();
          }
          later(() => landed.remove(), 400);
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
    dragCleanup = () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", onCancel);
      dragCleanup = null;
    };
  }

  function switchMode(next: "auto" | "manual"): void {
    if (next === mode()) return;
    setInteracted(true);
    setMode(next);
    modeNow = next;
    if (next === "auto") {
      paused = false;
      if (!schedulingNow && remaining() > 0) {
        schedulingNow = true;
        setScheduling(true);
        scheduleOne();
      }
      return;
    }
    paused = true;
    clearTimers();
    setScheduling(false);
    schedulingNow = false;
    setFlight(null);
    clearPick();
    setUnplaced([]);
    setFresh([]);
    setParts((current) => current.filter((part) => part.booked || part.manual));
  }

  const total = () =>
    agent() ? props.tasks.filter((task) => task.agent === agent()).length : props.tasks.length;
  const dimmed = (task: ScheduledTask) => Boolean(agent() && task.agent !== agent());
  const stackRemaining = () => stackTasks().filter((task) => !bookedIds().has(task.id)).length;
  const openTarget = () => open()?.of;
  const openTask = () => {
    const target = openTarget();
    return target ? taskOf(target) : undefined;
  };
  const openPart = () => {
    const target = openTarget();
    return target?.kind === "card" ? parts().find((part) => part.key === target.key) : undefined;
  };
  const heldOf = () => picked()?.of ?? drag()?.of ?? null;
  const heldTaskId = () => {
    const held = heldOf();
    return held?.kind === "task" ? held.id : null;
  };
  const heldCardKey = () => {
    const held = heldOf();
    return held?.kind === "card" ? held.key : null;
  };
  const activeDrag = () => drag() !== null;
  const dragTarget = () => drag()?.of ?? null;
  const fitsHere = (cell: number) =>
    dragTarget() !== null &&
    fitsTarget(parts(), cell, dragTarget()!, cells(), nowCell(), limit(), minPiece(), stackTasks());

  const needs = () => {
    const part = openPart();
    const task = openTask();
    if (!task) return "";
    if (part) {
      return part.parts > 1
        ? `Part ${part.part} of ${part.parts} · ${pct((part.usage / limit()) * 100)} of the session`
        : `${pct((part.usage / limit()) * 100)} of the session`;
    }
    const need = usageOf(task) / limit();
    return need > 1
      ? `${pct(need * 100)} · split over ${Math.ceil(need)} sessions`
      : `${pct(need * 100)} of a session`;
  };

  const infoHint = () => {
    const task = openTask();
    if (!task) return "";
    const part = openPart();
    if (part) {
      return part.cell < nowCell()
        ? "This session is over"
        : "Drag it to another session to move it";
    }
    return unplaced().includes(task.id)
      ? "No session has room for it this week"
      : "Drag it into a session to book it";
  };

  return (
    <div
      ref={(node) => {
        root = node;
      }}
      class={cn("ui-srn", props.className)}
      style={withVars({ "--ui-srn-days": dayCount() })}
      data-dragging={drag() ? "true" : undefined}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <p class="ui-srn__sr" aria-live="polite">
        {live()}
      </p>
      <p id={helpId} hidden>
        Enter shows the details. Space picks it up to move it.
      </p>
      <p id={helpPastId} hidden>
        Enter shows the details. This session is over, so it can&apos;t be moved.
      </p>

      <div class="ui-srn__bar">
        <div class="ui-srn__heading">
          <span class="ui-srn__title">{title()}</span>
          {props.note ? <span class="ui-srn__note">{props.note}</span> : null}
        </div>
        <div class="ui-srn__tools">
          {team().length > 0 ? (
            <div
              class="ui-srn__crew"
              data-open={agent() !== null ? "true" : undefined}
              role="group"
              aria-label="Show one agent's tasks"
            >
              <For each={team()} keyed={(member) => member.name}>
                {(member, index) => {
                  const logo = () => member().logo;
                  const mark = (): JSX.Element | null => {
                    const value = logo();
                    return typeof value === "string" && isMarkName(value) ? (
                      <ScheduledMark name={value} />
                    ) : null;
                  };
                  return (
                    <Button
                      unstyled
                      type="button"
                      class="ui-srn__agent"
                      data-on={agent() === member().name ? "true" : undefined}
                      aria-pressed={agent() === member().name ? "true" : "false"}
                      aria-label={member().name}
                      title={agent() === member().name ? undefined : member().name}
                      style={{ "z-index": team().length - index() }}
                      onClick={() => {
                        setInteracted(true);
                        setAgent((current) => (current === member().name ? null : member().name));
                      }}
                    >
                      <span class="ui-srn__agent-logo" aria-hidden="true">
                        {mark() ?? logo() ?? Array.from(member().name.trim())[0]?.toUpperCase()}
                      </span>
                      <span class="ui-srn__agent-name" aria-hidden="true">
                        {member().name}
                      </span>
                    </Button>
                  );
                }}
              </For>
            </div>
          ) : null}
          <span class="ui-srn__total">{`${total()} ${total() === 1 ? "task" : "tasks"}`}</span>
          <div
            class="ui-srn__modes"
            role="radiogroup"
            aria-label="Scheduling"
            tabindex={-1}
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
              const next = mode() === "auto" ? "manual" : "auto";
              switchMode(next);
              event.currentTarget
                .querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)
                ?.focus();
            }}
          >
            <For each={MODES}>
              {(option) => (
                <Button
                  unstyled
                  type="button"
                  role="radio"
                  data-mode={option}
                  aria-checked={mode() === option ? "true" : "false"}
                  tabindex={mode() === option ? 0 : -1}
                  onClick={() => switchMode(option)}
                >
                  {option === "auto" ? (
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
                  ) : null}
                  {option === "auto" ? "Auto" : "Manual"}
                </Button>
              )}
            </For>
          </div>
        </div>
      </div>

      <div class="ui-srn__body">
        <section class="ui-srn__stack" aria-label="To schedule">
          <header class="ui-srn__stack-head">
            <span>To schedule</span>
            <span class="ui-srn__count">{stackRemaining()}</span>
          </header>
          <ul class="ui-srn__cards">
            <For each={stackTasks()} keyed={(task) => task.id}>
              {(task) => {
                const gone = () => bookedIds().has(task().id) || flight()?.id === task().id;
                const held = () => heldTaskId() === task().id;
                const opened = () => {
                  const target = open()?.of;
                  return target?.kind === "task" && target.id === task().id;
                };
                return (
                  <li class="ui-srn__slot" data-gone={gone() ? "true" : undefined}>
                    <div
                      class={cn("ui-srn__tile", "ui-srn__card")}
                      data-card={task().id}
                      data-dim={dimmed(task()) ? "true" : undefined}
                      data-flying={flight()?.id === task().id ? "true" : undefined}
                      data-held={held() ? "true" : undefined}
                      data-movable={gone() ? undefined : "true"}
                      data-open={opened() ? "true" : undefined}
                      tabindex={gone() ? -1 : 0}
                      role="button"
                      aria-describedby={helpId}
                      aria-expanded={opened() ? "true" : "false"}
                      onPointerDown={(event) =>
                        !gone() && beginDrag(event, { kind: "task", id: task().id }, true)
                      }
                      onKeyDown={(event) =>
                        !gone() && onCardKey(event, { kind: "task", id: task().id }, true)
                      }
                    >
                      <TileBody
                        task={task()}
                        part={null}
                        limit={limit()}
                        noRoom={unplaced().includes(task().id)}
                      />
                    </div>
                  </li>
                );
              }}
            </For>
          </ul>
          <p
            class="ui-srn__empty"
            data-show={stackRemaining() === 0 ? "true" : undefined}
            aria-hidden={stackRemaining() > 0 ? "true" : "false"}
          >
            Everything&apos;s scheduled
          </p>
        </section>

        <div class="ui-srn__scroll">
          <div class="ui-srn__week" role="grid" aria-label={title()}>
            <div role="row" class="ui-srn__row ui-srn__row--head">
              <span aria-hidden="true"></span>
              <For each={days()} keyed={(day) => `${dayName(day)}-${dayDate(day) ?? "day"}`}>
                {(day, index) => {
                  const date = () => dayDate(day());
                  return (
                    <span
                      role="columnheader"
                      class="ui-srn__day"
                      data-today={index() === now().day ? "true" : undefined}
                    >
                      {dayName(day())}
                      {date() !== undefined ? (
                        <>
                          {" "}
                          <b>{date()}</b>
                        </>
                      ) : null}
                    </span>
                  );
                }}
              </For>
            </div>
            <For each={sessions()} keyed={(session) => session}>
              {(session, sessionIndex) => (
                <div role="row" class="ui-srn__row">
                  <span role="rowheader" class="ui-srn__time">
                    {session()}
                  </span>
                  <For each={days()} keyed={(day) => `${dayName(day)}-${session()}`}>
                    {(day, dayIndex) => {
                      const cell = () => dayIndex() * sessionCount() + sessionIndex();
                      const cellParts = () => byCell()[cell()] ?? [];
                      const used = () => cellUsed(cell());
                      const shown = () =>
                        cellParts().length > MAX_CARDS ? cellParts().slice(0, 1) : cellParts();
                      const extra = () =>
                        cellParts().length > MAX_CARDS ? cellParts().length - 1 : 0;
                      const past = () => cell() < nowCell();
                      const source = () => {
                        const held = drag();
                        return held !== null && held.of.kind === "card" && held.of.from === cell();
                      };
                      const liveCell = () => activeDrag() && !source();
                      const blocked = () => liveCell() && !fitsHere(cell());
                      const isOverCell = () => liveCell() && over() === cell() && fitsHere(cell());
                      const remainingPct = () => Math.max(0, 100 - used());
                      const why = () =>
                        blocked()
                          ? past()
                            ? "Over"
                            : cellParts().length >= MAX_CARDS || remainingPct() < 1
                              ? "Full"
                              : `Only ${pct(remainingPct())} left`
                          : null;
                      return (
                        <div
                          role="gridcell"
                          class="ui-srn__cell"
                          data-cell={cell()}
                          data-past={past() ? "true" : undefined}
                          data-blocked={blocked() ? "true" : undefined}
                          data-over={isOverCell() ? "true" : undefined}
                          title={`${pct(used())} of the session limit booked`}
                        >
                          <ul class="ui-srn__chips">
                            <For each={shown()} keyed={(part) => `${part.key}:${sessionIndex()}`}>
                              {(part) => {
                                const chipTask = () => part().task;
                                const held = () => heldCardKey() === part().key;
                                const opened = () => {
                                  const target = open()?.of;
                                  return target?.kind === "card" && target.key === part().key;
                                };
                                const movable = createMemo(() => cell() >= nowCell());
                                return (
                                  <li
                                    class={cn("ui-srn__tile", "ui-srn__chip")}
                                    data-chip={part().key}
                                    data-dim={dimmed(chipTask()) ? "true" : undefined}
                                    data-landing={part().key === flight()?.key ? "true" : undefined}
                                    data-fresh={fresh().includes(part().key) ? "true" : undefined}
                                    data-held={held() ? "true" : undefined}
                                    data-movable={movable() ? "true" : undefined}
                                    data-open={opened() ? "true" : undefined}
                                    tabindex={part().key === flight()?.key ? -1 : 0}
                                    role="button"
                                    aria-describedby={movable() ? helpId : helpPastId}
                                    aria-expanded={opened() ? "true" : "false"}
                                    onPointerDown={(event) =>
                                      beginDrag(
                                        event,
                                        {
                                          kind: "card",
                                          key: part().key,
                                          from: cell(),
                                          usage: part().usage,
                                        },
                                        movable(),
                                      )
                                    }
                                    onKeyDown={(event) =>
                                      onCardKey(
                                        event,
                                        {
                                          kind: "card",
                                          key: part().key,
                                          from: cell(),
                                          usage: part().usage,
                                        },
                                        movable(),
                                      )
                                    }
                                    title={`${chipTask().title}${
                                      part().parts > 1
                                        ? ` – part ${part().part} of ${part().parts}`
                                        : ""
                                    } · ${pct((part().usage / limit()) * 100)}`}
                                  >
                                    <TileBody
                                      task={chipTask()}
                                      part={part()}
                                      limit={limit()}
                                      metaTitle
                                    />
                                  </li>
                                );
                              }}
                            </For>
                            {extra() > 0 ? (
                              <li class="ui-srn__more">{`+${extra()} more`}</li>
                            ) : null}
                          </ul>
                          {why() ? (
                            <span class="ui-srn__why" aria-hidden="true">
                              {why()}
                            </span>
                          ) : null}
                          {cell() === nowCell() ? (
                            <span class="ui-srn__now" aria-hidden="true"></span>
                          ) : null}
                          <span class="ui-srn__use" aria-hidden="true">
                            <i style={{ width: `${used()}%` }}></i>
                          </span>
                        </div>
                      );
                    }}
                  </For>
                </div>
              )}
            </For>
          </div>
        </div>
      </div>

      {open() && openTask() ? (
        <div
          class="ui-srn__info"
          role="dialog"
          aria-label={openTask()!.title}
          style={{
            left: `${open()!.left}px`,
            top: `${open()!.top}px`,
            width: `${INFO_WIDTH}px`,
          }}
        >
          <div class="ui-srn__info-head">
            <span class="ui-srn__mark" aria-hidden="true">
              <Mark logo={openTask()!.logo} title={openTask()!.title} />
            </span>
            <span class="ui-srn__info-title">{openTask()!.title}</span>
          </div>
          {openTask()!.detail ? <p class="ui-srn__info-text">{openTask()!.detail}</p> : null}
          <dl class="ui-srn__info-rows">
            {openTask()!.agent ? (
              <>
                <dt>Agent</dt>
                <dd>{openTask()!.agent}</dd>
              </>
            ) : null}
            <dt>Session</dt>
            <dd>
              {openPart()
                ? `${dayLabel(days(), Math.floor(openPart()!.cell / sessionCount()))} · ${
                    sessions()[openPart()!.cell % sessionCount()]
                  }`
                : "Not scheduled yet"}
            </dd>
            <For
              each={(openTask()!.stats ?? []).slice(0, 2)}
              keyed={(stat) => stat.label || stat.glyph}
            >
              {(stat) => {
                const label = () => stat().label || stat().glyph || "";
                return (
                  <>
                    <dt>{label().charAt(0).toUpperCase() + label().slice(1)}</dt>
                    <dd>{formatValue(stat().value)}</dd>
                  </>
                );
              }}
            </For>
            <dt>Needs</dt>
            <dd>{needs()}</dd>
          </dl>
          <p class="ui-srn__info-hint">{infoHint()}</p>
        </div>
      ) : null}
    </div>
  );
}
