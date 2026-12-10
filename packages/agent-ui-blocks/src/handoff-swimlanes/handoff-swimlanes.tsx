"use client";

import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/handoff-swimlanes/handoff-swimlanes.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface SwimLane {
  id: string;
  name: string;
  kind?: "person" | "agent" | "tool";
  role?: string;
  logo?: ReactNode;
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

type Vars = CSSProperties & Record<`--ui-hsc-${string}`, string | number>;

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

function Mark({ lane, busy, color }: { lane: SwimLane; busy: boolean; color: string }) {
  if (lane.logo) return <span className="ui-hsc__logo">{lane.logo}</span>;
  const bits = markBits(lane);
  return (
    <span
      className="ui-hsc__mark"
      data-busy={busy && (lane.kind ?? "agent") !== "person" ? "" : undefined}
      aria-hidden="true"
      style={{ "--ui-hsc-c": color } as Vars}
    >
      {PIXEL_KEYS.map((key, index) => (
        <i
          key={key}
          data-on={bits[index] ? "" : undefined}
          style={{ animationDelay: `${PIXEL_DELAY[index] ?? 0}ms` }}
        />
      ))}
    </span>
  );
}

function Glyph({ status }: { status: NodeStatus }) {
  if (status === "queued") return null;
  return (
    <svg
      className="ui-hsc__glyph"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      {status === "done" ? (
        <path
          d="M5 12.5 9.5 17 19 7"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : status === "failed" ? (
        <path
          d="M17 7 7 17M7 7l10 10"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : status === "waiting" ? (
        <>
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
          <path
            d="M12 7.5V12l3 2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <path d="M6 12h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-5-5 5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Light({ d, delay }: { d: string; delay: number }) {
  const paths = useRef<Array<SVGPathElement | null>>([]);

  useLayoutEffect(() => {
    const elements = paths.current.filter((path): path is SVGPathElement => path !== null);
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [d, delay]);

  return (
    <g className="ui-hsc__light">
      {LIGHT_KEYS.map((key, index) => (
        <path
          key={key}
          ref={(element) => {
            paths.current[index] = element;
          }}
          d={d}
        />
      ))}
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
  boundsRef: RefObject<HTMLElement | null>;
  clipRef: RefObject<HTMLDivElement | null>;
  onClose: (restore?: boolean) => void;
  onApprove?: (task: SwimTask) => void;
  onReject?: (task: SwimTask) => void;
}

function SwimCard({
  target,
  nodes,
  edges,
  lanes,
  colors,
  busyLanes,
  boundsRef,
  clipRef,
  onClose,
  onApprove,
  onReject,
}: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const anchor = target.el;

  useEffect(() => {
    if (!target.kb) return;
    const element = ref.current;
    if (!element) return;
    const primary = element.querySelector<HTMLElement>(".ui-hsc__btn--primary");
    const fallback = element.querySelector<HTMLElement>(".ui-hsc__btn");
    (primary ?? fallback)?.focus();
  }, [target]);

  useLayoutEffect(() => {
    const element = ref.current;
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
      const clip = clipRef.current?.getBoundingClientRect();
      if (clip && clip.width > 0 && (rect.right < clip.left + 8 || rect.left > clip.right - 8)) {
        onClose();
        return;
      }
      const bounds = (boundsRef.current ?? document.body).getBoundingClientRect();
      const cardW = element.offsetWidth;
      const cardH = element.offsetHeight;
      const leftEdge = Math.max(8, bounds.left);
      const rightEdge = Math.min(window.innerWidth - 8, bounds.right);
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
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(place);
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
  }, [anchor, boundsRef, clipRef, onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose(true);
    };
    const onPointerDown = (event: PointerEvent) => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element) return;
      if (ref.current?.contains(element) || anchor.contains(element)) return;
      if (element.closest(".ui-hsc__node") || element.closest(".ui-hsc__lane-btn")) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [anchor, onClose]);

  const node = target.kind === "task" ? nodes.get(target.id) : undefined;
  const lane = target.kind === "lane" ? lanes.get(target.id) : undefined;
  const owner = lane ?? (node ? lanes.get(node.task.lane) : undefined);
  if (!owner) return null;

  const color = colors.get(owner.id) ?? "var(--ui-hsc-blue)";
  const busy = node ? node.status === "active" : busyLanes.has(owner.id);
  const rails = Array.from(nodes.values()).filter(
    (entry) => entry.kind === "task" || entry.kind === "gate",
  );

  const laneWho = (items: NodeGeom[]) => {
    const ids = Array.from(new Set(items.map((item) => item.task.lane)));
    return ids.map((id) => {
      const laneEntry = lanes.get(id);
      if (!laneEntry) return null;
      return (
        <span key={id} className="ui-hsc__card-who">
          <Mark lane={laneEntry} busy={false} color={colors.get(id) ?? "var(--ui-hsc-blue)"} />
          <span dir="auto">{laneEntry.name}</span>
        </span>
      );
    });
  };

  const cardKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    onClose(true);
  };

  const label = node?.task.title ?? owner.name;
  const incoming = node ? edges.filter((edge) => edge.to.task.id === node.task.id) : [];
  const outgoing = node ? edges.filter((edge) => edge.from.task.id === node.task.id) : [];
  const gateReady =
    node !== undefined &&
    node.kind === "gate" &&
    node.status === "waiting" &&
    (onApprove !== undefined || onReject !== undefined);

  if (node) {
    return (
      <div
        ref={ref}
        popover="manual"
        role="dialog"
        aria-label={label}
        className="ui-hsc__card"
        onKeyDown={cardKeyDown}
      >
        <div className="ui-hsc__card-top">
          <span className="ui-hsc__chip">{TASK_WORD[node.kind]}</span>
          {node.kind === "task" || node.kind === "gate" ? (
            <span className="ui-hsc__chip" data-status={node.status}>
              {STATUS_WORD[node.status]}
            </span>
          ) : null}
          {node.task.duration ? (
            <span className="ui-hsc__card-time">{node.task.duration}</span>
          ) : null}
          <Button
            unstyled
            type="button"
            className="ui-hsc__card-close"
            aria-label="Close"
            onClick={() => onClose(true)}
          >
            <CloseIcon />
          </Button>
        </div>
        <p className="ui-hsc__card-title" dir="auto">
          {node.task.title}
        </p>
        <p className="ui-hsc__card-row">
          <span className="ui-hsc__card-who">
            <Mark lane={owner} busy={busy} color={color} />
            <span dir="auto">{owner.name}</span>
          </span>
          {owner.role ? <span className="ui-hsc__card-muted">{owner.role}</span> : null}
        </p>
        {node.task.detail ? (
          <p className="ui-hsc__card-text" dir="auto">
            {node.task.detail}
          </p>
        ) : null}
        {incoming.length || outgoing.length ? (
          <dl className="ui-hsc__card-flow">
            {incoming.length ? (
              <div>
                <dt>From</dt>
                <dd>{laneWho(incoming.map((edge) => edge.from))}</dd>
              </div>
            ) : null}
            {outgoing.length ? (
              <div>
                <dt>
                  To <ArrowIcon />
                </dt>
                <dd>{laneWho(outgoing.map((edge) => edge.to))}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        {gateReady && node ? (
          <div className="ui-hsc__card-actions">
            {onReject ? (
              <Button
                unstyled
                type="button"
                className="ui-hsc__btn"
                onClick={() => {
                  onReject(node.task);
                  onClose(true);
                }}
              >
                Reject
              </Button>
            ) : null}
            {onApprove ? (
              <Button
                unstyled
                type="button"
                className="ui-hsc__btn ui-hsc__btn--primary"
                onClick={() => {
                  onApprove(node.task);
                  onClose(true);
                }}
              >
                Approve
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  const own = rails.filter((entry) => entry.task.lane === owner.id);
  const handedIn = edges.filter(
    (edge) => edge.to.task.lane === owner.id && edge.from.task.lane !== owner.id,
  ).length;
  const handedOn = edges.filter(
    (edge) => edge.from.task.lane === owner.id && edge.to.task.lane !== owner.id,
  ).length;
  const ownerKind = owner.kind ?? "agent";
  return (
    <div
      ref={ref}
      popover="manual"
      role="dialog"
      aria-label={label}
      className="ui-hsc__card"
      onKeyDown={cardKeyDown}
    >
      <div className="ui-hsc__card-top">
        <Mark lane={owner} busy={busy} color={color} />
        <p className="ui-hsc__card-name" dir="auto">
          {owner.name}
        </p>
        <Button
          unstyled
          type="button"
          className="ui-hsc__card-close"
          aria-label="Close"
          onClick={() => onClose(true)}
        >
          <CloseIcon />
        </Button>
      </div>
      <p className="ui-hsc__card-tags">
        <span className="ui-hsc__chip">{KIND_WORD[ownerKind]}</span>
        {owner.role ? <span className="ui-hsc__chip">{owner.role}</span> : null}
        {ownerKind === "person" ? null : (
          <span className="ui-hsc__chip" data-status={busy ? "active" : undefined}>
            {busy ? "Working" : "Idle"}
          </span>
        )}
      </p>
      {owner.description ? (
        <p className="ui-hsc__card-text" dir="auto">
          {owner.description}
        </p>
      ) : null}
      <dl className="ui-hsc__card-stats">
        <div>
          <dt>Tasks</dt>
          <dd>{own.length}</dd>
        </div>
        <div>
          <dt>Done</dt>
          <dd>{own.filter((entry) => entry.status === "done").length}</dd>
        </div>
        <div>
          <dt>Handed to it</dt>
          <dd>{handedIn}</dd>
        </div>
        <div>
          <dt>Handed on</dt>
          <dd>{handedOn}</dd>
        </div>
      </dl>
    </div>
  );
}

export function HandoffSwimlanes({
  lanes,
  tasks,
  title = "Handoffs",
  onSelect,
  onApprove,
  onReject,
  className,
}: HandoffSwimlanesProps) {
  const graph = useMemo(() => buildGraph(lanes, tasks), [lanes, tasks]);
  const colors = useMemo(() => laneColor(lanes), [lanes]);
  const laneById = useMemo(() => new Map(lanes.map((lane) => [lane.id, lane])), [lanes]);
  const sectionRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  const [card, setCard] = useState<OpenCard | null>(null);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return undefined;
    const read = () => setAvailable(element.clientWidth);
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(read);
    observer?.observe(element);
    read();
    return () => observer?.disconnect();
  }, []);

  const layout = useMemo(
    () => computeLayout(lanes, graph, colors, available),
    [lanes, graph, colors, available],
  );

  const rails = useMemo(
    () => layout.order.filter((node) => node.kind === "task" || node.kind === "gate"),
    [layout.order],
  );
  const doneCount = rails.filter(
    (node) => node.status === "done" || node.status === "skipped",
  ).length;
  const runState = useMemo<RunState>(() => {
    if (rails.some((node) => node.status === "failed")) return "failed";
    if (rails.some((node) => node.status === "waiting")) return "waiting";
    if (rails.some((node) => node.status === "active")) return "active";
    if (rails.length > 0 && doneCount === rails.length) return "done";
    return "queued";
  }, [rails, doneCount]);

  const busyLanes = useMemo(
    () => new Set(rails.filter((node) => node.status === "active").map((node) => node.task.lane)),
    [rails],
  );

  const close = useCallback(
    (restore?: boolean) => {
      if (restore && card) {
        const opener = card.el;
        requestAnimationFrame(() => opener.focus());
      }
      const askedTask = card?.kind === "task";
      setCard(null);
      if (askedTask) onSelect?.(null);
    },
    [card, onSelect],
  );

  const open = useCallback(
    (kind: "task" | "lane", id: string, element: HTMLElement, keyboard: boolean) => {
      setCard((current) => {
        if (current && current.kind === kind && current.id === id) return null;
        return { kind, id, el: element, kb: keyboard };
      });
    },
    [],
  );

  const taskAt = (id: string) => layout.nodes.get(id)?.task;

  const toggleTask = (id: string, element: HTMLElement, keyboard: boolean) => {
    const same = card?.kind === "task" && card.id === id;
    open("task", id, element, keyboard);
    onSelect?.(same ? null : (taskAt(id) ?? null));
  };

  const canvasStyle: Vars = {
    width: layout.width,
    height: layout.height,
    "--ui-hsc-label": `${layout.label}px`,
  };
  if (layout.fit < 1) canvasStyle.zoom = layout.fit;

  return (
    <section ref={sectionRef} className={cn("ui-hsc", className)} aria-label={title}>
      <div className="ui-hsc__head">
        <b className="ui-hsc__title" dir="auto">
          {title}
        </b>
        {rails.length ? (
          <span className="ui-hsc__sum">
            <span className="ui-hsc__count">{`${doneCount} of ${rails.length}`}</span>
            <span className="ui-hsc__state" data-state={runState} role="status">
              {runState === "active" ? <span className="ui-hsc__pulse" aria-hidden="true" /> : null}
              {RUN_WORD[runState]}
            </span>
          </span>
        ) : null}
      </div>
      <div className="ui-hsc__scroll" ref={scrollRef} data-narrow={layout.narrow ? "" : undefined}>
        {lanes.length ? (
          <div className="ui-hsc__canvas" style={canvasStyle}>
            {lanes.map((lane) => {
              const own = rails.filter((node) => node.task.lane === lane.id);
              return (
                <div key={lane.id} className="ui-hsc__lane" style={{ height: LANE_H }}>
                  <Button
                    unstyled
                    type="button"
                    className="ui-hsc__lane-btn"
                    aria-label={`${lane.name}${lane.role ? `, ${lane.role}` : ""} – ${own.length} ${
                      own.length === 1 ? "task" : "tasks"
                    }`}
                    aria-expanded={card?.kind === "lane" && card.id === lane.id}
                    onClick={(event) =>
                      open("lane", lane.id, event.currentTarget, event.detail === 0)
                    }
                  >
                    <Mark
                      lane={lane}
                      busy={busyLanes.has(lane.id)}
                      color={colors.get(lane.id) ?? "var(--ui-hsc-blue)"}
                    />
                    {layout.narrow ? null : (
                      <span className="ui-hsc__lane-text">
                        <span className="ui-hsc__lane-name" dir="auto">
                          {lane.name}
                        </span>
                        {lane.role ? (
                          <span className="ui-hsc__lane-role" dir="auto">
                            {lane.role}
                          </span>
                        ) : null}
                      </span>
                    )}
                  </Button>
                </div>
              );
            })}
            {layout.nodes.size ? null : (
              <p className="ui-hsc__empty ui-hsc__empty--over">Nothing to hand over yet</p>
            )}
            <svg
              className="ui-hsc__edges"
              width={layout.width}
              height={layout.height}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              aria-hidden="true"
            >
              {layout.edges.map((edge, index) => (
                <g
                  key={edge.key}
                  className="ui-hsc__edge"
                  data-state={edge.state}
                  style={
                    {
                      "--ui-hsc-c":
                        edge.to.status === "waiting"
                          ? "var(--ui-hsc-warn)"
                          : (colors.get(edge.to.task.lane) ?? "var(--ui-hsc-blue)"),
                      "--ui-hsc-i": edge.from.col,
                    } as Vars
                  }
                >
                  <path d={edge.d} pathLength={1} />
                  <path className="ui-hsc__head" d={edge.head} />
                  {edge.state === "live" ? (
                    <Light d={edge.d} delay={(index % 3) * LIGHT_MS} />
                  ) : null}
                </g>
              ))}
            </svg>
            <svg
              className="ui-hsc__edges ui-hsc__dots"
              width={layout.width}
              height={layout.height}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              aria-hidden="true"
            >
              {layout.dots.map((dot) => (
                <circle
                  key={dot.key}
                  className="ui-hsc__dot"
                  cx={dot.x}
                  cy={dot.y}
                  r={3.25}
                  data-state={dot.state}
                  style={dotStyle(dot)}
                />
              ))}
            </svg>
            {layout.order.map((node) => {
              const lane = laneById.get(node.task.lane);
              if (!lane) return null;
              const prefix =
                node.kind === "start" ? "Start – " : node.kind === "end" ? "End – " : "";
              const vars: Vars = {
                left: node.x,
                top: node.y,
                "--ui-hsc-c": colors.get(lane.id) ?? "var(--ui-hsc-blue)",
                "--ui-hsc-i": node.col,
              };
              if (node.kind === "task") vars.width = layout.boxW;
              const openTask = card?.kind === "task" && card.id === node.task.id;
              return (
                <Button
                  unstyled
                  key={node.task.id}
                  type="button"
                  className="ui-hsc__node"
                  data-kind={node.kind}
                  data-status={node.status}
                  data-open={openTask ? "" : undefined}
                  aria-expanded={openTask}
                  aria-label={`${prefix}${node.task.title} – ${lane.name}, ${STATUS_WORD[node.status]}`}
                  style={vars}
                  onClick={(event) =>
                    toggleTask(node.task.id, event.currentTarget, event.detail === 0)
                  }
                >
                  {node.kind === "task" ? (
                    <span className="ui-hsc__box-text" dir="auto">
                      {node.status === "active" ? (
                        <Mark
                          lane={lane}
                          busy
                          color={colors.get(lane.id) ?? "var(--ui-hsc-blue)"}
                        />
                      ) : (
                        <Glyph status={node.status} />
                      )}
                      {node.task.title}
                    </span>
                  ) : node.kind === "gate" ? (
                    <>
                      <span className="ui-hsc__diamond">
                        <Glyph status={node.status} />
                      </span>
                      <span className="ui-hsc__gate-text" dir="auto">
                        {node.task.title}
                      </span>
                    </>
                  ) : (
                    <span className="ui-hsc__event" />
                  )}
                </Button>
              );
            })}
          </div>
        ) : (
          <p className="ui-hsc__empty">Nothing to hand over yet</p>
        )}
      </div>
      {card ? (
        <SwimCard
          target={card}
          nodes={layout.nodes}
          edges={layout.edges}
          lanes={laneById}
          colors={colors}
          busyLanes={busyLanes}
          boundsRef={sectionRef}
          clipRef={scrollRef}
          onClose={close}
          onApprove={onApprove}
          onReject={onReject}
        />
      ) : null}
    </section>
  );
}
