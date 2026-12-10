import {
  computed,
  defineComponent,
  h,
  nextTick,
  onMounted,
  onScopeDispose,
  onUpdated,
  ref,
  shallowRef,
  useId,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import {
  ScheduledGlyphIcon,
  ScheduledMark,
  type ScheduledGlyph,
  type ScheduledMarkName,
} from "./scheduled-runs-icons";
import "@danzatsu/agent-ui-core/css/scheduled-runs/scheduled-runs.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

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
  logo?: VNode | string | number | null;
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
  logo?: VNode | string | number | null;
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

function Mark(props: {
  logo?: VNode | string | number | null;
  title: string;
}): VNode | VNode[] | string | null {
  if (typeof props.logo === "string" && isMarkName(props.logo))
    return h(ScheduledMark, { name: props.logo });
  if (props.logo !== undefined && props.logo !== null) return props.logo as VNode;
  const first = Array.from(props.title.trim())[0]?.toUpperCase();
  return first ?? null;
}

function TileStats(props: { task: ScheduledTask; limit: number; part: Part | null }): VNode {
  return h("span", { class: "ui-srn__tile-stats" }, [
    ...(props.task.stats ?? []).slice(0, 2).map((stat) =>
      h(
        "span",
        {
          key: `${stat.label}:${stat.glyph ?? ""}`,
          class: "ui-srn__stat",
          "aria-label": `${stat.value} ${stat.label || stat.glyph || ""}`,
        },
        [stat.glyph ? h(ScheduledGlyphIcon, { glyph: stat.glyph }) : null, formatValue(stat.value)],
      ),
    ),
    h(
      "span",
      { class: "ui-srn__tag" },
      props.part ? pct((props.part.usage / props.limit) * 100) : shareText(props.task, props.limit),
    ),
  ]);
}

function TileBody(props: {
  task: ScheduledTask;
  part: Part | null;
  limit: number;
  noRoom?: boolean;
  metaTitle?: boolean;
}): VNode[] {
  const noUsage = props.noRoom && !Number.isFinite(props.task.usage);
  const meta = props.noRoom
    ? noUsage
      ? "No usage set – can't schedule"
      : "No room this week"
    : [props.task.agent, props.task.detail].filter(Boolean).join(" · ");
  return [
    h("span", { class: "ui-srn__tile-top" }, [
      h("span", { class: "ui-srn__mark", "aria-hidden": "true" }, [
        Mark({ logo: props.task.logo, title: props.task.title }),
      ]),
      h("span", { class: "ui-srn__tile-title", title: props.task.title }, props.task.title),
      props.part && props.part.parts > 1
        ? h("span", { class: "ui-srn__tile-part" }, `${props.part.part}/${props.part.parts}`)
        : null,
    ]),
    h(
      "span",
      {
        class: "ui-srn__tile-meta",
        "data-nope": props.noRoom ? "true" : undefined,
        title: props.metaTitle ? props.task.detail : undefined,
      },
      meta,
    ),
    TileStats({ task: props.task, limit: props.limit, part: props.part }),
  ];
}

function sameTarget(a: Target, b: Target): boolean {
  if (a.kind === "card" && b.kind === "card") return a.key === b.key;
  return a.kind === "task" && b.kind === "task" && a.id === b.id;
}

export const ScheduledRuns = defineComponent({
  name: "ScheduledRuns",
  inheritAttrs: false,
  props: {
    tasks: { type: Array as PropType<ScheduledTask[]>, required: true },
    days: {
      type: Array as PropType<(string | { name: string; date?: string })[]>,
      default: () => DEFAULT_DAYS,
    },
    sessions: { type: Array as PropType<string[]>, default: () => DEFAULT_SESSIONS },
    now: { type: Object as PropType<SessionSlot>, default: () => START_SLOT },
    limit: { type: Number, default: 100 },
    minPiece: { type: Number, default: 15 },
    agents: { type: Array as PropType<ScheduledAgent[]>, default: undefined },
    defaultMode: { type: String as PropType<"auto" | "manual">, default: "auto" },
    autoRun: { type: [Boolean, Number] as PropType<boolean | number>, default: false },
    loop: { type: Boolean, default: false },
    title: { type: String, default: "This week" },
    note: { type: String, default: undefined },
    onScheduled: {
      type: Function as PropType<(parts: ScheduledPart[]) => void>,
      default: undefined,
    },
    onPlace: {
      type: Function as PropType<(task: ScheduledTask, parts: ScheduledPart[]) => void>,
      default: undefined,
    },
    onMove: {
      type: Function as PropType<(part: ScheduledPart, to: SessionSlot) => void>,
      default: undefined,
    },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId();
    const helpId = `${uid}-help`;
    const helpPastId = `${uid}-help-past`;
    const sessionCount = computed(() => props.sessions.length);
    const dayCount = computed(() => props.days.length);
    const cells = computed(() => dayCount.value * sessionCount.value);
    const nowCell = computed(() => Math.max(0, cellIndex(props.now, sessionCount.value)));

    const bookedParts = computed<Part[]>(() => {
      const state: CellState = {
        used: Array<number>(cells.value).fill(0),
        count: Array<number>(cells.value).fill(0),
      };
      const list: Part[] = [];
      for (const task of props.tasks) {
        const at = task.at;
        if (!at) continue;
        const cell = cellIndex(at, sessionCount.value);
        if (cell < 0 || cell >= cells.value) continue;
        const pieces = piecesFor(task, cell, state, props.limit, props.minPiece, "booked");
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

    const stackTasks = computed(() => props.tasks.filter((task) => !task.at));
    const team = computed<ScheduledAgent[]>(() => {
      if (props.agents) return props.agents;
      const names = [
        ...new Set(
          props.tasks.map((task) => task.agent).filter((name): name is string => Boolean(name)),
        ),
      ];
      return names.map((name) => ({ name }));
    });

    const parts = ref<Part[]>(bookedParts.value);
    const unplaced = ref<string[]>([]);
    const flight = ref<Flight | null>(null);
    const scheduling = ref(false);
    const fresh = ref<string[]>([]);
    const drag = ref<DragState | null>(null);
    const over = ref<number | null>(null);
    const interacted = ref(false);
    const hover = ref(false);
    const mode = ref<"auto" | "manual">(props.defaultMode);
    const agent = ref<string | null>(null);
    const open = ref<{ of: Target; left: number; top: number } | null>(null);
    const picked = ref<{ of: Target; at: number } | null>(null);
    const live = ref("");

    const rootRef = ref<HTMLDivElement | null>(null);
    const timers = new Set<number>();
    let paused = false;
    let pickedFrom: HTMLElement | null = null;
    let focusKey: string | null = null;
    let dragCleanup: (() => void) | null = null;
    let scheduleRef: () => void = () => {};

    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    };
    const cancelLater = (id: number) => {
      window.clearTimeout(id);
      timers.delete(id);
    };
    const clearTimers = () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
    };

    const scheduleOne = () => {
      if (paused) {
        scheduling.value = false;
        return;
      }
      const currentParts = parts.value;
      const bookedIds = new Set(currentParts.map((part) => part.task.id));
      const skipped = new Set(unplaced.value);
      const skipNow: string[] = [];
      for (const task of stackTasks.value) {
        if (bookedIds.has(task.id) || skipped.has(task.id)) continue;
        const state = usedState(currentParts, cells.value);
        const pieces = piecesFor(
          task,
          nowCell.value,
          state,
          props.limit,
          props.minPiece,
          undefined,
          nowCell.value,
        );
        if (!pieces) {
          skipNow.push(task.id);
          continue;
        }
        if (skipNow.length > 0) {
          unplaced.value = [...unplaced.value, ...skipNow];
        }
        const made = makeParts(task, pieces, `${task.id}#`);
        const first = made[0];
        if (!first) return;
        const pending: Flight = { id: task.id, key: first.key, rest: made.slice(1) };
        parts.value = [...parts.value, first];
        flight.value = pending;
        return;
      }
      if (skipNow.length > 0) {
        unplaced.value = [...unplaced.value, ...skipNow];
      }
      scheduling.value = false;
      props.onScheduled?.(parts.value.map((part) => publicPart(part, sessionCount.value)));
      live.value = "Auto-schedule is done";
    };

    watch(
      () => scheduleOne,
      () => {
        scheduleRef = scheduleOne;
      },
      { immediate: true },
    );

    const reset = () => {
      clearTimers();
      scheduling.value = false;
      paused = false;
      flight.value = null;
      parts.value = bookedParts.value;
      unplaced.value = [];
      fresh.value = [];
      picked.value = null;
      over.value = null;
      drag.value = null;
      interacted.value = false;
    };

    watch(bookedParts, reset, { immediate: true, flush: "post" });

    const bookedIds = computed(() => new Set(parts.value.map((part) => part.task.id)));
    const remaining = computed(
      () =>
        stackTasks.value.filter(
          (task) => !bookedIds.value.has(task.id) && !unplaced.value.includes(task.id),
        ).length,
    );
    const hasPlaced = computed(() => stackTasks.value.some((task) => bookedIds.value.has(task.id)));

    watch(
      () =>
        [mode.value, props.autoRun, scheduling.value, hasPlaced.value, interacted.value] as const,
      (_, __, onCleanup) => {
        if (
          mode.value !== "auto" ||
          props.autoRun === false ||
          scheduling.value ||
          hasPlaced.value ||
          interacted.value
        )
          return;
        const delay = props.autoRun === true ? AUTO_MS : props.autoRun;
        const id = window.setTimeout(() => {
          if (paused) return;
          scheduling.value = true;
          scheduleRef();
        }, delay);
        onCleanup(() => window.clearTimeout(id));
      },
      { flush: "post", immediate: true },
    );

    watch(
      () =>
        [
          props.loop,
          mode.value,
          scheduling.value,
          interacted.value,
          hover.value,
          remaining.value,
          hasPlaced.value,
        ] as const,
      (_, __, onCleanup) => {
        if (
          !props.loop ||
          mode.value !== "auto" ||
          scheduling.value ||
          interacted.value ||
          hover.value
        )
          return;
        if (remaining.value > 0 || !hasPlaced.value) return;
        const id = window.setTimeout(() => reset(), RESET_MS);
        onCleanup(() => window.clearTimeout(id));
      },
      { flush: "post", immediate: true },
    );

    watch(
      flight,
      (current, _, onCleanup) => {
        if (!current) return;
        const root = rootRef.value;
        const card = root?.querySelector<HTMLElement>(`[data-card="${CSS.escape(current.id)}"]`);
        const chip = root?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(current.key)}"]`);
        let done = false;
        let cleanupAnimation = () => {};
        let fallbackId: number | undefined;
        const finish = () => {
          if (done) return;
          done = true;
          parts.value = [...parts.value, ...current.rest];
          fresh.value = current.rest.map((part) => part.key);
          flight.value = null;
          later(() => scheduleRef(), FOLLOW_MS);
        };
        if (
          !root ||
          !card ||
          !chip ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          const id = later(finish, 120);
          fallbackId = id;
          onCleanup(() => {
            cancelLater(id);
          });
          return;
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
          fallbackId = id;
          onCleanup(() => {
            cancelLater(id);
          });
          return;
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
        fallbackId = later(finish, FLIGHT_FALLBACK_MS);
        cleanupAnimation = () => {
          animation.cancel();
          flier.remove();
          if (fallbackId !== undefined) cancelLater(fallbackId);
        };
        onCleanup(() => {
          done = true;
          cleanupAnimation();
        });
      },
      { flush: "post" },
    );

    const focusChip = () => {
      const key = focusKey;
      if (!key) return;
      const node = rootRef.value?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(key)}"]`);
      if (node) {
        focusKey = null;
        node.focus();
      }
    };
    onUpdated(focusChip);
    onMounted(focusChip);

    watch(
      open,
      (value, _, onCleanup) => {
        if (!value) return;
        const onDown = (event: PointerEvent) => {
          const target = event.target instanceof Element ? event.target : null;
          if (target?.closest(".ui-srn__tile")) return;
          open.value = null;
        };
        const onKey = (event: KeyboardEvent) => {
          if (event.key === "Escape") open.value = null;
        };
        document.addEventListener("pointerdown", onDown);
        document.addEventListener("keydown", onKey);
        onCleanup(() => {
          document.removeEventListener("pointerdown", onDown);
          document.removeEventListener("keydown", onKey);
        });
      },
      { flush: "post" },
    );

    onScopeDispose(() => {
      clearTimers();
      dragCleanup?.();
    });

    const byCell = computed(() => {
      const list = Array.from({ length: cells.value }, () => [] as Part[]);
      for (const part of parts.value) list[part.cell]?.push(part);
      return list;
    });

    const cellUsed = (cell: number) => {
      let sum = 0;
      for (const part of parts.value) {
        if (part.cell === cell && part.key !== flight.value?.key) sum += part.usage;
      }
      return Math.min(100, (sum / props.limit) * 100);
    };

    const fits = (cell: number, of: Target | null): boolean => {
      if (!of) return false;
      return fitsTarget(
        parts.value,
        cell,
        of,
        cells.value,
        nowCell.value,
        props.limit,
        props.minPiece,
        stackTasks.value,
      );
    };

    const blockedReason = (cell: number, of: Target): string => {
      if (of.kind === "card" && cell === of.from) return "it's already here";
      if (cell < nowCell.value) return "that session is over";
      const own = of.kind === "card" ? of.key : null;
      const count = byCell.value[cell]?.filter((part) => part.key !== own).length ?? 0;
      if (count >= MAX_CARDS) return "it's full";
      return "not enough of its limit left";
    };

    const taskOf = (of: Target): ScheduledTask | undefined => {
      if (of.kind === "card") return parts.value.find((part) => part.key === of.key)?.task;
      return stackTasks.value.find((task) => task.id === of.id);
    };

    const openDetails = (el: HTMLElement, of: Target) => {
      if (open.value && sameTarget(open.value.of, of)) {
        open.value = null;
        return;
      }
      const root = rootRef.value;
      if (!root) return;
      interacted.value = true;
      const rootRect = root.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      open.value = {
        of,
        left: Math.max(0, Math.min(rect.left - rootRect.left, rootRect.width - INFO_WIDTH)),
        top: rect.bottom - rootRect.top + 6,
      };
    };

    const clearHold = () => {
      picked.value = null;
      pickedFrom = null;
    };

    const drop = (cell: number, of: Target) => {
      const currentParts = parts.value;
      if (of.kind === "card") {
        const part = currentParts.find((item) => item.key === of.key);
        if (!part) return;
        const pieces = piecesFor(
          Object.assign({}, part.task, { usage: part.usage }),
          cell,
          usedState(currentParts, cells.value, of.key),
          props.limit,
          props.minPiece,
          "drop",
          nowCell.value,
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
        parts.value = merged.list;
        fresh.value = merged.made
          .filter((item) => pieces.some((piece) => piece.cell === item.cell))
          .map((item) => item.key);
        props.onMove?.(publicPart(part, sessionCount.value), cellSlot(cell, sessionCount.value));
        return;
      }
      const task = stackTasks.value.find((item) => item.id === of.id);
      if (!task || currentParts.some((part) => part.task.id === task.id)) return;
      const pieces = piecesFor(
        task,
        cell,
        usedState(currentParts, cells.value),
        props.limit,
        props.minPiece,
        "drop",
        nowCell.value,
      );
      if (!pieces) return;
      const made = makeParts(task, pieces, `${task.id}#`);
      const merged = mergeTaskParts([...currentParts, ...made], task);
      parts.value = merged.list;
      fresh.value = merged.made.map((item) => item.key);
      props.onPlace?.(
        task,
        made.map((part) => publicPart(part, sessionCount.value)),
      );
    };

    const clearPick = () => {
      clearHold();
      over.value = null;
      drag.value = null;
    };

    const pick = (of: Target, el: HTMLElement) => {
      if (scheduling.value) {
        paused = true;
        mode.value = "manual";
      }
      interacted.value = true;
      open.value = null;
      let aim = Math.max(0, nowCell.value);
      if (of.kind === "card") {
        aim = of.from;
      } else {
        for (let cell = nowCell.value; cell < cells.value; cell += 1) {
          if (fits(cell, of)) {
            aim = cell;
            break;
          }
        }
      }
      const next = { of, at: aim };
      picked.value = next;
      pickedFrom = el;
      over.value = null;
      drag.value = null;
      live.value = `Picked up ${taskOf(of)?.title ?? "the task"}. Arrow keys choose a session, Space drops it, Escape cancels. ${dayLabel(props.days, Math.floor(aim / sessionCount.value))}, ${props.sessions[aim % sessionCount.value]}.`;
    };

    watch(
      picked,
      (value, _, onCleanup) => {
        if (!value) return;
        const onKey = (event: KeyboardEvent) => {
          const current = picked.value;
          if (!current) return;
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            const step = event.key === "ArrowRight" ? sessionCount.value : -sessionCount.value;
            const next = current.at + step;
            if (next >= 0 && next < cells.value) {
              const updated = { of: current.of, at: next };
              picked.value = updated;
              over.value = null;
              live.value = `${dayLabel(props.days, Math.floor(next / sessionCount.value))}, ${
                props.sessions[next % sessionCount.value]
              } – ${
                fits(next, current.of)
                  ? "room to drop"
                  : `can't drop, ${blockedReason(next, current.of)}`
              }`;
            }
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            const step = event.key === "ArrowDown" ? 1 : -1;
            const next = current.at + step;
            if (next >= 0 && next < cells.value) {
              const updated = { of: current.of, at: next };
              picked.value = updated;
              over.value = null;
              live.value = `${dayLabel(props.days, Math.floor(next / sessionCount.value))}, ${
                props.sessions[next % sessionCount.value]
              } – ${
                fits(next, current.of)
                  ? "room to drop"
                  : `can't drop, ${blockedReason(next, current.of)}`
              }`;
            }
          } else if (event.key === " " || event.key === "Enter") {
            if (fits(current.at, current.of)) {
              const label = `${dayLabel(props.days, Math.floor(current.at / sessionCount.value))}, ${
                props.sessions[current.at % sessionCount.value]
              }`;
              drop(current.at, current.of);
              if (current.of.kind === "card") {
                focusKey = `${taskOf(current.of)?.id}@${current.at}`;
              } else {
                focusKey = `${current.of.id}@${current.at}`;
              }
              live.value = `Moved to ${label}`;
              clearPick();
            } else {
              live.value = `Can't drop here – ${blockedReason(current.at, current.of)}`;
            }
          } else if (event.key === "Escape" || event.key === "Tab") {
            if (event.key === "Escape") {
              pickedFrom?.focus();
              live.value = "Cancelled – it's back where it was";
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
        onCleanup(() => document.removeEventListener("keydown", onKey, true));
      },
      { flush: "post" },
    );

    const onCardKey = (event: KeyboardEvent, of: Target, movable: boolean) => {
      if (event.target !== event.currentTarget || picked.value) return;
      if (event.key === "Enter") {
        event.preventDefault();
        openDetails(event.currentTarget as HTMLElement, of);
        return;
      }
      if (event.key === " " && movable) {
        event.preventDefault();
        pick(of, event.currentTarget as HTMLElement);
      }
    };

    const beginDrag = (event: PointerEvent, of: Target, movable: boolean) => {
      if (event.button !== 0) return;
      const root = rootRef.value;
      if (!root) return;
      dragCleanup?.();
      event.preventDefault();
      const el = event.currentTarget as HTMLElement;
      const rect = el.getBoundingClientRect();
      const autoHold = of.kind === "task" && scheduling.value && !paused;
      if (autoHold) paused = true;
      const startX = event.clientX;
      const startY = event.clientY;
      const offsetX = event.clientX - rect.left;
      const offsetY = event.clientY - rect.top;
      let ghost: HTMLElement | null = null;
      let dragging = false;
      let lastOver: number | null = null;

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (!dragging) {
          if (
            !movable ||
            Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < HOLD_PX
          ) {
            return;
          }
          open.value = null;
          if (scheduling.value || autoHold) {
            paused = true;
            mode.value = "manual";
          }
          const clone = el.cloneNode(true);
          if (!(clone instanceof HTMLElement)) return;
          ghost = clone;
          ghost.removeAttribute("data-chip");
          ghost.removeAttribute("data-card");
          ghost.classList.add("ui-srn__ghost");
          ghost.style.width = `${rect.width}px`;
          root.append(ghost);
          interacted.value = true;
          drag.value = { of };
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
        over.value = next;
      };

      const finish = (upEvent: PointerEvent | null) => {
        document.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerup", onUp);
        document.removeEventListener("pointercancel", onCancel);
        document.removeEventListener("keydown", onEscape);
        window.removeEventListener("blur", onCancel);
        dragCleanup = null;
        if (!dragging) {
          if (autoHold && mode.value === "auto" && paused) {
            paused = false;
            if (!scheduling.value && remaining.value > 0) {
              scheduling.value = true;
              scheduleRef();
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
        drag.value = null;
        over.value = null;
        clearPick();
      };

      const onUp = (upEvent: PointerEvent) => finish(upEvent);
      const onCancel = () => finish(null);
      const onEscape = (keyEvent: KeyboardEvent) => {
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
    };

    const switchMode = (next: "auto" | "manual") => {
      if (next === mode.value) return;
      interacted.value = true;
      mode.value = next;
      if (next === "auto") {
        paused = false;
        if (!scheduling.value && remaining.value > 0) {
          scheduling.value = true;
          scheduleRef();
        }
        return;
      }
      paused = true;
      clearTimers();
      scheduling.value = false;
      flight.value = null;
      clearPick();
      unplaced.value = [];
      fresh.value = [];
      parts.value = parts.value.filter((part) => part.booked || part.manual);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const now = props.now;
      const total = agent.value
        ? props.tasks.filter((task) => task.agent === agent.value).length
        : props.tasks.length;
      const dimmed = (task: ScheduledTask) => Boolean(agent.value && task.agent !== agent.value);
      const stackRemaining = stackTasks.value.filter(
        (task) => !bookedIds.value.has(task.id),
      ).length;
      const openTarget = open.value?.of;
      const openTask = openTarget ? taskOf(openTarget) : undefined;
      const openPart =
        openTarget?.kind === "card"
          ? parts.value.find((part) => part.key === openTarget.key)
          : undefined;
      const heldOf = picked.value?.of ?? drag.value?.of ?? null;
      const heldTaskId = heldOf?.kind === "task" ? heldOf.id : null;
      const heldCardKey = heldOf?.kind === "card" ? heldOf.key : null;
      const activeDrag = drag.value !== null;
      const dragTarget = drag.value?.of ?? null;
      const fitsHere = (cell: number) =>
        dragTarget !== null &&
        fitsTarget(
          parts.value,
          cell,
          dragTarget,
          cells.value,
          nowCell.value,
          props.limit,
          props.minPiece,
          stackTasks.value,
        );

      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-srn", props.className, attrClass as string | undefined),
          style: { "--ui-srn-days": dayCount.value } as StyleVars,
          "data-dragging": drag.value ? "true" : undefined,
          onPointerenter: () => {
            hover.value = true;
          },
          onPointerleave: () => {
            hover.value = false;
          },
        },
        [
          h("p", { class: "ui-srn__sr", "aria-live": "polite" }, live.value),
          h(
            "p",
            { id: helpId, hidden: true },
            "Enter shows the details. Space picks it up to move it.",
          ),
          h(
            "p",
            { id: helpPastId, hidden: true },
            "Enter shows the details. This session is over, so it can't be moved.",
          ),
          h("div", { class: "ui-srn__bar" }, [
            h("div", { class: "ui-srn__heading" }, [
              h("span", { class: "ui-srn__title" }, props.title),
              props.note ? h("span", { class: "ui-srn__note" }, props.note) : null,
            ]),
            h("div", { class: "ui-srn__tools" }, [
              team.value.length > 0
                ? h(
                    "div",
                    {
                      class: "ui-srn__crew",
                      "data-open": agent.value !== null ? "true" : undefined,
                      role: "group",
                      "aria-label": "Show one agent's tasks",
                    },
                    team.value.map((member, index) =>
                      h(
                        Button,
                        {
                          unstyled: true,
                          key: member.name,
                          type: "button",
                          className: "ui-srn__agent",
                          "data-on": agent.value === member.name ? "true" : undefined,
                          "aria-pressed": agent.value === member.name,
                          "aria-label": member.name,
                          title: agent.value === member.name ? undefined : member.name,
                          style: { zIndex: team.value.length - index },
                          onClick: () => {
                            interacted.value = true;
                            agent.value = agent.value === member.name ? null : member.name;
                          },
                        },
                        () => [
                          h("span", { class: "ui-srn__agent-logo", "aria-hidden": "true" }, [
                            typeof member.logo === "string" && isMarkName(member.logo)
                              ? h(ScheduledMark, { name: member.logo })
                              : (member.logo ?? Array.from(member.name.trim())[0]?.toUpperCase()),
                          ]),
                          h(
                            "span",
                            { class: "ui-srn__agent-name", "aria-hidden": "true" },
                            member.name,
                          ),
                        ],
                      ),
                    ),
                  )
                : null,
              h("span", { class: "ui-srn__total" }, `${total} ${total === 1 ? "task" : "tasks"}`),
              h(
                "div",
                {
                  class: "ui-srn__modes",
                  role: "radiogroup",
                  "aria-label": "Scheduling",
                  tabIndex: -1,
                  onKeydown: (event: KeyboardEvent) => {
                    if (
                      event.key !== "ArrowLeft" &&
                      event.key !== "ArrowRight" &&
                      event.key !== "ArrowUp" &&
                      event.key !== "ArrowDown"
                    ) {
                      return;
                    }
                    event.preventDefault();
                    const next = mode.value === "auto" ? "manual" : "auto";
                    switchMode(next);
                    (event.currentTarget as HTMLElement)
                      .querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)
                      ?.focus();
                  },
                },
                MODES.map((option) =>
                  h(
                    Button,
                    {
                      unstyled: true,
                      key: option,
                      type: "button",
                      role: "radio",
                      "data-mode": option,
                      "aria-checked": mode.value === option,
                      tabIndex: mode.value === option ? 0 : -1,
                      onClick: () => switchMode(option),
                    },
                    () => [
                      option === "auto"
                        ? h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
                            h("path", {
                              d: "M8 1.75c.3 2.9 1.35 3.95 4.25 4.25C9.35 6.3 8.3 7.35 8 10.25 7.7 7.35 6.65 6.3 3.75 6 6.65 5.7 7.7 4.65 8 1.75Z",
                              fill: "currentColor",
                            }),
                            h("path", {
                              d: "M12.25 9.5c.15 1.3.6 1.75 1.9 1.9-1.3.15-1.75.6-1.9 1.9-.15-1.3-.6-1.75-1.9-1.9 1.3-.15 1.75-.6 1.9-1.9Z",
                              fill: "currentColor",
                            }),
                          ])
                        : null,
                      option === "auto" ? "Auto" : "Manual",
                    ],
                  ),
                ),
              ),
            ]),
          ]),
          h("div", { class: "ui-srn__body" }, [
            h("section", { class: "ui-srn__stack", "aria-label": "To schedule" }, [
              h("header", { class: "ui-srn__stack-head" }, [
                h("span", null, "To schedule"),
                h("span", { class: "ui-srn__count" }, stackRemaining),
              ]),
              h("ul", { class: "ui-srn__cards" }, [
                ...stackTasks.value.map((task) => {
                  const gone = bookedIds.value.has(task.id) || flight.value?.id === task.id;
                  const held = heldTaskId === task.id;
                  const opened = open.value?.of.kind === "task" && open.value.of.id === task.id;
                  return h(
                    "li",
                    { key: task.id, class: "ui-srn__slot", "data-gone": gone ? "true" : undefined },
                    [
                      h(
                        "div",
                        {
                          class: cn("ui-srn__tile", "ui-srn__card"),
                          "data-card": task.id,
                          "data-dim": dimmed(task) ? "true" : undefined,
                          "data-flying": flight.value?.id === task.id ? "true" : undefined,
                          "data-held": held ? "true" : undefined,
                          "data-movable": gone ? undefined : "true",
                          "data-open": opened ? "true" : undefined,
                          tabIndex: gone ? -1 : 0,
                          role: "button",
                          "aria-describedby": helpId,
                          "aria-expanded": opened,
                          onPointerdown: (event: PointerEvent) => {
                            if (!gone) beginDrag(event, { kind: "task", id: task.id }, true);
                          },
                          onKeydown: (event: KeyboardEvent) => {
                            if (!gone) onCardKey(event, { kind: "task", id: task.id }, true);
                          },
                        },
                        TileBody({
                          task,
                          part: null,
                          limit: props.limit,
                          noRoom: unplaced.value.includes(task.id),
                        }),
                      ),
                    ],
                  );
                }),
              ]),
              h(
                "p",
                {
                  class: "ui-srn__empty",
                  "data-show": stackRemaining === 0 ? "true" : undefined,
                  "aria-hidden": stackRemaining > 0,
                },
                "Everything's scheduled",
              ),
            ]),
            h("div", { class: "ui-srn__scroll" }, [
              h("div", { class: "ui-srn__week", role: "grid", "aria-label": props.title }, [
                h("div", { role: "row", class: "ui-srn__row ui-srn__row--head" }, [
                  h("span", { "aria-hidden": "true" }),
                  ...props.days.map((day, index) => {
                    const date = dayDate(day);
                    return h(
                      "span",
                      {
                        key: `${dayName(day)}-${date ?? "day"}`,
                        role: "columnheader",
                        class: "ui-srn__day",
                        "data-today": index === now.day ? "true" : undefined,
                      },
                      [dayName(day), date !== undefined ? [" ", h("b", null, date)] : null],
                    );
                  }),
                ]),
                ...props.sessions.map((session, sessionIndex) =>
                  h("div", { key: session, role: "row", class: "ui-srn__row" }, [
                    h("span", { role: "rowheader", class: "ui-srn__time" }, session),
                    ...props.days.map((day, dayIndex) => {
                      const cell = dayIndex * sessionCount.value + sessionIndex;
                      const cellParts = byCell.value[cell] ?? [];
                      const used = cellUsed(cell);
                      const shown =
                        cellParts.length > MAX_CARDS ? cellParts.slice(0, 1) : cellParts;
                      const extra = cellParts.length > MAX_CARDS ? cellParts.length - 1 : 0;
                      const past = cell < nowCell.value;
                      const source = drag.value?.of.kind === "card" && drag.value.of.from === cell;
                      const liveCell = activeDrag && !source;
                      const blocked = liveCell && !fitsHere(cell);
                      const isOver = liveCell && over.value === cell && fitsHere(cell);
                      const remainingPct = Math.max(0, 100 - used);
                      const why = blocked
                        ? past
                          ? "Over"
                          : cellParts.length >= MAX_CARDS || remainingPct < 1
                            ? "Full"
                            : `Only ${pct(remainingPct)} left`
                        : null;
                      return h(
                        "div",
                        {
                          key: `${dayName(day)}-${session}`,
                          role: "gridcell",
                          class: "ui-srn__cell",
                          "data-cell": cell,
                          "data-past": past ? "true" : undefined,
                          "data-blocked": blocked ? "true" : undefined,
                          "data-over": isOver ? "true" : undefined,
                          title: `${pct(used)} of the session limit booked`,
                        },
                        [
                          h("ul", { class: "ui-srn__chips" }, [
                            ...shown.map((part) => {
                              const chipTask = part.task;
                              const heldChip = heldCardKey === part.key;
                              const openedChip =
                                open.value?.of.kind === "card" && open.value.of.key === part.key;
                              const movable = cell >= nowCell.value;
                              return h(
                                "li",
                                {
                                  key: `${part.key}:${sessionIndex}`,
                                  class: cn("ui-srn__tile", "ui-srn__chip"),
                                  "data-chip": part.key,
                                  "data-dim": dimmed(chipTask) ? "true" : undefined,
                                  "data-landing":
                                    part.key === flight.value?.key ? "true" : undefined,
                                  "data-fresh": fresh.value.includes(part.key) ? "true" : undefined,
                                  "data-held": heldChip ? "true" : undefined,
                                  "data-movable": movable ? "true" : undefined,
                                  "data-open": openedChip ? "true" : undefined,
                                  tabIndex: part.key === flight.value?.key ? -1 : 0,
                                  role: "button",
                                  "aria-describedby": movable ? helpId : helpPastId,
                                  "aria-expanded": openedChip,
                                  onPointerdown: (event: PointerEvent) =>
                                    beginDrag(
                                      event,
                                      {
                                        kind: "card",
                                        key: part.key,
                                        from: cell,
                                        usage: part.usage,
                                      },
                                      movable,
                                    ),
                                  onKeydown: (event: KeyboardEvent) =>
                                    onCardKey(
                                      event,
                                      {
                                        kind: "card",
                                        key: part.key,
                                        from: cell,
                                        usage: part.usage,
                                      },
                                      movable,
                                    ),
                                  title: `${chipTask.title}${
                                    part.parts > 1 ? ` – part ${part.part} of ${part.parts}` : ""
                                  } · ${pct((part.usage / props.limit) * 100)}`,
                                },
                                TileBody({
                                  task: chipTask,
                                  part,
                                  limit: props.limit,
                                  metaTitle: true,
                                }),
                              );
                            }),
                            extra > 0 ? h("li", { class: "ui-srn__more" }, `+${extra} more`) : null,
                          ]),
                          why
                            ? h("span", { class: "ui-srn__why", "aria-hidden": "true" }, why)
                            : null,
                          cell === nowCell.value
                            ? h("span", { class: "ui-srn__now", "aria-hidden": "true" })
                            : null,
                          h("span", { class: "ui-srn__use", "aria-hidden": "true" }, [
                            h("i", { style: { width: `${used}%` } }),
                          ]),
                        ],
                      );
                    }),
                  ]),
                ),
              ]),
            ]),
          ]),
          open.value && openTask
            ? h(
                "div",
                {
                  class: "ui-srn__info",
                  role: "dialog",
                  "aria-label": openTask.title,
                  style: { left: open.value.left, top: open.value.top, width: INFO_WIDTH },
                },
                [
                  h("div", { class: "ui-srn__info-head" }, [
                    h("span", { class: "ui-srn__mark", "aria-hidden": "true" }, [
                      Mark({ logo: openTask.logo, title: openTask.title }),
                    ]),
                    h("span", { class: "ui-srn__info-title" }, openTask.title),
                  ]),
                  openTask.detail ? h("p", { class: "ui-srn__info-text" }, openTask.detail) : null,
                  h("dl", { class: "ui-srn__info-rows" }, [
                    ...(openTask.agent
                      ? [h("dt", null, "Agent"), h("dd", null, openTask.agent)]
                      : []),
                    h("dt", null, "Session"),
                    h(
                      "dd",
                      null,
                      openPart
                        ? `${dayLabel(props.days, Math.floor(openPart.cell / sessionCount.value))} · ${
                            props.sessions[openPart.cell % sessionCount.value]
                          }`
                        : "Not scheduled yet",
                    ),
                    ...(openTask.stats ?? []).slice(0, 2).flatMap((stat) => {
                      const label = stat.label || stat.glyph || "";
                      return [
                        h(
                          "dt",
                          { key: `k-${label}` },
                          label.charAt(0).toUpperCase() + label.slice(1),
                        ),
                        h("dd", { key: `v-${label}` }, formatValue(stat.value)),
                      ];
                    }),
                    h("dt", null, "Needs"),
                    h(
                      "dd",
                      null,
                      openPart
                        ? openPart.parts > 1
                          ? `Part ${openPart.part} of ${openPart.parts} · ${pct(
                              (openPart.usage / props.limit) * 100,
                            )} of the session`
                          : `${pct((openPart.usage / props.limit) * 100)} of the session`
                        : (() => {
                            const need = usageOf(openTask) / props.limit;
                            return need > 1
                              ? `${pct(need * 100)} · split over ${Math.ceil(need)} sessions`
                              : `${pct(need * 100)} of a session`;
                          })(),
                    ),
                  ]),
                  h(
                    "p",
                    { class: "ui-srn__info-hint" },
                    openPart
                      ? openPart.cell < nowCell.value
                        ? "This session is over"
                        : "Drag it to another session to move it"
                      : unplaced.value.includes(openTask.id)
                        ? "No session has room for it this week"
                        : "Drag it into a session to book it",
                  ),
                ],
              )
            : null,
        ],
      );
    };
  },
});
