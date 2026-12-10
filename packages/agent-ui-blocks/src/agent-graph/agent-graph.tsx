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
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { renderCostDefault, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-graph/agent-graph.css";
import { Button } from "@danzatsu/agent-ui/button";

export type GraphKind = "agent" | "tool" | "user";
export type GraphStatus = "idle" | "working" | "waiting" | "error" | "done";
export type GraphCallStatus = "pending" | "ok" | "error";

export interface GraphNode {
  id: string;
  name: string;
  kind: GraphKind;
  short?: string;
  icon?: ReactNode;
  detail?: string;
  status?: GraphStatus;
  doing?: string;
  cost?: number;
  lead?: boolean;
}

export interface GraphCall {
  id: string;
  from: string;
  to: string;
  at: number;
  status?: GraphCallStatus;
  label?: string;
  ms?: number;
}

export interface AgentGraphProps {
  nodes: GraphNode[];
  calls?: GraphCall[];
  edges?: [string, string][];
  now?: number;
  heatWindow?: number;
  onSelect?: (node: GraphNode | null) => void;
  height?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const NO_CALLS: GraphCall[] = [];
const NO_EDGES: [string, string][] = [];
const MINUTE = 60_000;
const PULSE_MIN = 520;
const PULSE_MAX = 1200;
const RIPPLE_MS = 720;
const LIVE_MS = 900;
const ERROR_MS = 1500;
const SPRING = 49;
const DAMPING = 14;
const STATUS_WORD: Record<GraphStatus, string> = {
  idle: "Idle",
  working: "Working",
  waiting: "Needs you",
  error: "Error",
  done: "Done",
};

interface Point {
  x: number;
  y: number;
}

interface Placed {
  node: GraphNode;
  x: number;
  y: number;
  d: number;
  ring: number;
  above: boolean;
}

const TAU = Math.PI * 2;
const SIZES = {
  wide: { lead: 56, agent: 46, tool: 34, user: 34 },
  narrow: { lead: 42, agent: 34, tool: 28, user: 28 },
} as const;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Circular mean of ring fractions, returned in [0, 1). */
function meanAngle(fractions: number[]): number {
  let sin = 0;
  let cos = 0;
  for (const fraction of fractions) {
    sin += Math.sin(fraction * TAU);
    cos += Math.cos(fraction * TAU);
  }
  return (((Math.atan2(sin, cos) / TAU) % 1) + 1) % 1;
}

/** Maps a ring fraction to a point on the ellipse, spaced evenly by arc length from the top. */
function arcOf(
  centerX: number,
  centerY: number,
  rx: number,
  ry: number,
): (fraction: number) => Point {
  const steps = 240;
  const lengths: number[] = [0];
  let px = centerX;
  let py = centerY - ry;
  for (let step = 1; step <= steps; step += 1) {
    const angle = -Math.PI / 2 + (step / steps) * TAU;
    const x = centerX + rx * Math.cos(angle);
    const y = centerY + ry * Math.sin(angle);
    lengths.push((lengths[step - 1] ?? 0) + Math.hypot(x - px, y - py));
    px = x;
    py = y;
  }
  const total = lengths[steps] || 1;
  return (fraction: number) => {
    const target = (((fraction % 1) + 1) % 1) * total;
    let step = 1;
    while (step < steps && (lengths[step] ?? 0) < target) step += 1;
    const span = (lengths[step] ?? 0) - (lengths[step - 1] ?? 0) || 1;
    const part = (target - (lengths[step - 1] ?? 0)) / span;
    const angle = -Math.PI / 2 + ((step - 1 + part) / steps) * TAU;
    return { x: centerX + rx * Math.cos(angle), y: centerY + ry * Math.sin(angle) };
  };
}

interface Route {
  d: string;
  length: number;
  points: Point[];
}

interface Pulse {
  key: string;
  from: string;
  to: string;
  kind?: "req" | "res" | "ask" | "askres" | "err";
  start: number;
  dur: number;
  thenStatus?: GraphCallStatus;
  el?: SVGGElement;
  glow?: SVGPathElement;
  streak?: SVGPathElement;
  gradient?: SVGLinearGradientElement;
  live?: boolean;
}

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Drawn {
  x: number;
  y: number;
  ring: number;
}

interface Ripple {
  node: string;
  kind: Pulse["kind"];
  start: number;
  el?: SVGRectElement;
}

interface Flash {
  el: SVGPathElement;
  attr: "data-live" | "data-error";
  until: number;
}

interface Animation {
  bodies: Map<string, Body>;
  drawn: Map<string, Drawn>;
  rings: Map<string, number>;
  routes: Map<string, Route>;
  pulses: Pulse[];
  ripples: Ripple[];
  flashes: Flash[];
  live: Map<string, number>;
  readyAt: number;
  routeSig: string;
}

interface Layout {
  placed: Map<string, Placed>;
  midX: number;
  cy: number;
  width: number;
  height: number;
  rx: number;
  ry: number;
  ix: number;
  iy: number;
  lead: GraphNode | null;
  agents: GraphNode[];
  outer: GraphNode[];
  drawer: Map<string, number>;
  draw: Map<string, number>;
  narrow: boolean;
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

type Turn = "v" | "h" | "vh" | "hv";

function curveOf(a: Point, b: Point, turn: Turn): Route {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const radius = Math.min(8, Math.abs(dx), Math.abs(dy));
  if (Math.abs(dx) < 1 || Math.abs(dy) < 1 || radius < 0.5) {
    const points = [a, b];
    return {
      d: `M${honor(a.x)} ${honor(a.y)}L${honor(b.x)} ${honor(b.y)}`,
      length: distance(a, b),
      points,
    };
  }
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const corner = turn === "vh" ? { x: a.x, y: b.y } : { x: b.x, y: a.y };
  const entry =
    turn === "vh"
      ? { x: corner.x, y: corner.y - sy * radius }
      : { x: corner.x - sx * radius, y: corner.y };
  const exit =
    turn === "vh"
      ? { x: corner.x + sx * radius, y: corner.y }
      : { x: corner.x, y: corner.y + sy * radius };
  const points: Point[] = [a, entry];
  for (let step = 1; step <= 6; step += 1) {
    const at = step / 6;
    const rest = 1 - at;
    points.push({
      x: rest * rest * entry.x + 2 * rest * at * corner.x + at * at * exit.x,
      y: rest * rest * entry.y + 2 * rest * at * corner.y + at * at * exit.y,
    });
  }
  points.push(b);
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const prev = points[index - 1];
    const next = points[index];
    if (prev && next) length += distance(prev, next);
  }
  const d =
    `M${honor(a.x)} ${honor(a.y)}` +
    `L${honor(entry.x)} ${honor(entry.y)}` +
    `Q${honor(corner.x)} ${honor(corner.y)} ${honor(exit.x)} ${honor(exit.y)}` +
    `L${honor(b.x)} ${honor(b.y)}`;
  return { d, length, points };
}

interface Plan {
  key: string;
  p: Drawn;
  q: Drawn;
  turn: Turn;
  op: number;
  oq: number;
}

interface BucketEnd {
  plan: Plan;
  end: "p" | "q";
  order: number;
}

function planRoutes(
  pairs: [string, string][],
  drawn: Map<string, Drawn>,
  sizeOf: (id: string) => number,
  center: Point,
  clearance: number,
): Map<string, Route> {
  const plans: Plan[] = [];
  const buckets = new Map<string, BucketEnd[]>();
  const bucket = (id: string, side: string, entry: BucketEnd) => {
    const key = `${id}:${side}`;
    const list = buckets.get(key) ?? [];
    list.push(entry);
    buckets.set(key, list);
  };
  const collisions = (points: Point[], exclude: string[]) => {
    let count = 0;
    for (const [id, node] of drawn) {
      if (exclude.includes(id)) continue;
      const radius = sizeOf(id) / 2 + 6;
      for (let index = 1; index < points.length; index += 1) {
        const prev = points[index - 1];
        const next = points[index];
        if (!prev || !next) continue;
        if (
          Math.min(prev.x, next.x) - radius < node.x &&
          node.x < Math.max(prev.x, next.x) + radius &&
          Math.min(prev.y, next.y) - radius < node.y &&
          node.y < Math.max(prev.y, next.y) + radius
        ) {
          count += 1;
        }
      }
    }
    return count;
  };

  for (const [fromId, toId] of pairs) {
    const from = drawn.get(fromId);
    const to = drawn.get(toId);
    if (!from || !to) continue;
    const innerFirst = from.ring < to.ring || (from.ring === to.ring && fromId < toId);
    const p = innerFirst ? from : to;
    const q = innerFirst ? to : from;
    const pId = innerFirst ? fromId : toId;
    const qId = innerFirst ? toId : fromId;
    const key = edgeKeyOf(fromId, toId);
    let turn: Turn;
    if (Math.abs(q.x - p.x) < 1) {
      turn = "v";
    } else if (Math.abs(q.y - p.y) < 1) {
      turn = "h";
    } else {
      const outward =
        Math.sign(q.x - p.x) === Math.sign(p.x - center.x) || Math.abs(p.x - center.x) < 1;
      const first: Turn = p.ring === 0 ? "vh" : p.ring === q.ring || outward ? "hv" : "vh";
      const other: Turn = first === "vh" ? "hv" : "vh";
      const candidates = (candidate: Turn): Point[] => [
        { x: p.x, y: p.y },
        candidate === "vh" ? { x: p.x, y: q.y } : { x: q.x, y: p.y },
        { x: q.x, y: q.y },
      ];
      turn =
        collisions(candidates(first), [pId, qId]) > collisions(candidates(other), [pId, qId])
          ? other
          : first;
    }
    const plan: Plan = { key, p, q, turn, op: 0, oq: 0 };
    plans.push(plan);
    const vertical = turn === "v" || turn === "vh";
    const horizontal = turn === "v" || turn === "hv";
    const along = Math.abs(vertical ? q.y - p.y : q.x - p.x);
    const across = Math.abs(vertical ? q.x - p.x : q.y - p.y);
    const pOrder = turn === "v" || turn === "h" ? 0 : Math.sign(vertical ? q.x - p.x : q.y - p.y);
    const qOrder = turn === "v" || turn === "h" ? 0 : Math.sign(horizontal ? p.x - q.x : p.y - q.y);
    bucket(pId, vertical ? (q.y > p.y ? "bottom" : "top") : q.x > p.x ? "right" : "left", {
      plan,
      end: "p",
      order: pOrder * (1e5 - along),
    });
    bucket(qId, horizontal ? (p.y > q.y ? "bottom" : "top") : p.x > q.x ? "right" : "left", {
      plan,
      end: "q",
      order: qOrder * (1e5 - across),
    });
  }

  for (const [key, list] of buckets) {
    if (list.length < 2) continue;
    const id = key.slice(0, key.lastIndexOf(":"));
    const size = sizeOf(id);
    const gap = Math.min(clearance, (size * 0.6) / (list.length - 1));
    list.sort((a, b) => a.order - b.order);
    list.forEach((entry, index) => {
      const offset = (index - (list.length - 1) / 2) * gap;
      if (entry.end === "p") entry.plan.op = offset;
      else entry.plan.oq = offset;
    });
  }

  const routes = new Map<string, Route>();
  for (const plan of plans) {
    const { p, q, turn, op, oq } = plan;
    if (turn === "v") {
      const x = p.x + (op || oq);
      routes.set(plan.key, curveOf({ x, y: p.y }, { x, y: q.y }, "vh"));
    } else if (turn === "h") {
      const y = p.y + (op || oq);
      routes.set(plan.key, curveOf({ x: p.x, y }, { x: q.x, y }, "hv"));
    } else if (turn === "vh") {
      routes.set(plan.key, curveOf({ x: p.x + op, y: p.y }, { x: q.x, y: q.y + oq }, "vh"));
    } else {
      routes.set(plan.key, curveOf({ x: p.x, y: p.y + op }, { x: q.x + oq, y: q.y }, "hv"));
    }
  }
  return routes;
}

function focusEntry(route: Route, at: number): Point {
  let left = Math.max(0, Math.min(route.length, at));
  for (let index = 1; index < route.points.length; index += 1) {
    const from = route.points[index - 1];
    const to = route.points[index];
    if (!from || !to) continue;
    const length = distance(from, to);
    if (left <= length || index === route.points.length - 1) {
      const t = length === 0 ? 0 : Math.min(1, left / length);
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
    left -= length;
  }
  return route.points.at(-1) ?? { x: 0, y: 0 };
}

function initialsOf(value: string): string {
  const words = value.trim().split(/\s+/);
  const [first, second] = words;
  if (first && second) return `${first[0] ?? ""}${second[0] ?? ""}`.toUpperCase();
  return value.slice(0, 2).toUpperCase();
}

const callWord = (count: number) => `${count} call${count === 1 ? "" : "s"} in the last minute`;

function nodeTitleOf(node: GraphNode): string {
  return [node.name, node.detail].filter(Boolean).join(" · ");
}

const kindWord = (node: GraphNode) => (node.kind === "user" ? "you" : node.kind);

const edgeKeyOf = (from: string, to: string) => {
  const sorted = [from, to].toSorted();
  return `${sorted[0]}>${sorted[1]}`;
};

const honor = (value: number) => Math.round(value * 10) / 10;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof matchMedia !== "function") return undefined;
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

const ClockIcon = (
  <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
    <circle cx="5" cy="5" r="3.9" stroke="currentColor" strokeWidth="1.1" />
    <path d="M5 2.9v2.3l1.5 1" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

const FailIcon = (
  <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
    <path d="M5 2.2v3.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <circle cx="5" cy="7.7" r="0.75" fill="currentColor" />
  </svg>
);

const DoneIcon = (
  <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
    <path
      d="M2.4 5.2 4 6.8l3.6-3.8"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CloseIcon = (
  <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" width="12" height="12">
    <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const ArrowIcon = (
  <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" width="12" height="12">
    <path
      d="M2.5 6h7M7 3.5 9.5 6 7 8.5"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SpinnerIcon = (
  <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" width="11" height="11">
    <circle cx="6" cy="6" r="4.4" stroke="currentColor" strokeWidth="1.2" opacity="0.25" />
    <path
      d="M6 1.6A4.4 4.4 0 0 1 10.4 6"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

const USER_MARK_PATH =
  "M106.447 67.3367C106.447 69.7104 104.523 71.6348 102.149 71.6348H75.928C73.5542 71.6348 71.6299 73.5591 71.6299 75.9329V102.16C71.6299 104.534 69.7056 106.458 67.3318 106.458H35.8198C35.8185 106.458 35.8174 106.459 35.8174 106.46C35.8174 106.462 35.8163 106.463 35.8149 106.463H4.29811C1.92433 106.463 0 104.539 0 102.165V39.1262C0 36.7525 1.92433 34.8281 4.29811 34.8281H30.5193C32.8931 34.8281 34.8174 32.9038 34.8174 30.53V4.29812C34.8174 1.92433 36.7417 0 39.1155 0H102.149C104.523 0 106.447 1.92433 106.447 4.29811V67.3367ZM35.8174 66.3425C35.8174 68.7163 37.7417 70.6406 40.1155 70.6406H66.3318C68.7056 70.6406 70.6299 68.7163 70.6299 66.3425V40.1155C70.6299 37.7417 68.7056 35.8174 66.3318 35.8174H40.1155C37.7417 35.8174 35.8174 37.7417 35.8174 40.1155V66.3425Z";

const UserMark = (
  <svg
    viewBox="0 0 107 107"
    fill="currentColor"
    aria-hidden="true"
    style={{ width: "38%", height: "38%" }}
  >
    <path d={USER_MARK_PATH} />
  </svg>
);

type GraphVars = CSSProperties & Record<`--${string}`, string | number>;

export function AgentGraph({
  nodes,
  calls = NO_CALLS,
  edges = NO_EDGES,
  now,
  onSelect,
  height,
  renderCost = renderCostDefault,
  title = "Agent graph",
  className,
}: AgentGraphProps) {
  const uid = `agg-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const cardId = `${uid}-card`;
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Placed[]>([]);
  const leavingRef = useRef<Placed[]>([]);
  const [enter, setEnter] = useState<Map<string, number>>(new Map());
  const entered = useRef(false);
  const pulseReady = useRef(false);
  const seenCalls = useRef(new Map<string, GraphCallStatus | undefined>());
  const previous = useRef(new Map<string, Placed>());
  const discRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const nodeRefs = useRef(new Map<string, HTMLDivElement | null>());
  const edgeRefs = useRef(new Map<string, SVGPathElement | null>());
  const pulseLayer = useRef<SVGGElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef<Layout | null>(null);
  const kindsRef = useRef(new Map<string, GraphKind>());
  const linksRef = useRef(new Map<string, [string, string]>());
  const reducedRef = useRef(false);
  const animRef = useRef<Animation>({
    bodies: new Map(),
    drawn: new Map(),
    rings: new Map(),
    routes: new Map(),
    pulses: [],
    ripples: [],
    flashes: [],
    live: new Map(),
    readyAt: 0,
    routeSig: "",
  });
  const clock = useNow(now === undefined, now);
  const reduced = usePrefersReducedMotion();

  const measured = useCallback((element: HTMLDivElement | null) => {
    rootRef.current = element;
    if (!element) return undefined;
    if (element.clientWidth > 0) setWidth(element.clientWidth);
    const observer = new ResizeObserver(() => {
      if (element.clientWidth > 0) setWidth(element.clientWidth);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const narrow = width < 520;
  const ready = width > 0;
  const box =
    height ?? Math.round(narrow ? clamp(width * 1.7, 380, 640) : clamp(width * 0.6, 360, 520)) + 32;

  const layout = useMemo(() => {
    const agents = nodes.filter((node) => node.kind === "agent");
    const lead = agents.find((node) => node.lead) ?? agents[0] ?? null;
    const rest = agents.filter((node) => node !== lead);
    const outer = nodes.filter((node) => node.kind !== "agent");
    const safeWidth = Math.max(90, width);
    const sizes = narrow ? SIZES.narrow : SIZES.wide;
    const radius = sizes.tool / 2;
    const marginX = radius + (narrow ? 28 : 48);
    const marginTop = radius + (narrow ? 40 : 46);
    const marginBottom = marginTop;
    const midX = safeWidth / 2;
    const rx = Math.max(40, safeWidth / 2 - marginX);
    const ry = Math.max(40, (box - marginTop - marginBottom) / 2);
    const cy = marginTop + ry;
    const ix = 0.5;
    const iy = narrow ? 0.64 : 0.5;
    const onOuter = arcOf(midX, cy, rx, ry);
    const onAgents = arcOf(midX, cy, rx * ix, ry * iy);

    const spots = new Map<string, { x: number; y: number; ring: number }>();
    const size = new Map<string, number>();
    const draw = new Map<string, number>();
    const drawer = new Map<string, number>();
    if (lead) {
      spots.set(lead.id, { x: midX, y: cy, ring: 0 });
      draw.set(lead.id, -1);
      drawer.set(lead.id, 0);
    }
    const fraction = new Map<string, number>();
    rest.forEach((node, index) => {
      const at = rest.length === 1 ? 0.5 : (index + 0.5) / rest.length;
      fraction.set(node.id, at);
      spots.set(node.id, { ...onAgents(at), ring: 1 });
      draw.set(node.id, 140 + index * 90);
      drawer.set(node.id, 140 + index * 90 + 260);
    });

    const neighbours = new Map<string, string[]>();
    const linked = new Set<string>();
    const link = (from: string, to: string) => {
      if (from === to) return;
      const key = from < to ? `${from}>${to}` : `${to}>${from}`;
      if (linked.has(key)) return;
      linked.add(key);
      const forward = neighbours.get(from) ?? [];
      forward.push(to);
      neighbours.set(from, forward);
      const backward = neighbours.get(to) ?? [];
      backward.push(from);
      neighbours.set(to, backward);
    };
    for (const [from, to] of edges) link(from, to);
    for (const call of calls) {
      if (Number.isFinite(call.at)) link(call.from, call.to);
    }

    const wanted = outer.map((node, index) => {
      const angles = (neighbours.get(node.id) ?? [])
        .map((id) => fraction.get(id))
        .filter((at): at is number => at !== undefined);
      const pref = angles.length
        ? meanAngle(angles)
        : node.kind === "user"
          ? 0
          : (index + 0.5) / Math.max(1, outer.length);
      return { id: node.id, pref, index };
    });
    const sorted = wanted.toSorted((a, b) => a.pref - b.pref || a.index - b.index);
    if (sorted.length > 0) {
      const base = meanAngle(sorted.map((entry, index) => entry.pref - index / sorted.length));
      sorted.forEach((entry, index) => {
        spots.set(entry.id, { ...onOuter(base + index / sorted.length), ring: 2 });
      });
      const byAngle = sorted.toSorted(
        (a, b) =>
          ((base + sorted.indexOf(a) / sorted.length) % 1) -
          ((base + sorted.indexOf(b) / sorted.length) % 1),
      );
      byAngle.forEach((entry, index) => {
        draw.set(entry.id, 620 + index * 70);
        drawer.set(entry.id, 620 + index * 70 + 260);
      });
    }

    for (const node of nodes) {
      size.set(node.id, node === lead ? sizes.lead : sizes[node.kind]);
    }

    const push = Math.min(96, safeWidth * 0.12);
    const clearance = narrow ? { x: 64, y: 76 } : { x: 96, y: 84 };
    const clear = (id: string, point: Point, scale: number) => {
      for (const [other, spot] of spots) {
        if (other === id) continue;
        if (
          Math.abs(spot.x - point.x) <= clearance.x * scale &&
          Math.abs(spot.y - point.y) <= clearance.y * scale
        ) {
          return false;
        }
      }
      return true;
    };
    for (const node of outer) {
      const spot = spots.get(node.id);
      if (!spot || clear(node.id, spot, 0.8)) continue;
      const away = Math.atan2(spot.y - cy, spot.x - midX);
      const turns = [0, 0.5, -0.5, 1, -1, 1.6, -1.6];
      let settled = false;
      for (let step = 8; step <= 120 && !settled; step += 8) {
        for (const turn of turns) {
          const point = {
            x: spot.x + Math.cos(away + turn) * step,
            y: spot.y + Math.sin(away + turn) * step,
          };
          if (
            point.x < marginX ||
            point.x > safeWidth - marginX ||
            point.y < marginTop ||
            point.y > box - marginBottom ||
            !clear(node.id, point, 0.8)
          ) {
            continue;
          }
          spot.x = point.x;
          spot.y = point.y;
          settled = true;
          break;
        }
      }
    }
    for (const node of outer) {
      const spot = spots.get(node.id);
      const anchors = (neighbours.get(node.id) ?? []).map((id) => spots.get(id));
      const anchor =
        anchors.find((entry) => entry?.ring === 1) ?? anchors.find((entry) => entry?.ring === 0);
      if (!spot || !anchor) continue;
      const dx = Math.abs(spot.x - anchor.x);
      const dy = Math.abs(spot.y - anchor.y);
      if (dx < 8 || (dx < push && clear(node.id, { x: anchor.x, y: spot.y }, 1))) {
        spot.x = anchor.x;
      } else if (dy < 8 || (dy < push && clear(node.id, { x: spot.x, y: anchor.y }, 1))) {
        spot.y = anchor.y;
      }
    }

    const placed = new Map<string, Placed>();
    for (const node of nodes) {
      const spot = spots.get(node.id);
      if (!spot) continue;
      const above =
        node.kind === "agent" ? narrow && spot.ring === 1 && spot.y < cy : spot.y < cy - ry * 0.45;
      placed.set(node.id, {
        node,
        x: spot.x,
        y: spot.y,
        d: size.get(node.id) ?? sizes.tool,
        ring: spot.ring,
        above,
      });
    }
    return {
      placed,
      midX,
      cy,
      width: safeWidth,
      height: box,
      rx,
      ry,
      ix,
      iy,
      lead,
      agents,
      outer,
      drawer,
      draw,
      narrow,
    };
  }, [nodes, calls, edges, width, box, narrow]);

  const leavingEntries = useMemo(
    () => leaving.filter((entry) => !layout.placed.has(entry.node.id)),
    [leaving, layout.placed],
  );

  useLayoutEffect(() => {
    const current = layout.placed;
    const gone = [...previous.current.values()].filter((entry) => !current.has(entry.node.id));
    previous.current = new Map(current);
    if (gone.length === 0) return;
    const merged = [...leavingRef.current];
    for (const entry of gone) {
      if (!merged.some((known) => known.node.id === entry.node.id)) merged.push(entry);
    }
    leavingRef.current = merged;
    setLeaving(merged);
  }, [layout]);

  useEffect(() => {
    if (leaving.length === 0) return undefined;
    const ids = new Set(leaving.map((entry) => entry.node.id));
    const timer = window.setTimeout(() => {
      leavingRef.current = leavingRef.current.filter((item) => !ids.has(item.node.id));
      setLeaving((entries) => entries.filter((item) => !ids.has(item.node.id)));
    }, 460);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  const links = useMemo(() => {
    const pairs = new Map<string, [string, string]>();
    for (const [from, to] of edges) {
      if (from === to) continue;
      pairs.set(edgeKeyOf(from, to), [from, to]);
    }
    for (const call of calls) {
      if (!Number.isFinite(call.at) || call.from === call.to) continue;
      const id = edgeKeyOf(call.from, call.to);
      if (!pairs.has(id)) pairs.set(id, [call.from, call.to]);
    }
    const out: { id: string; from: Placed; to: Placed }[] = [];
    const findPlaced = (id: string) =>
      layout.placed.get(id) ?? leavingEntries.find((entry) => entry.node.id === id);
    for (const [id, [fromId, toId]] of pairs) {
      const from = findPlaced(fromId);
      const to = findPlaced(toId);
      if (!from || !to) continue;
      out.push({ id, from, to });
    }
    return out;
  }, [calls, edges, layout, leavingEntries]);

  useLayoutEffect(() => {
    const linkOf = new Map(links.map((link) => [link.id, link]));
    const ids = new Set<string>([...layout.placed.keys(), ...linkOf.keys()]);
    const missing = [...ids].filter((id) => !enter.has(id));
    const gone = [...enter.keys()].filter((id) => !ids.has(id));
    if (missing.length === 0 && gone.length === 0) return;
    const first = !entered.current;
    entered.current = entered.current || missing.length > 0;
    setEnter((current) => {
      const next = new Map(current);
      for (const id of gone) next.delete(id);
      for (const id of missing) {
        const nodeDelay = layout.drawer.get(id);
        const link = linkOf.get(id);
        const delay =
          nodeDelay ??
          (link
            ? Math.max(
                layout.draw.get(link.from.node.id) ?? 0,
                layout.draw.get(link.to.node.id) ?? 0,
              )
            : 0);
        next.set(id, first ? delay : 0);
      }
      return next;
    });
  }, [layout, links, enter]);

  const nodeOf = useCallback((id: string) => nodes.find((node) => node.id === id) ?? null, [nodes]);

  const tick = useCallback(
    (time: number, dt: number) => {
      const layoutNow = layoutRef.current;
      const anim = animRef.current;
      if (!layoutNow || layoutNow.width <= 0) return;
      if (anim.readyAt === 0) anim.readyAt = time;
      const snap = reducedRef.current;
      const spots = layoutNow.placed;

      for (const [id, element] of nodeRefs.current) {
        if (!element) continue;
        const spot = spots.get(id);
        let body = anim.bodies.get(id);
        if (!body) {
          let from: Drawn | undefined = spot
            ? { x: spot.x, y: spot.y, ring: spot.ring }
            : undefined;
          if (time - anim.readyAt > 200 && !snap) {
            for (const [, [fromId, toId]] of linksRef.current) {
              const other = fromId === id ? toId : toId === id ? fromId : null;
              const drawn = other ? anim.drawn.get(other) : undefined;
              if (drawn) {
                from = drawn;
                break;
              }
            }
          }
          if (!from) continue;
          body = { x: from.x, y: from.y, vx: 0, vy: 0 };
          anim.bodies.set(id, body);
        }
        if (spot) {
          if (snap) {
            body.x = spot.x;
            body.y = spot.y;
            body.vx = 0;
            body.vy = 0;
          } else if (dt > 0) {
            body.vx += (SPRING * (spot.x - body.x) - DAMPING * body.vx) * dt;
            body.vy += (SPRING * (spot.y - body.y) - DAMPING * body.vy) * dt;
            body.x += body.vx * dt;
            body.y += body.vy * dt;
          }
        }
        anim.drawn.set(id, {
          x: body.x,
          y: body.y,
          ring: spot?.ring ?? anim.rings.get(id) ?? 2,
        });
        element.style.transform = `translate3d(${honor(body.x)}px, ${honor(body.y)}px, 0)`;
      }
      for (const id of anim.bodies.keys()) {
        if (nodeRefs.current.has(id)) continue;
        if (leavingRef.current.some((entry) => entry.node.id === id)) continue;
        anim.bodies.delete(id);
        anim.drawn.delete(id);
      }

      let signature = `${layoutNow.width}:${layoutNow.height}`;
      for (const [key, [fromId, toId]] of linksRef.current) {
        const from = anim.drawn.get(fromId);
        const to = anim.drawn.get(toId);
        signature += `|${key}:${from ? `${honor(from.x)},${honor(from.y)}` : ""}:${to ? `${honor(to.x)},${honor(to.y)}` : ""}`;
      }
      if (signature !== anim.routeSig) {
        anim.routeSig = signature;
        anim.routes = planRoutes(
          [...linksRef.current.values()],
          anim.drawn,
          (id) => spots.get(id)?.d ?? 34,
          { x: layoutNow.midX, y: layoutNow.cy },
          layoutNow.narrow ? 6 : 8,
        );
        for (const [key, path] of edgeRefs.current) {
          const route = anim.routes.get(key);
          if (route && path) path.setAttribute("d", route.d);
        }
      }

      const layer = pulseLayer.current;
      const releaseLive = (key: string) => {
        const count = (anim.live.get(key) ?? 1) - 1;
        if (count > 0) {
          anim.live.set(key, count);
        } else {
          anim.live.delete(key);
          edgeRefs.current.get(key)?.removeAttribute("data-live");
        }
      };

      if (layer) {
        const keep: Pulse[] = [];
        for (const pulse of anim.pulses) {
          const from = anim.drawn.get(pulse.from);
          const to = anim.drawn.get(pulse.to);
          const id = edgeKeyOf(pulse.from, pulse.to);
          const edge = edgeRefs.current.get(id);
          if (!from || !to || !edge || !linksRef.current.has(id)) {
            pulse.el?.remove();
            if (pulse.live) releaseLive(id);
            continue;
          }
          if (pulse.dur === 0) {
            pulse.dur = clamp((distance(from, to) * 1.15) / 0.3, PULSE_MIN, PULSE_MAX);
          }
          const progress = (time - pulse.start) / pulse.dur;
          if (progress < 0) {
            keep.push(pulse);
            continue;
          }
          if (!pulse.el) {
            const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
            group.setAttribute("class", "ui-aggc__pulse");
            if (pulse.kind) group.setAttribute("data-kind", pulse.kind);
            const gradient = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "linearGradient",
            );
            gradient.id = `${uid}-s${(pulse.key ?? "").replace(/[^a-zA-Z0-9]/g, "")}`;
            gradient.setAttribute("gradientUnits", "userSpaceOnUse");
            const stopA = document.createElementNS("http://www.w3.org/2000/svg", "stop");
            stopA.setAttribute("offset", "0");
            stopA.setAttribute("stop-opacity", "0");
            stopA.setAttribute("class", "ui-aggc__stop");
            const stopB = document.createElementNS("http://www.w3.org/2000/svg", "stop");
            stopB.setAttribute("offset", "1");
            stopB.setAttribute("class", "ui-aggc__stop");
            gradient.append(stopA, stopB);
            const glow = document.createElementNS("http://www.w3.org/2000/svg", "path");
            glow.setAttribute("class", "ui-aggc__streak-glow");
            glow.setAttribute("stroke", `url(#${gradient.id})`);
            glow.setAttribute("filter", `url(#${uid}-blur)`);
            const streak = document.createElementNS("http://www.w3.org/2000/svg", "path");
            streak.setAttribute("class", "ui-aggc__streak");
            streak.setAttribute("stroke", `url(#${gradient.id})`);
            group.append(gradient, glow, streak);
            layer.appendChild(group);
            pulse.el = group;
            pulse.gradient = gradient;
            pulse.glow = glow;
            pulse.streak = streak;
            pulse.live = true;
            anim.live.set(id, (anim.live.get(id) ?? 0) + 1);
            edge.setAttribute("data-live", "");
          }
          if (progress >= 1) {
            pulse.el.remove();
            if (pulse.live) releaseLive(id);
            anim.ripples.push({ node: pulse.to, kind: pulse.kind, start: time });
            if (pulse.kind === "err" && edge) {
              edge.setAttribute("data-error", "");
              anim.flashes.push({ el: edge, attr: "data-error", until: time + ERROR_MS });
            }
            if (pulse.thenStatus) {
              const kind =
                pulse.thenStatus === "error"
                  ? "err"
                  : kindsRef.current.get(pulse.to) === "user"
                    ? "askres"
                    : "res";
              anim.pulses.push({
                key: `${pulse.key}-reply`,
                from: pulse.to,
                to: pulse.from,
                kind,
                start: time + 90,
                dur: 0,
              });
            }
            continue;
          }
          const forward = from.ring < to.ring || (from.ring === to.ring && pulse.from < pulse.to);
          const route =
            anim.routes.get(id) ?? curveOf({ x: from.x, y: from.y }, { x: to.x, y: to.y }, "vh");
          const eased = 0.5 * (1 - Math.cos(Math.PI * progress));
          const gap = Math.min(0.3, 36 / (distance(from, to) * 1.15 || 1));
          const head = Math.min(1, eased * (1 + gap));
          const tail = Math.max(0, eased * (1 + gap) - gap);
          const points: Point[] = [];
          for (let step = 0; step <= 16; step += 1) {
            const at = tail + ((head - tail) * step) / 16;
            points.push(focusEntry(route, (forward ? at : 1 - at) * route.length));
          }
          const [first, last] = points;
          const line = `M${points.map((point) => `${honor(point.x)} ${honor(point.y)}`).join("L")}`;
          pulse.streak?.setAttribute("d", line);
          pulse.glow?.setAttribute("d", line);
          if (first && last) {
            pulse.gradient?.setAttribute("x1", String(honor(first.x)));
            pulse.gradient?.setAttribute("y1", String(honor(first.y)));
            pulse.gradient?.setAttribute("x2", String(honor(last.x)));
            pulse.gradient?.setAttribute("y2", String(honor(last.y)));
          }
          pulse.el.style.opacity = String(Math.min(1, progress * 7, (1 - progress) * 4));
          keep.push(pulse);
        }
        anim.pulses = keep;

        anim.ripples = anim.ripples.filter((ripple) => {
          const point = anim.drawn.get(ripple.node);
          const progress = (time - ripple.start) / RIPPLE_MS;
          if (!point || progress >= 1) {
            ripple.el?.remove();
            return false;
          }
          if (!ripple.el) {
            const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            rect.setAttribute("class", "ui-aggc__ripple");
            if (ripple.kind) rect.setAttribute("data-kind", ripple.kind);
            layer.appendChild(rect);
            ripple.el = rect;
          }
          const size = spots.get(ripple.node)?.d ?? 34;
          const eased = 1 - (1 - progress) ** 3;
          const radius = size / 2;
          const spread = radius + 1 + eased * (layoutNow.narrow ? 9 : 13);
          ripple.el.setAttribute("x", String(honor(point.x - spread)));
          ripple.el.setAttribute("y", String(honor(point.y - spread)));
          ripple.el.setAttribute("width", String(honor(spread * 2)));
          ripple.el.setAttribute("height", String(honor(spread * 2)));
          ripple.el.setAttribute("rx", String(honor(radius * 0.5 + 1 + eased * 4)));
          ripple.el.setAttribute("opacity", String(0.55 * (1 - progress)));
          return true;
        });
      }

      anim.flashes = anim.flashes.filter((flash) => {
        if (time < flash.until) return true;
        flash.el.removeAttribute(flash.attr);
        return false;
      });
    },
    [uid],
  );

  useLayoutEffect(() => {
    layoutRef.current = layout;
    reducedRef.current = reduced;
    const kinds = new Map<string, GraphKind>();
    for (const node of nodes) kinds.set(node.id, node.kind);
    kindsRef.current = kinds;
    const rings = new Map<string, number>();
    for (const [id, spot] of layout.placed) rings.set(id, spot.ring);
    animRef.current.rings = rings;
    const pairs = new Map<string, [string, string]>();
    for (const link of links) pairs.set(link.id, [link.from.node.id, link.to.node.id]);
    linksRef.current = pairs;
    tick(performance.now(), 0);
  }, [layout, links, nodes, reduced, tick]);

  useEffect(() => {
    if (reduced || typeof requestAnimationFrame !== "function") return undefined;
    const root = rootRef.current;
    let raf = 0;
    let visible = true;
    let last = performance.now();
    const step = (time: number) => {
      const dt = Math.min(0.05, Math.max(0, (time - last) / 1000));
      last = time;
      tick(time, dt);
      raf = visible && !document.hidden ? requestAnimationFrame(step) : 0;
    };
    const run = () => {
      if (raf || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(step);
    };
    let observer: IntersectionObserver | null = null;
    if (root && typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver(([entry]) => {
        visible = entry?.isIntersecting ?? true;
        if (visible) run();
      });
      observer.observe(root);
    }
    const visibility = () => {
      if (!document.hidden) run();
    };
    document.addEventListener("visibilitychange", visibility);
    run();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [tick, reduced]);

  useEffect(() => {
    const nowMs = performance.now();
    const anim = animRef.current;
    const first = !pulseReady.current;
    const events: {
      id: string;
      from: string;
      to: string;
      status?: GraphCallStatus;
      appeared?: boolean;
    }[] = [];
    for (const call of calls) {
      if (call.from === call.to || call.at > clock + 1) continue;
      const status = call.status ?? "ok";
      const previousStatus = seenCalls.current.get(call.id);
      if (previousStatus === undefined) {
        seenCalls.current.set(call.id, status);
        if (!first && clock - call.at <= 4000) {
          events.push({
            id: call.id,
            from: call.from,
            to: call.to,
            status,
            appeared: status !== "pending",
          });
        }
        continue;
      }
      if (previousStatus === status) continue;
      seenCalls.current.set(call.id, status);
      if (status === "ok" || status === "error") {
        events.push({ id: call.id, from: call.from, to: call.to, status });
      }
    }
    if (first) pulseReady.current = true;
    if (seenCalls.current.size > calls.length * 2 + 100) {
      const live = new Set(calls.map((call) => call.id));
      for (const id of seenCalls.current.keys()) {
        if (!live.has(id)) seenCalls.current.delete(id);
      }
    }
    if (events.length === 0) return undefined;
    if (reduced) {
      const timers: number[] = [];
      for (const event of events) {
        const edge = edgeRefs.current.get(edgeKeyOf(event.from, event.to));
        if (!edge) continue;
        edge.setAttribute("data-live", "");
        timers.push(window.setTimeout(() => edge.removeAttribute("data-live"), LIVE_MS));
        if (event.status !== "error") continue;
        edge.setAttribute("data-error", "");
        timers.push(window.setTimeout(() => edge.removeAttribute("data-error"), ERROR_MS));
      }
      return () => {
        for (const timer of timers) window.clearTimeout(timer);
      };
    }
    for (const event of events) {
      if (event.status === "pending" || event.appeared) {
        anim.pulses.push({
          key: `${event.id}-call`,
          from: event.from,
          to: event.to,
          kind: nodeOf(event.from)?.kind === "user" ? "ask" : "req",
          start: nowMs,
          dur: 0,
          thenStatus: event.appeared ? event.status : undefined,
        });
        continue;
      }
      const chained = anim.pulses.find((pulse) => pulse.key === `${event.id}-call`);
      if (chained) {
        chained.thenStatus = event.status;
        continue;
      }
      anim.pulses.push({
        key: `${event.id}-answer`,
        from: event.to,
        to: event.from,
        kind:
          event.status === "error" ? "err" : nodeOf(event.to)?.kind === "user" ? "askres" : "res",
        start: nowMs,
        dur: 0,
      });
    }
    tick(nowMs, 0);
    return undefined;
  }, [calls, clock, nodeOf, reduced, tick]);

  const focused = lit ?? open;
  const related = useMemo(() => {
    if (!focused) return null;
    const set = new Set<string>([focused]);
    for (const link of links) {
      if (link.from.node.id === focused) set.add(link.to.node.id);
      if (link.to.node.id === focused) set.add(link.from.node.id);
    }
    return set;
  }, [focused, links]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    const outgoing = new Map<string, Map<string, number>>();
    for (const call of calls) {
      if (clock - call.at > MINUTE) continue;
      map.set(call.from, (map.get(call.from) ?? 0) + 1);
      map.set(call.to, (map.get(call.to) ?? 0) + 1);
      if (!outgoing.has(call.from)) outgoing.set(call.from, new Map());
      const targets = outgoing.get(call.from);
      targets?.set(call.to, (targets.get(call.to) ?? 0) + 1);
    }
    return { map, outgoing };
  }, [calls, clock]);

  const perMinute = useMemo(
    () => calls.filter((call) => clock - call.at <= MINUTE).length,
    [calls, clock],
  );
  const total = nodes.reduce((sum, node) => sum + (node.cost ?? 0), 0);
  const waiting = nodes.filter((node) => node.status === "waiting");
  const failed = nodes.filter((node) => node.status === "error");
  const toolCount = nodes.filter((node) => node.kind === "tool").length;
  const openNode = open ? nodeOf(open) : null;

  const callCount = (id: string) => counts.map.get(id) ?? 0;
  const ariaLabel = (node: GraphNode): string => {
    const status = node.status ? `, ${STATUS_WORD[node.status].toLowerCase()}` : "";
    const doing = node.doing ? `: ${node.doing}` : "";
    return `${node.name}, ${kindWord(node)}${status}${doing}. ${callWord(callCount(node.id))}`;
  };

  const srLine = (node: GraphNode): string => {
    const status = node.status ? `, ${STATUS_WORD[node.status].toLowerCase()}` : "";
    const doing = node.doing ? `: ${node.doing}` : "";
    let line = `${node.name} (${kindWord(node)}${status})${doing}.`;
    const outgoing = counts.outgoing.get(node.id);
    if (outgoing && outgoing.size > 0) {
      const parts = [...outgoing.entries()]
        .map(([id, count]) => `${nodeOf(id)?.name ?? id} ${count}`)
        .join(", ");
      line += ` Calls in the last minute: ${parts}.`;
    }
    if (node.cost !== undefined) {
      line += ` Cost ${renderCost(node.cost)}.`;
    }
    return line;
  };

  const lineOf = (node: GraphNode): string | undefined => {
    if (narrow || node.kind !== "agent") return undefined;
    if (node.status === "waiting" || node.status === "error") return STATUS_WORD[node.status];
    return node.detail;
  };

  const focusNode = (nodeId: string) => {
    discRefs.current.get(nodeId)?.focus();
  };

  const closeCard = () => {
    const id = open;
    setOpen(null);
    onSelect?.(null);
    if (id) focusNode(id);
  };

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  useLayoutEffect(() => {
    const element = cardRef.current;
    const spot = open && !narrow ? layout.placed.get(open) : undefined;
    if (!element || !spot) return;
    const half = spot.d / 2;
    const widthPx = element.offsetWidth;
    const heightPx = element.offsetHeight;
    const left = spot.x < layout.width / 2 ? spot.x + half + 18 : spot.x - half - 18 - widthPx;
    element.style.left = `${clamp(left, 8, layout.width - widthPx - 8)}px`;
    element.style.top = `${clamp(spot.y - heightPx / 2, 8, box - heightPx - 8)}px`;
  }, [open, layout, box, narrow]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const element = target instanceof Element ? target : target.parentElement;
      if (cardRef.current?.contains(target) || element?.closest("[data-agg-node]")) return;
      setOpen(null);
      onSelect?.(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, onSelect]);

  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- a node that vanishes closes its own card
    if (open && !nodes.some((node) => node.id === open)) setOpen(null);
  }, [nodes, open]);

  const openCard = (node: GraphNode) => {
    const next = open === node.id ? null : node.id;
    setOpen(next);
    onSelect?.(next ? node : null);
  };

  const legend: { kind: string; label: string }[] = [
    { kind: "call", label: "Call" },
    { kind: "answer", label: "Answer" },
    { kind: "ask", label: "Needs you" },
    { kind: "error", label: "Failed" },
  ];

  return (
    <div
      ref={measured}
      className={cn("ui-aggc", className)}
      data-narrow={narrow ? "" : undefined}
      data-focus={focused ? "" : undefined}
    >
      <header className="ui-aggc__bar">
        <span className="ui-aggc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M8 8.4 3.2 4M8 8.4l5-4.2M8 8.4l4.4 4"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.5"
            />
            <circle cx="8" cy="8.4" r="2.4" fill="currentColor" />
            <circle cx="3.2" cy="4" r="1.6" fill="currentColor" />
            <circle cx="13" cy="4.2" r="1.6" fill="currentColor" />
            <circle cx="12.4" cy="12.4" r="1.6" fill="currentColor" />
          </svg>
        </span>
        <span className="ui-aggc__title" title={title}>
          {title}
        </span>
        {waiting.length > 0 || failed.length > 0 ? (
          <div className="ui-aggc__alerts" aria-live="polite">
            {(narrow ? waiting.slice(0, 1) : waiting).map((node) => (
              <Button
                unstyled
                key={node.id}
                type="button"
                className="ui-aggc__chip"
                data-kind="waiting"
                onClick={() => openCard(node)}
              >
                {ClockIcon}
                {narrow
                  ? waiting.length > 1
                    ? `${waiting.length} need you`
                    : "Needs you"
                  : `${node.short ?? node.name} needs you`}
              </Button>
            ))}
            {(narrow ? failed.slice(0, 1) : failed).map((node) => (
              <Button
                unstyled
                key={node.id}
                type="button"
                className="ui-aggc__chip"
                data-kind="error"
                onClick={() => openCard(node)}
              >
                {FailIcon}
                {narrow ? "Failed" : `${node.short ?? node.name} failed`}
              </Button>
            ))}
          </div>
        ) : null}
        <span className="ui-aggc__sum">
          <span>
            <b>{layout.agents.length}</b>
            {layout.agents.length === 1 ? " agent" : " agents"}
          </span>
          <span>
            <b>{toolCount}</b>
            {toolCount === 1 ? " tool" : " tools"}
          </span>
          <span>
            <b>{perMinute.toLocaleString("en-US")}</b> calls/min
          </span>
          <span className="ui-aggc__sum-cost">{renderCost(total)}</span>
        </span>
      </header>
      <div className="ui-aggc__panel">
        <div
          className="ui-aggc__stage"
          role="group"
          aria-label={`${title}: ${layout.agents.length} agents and ${toolCount} tools`}
          style={ready ? { height: `${box}px` } : undefined}
        >
          {ready ? (
            <svg
              className="ui-aggc__svg"
              width={layout.width}
              height={layout.height}
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={`${uid}-glow`}>
                  <stop offset="0" style={{ stopColor: "var(--ui-aggc-glow)" }} />
                  <stop offset="1" style={{ stopColor: "var(--ui-aggc-glow)", stopOpacity: 0 }} />
                </radialGradient>
                <filter id={`${uid}-blur`} x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="1.5" />
                </filter>
              </defs>
              <ellipse
                className="ui-aggc__halo"
                cx={layout.midX}
                cy={layout.cy}
                rx={layout.rx * layout.ix * 0.9}
                ry={layout.ry * layout.iy * 0.9}
                fill={`url(#${uid}-glow)`}
              />
              <g>
                {links.map((link) => {
                  const fromNode = link.from.node;
                  const toNode = link.to.node;
                  const ask =
                    (fromNode.status === "waiting" && toNode.kind === "user") ||
                    (toNode.status === "waiting" && fromNode.kind === "user");
                  const leavingLink =
                    leavingEntries.some((entry) => entry.node.id === fromNode.id) ||
                    leavingEntries.some((entry) => entry.node.id === toNode.id);
                  const near =
                    focused !== null && (fromNode.id === focused || toNode.id === focused);
                  return (
                    <path
                      key={link.id}
                      ref={(element) => {
                        if (element) edgeRefs.current.set(link.id, element);
                        else edgeRefs.current.delete(link.id);
                      }}
                      className="ui-aggc__edge"
                      pathLength={1}
                      data-near={focused ? (near ? "" : undefined) : undefined}
                      data-ask={ask ? "" : undefined}
                      data-leaving={leavingLink ? "" : undefined}
                      style={{
                        animationDelay: `${enter.get(link.id) ?? 0}ms`,
                      }}
                    />
                  );
                })}
              </g>
              <g ref={pulseLayer} />
            </svg>
          ) : null}
          <div className="ui-aggc__nodes">
            {ready
              ? [...layout.placed.values(), ...leavingEntries].map((entry) => {
                  const node = entry.node;
                  const isOpen = open === node.id;
                  const isLeaving = leavingEntries.includes(entry);
                  const dim = related !== null && !related.has(node.id);
                  const badge =
                    node.kind === "agent" &&
                    (node.status === "waiting" || node.status === "error" || node.status === "done")
                      ? node.status === "waiting"
                        ? ClockIcon
                        : node.status === "error"
                          ? FailIcon
                          : DoneIcon
                      : null;
                  const line = lineOf(node);
                  const lifted = isOpen || lit === node.id;
                  return (
                    <div
                      key={node.id}
                      ref={(element) => {
                        if (element) nodeRefs.current.set(node.id, element);
                        else nodeRefs.current.delete(node.id);
                      }}
                      className="ui-aggc__node"
                      data-kind={node.kind}
                      data-status={node.status ?? "idle"}
                      data-lead={node === layout.lead ? "" : undefined}
                      data-open={isOpen ? "" : undefined}
                      data-dim={dim ? "" : undefined}
                      data-leaving={isLeaving ? "" : undefined}
                      style={
                        {
                          "--d": `${entry.d}px`,
                          zIndex: lifted ? 3 : node === layout.lead ? 2 : 1,
                        } as GraphVars
                      }
                    >
                      <div
                        className="ui-aggc__body"
                        style={{
                          animationDelay: `${enter.get(node.id) ?? 0}ms`,
                        }}
                      >
                        <span className="ui-aggc__ring" aria-hidden="true" />
                        <Button
                          unstyled
                          type="button"
                          className="ui-aggc__disc"
                          data-agg-node=""
                          data-logo={node.icon || node.kind === "user" ? "" : undefined}
                          title={nodeTitleOf(node)}
                          aria-label={ariaLabel(node)}
                          aria-haspopup="dialog"
                          aria-expanded={isOpen}
                          aria-controls={isOpen ? cardId : undefined}
                          tabIndex={isLeaving ? -1 : undefined}
                          ref={(element) => {
                            discRefs.current.set(node.id, element);
                          }}
                          onFocus={() => setLit(node.id)}
                          onBlur={() => setLit(null)}
                          onPointerEnter={(event) => {
                            if (event.pointerType === "mouse") setLit(node.id);
                          }}
                          onPointerLeave={() => setLit(null)}
                          onClick={() => openCard(node)}
                        >
                          {node.icon ??
                            (node.kind === "user" ? (
                              UserMark
                            ) : (
                              <span className="ui-aggc__initials">{initialsOf(node.name)}</span>
                            ))}
                        </Button>
                        {badge ? (
                          <span
                            className="ui-aggc__badge"
                            data-status={node.status}
                            aria-hidden="true"
                          >
                            {badge}
                          </span>
                        ) : null}
                        <span className="ui-aggc__stroke" aria-hidden="true" />
                        <span
                          className="ui-aggc__label"
                          data-above={entry.above ? "" : undefined}
                          aria-hidden="true"
                        >
                          <span className="ui-aggc__name" dir="auto">
                            {narrow && node.short ? node.short : node.name}
                          </span>
                          {line ? (
                            <span
                              className="ui-aggc__line"
                              dir="auto"
                              data-status={
                                node.status === "waiting" || node.status === "error"
                                  ? node.status
                                  : undefined
                              }
                            >
                              {line}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </div>
                  );
                })
              : null}
          </div>
          {openNode ? (
            <div
              ref={cardRef}
              id={cardId}
              className="ui-aggc__card"
              role="dialog"
              aria-label={openNode.name}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                closeCard();
              }}
            >
              <div className="ui-aggc__card-head">
                <span className="ui-aggc__card-icon" data-kind={openNode.kind} aria-hidden="true">
                  {openNode.icon ??
                    (openNode.kind === "user" ? UserMark : initialsOf(openNode.name))}
                </span>
                <span className="ui-aggc__card-who">
                  <span className="ui-aggc__card-name" dir="auto" title={openNode.name}>
                    {openNode.name}
                  </span>
                  {openNode.detail ? (
                    <span className="ui-aggc__card-detail" title={openNode.detail}>
                      {openNode.detail}
                    </span>
                  ) : null}
                </span>
                {openNode.status ? (
                  <span className="ui-aggc__pill" data-status={openNode.status}>
                    {STATUS_WORD[openNode.status]}
                  </span>
                ) : null}
                <Button
                  unstyled
                  type="button"
                  className="ui-aggc__close"
                  aria-label="Close"
                  ref={closeRef}
                  autoFocus
                  onClick={closeCard}
                >
                  {CloseIcon}
                </Button>
              </div>
              {openNode.doing ? (
                <p className="ui-aggc__doing" dir="auto">
                  {openNode.doing}
                </p>
              ) : (
                (() => {
                  const neighbours = links
                    .filter(
                      (link) =>
                        link.from.node.id === openNode.id || link.to.node.id === openNode.id,
                    )
                    .map((link) =>
                      nodeOf(
                        link.from.node.id === openNode.id ? link.to.node.id : link.from.node.id,
                      ),
                    )
                    .filter((node): node is GraphNode => node !== undefined);
                  if (neighbours.length === 0) return null;
                  return (
                    <p className="ui-aggc__doing">
                      {openNode.kind === "agent" ? "Works with " : "Used by "}
                      {neighbours.map((node) => node.name).join(", ")}
                    </p>
                  );
                })()
              )}
              {(() => {
                const rows = calls
                  .filter((call) => call.from === openNode.id || call.to === openNode.id)
                  .slice(-4)
                  .toReversed();
                if (rows.length === 0) return null;
                return (
                  <ul className="ui-aggc__calls" aria-label="Latest calls">
                    {rows.map((call) => {
                      const outgoing = call.from === openNode.id;
                      const other = nodeOf(outgoing ? call.to : call.from);
                      return (
                        <li key={call.id} className="ui-aggc__call" data-status={call.status}>
                          <span className="ui-aggc__call-dir">
                            <span
                              aria-hidden="true"
                              style={outgoing ? undefined : { transform: "rotate(180deg)" }}
                            >
                              {ArrowIcon}
                            </span>
                            <span className="ui-aggc__sr">{outgoing ? "To" : "From"}</span>
                          </span>
                          <span className="ui-aggc__call-icon" aria-hidden="true">
                            {other?.icon ??
                              (other?.kind === "user" ? UserMark : initialsOf(other?.name ?? ""))}
                          </span>
                          <span
                            className="ui-aggc__call-text"
                            dir="auto"
                            title={`${other?.name ?? ""}${call.label ? ` · ${call.label}` : ""}`}
                          >
                            <span className="ui-aggc__call-who">
                              {other?.name ?? (outgoing ? call.to : call.from)}
                            </span>
                            {call.label ? (
                              <span className="ui-aggc__call-label"> · {call.label}</span>
                            ) : null}
                          </span>
                          <span className="ui-aggc__call-end">
                            {call.status === "pending" ? (
                              <span className="ui-aggc__spin">{SpinnerIcon}</span>
                            ) : call.status === "error" ? (
                              "Failed"
                            ) : call.ms !== undefined ? (
                              formatDuration(Math.max(0, call.ms))
                            ) : (
                              "OK"
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                );
              })()}
              <div className="ui-aggc__card-foot">
                {openNode.cost !== undefined ? (
                  <span className="ui-aggc__card-cost">{renderCost(openNode.cost)}</span>
                ) : null}
                <span>{callWord(callCount(openNode.id))}</span>
              </div>
            </div>
          ) : null}
        </div>
        <div className="ui-aggc__legend" aria-hidden="true">
          {legend.map((entry) => (
            <span key={entry.kind}>
              <svg width="20" height="8" viewBox="0 0 20 8">
                <defs>
                  <linearGradient
                    id={`${uid}-lg-${entry.kind}`}
                    gradientUnits="userSpaceOnUse"
                    x1="2"
                    y1="4"
                    x2="18"
                    y2="4"
                  >
                    <stop
                      offset="0"
                      stopOpacity="0"
                      className="ui-aggc__legend-stop"
                      data-kind={entry.kind}
                    />
                    <stop offset="1" className="ui-aggc__legend-stop" data-kind={entry.kind} />
                  </linearGradient>
                </defs>
                <path
                  d="M2 4H18"
                  className="ui-aggc__legend-streak"
                  stroke={`url(#${uid}-lg-${entry.kind})`}
                />
              </svg>
              {entry.label}
            </span>
          ))}
        </div>
      </div>
      <ul className="ui-aggc__sr">
        {nodes.map((node) => (
          <li key={node.id}>{srLine(node)}</li>
        ))}
      </ul>
    </div>
  );
}
