import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  For,
  Show,
  Switch,
  Match,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/handoff-swimlanes/handoff-swimlanes.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface SwimLane {
  id: string;
  name: string;
  kind?: "person" | "agent" | "tool";
  role?: string;
  logo?: JSX.Element;
  color?: string;
  description?: string;
}

export interface SwimTask {
  id: string;
  lane: string;
  title: string;
  status?: "queued" | "active" | "waiting" | "done" | "failed" | "skipped";
  kind?: "task" | "gate" | "start" | "end";
  after?: string[];
  duration?: string;
  detail?: string;
}

export interface HandoffSwimlanesProps {
  lanes: SwimLane[];
  tasks: SwimTask[];
  title?: string;
  onSelect?: (task: SwimTask | null) => void;
  onApprove?: (task: SwimTask) => void;
  onReject?: (task: SwimTask) => void;
  className?: string;
}

type NodeKind = "task" | "gate" | "start" | "end";
type NodeStatus = "queued" | "active" | "waiting" | "done" | "failed" | "skipped";
type RunState = "queued" | "active" | "waiting" | "done" | "failed";
type EdgeState = "live" | "done" | "next";

type Vars = JSX.CSSProperties & Record<`--ui-hsc-${string}`, string | number>;

const STATUS_WORD: Record<NodeStatus, string> = {
  queued: "Queued",
  active: "Running",
  waiting: "Waiting",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

const RUN_WORD: Record<RunState, string> = {
  queued: "Not started",
  active: "Running",
  waiting: "Waiting for you",
  done: "Done",
  failed: "Failed",
};

const KIND_WORD: Record<"person" | "agent" | "tool", string> = {
  person: "Person",
  agent: "Agent",
  tool: "Tool",
};

const TASK_WORD: Record<NodeKind, string> = {
  task: "Task",
  gate: "Approval",
  start: "Start",
  end: "End",
};

const LANE_H = 60;
const BOX_BASE = 104;
const TASK_COL = 136;
const GATE_COL = 64;
const START_COL = 30;
const END_COL = 64;
const GATE_W = 26;
const EVENT_W = 18;
const LABEL_W = 112;
const LABEL_MIN = 44;
const NARROW_W = 520;
const INSET = 36;
const SPARE_STEP = 72;
const SHRINK_MAX = 40;
const SHRINK_RATIO = 0.4;
const CORNER = 4;
const SPINE_GAP = 10;
const HEAD = 6;
const HEAD_SPREAD = 3.5;
const LIGHT_STEPS = 8;
const LIGHT_TAIL = 56;
const LIGHT_PAD = 112;
const LIGHT_MS = 300;
const PIXEL_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const PIXEL_KEYS = ["c0", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];
const LIGHT_KEYS = ["l0", "l1", "l2", "l3", "l4", "l5", "l6", "l7"];
const PERSON_BITS = [1, 1, 1, 1, 1, 1, 1, 1, 1];
const SPARE_BITS = [1, 0, 1, 0, 1, 0, 1, 0, 1];
const AGENT_COLORS = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
  "rgba(20, 160, 150, 0.85)",
];

/* Mirror-symmetric three by three marks, hashed from the lane id. */
const markCache = new Map<string, readonly number[]>();

function markBits(lane: SwimLane): readonly number[] {
  const kind = lane.kind ?? "agent";
  if (kind === "person") return PERSON_BITS;
  const cached = markCache.get(lane.id);
  if (cached) return cached;
  let seed = 0;
  for (const character of lane.id) seed = (seed * 31 + character.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round += 1) {
    const six = (seed >> (round % 26)) & 63;
    const bits: number[] = [];
    for (let column = 0; column < 3; column += 1) {
      const bit = (six >> (column * 2)) & 1;
      bits.push(bit, (six >> (column * 2 + 1)) & 1, bit);
    }
    if (bits.filter(Boolean).length >= 5) {
      markCache.set(lane.id, bits);
      return bits;
    }
    seed = (seed * 1_103_515_245 + 12_345) >>> 0;
  }
  markCache.set(lane.id, SPARE_BITS);
  return SPARE_BITS;
}

function laneColor(lanes: SwimLane[]): Map<string, string> {
  const colors = new Map<string, string>();
  let agents = 0;
  for (const lane of lanes) {
    const kind = lane.kind ?? "agent";
    let color = lane.color;
    if (!color) {
      if (kind === "person") color = "var(--ui-hsc-person)";
      else if (kind === "tool") color = "var(--ui-hsc-tool)";
      else {
        color =
          agents === 0
            ? "var(--ui-hsc-blue)"
            : (AGENT_COLORS[(agents - 1) % AGENT_COLORS.length] ?? "var(--ui-hsc-blue)");
        agents += 1;
      }
    }
    colors.set(lane.id, color);
  }
  return colors;
}

function statusOf(task: SwimTask): NodeStatus {
  return task.status ?? ((task.kind ?? "task") === "start" ? "done" : "queued");
}

function columnBase(kind: NodeKind): number {
  if (kind === "gate") return GATE_COL;
  if (kind === "start") return START_COL;
  if (kind === "end") return END_COL;
  return TASK_COL;
}

function nodeBase(kind: NodeKind, box: number): number {
  if (kind === "gate") return GATE_W;
  if (kind === "start" || kind === "end") return EVENT_W;
  return box;
}

interface Graph {
  tasks: SwimTask[];
  deps: Map<string, string[]>;
  children: Map<string, string[]>;
  depth: Map<string, number>;
  columns: number;
}

function buildGraph(lanes: SwimLane[], tasks: SwimTask[]): Graph {
  const laneIds = new Set(lanes.map((lane) => lane.id));
  const retained = tasks.filter(
    (task, index) =>
      laneIds.has(task.lane) && tasks.findIndex((entry) => entry.id === task.id) === index,
  );
  const ids = new Set(retained.map((task) => task.id));
  const deps = new Map<string, string[]>();
  retained.forEach((task, index) => {
    const after = task.after ?? (index > 0 ? [retained[index - 1]?.id ?? ""] : []);
    const parents: string[] = [];
    for (const id of after) {
      if (id === task.id || !ids.has(id) || parents.includes(id)) continue;
      parents.push(id);
    }
    deps.set(task.id, parents);
  });
  const children = new Map<string, string[]>();
  for (const task of retained) children.set(task.id, []);
  for (const task of retained) {
    for (const parent of deps.get(task.id) ?? []) children.get(parent)?.push(task.id);
  }

  const depth = new Map<string, number>();
  const visiting = new Set<string>();
  const walk = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const parents = deps.get(id) ?? [];
    const value = parents.length === 0 ? 0 : Math.max(...parents.map((parent) => walk(parent) + 1));
    visiting.delete(id);
    depth.set(id, value);
    return value;
  };
  for (const task of retained) walk(task.id);
  const columns = retained.length
    ? Math.max(...Array.from(depth.values(), (value) => value + 1))
    : 0;
  return { tasks: retained, deps, children, depth, columns };
}

interface NodeGeom {
  task: SwimTask;
  kind: NodeKind;
  status: NodeStatus;
  col: number;
  lane: number;
  x: number;
  y: number;
  w: number;
}

interface EdgeGeom {
  key: string;
  from: NodeGeom;
  to: NodeGeom;
  d: string;
  head: string;
  state: EdgeState;
}

interface DotGeom {
  key: string;
  from: NodeGeom;
  x: number;
  y: number;
  state: "live" | "done" | "next";
  color: string | undefined;
}

function dotStyle(dot: DotGeom): Vars {
  const style: Vars = { "--ui-hsc-i": dot.from.col };
  if (dot.color) style["--ui-hsc-c"] = dot.color;
  return style;
}

interface Layout {
  nodes: Map<string, NodeGeom>;
  edges: EdgeGeom[];
  dots: DotGeom[];
  order: NodeGeom[];
  width: number;
  height: number;
  boxW: number;
  fit: number;
  label: number;
  narrow: boolean;
}

function routePath(x1: number, y1: number, x2: number, y2: number, columns: number) {
  const tip = x2;
  const base = tip - HEAD;
  if (Math.abs(y1 - y2) < 1) return `M${x1} ${y1}H${base + 1}`;
  const dir = y2 > y1 ? 1 : -1;
  const span = tip - x1;
  const lead = Math.min(span, Math.max(28, span / columns));
  const bend = Math.max(x1 + SPINE_GAP, Math.min(tip - Math.max(18, lead / 2), base - CORNER));
  return [
    `M${x1} ${y1}`,
    `H${bend - CORNER}`,
    `Q${bend} ${y1} ${bend} ${y1 + dir * CORNER}`,
    `V${y2 - dir * CORNER}`,
    `Q${bend} ${y2} ${bend + CORNER} ${y2}`,
    `H${base + 1}`,
  ].join("");
}

function edgeHead(x: number, y: number) {
  return `M${x - HEAD} ${y - HEAD_SPREAD}L${x} ${y}L${x - HEAD} ${y + HEAD_SPREAD}Z`;
}

function edgeState(from: NodeStatus, to: NodeStatus): EdgeState {
  const left = from === "done" || from === "skipped";
  if (left && (to === "active" || to === "waiting")) return "live";
  if (left && to !== "queued") return "done";
  return "next";
}

function computeLayout(
  lanes: SwimLane[],
  graph: Graph,
  colors: Map<string, string>,
  available: number,
): Layout {
  const narrow = available > 0 && available < NARROW_W;
  const label = narrow ? LABEL_MIN : LABEL_W;
  const canvas = available - INSET;
  const columns = graph.columns;
  const laneIndex = new Map(lanes.map((lane, index) => [lane.id, index]));

  const widths = Array.from({ length: columns }, (_, column) =>
    Math.max(
      START_COL,
      ...graph.tasks
        .filter((task) => (graph.depth.get(task.id) ?? 0) === column)
        .map((task) => columnBase(task.kind ?? "task")),
    ),
  );
  const base = label + 8 + widths.reduce((sum, value) => sum + value, 0) + 4;
  const spare =
    columns && canvas - 2 > base ? Math.min(canvas - 2 - base, columns * SPARE_STEP) / columns : 0;
  for (let column = 0; column < columns; column += 1)
    widths[column] = (widths[column] ?? 0) + spare;
  const shrinkable = widths.filter((value) => value >= TASK_COL).length;
  const shrink =
    available && canvas < base && shrinkable
      ? Math.min(SHRINK_MAX, (base - canvas + 2) / shrinkable)
      : 0;
  for (let column = 0; column < columns; column += 1) {
    const value = widths[column] ?? 0;
    if (value >= TASK_COL) widths[column] = value - shrink;
  }
  const boxW = BOX_BASE - shrink * SHRINK_RATIO;
  const starts = widths.map(
    (_, column) => label + 8 + widths.slice(0, column).reduce((sum, value) => sum + value, 0),
  );

  const nodes = new Map<string, NodeGeom>();
  for (const task of graph.tasks) {
    const kind = task.kind ?? "task";
    const col = graph.depth.get(task.id) ?? 0;
    const w = nodeBase(kind, boxW);
    const width = widths[col] ?? w;
    const lane = laneIndex.get(task.lane) ?? 0;
    const start = starts[col] ?? 0;
    const x =
      kind === "start" ? start : kind === "end" ? start + width - w - 2 : start + (width - w) / 2;
    nodes.set(task.id, {
      task,
      kind,
      status: statusOf(task),
      col,
      lane,
      x,
      y: lane * LANE_H + LANE_H / 2,
      w,
    });
  }

  const edges: EdgeGeom[] = [];
  for (const node of nodes.values()) {
    for (const parent of graph.deps.get(node.task.id) ?? []) {
      const from = nodes.get(parent);
      if (!from || from.col >= node.col) continue;
      const d = routePath(from.x + from.w, from.y, node.x - 1, node.y, node.col - from.col);
      edges.push({
        key: `${from.task.id}-${node.task.id}`,
        from,
        to: node,
        d,
        head: edgeHead(node.x - 1, node.y),
        state: edgeState(from.status, node.status),
      });
    }
  }

  const dots = new Map<string, DotGeom>();
  for (const edge of edges) {
    if (edge.from.kind === "start" || edge.from.kind === "gate") continue;
    if (dots.has(edge.from.task.id)) continue;
    const live = edges.find((entry) => entry.from === edge.from && entry.state === "live");
    dots.set(edge.from.task.id, {
      key: edge.from.task.id,
      from: edge.from,
      x: edge.from.x + edge.from.w,
      y: edge.from.y,
      state: live
        ? "live"
        : edge.from.status === "done" || edge.from.status === "skipped"
          ? "done"
          : "next",
      color: live
        ? live.to.status === "waiting"
          ? "var(--ui-hsc-warn)"
          : colors.get(live.to.task.lane)
        : undefined,
    });
  }

  const order = Array.from(nodes.values(), (node) => node).toSorted(
    (left, right) => left.col - right.col || left.lane - right.lane,
  );
  const width = columns
    ? (starts[columns - 1] ?? label + 8) + (widths[columns - 1] ?? 0) + 4
    : Math.max(label + 160, canvas);
  const fit = available && width > canvas ? Math.max(0.4, canvas / width) : 1;
  return {
    nodes,
    edges,
    dots: Array.from(dots.values(), (dot) => dot),
    order,
    width,
    height: lanes.length * LANE_H,
    boxW,
    fit,
    label,
    narrow,
  };
}

function Mark(props: { lane: SwimLane; busy: boolean; color: string }): JSX.Element {
  const bits = createMemo(() => markBits(props.lane));
  return (
    <Show
      when={props.lane.logo}
      fallback={
        <span
          class="ui-hsc__mark"
          data-busy={props.busy && (props.lane.kind ?? "agent") !== "person" ? "" : undefined}
          aria-hidden="true"
          style={withColor(props.color)}
        >
          <For each={PIXEL_KEYS}>
            {(key, index) => (
              <i
                data-on={bits()[index()] ? "" : undefined}
                style={{ "animation-delay": `${PIXEL_DELAY[index()] ?? 0}ms` }}
              />
            )}
          </For>
        </span>
      }
    >
      {(logo) => <span class="ui-hsc__logo">{logo()}</span>}
    </Show>
  );
}

function withColor(color: string): Vars {
  return { "--ui-hsc-c": color };
}

function Glyph(props: { status: NodeStatus }): JSX.Element {
  return (
    <Show when={props.status !== "queued"}>
      <svg
        class="ui-hsc__glyph"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <Switch
          fallback={
            <path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          }
        >
          <Match when={props.status === "done"}>
            <path
              d="M5 12.5 9.5 17 19 7"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </Match>
          <Match when={props.status === "failed"}>
            <path
              d="M17 7 7 17M7 7l10 10"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
            />
          </Match>
          <Match when={props.status === "waiting"}>
            <>
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" />
              <path
                d="M12 7.5V12l3 2"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </>
          </Match>
        </Switch>
      </svg>
    </Show>
  );
}

function CloseIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 6 6 18M6 6l12 12"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  );
}

function ArrowIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-5-5 5 5-5 5"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function Light(props: { d: string; delay: number }): JSX.Element {
  const paths: Array<SVGPathElement | undefined> = [];

  createEffect(
    () => [props.d, props.delay] as const,
    ([_d, delay]) => {
      const elements = paths.filter((path): path is SVGPathElement => path !== undefined);
      if (
        !elements.length ||
        typeof elements[0]?.animate !== "function" ||
        typeof elements[0]?.getTotalLength !== "function" ||
        !window.matchMedia?.("(prefers-reduced-motion: reduce)")
      ) {
        return undefined;
      }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
      let length = 0;
      try {
        length = elements[0].getTotalLength();
      } catch {
        return undefined;
      }
      const duration = Math.max(700, Math.min(1600, length * 6));
      const animations = elements.map((element, index) => {
        const dash = (LIGHT_TAIL * (index + 1)) / LIGHT_STEPS;
        element.style.strokeDasharray = `${dash} ${length + LIGHT_PAD}`;
        return element.animate(
          [{ strokeDashoffset: dash }, { strokeDashoffset: -(length + LIGHT_TAIL) + dash }],
          {
            duration,
            delay,
            endDelay: 700,
            iterations: Number.POSITIVE_INFINITY,
            easing: "cubic-bezier(0.45, 0, 0.3, 1)",
            fill: "both",
          },
        );
      });
      return () => {
        for (const animation of animations) animation.cancel();
      };
      // A new path must be measured again for its dash length.
    },
  );

  return (
    <g class="ui-hsc__light">
      <For each={LIGHT_KEYS}>
        {(key, index) => (
          <path
            ref={(element) => {
              paths[index()] = element;
            }}
            d={props.d}
          />
        )}
      </For>
    </g>
  );
}

interface OpenCard {
  kind: "task" | "lane";
  id: string;
  el: HTMLElement;
  kb: boolean;
}

interface CardProps {
  target: OpenCard;
  nodes: Map<string, NodeGeom>;
  edges: EdgeGeom[];
  lanes: Map<string, SwimLane>;
  colors: Map<string, string>;
  busyLanes: Set<string>;
  boundsRef: Accessor<HTMLElement | undefined>;
  clipRef: Accessor<HTMLDivElement | undefined>;
  onClose: (restore?: boolean) => void;
  onApprove?: (task: SwimTask) => void;
  onReject?: (task: SwimTask) => void;
}

function SwimCard(props: CardProps): JSX.Element {
  let cardEl: HTMLDivElement | undefined;

  const node = createMemo(() =>
    props.target.kind === "task" ? props.nodes.get(props.target.id) : undefined,
  );
  const lane = createMemo(() =>
    props.target.kind === "lane" ? props.lanes.get(props.target.id) : undefined,
  );
  const owner = createMemo(() => {
    const laneEntry = lane();
    const nodeEntry = node();
    return laneEntry ?? (nodeEntry ? props.lanes.get(nodeEntry.task.lane) : undefined);
  });
  const color = () => props.colors.get(owner()?.id ?? "") ?? "var(--ui-hsc-blue)";
  const busy = () => {
    const nodeEntry = node();
    if (nodeEntry) return nodeEntry.status === "active";
    const laneId = owner()?.id;
    return laneId !== undefined && props.busyLanes.has(laneId);
  };
  const rails = createMemo(() =>
    Array.from(props.nodes.values()).filter(
      (entry) => entry.kind === "task" || entry.kind === "gate",
    ),
  );
  const label = () => node()?.task.title ?? owner()?.name ?? "";
  const incoming = createMemo(() => {
    const nodeEntry = node();
    if (!nodeEntry) return [];
    return props.edges.filter((edge) => edge.to.task.id === nodeEntry.task.id);
  });
  const outgoing = createMemo(() => {
    const nodeEntry = node();
    if (!nodeEntry) return [];
    return props.edges.filter((edge) => edge.from.task.id === nodeEntry.task.id);
  });
  const gateReady = () => {
    const nodeEntry = node();
    return (
      nodeEntry !== undefined &&
      nodeEntry.kind === "gate" &&
      nodeEntry.status === "waiting" &&
      (props.onApprove !== undefined || props.onReject !== undefined)
    );
  };
  const owned = createMemo(() => rails().filter((entry) => entry.task.lane === owner()?.id));
  const handedIn = createMemo(
    () =>
      props.edges.filter(
        (edge) => edge.to.task.lane === owner()?.id && edge.from.task.lane !== owner()?.id,
      ).length,
  );
  const handedOn = createMemo(
    () =>
      props.edges.filter(
        (edge) => edge.from.task.lane === owner()?.id && edge.to.task.lane !== owner()?.id,
      ).length,
  );

  createEffect(
    () => [props.target.kb, props.target.kind, props.target.id] as const,
    ([keyboard]) => {
      if (!keyboard) return;
      queueMicrotask(() => {
        const element = cardEl;
        if (!element) return;
        const primary = element.querySelector<HTMLElement>(".ui-hsc__btn--primary");
        const fallback = element.querySelector<HTMLElement>(".ui-hsc__btn");
        (primary ?? fallback)?.focus();
      });
    },
  );

  createEffect(
    () => [props.target.el, props.boundsRef(), props.clipRef(), props.onClose] as const,
    ([anchor, bounds, clip, onClose]) => {
      const element = cardEl;
      if (!element) return undefined;
      if (typeof element.showPopover === "function") {
        try {
          element.showPopover();
        } catch {
          // The card is already in the top layer.
        }
      } else {
        element.style.display = "grid";
      }
      const place = () => {
        const rect = anchor.getBoundingClientRect();
        const clipRect = clip?.getBoundingClientRect();
        if (
          clipRect &&
          clipRect.width > 0 &&
          (rect.right < clipRect.left + 8 || rect.left > clipRect.right - 8)
        ) {
          onClose();
          return;
        }
        const boundsRect = (bounds ?? document.body).getBoundingClientRect();
        const cardW = element.offsetWidth;
        const cardH = element.offsetHeight;
        const leftEdge = Math.max(8, boundsRect.left);
        const rightEdge = Math.min(window.innerWidth - 8, boundsRect.right);
        const centered = Math.min(
          Math.max(rect.left + rect.width / 2 - cardW / 2, leftEdge),
          Math.max(leftEdge, rightEdge - cardW),
        );
        let top = rect.bottom + 8;
        let side = "below";
        if (top + cardH > window.innerHeight - 8 && rect.top - 8 - cardH > 8) {
          top = rect.top - 8 - cardH;
          side = "above";
        }
        element.style.left = `${Math.round(centered)}px`;
        element.style.top = `${Math.round(top)}px`;
        element.dataset.side = side;
      };
      place();
      const observer =
        typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(place);
      observer?.observe(element);
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);
      return () => {
        observer?.disconnect();
        window.removeEventListener("scroll", place, true);
        window.removeEventListener("resize", place);
        try {
          element.hidePopover?.();
        } catch {
          // The card already left the top layer.
        }
      };
    },
  );

  onSettled(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose(true);
    };
    const onPointerDown = (event: PointerEvent) => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element) return;
      if (cardEl?.contains(element) || props.target.el.contains(element)) return;
      if (element.closest(".ui-hsc__node") || element.closest(".ui-hsc__lane-btn")) return;
      props.onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  });

  const who = (items: NodeGeom[]) => {
    const ids = Array.from(new Set(items.map((item) => item.task.lane)));
    return ids.map((id) => {
      const laneEntry = props.lanes.get(id);
      if (!laneEntry) return null;
      return (
        <span class="ui-hsc__card-who">
          <Mark
            lane={laneEntry}
            busy={false}
            color={props.colors.get(id) ?? "var(--ui-hsc-blue)"}
          />
          <span dir="auto">{laneEntry.name}</span>
        </span>
      );
    });
  };

  const cardKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    props.onClose(true);
  };

  const taskBody = (): JSX.Element => (
    <>
      <div class="ui-hsc__card-top">
        <span class="ui-hsc__chip">{TASK_WORD[node()!.kind]}</span>
        {node()!.kind === "task" || node()!.kind === "gate" ? (
          <span class="ui-hsc__chip" data-status={node()!.status}>
            {STATUS_WORD[node()!.status]}
          </span>
        ) : null}
        {node()!.task.duration ? (
          <span class="ui-hsc__card-time">{node()!.task.duration}</span>
        ) : null}
        <Button
          unstyled
          type="button"
          class="ui-hsc__card-close"
          aria-label="Close"
          onClick={() => props.onClose(true)}
        >
          <CloseIcon />
        </Button>
      </div>
      <p class="ui-hsc__card-title" dir="auto">
        {node()!.task.title}
      </p>
      <p class="ui-hsc__card-row">
        <span class="ui-hsc__card-who">
          <Mark lane={owner()!} busy={busy()} color={color()} />
          <span dir="auto">{owner()!.name}</span>
        </span>
        {owner()!.role ? <span class="ui-hsc__card-muted">{owner()!.role}</span> : null}
      </p>
      {node()!.task.detail ? (
        <p class="ui-hsc__card-text" dir="auto">
          {node()!.task.detail}
        </p>
      ) : null}
      {incoming().length || outgoing().length ? (
        <dl class="ui-hsc__card-flow">
          {incoming().length ? (
            <div>
              <dt>From</dt>
              <dd>{who(incoming().map((edge) => edge.from))}</dd>
            </div>
          ) : null}
          {outgoing().length ? (
            <div>
              <dt>
                To <ArrowIcon />
              </dt>
              <dd>{who(outgoing().map((edge) => edge.to))}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {gateReady() ? (
        <div class="ui-hsc__card-actions">
          {props.onReject ? (
            <Button
              unstyled
              type="button"
              class="ui-hsc__btn"
              onClick={() => {
                props.onReject?.(node()!.task);
                props.onClose(true);
              }}
            >
              Reject
            </Button>
          ) : null}
          {props.onApprove ? (
            <Button
              unstyled
              type="button"
              class="ui-hsc__btn ui-hsc__btn--primary"
              onClick={() => {
                props.onApprove?.(node()!.task);
                props.onClose(true);
              }}
            >
              Approve
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );

  const laneBody = (): JSX.Element => (
    <>
      <div class="ui-hsc__card-top">
        <Mark lane={owner()!} busy={busy()} color={color()} />
        <p class="ui-hsc__card-name" dir="auto">
          {owner()!.name}
        </p>
        <Button
          unstyled
          type="button"
          class="ui-hsc__card-close"
          aria-label="Close"
          onClick={() => props.onClose(true)}
        >
          <CloseIcon />
        </Button>
      </div>
      <p class="ui-hsc__card-tags">
        <span class="ui-hsc__chip">{KIND_WORD[owner()!.kind ?? "agent"]}</span>
        {owner()!.role ? <span class="ui-hsc__chip">{owner()!.role}</span> : null}
        {(owner()!.kind ?? "agent") === "person" ? null : (
          <span class="ui-hsc__chip" data-status={busy() ? "active" : undefined}>
            {busy() ? "Working" : "Idle"}
          </span>
        )}
      </p>
      {owner()!.description ? (
        <p class="ui-hsc__card-text" dir="auto">
          {owner()!.description}
        </p>
      ) : null}
      <dl class="ui-hsc__card-stats">
        <div>
          <dt>Tasks</dt>
          <dd>{owned().length}</dd>
        </div>
        <div>
          <dt>Done</dt>
          <dd>{owned().filter((entry) => entry.status === "done").length}</dd>
        </div>
        <div>
          <dt>Handed to it</dt>
          <dd>{handedIn()}</dd>
        </div>
        <div>
          <dt>Handed on</dt>
          <dd>{handedOn()}</dd>
        </div>
      </dl>
    </>
  );

  const isTask = createMemo(() => node() !== undefined);

  return (
    <Show when={owner()}>
      <div
        ref={(element) => {
          cardEl = element;
        }}
        popover="manual"
        role="dialog"
        aria-label={label()}
        class="ui-hsc__card"
        onKeyDown={cardKeyDown}
      >
        {isTask() ? taskBody() : laneBody()}
      </div>
    </Show>
  );
}

export function HandoffSwimlanes(props: HandoffSwimlanesProps): JSX.Element {
  const graph = createMemo(() => buildGraph(props.lanes, props.tasks));
  const colors = createMemo(() => laneColor(props.lanes));
  const laneById = createMemo(() => new Map(props.lanes.map((lane) => [lane.id, lane])));
  let sectionEl: HTMLElement | undefined;
  let scrollEl: HTMLDivElement | undefined;
  const [available, setAvailable] = createSignal(0);
  const [card, setCard] = createSignal<OpenCard | null>(null);
  const title = () => (props.title === undefined ? "Handoffs" : props.title);

  onSettled(() => {
    const element = scrollEl;
    if (!element) return undefined;
    const read = () => setAvailable(() => element.clientWidth);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(read);
    observer?.observe(element);
    read();
    return () => observer?.disconnect();
  });

  const layout = createMemo(() => computeLayout(props.lanes, graph(), colors(), available()));

  const rails = createMemo(() =>
    layout().order.filter((node) => node.kind === "task" || node.kind === "gate"),
  );

  const doneCount = createMemo(
    () => rails().filter((node) => node.status === "done" || node.status === "skipped").length,
  );

  const runState = createMemo<RunState>(() => {
    const list = rails();
    if (list.some((node) => node.status === "failed")) return "failed";
    if (list.some((node) => node.status === "waiting")) return "waiting";
    if (list.some((node) => node.status === "active")) return "active";
    if (list.length > 0 && doneCount() === list.length) return "done";
    return "queued";
  });

  const busyLanes = createMemo(
    () =>
      new Set(
        rails()
          .filter((node) => node.status === "active")
          .map((node) => node.task.lane),
      ),
  );

  const closeCard = (restore?: boolean): void => {
    const current = card();
    if (restore && current) {
      const opener = current.el;
      requestAnimationFrame(() => opener.focus());
    }
    const askedTask = current?.kind === "task";
    setCard(() => null);
    if (askedTask) props.onSelect?.(null);
  };

  const openCard = (
    kind: "task" | "lane",
    id: string,
    element: HTMLElement,
    keyboard: boolean,
  ): void => {
    setCard((current) => {
      if (current && current.kind === kind && current.id === id) return null;
      return { kind, id, el: element, kb: keyboard };
    });
  };

  const taskAt = (id: string) => layout().nodes.get(id)?.task;

  const toggleTask = (id: string, element: HTMLElement, keyboard: boolean): void => {
    const same = card()?.kind === "task" && card()!.id === id;
    openCard("task", id, element, keyboard);
    props.onSelect?.(same ? null : (taskAt(id) ?? null));
  };

  const canvasStyle = createMemo<Vars>(() => {
    const current = layout();
    const style: Vars = {
      width: `${current.width}px`,
      height: `${current.height}px`,
      "--ui-hsc-label": `${current.label}px`,
    };
    if (current.fit < 1) style.zoom = current.fit;
    return style;
  });

  return (
    <section
      ref={(element) => {
        sectionEl = element;
      }}
      class={cn("ui-hsc", props.className)}
      aria-label={title()}
    >
      <div class="ui-hsc__head">
        <b class="ui-hsc__title" dir="auto">
          {title()}
        </b>
        {rails().length ? (
          <span class="ui-hsc__sum">
            <span class="ui-hsc__count">{`${doneCount()} of ${rails().length}`}</span>
            <span class="ui-hsc__state" data-state={runState()} role="status">
              {runState() === "active" ? <span class="ui-hsc__pulse" aria-hidden="true" /> : null}
              {RUN_WORD[runState()]}
            </span>
          </span>
        ) : null}
      </div>
      <div
        class="ui-hsc__scroll"
        ref={(element) => {
          scrollEl = element;
        }}
        data-narrow={layout().narrow ? "" : undefined}
      >
        {props.lanes.length ? (
          <div class="ui-hsc__canvas" style={canvasStyle()}>
            <For each={props.lanes} keyed={(lane) => lane.id}>
              {(lane) => {
                const owned = () => rails().filter((node) => node.task.lane === lane().id);
                return (
                  <div class="ui-hsc__lane" style={{ height: `${LANE_H}px` }}>
                    <Button
                      unstyled
                      type="button"
                      class="ui-hsc__lane-btn"
                      aria-label={`${lane().name}${lane().role ? `, ${lane().role}` : ""} – ${
                        owned().length
                      } ${owned().length === 1 ? "task" : "tasks"}`}
                      aria-expanded={
                        card()?.kind === "lane" && card()!.id === lane().id ? "true" : "false"
                      }
                      onClick={(event) =>
                        openCard("lane", lane().id, event.currentTarget, event.detail === 0)
                      }
                    >
                      <Mark
                        lane={lane()}
                        busy={busyLanes().has(lane().id)}
                        color={colors().get(lane().id) ?? "var(--ui-hsc-blue)"}
                      />
                      {layout().narrow ? null : (
                        <span class="ui-hsc__lane-text">
                          <span class="ui-hsc__lane-name" dir="auto">
                            {lane().name}
                          </span>
                          {lane().role ? (
                            <span class="ui-hsc__lane-role" dir="auto">
                              {lane().role}
                            </span>
                          ) : null}
                        </span>
                      )}
                    </Button>
                  </div>
                );
              }}
            </For>
            {layout().nodes.size ? null : (
              <p class="ui-hsc__empty ui-hsc__empty--over">Nothing to hand over yet</p>
            )}
            <svg
              class="ui-hsc__edges"
              width={layout().width}
              height={layout().height}
              viewBox={`0 0 ${layout().width} ${layout().height}`}
              aria-hidden="true"
            >
              <For each={layout().edges} keyed={(edge) => edge.key}>
                {(edge, index) => (
                  <g
                    class="ui-hsc__edge"
                    data-state={edge().state}
                    style={withVars({
                      "--ui-hsc-c":
                        edge().to.status === "waiting"
                          ? "var(--ui-hsc-warn)"
                          : (colors().get(edge().to.task.lane) ?? "var(--ui-hsc-blue)"),
                      "--ui-hsc-i": edge().from.col,
                    })}
                  >
                    <path d={edge().d} pathLength={1} />
                    <path class="ui-hsc__head" d={edge().head} />
                    {edge().state === "live" ? (
                      <Light d={edge().d} delay={(index() % 3) * LIGHT_MS} />
                    ) : null}
                  </g>
                )}
              </For>
            </svg>
            <svg
              class="ui-hsc__edges ui-hsc__dots"
              width={layout().width}
              height={layout().height}
              viewBox={`0 0 ${layout().width} ${layout().height}`}
              aria-hidden="true"
            >
              <For each={layout().dots} keyed={(dot) => dot.key}>
                {(dot) => (
                  <circle
                    class="ui-hsc__dot"
                    cx={dot().x}
                    cy={dot().y}
                    r={3.25}
                    data-state={dot().state}
                    style={dotStyle(dot())}
                  />
                )}
              </For>
            </svg>
            <For each={layout().order} keyed={(node) => node.task.id}>
              {(node) => {
                const lane = () => laneById().get(node().task.lane);
                const prefix = () =>
                  node().kind === "start" ? "Start – " : node().kind === "end" ? "End – " : "";
                const openTask = () => card()?.kind === "task" && card()!.id === node().task.id;
                const nodeStyle = () => {
                  const vars: Vars = {
                    left: `${node().x}px`,
                    top: `${node().y}px`,
                    "--ui-hsc-c": colors().get(lane()!.id) ?? "var(--ui-hsc-blue)",
                    "--ui-hsc-i": node().col,
                  };
                  if (node().kind === "task") vars.width = `${layout().boxW}px`;
                  return vars;
                };
                return (
                  <Show when={lane()}>
                    <Button
                      unstyled
                      type="button"
                      class="ui-hsc__node"
                      data-kind={node().kind}
                      data-status={node().status}
                      data-open={openTask() ? "" : undefined}
                      aria-expanded={openTask() ? "true" : "false"}
                      aria-label={`${prefix()}${node().task.title} – ${lane()!.name}, ${
                        STATUS_WORD[node().status]
                      }`}
                      style={nodeStyle()}
                      onClick={(event) =>
                        toggleTask(node().task.id, event.currentTarget, event.detail === 0)
                      }
                    >
                      {node().kind === "task" ? (
                        <span class="ui-hsc__box-text" dir="auto">
                          {node().status === "active" ? (
                            <Mark
                              lane={lane()!}
                              busy
                              color={colors().get(lane()!.id) ?? "var(--ui-hsc-blue)"}
                            />
                          ) : (
                            <Glyph status={node().status} />
                          )}
                          {node().task.title}
                        </span>
                      ) : node().kind === "gate" ? (
                        <>
                          <span class="ui-hsc__diamond">
                            <Glyph status={node().status} />
                          </span>
                          <span class="ui-hsc__gate-text" dir="auto">
                            {node().task.title}
                          </span>
                        </>
                      ) : (
                        <span class="ui-hsc__event" />
                      )}
                    </Button>
                  </Show>
                );
              }}
            </For>
          </div>
        ) : (
          <p class="ui-hsc__empty">Nothing to hand over yet</p>
        )}
      </div>
      <Show when={card()}>
        <SwimCard
          target={card()!}
          nodes={layout().nodes}
          edges={layout().edges}
          lanes={laneById()}
          colors={colors()}
          busyLanes={busyLanes()}
          boundsRef={() => sectionEl}
          clipRef={() => scrollEl}
          onClose={closeCard}
          onApprove={props.onApprove}
          onReject={props.onReject}
        />
      </Show>
    </section>
  );
}
