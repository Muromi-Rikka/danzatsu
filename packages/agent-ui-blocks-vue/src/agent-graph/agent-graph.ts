import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { renderCostDefault, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-graph/agent-graph.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type GraphKind = "agent" | "tool" | "user";
export type GraphStatus = "idle" | "working" | "waiting" | "error" | "done";
export type GraphCallStatus = "pending" | "ok" | "error";

export interface GraphNode {
  id: string;
  name: string;
  kind: GraphKind;
  short?: string;
  icon?: VNode | string | number | null;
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

const ClockIcon = () =>
  h("svg", { viewBox: "0 0 10 10", fill: "none", "aria-hidden": "true" }, [
    h("circle", { cx: 5, cy: 5, r: 3.9, stroke: "currentColor", "stroke-width": 1.1 }),
    h("path", {
      d: "M5 2.9v2.3l1.5 1",
      stroke: "currentColor",
      "stroke-width": 1.1,
      "stroke-linecap": "round",
    }),
  ]);

const FailIcon = () =>
  h("svg", { viewBox: "0 0 10 10", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M5 2.2v3.4",
      stroke: "currentColor",
      "stroke-width": 1.2,
      "stroke-linecap": "round",
    }),
    h("circle", { cx: 5, cy: 7.7, r: 0.75, fill: "currentColor" }),
  ]);

const DoneIcon = () =>
  h("svg", { viewBox: "0 0 10 10", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M2.4 5.2 4 6.8l3.6-3.8",
      stroke: "currentColor",
      "stroke-width": 1.2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);

const CloseIcon = () =>
  h("svg", { viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true", width: 12, height: 12 }, [
    h("path", {
      d: "M3 3l6 6M9 3l-6 6",
      stroke: "currentColor",
      "stroke-width": 1.4,
      "stroke-linecap": "round",
    }),
  ]);

const ArrowIcon = () =>
  h("svg", { viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true", width: 12, height: 12 }, [
    h("path", {
      d: "M2.5 6h7M7 3.5 9.5 6 7 8.5",
      stroke: "currentColor",
      "stroke-width": 1.2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);

const SpinnerIcon = () =>
  h("svg", { viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true", width: 11, height: 11 }, [
    h("circle", {
      cx: 6,
      cy: 6,
      r: 4.4,
      stroke: "currentColor",
      "stroke-width": 1.2,
      opacity: 0.25,
    }),
    h("path", {
      d: "M6 1.6A4.4 4.4 0 0 1 10.4 6",
      stroke: "currentColor",
      "stroke-width": 1.2,
      "stroke-linecap": "round",
    }),
  ]);

const USER_MARK_PATH =
  "M106.447 67.3367C106.447 69.7104 104.523 71.6348 102.149 71.6348H75.928C73.5542 71.6348 71.6299 73.5591 71.6299 75.9329V102.16C71.6299 104.534 69.7056 106.458 67.3318 106.458H35.8198C35.8185 106.458 35.8174 106.459 35.8174 106.46C35.8174 106.462 35.8163 106.463 35.8149 106.463H4.29811C1.92433 106.463 0 104.539 0 102.165V39.1262C0 36.7525 1.92433 34.8281 4.29811 34.8281H30.5193C32.8931 34.8281 34.8174 32.9038 34.8174 30.53V4.29812C34.8174 1.92433 36.7417 0 39.1155 0H102.149C104.523 0 106.447 1.92433 106.447 4.29811V67.3367ZM35.8174 66.3425C35.8174 68.7163 37.7417 70.6406 40.1155 70.6406H66.3318C68.7056 70.6406 70.6299 68.7163 70.6299 66.3425V40.1155C70.6299 37.7417 68.7056 35.8174 66.3318 35.8174H40.1155C37.7417 35.8174 35.8174 37.7417 35.8174 40.1155V66.3425Z";

const UserMark = () =>
  h(
    "svg",
    {
      viewBox: "0 0 107 107",
      fill: "currentColor",
      "aria-hidden": "true",
      style: { width: "38%", height: "38%" },
    },
    [h("path", { d: USER_MARK_PATH })],
  );

type GraphVars = CSSProperties & Record<`--${string}`, string | number>;

const unwrapElement = (value: unknown): HTMLElement | null => {
  if (!value) return null;
  const candidate = value as { $el?: unknown };
  const element = (candidate.$el ?? value) as HTMLElement | undefined;
  return element && typeof (element as HTMLElement).nodeType === "number" ? element : null;
};

function usePrefersReducedMotion() {
  const reduced = shallowRef(false);
  onMounted(() => {
    if (typeof matchMedia !== "function") return;
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reduced.value = query.matches;
    };
    update();
    query.addEventListener?.("change", update);
    onScopeDispose(() => query.removeEventListener?.("change", update));
  });
  return reduced;
}

export const AgentGraph = defineComponent({
  name: "AgentGraph",
  inheritAttrs: false,
  props: {
    nodes: { type: Array as PropType<GraphNode[]>, required: true },
    calls: { type: Array as PropType<GraphCall[]>, default: () => NO_CALLS },
    edges: { type: Array as PropType<[string, string][]>, default: () => NO_EDGES },
    now: { type: Number, default: undefined },
    heatWindow: { type: Number, default: undefined },
    onSelect: {
      type: Function as PropType<(node: GraphNode | null) => void>,
      default: undefined,
    },
    height: { type: Number, default: undefined },
    renderCost: {
      type: Function as PropType<(amount: number) => string>,
      default: renderCostDefault,
    },
    title: { type: String, default: "Agent graph" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = `agg-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const cardId = `${uid}-card`;
    const width = shallowRef(0);
    const open = shallowRef<string | null>(null);
    const lit = shallowRef<string | null>(null);
    const leaving = shallowRef<Placed[]>([]);
    const leavingRef = { value: [] as Placed[] };
    const enter = shallowRef<Map<string, number>>(new Map());
    let entered = false;
    let pulseReady = false;
    const seenCalls = new Map<string, GraphCallStatus | undefined>();
    const previous = { value: new Map<string, Placed>() };
    const discRefs = new Map<string, HTMLElement | null>();
    const nodeRefs = new Map<string, HTMLElement | null>();
    const edgeRefs = new Map<string, SVGPathElement | null>();
    const pulseLayer = shallowRef<SVGGElement | null>(null);
    const cardRef = shallowRef<HTMLElement | null>(null);
    const closeRef = shallowRef<HTMLElement | null>(null);
    const rootRef = shallowRef<HTMLElement | null>(null);
    const layoutRef: { value: Layout | null } = { value: null };
    const kindsRef = new Map<string, GraphKind>();
    const linksRef = new Map<string, [string, string]>();
    const reducedRef = { value: false };
    const animRef: Animation = {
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
    };
    const clock = useNow(
      () => props.now === undefined,
      () => props.now,
    );
    const reduced = usePrefersReducedMotion();

    onMounted(() => {
      const element = rootRef.value;
      if (!element) return;
      if (element.clientWidth > 0) width.value = element.clientWidth;
      const observer = new ResizeObserver(() => {
        if (element.clientWidth > 0) width.value = element.clientWidth;
      });
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
    });

    const narrow = computed(() => width.value > 0 && width.value < 520);
    const ready = computed(() => width.value > 0);
    const box = computed(
      () =>
        (props.height ??
          Math.round(
            narrow.value ? clamp(width.value * 1.7, 380, 640) : clamp(width.value * 0.6, 360, 520),
          )) + 32,
    );

    const layout = computed<Layout>(() => {
      const nodes = props.nodes;
      const calls = props.calls;
      const edges = props.edges;
      const agents = nodes.filter((node) => node.kind === "agent");
      const lead = agents.find((node) => node.lead) ?? agents[0] ?? null;
      const rest = agents.filter((node) => node !== lead);
      const outer = nodes.filter((node) => node.kind !== "agent");
      const safeWidth = Math.max(90, width.value);
      const sizes = narrow.value ? SIZES.narrow : SIZES.wide;
      const radius = sizes.tool / 2;
      const marginX = radius + (narrow.value ? 28 : 48);
      const marginTop = radius + (narrow.value ? 40 : 46);
      const marginBottom = marginTop;
      const midX = safeWidth / 2;
      const rx = Math.max(40, safeWidth / 2 - marginX);
      const ry = Math.max(40, (box.value - marginTop - marginBottom) / 2);
      const cy = marginTop + ry;
      const ix = 0.5;
      const iy = narrow.value ? 0.64 : 0.5;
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
      const clearance = narrow.value ? { x: 64, y: 76 } : { x: 96, y: 84 };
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
              point.y > box.value - marginBottom ||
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
          node.kind === "agent"
            ? narrow.value && spot.ring === 1 && spot.y < cy
            : spot.y < cy - ry * 0.45;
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
        height: box.value,
        rx,
        ry,
        ix,
        iy,
        lead,
        agents,
        outer,
        drawer,
        draw,
        narrow: narrow.value,
      };
    });

    const leavingEntries = computed(() =>
      leaving.value.filter((entry) => !layout.value.placed.has(entry.node.id)),
    );

    watch(
      layout,
      () => {
        const current = layout.value.placed;
        const gone = [...previous.value.values()].filter((entry) => !current.has(entry.node.id));
        previous.value = new Map(current);
        if (gone.length === 0) return;
        const merged = [...leavingRef.value];
        for (const entry of gone) {
          if (!merged.some((known) => known.node.id === entry.node.id)) merged.push(entry);
        }
        leavingRef.value = merged;
        leaving.value = merged;
      },
      { immediate: true, flush: "pre" },
    );

    watch(
      leaving,
      (entries, _old, onCleanup) => {
        if (entries.length === 0) return;
        const ids = new Set(entries.map((entry) => entry.node.id));
        const timer = window.setTimeout(() => {
          const filtered = leavingRef.value.filter((item) => !ids.has(item.node.id));
          leavingRef.value = filtered;
          leaving.value = leaving.value.filter((item) => !ids.has(item.node.id));
        }, 460);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    const links = computed(() => {
      const pairs = new Map<string, [string, string]>();
      for (const [from, to] of props.edges) {
        if (from === to) continue;
        pairs.set(edgeKeyOf(from, to), [from, to]);
      }
      for (const call of props.calls) {
        if (!Number.isFinite(call.at) || call.from === call.to) continue;
        const id = edgeKeyOf(call.from, call.to);
        if (!pairs.has(id)) pairs.set(id, [call.from, call.to]);
      }
      const out: { id: string; from: Placed; to: Placed }[] = [];
      const findPlaced = (id: string) =>
        layout.value.placed.get(id) ?? leavingEntries.value.find((entry) => entry.node.id === id);
      for (const [id, [fromId, toId]] of pairs) {
        const from = findPlaced(fromId);
        const to = findPlaced(toId);
        if (!from || !to) continue;
        out.push({ id, from, to });
      }
      return out;
    });

    watch(
      [layout, links],
      () => {
        const linkOf = new Map(links.value.map((link) => [link.id, link]));
        const ids = new Set<string>([...layout.value.placed.keys(), ...linkOf.keys()]);
        const missing = [...ids].filter((id) => !enter.value.has(id));
        const gone = [...enter.value.keys()].filter((id) => !ids.has(id));
        if (missing.length === 0 && gone.length === 0) return;
        const first = !entered;
        entered = entered || missing.length > 0;
        const next = new Map(enter.value);
        for (const id of gone) next.delete(id);
        for (const id of missing) {
          const nodeDelay = layout.value.drawer.get(id);
          const link = linkOf.get(id);
          const delay =
            nodeDelay ??
            (link
              ? Math.max(
                  layout.value.draw.get(link.from.node.id) ?? 0,
                  layout.value.draw.get(link.to.node.id) ?? 0,
                )
              : 0);
          next.set(id, first ? delay : 0);
        }
        enter.value = next;
      },
      { immediate: true, flush: "pre" },
    );

    const nodeOf = (id: string) => props.nodes.find((node) => node.id === id) ?? null;

    const tick = (time: number, dt: number) => {
      const layoutNow = layoutRef.value;
      const anim = animRef;
      if (!layoutNow || layoutNow.width <= 0) return;
      if (anim.readyAt === 0) anim.readyAt = time;
      const snap = reducedRef.value;
      const spots = layoutNow.placed;

      for (const [id, element] of nodeRefs) {
        if (!element) continue;
        const spot = spots.get(id);
        let body = anim.bodies.get(id);
        if (!body) {
          let from: Drawn | undefined = spot
            ? { x: spot.x, y: spot.y, ring: spot.ring }
            : undefined;
          if (time - anim.readyAt > 200 && !snap) {
            for (const [, [fromId, toId]] of linksRef) {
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
        if (nodeRefs.has(id)) continue;
        if (leavingRef.value.some((entry) => entry.node.id === id)) continue;
        anim.bodies.delete(id);
        anim.drawn.delete(id);
      }

      let signature = `${layoutNow.width}:${layoutNow.height}`;
      for (const [key, [fromId, toId]] of linksRef) {
        const from = anim.drawn.get(fromId);
        const to = anim.drawn.get(toId);
        signature += `|${key}:${from ? `${honor(from.x)},${honor(from.y)}` : ""}:${to ? `${honor(to.x)},${honor(to.y)}` : ""}`;
      }
      if (signature !== anim.routeSig) {
        anim.routeSig = signature;
        anim.routes = planRoutes(
          [...linksRef.values()],
          anim.drawn,
          (id) => spots.get(id)?.d ?? 34,
          { x: layoutNow.midX, y: layoutNow.cy },
          layoutNow.narrow ? 6 : 8,
        );
        for (const [key, path] of edgeRefs) {
          const route = anim.routes.get(key);
          if (route && path) path.setAttribute("d", route.d);
        }
      }

      const layer = pulseLayer.value;
      const releaseLive = (key: string) => {
        const count = (anim.live.get(key) ?? 1) - 1;
        if (count > 0) {
          anim.live.set(key, count);
        } else {
          anim.live.delete(key);
          edgeRefs.get(key)?.removeAttribute("data-live");
        }
      };

      if (layer) {
        const keep: Pulse[] = [];
        for (const pulse of anim.pulses) {
          const from = anim.drawn.get(pulse.from);
          const to = anim.drawn.get(pulse.to);
          const id = edgeKeyOf(pulse.from, pulse.to);
          const edge = edgeRefs.get(id);
          if (!from || !to || !edge || !linksRef.has(id)) {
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
                  : kindsRef.get(pulse.to) === "user"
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
    };

    watch(
      [layout, links, () => props.nodes, reduced],
      () => {
        layoutRef.value = layout.value;
        reducedRef.value = reduced.value;
        const kinds = new Map<string, GraphKind>();
        for (const node of props.nodes) kinds.set(node.id, node.kind);
        kindsRef.clear();
        for (const [id, kind] of kinds) kindsRef.set(id, kind);
        const rings = new Map<string, number>();
        for (const [id, spot] of layout.value.placed) rings.set(id, spot.ring);
        animRef.rings = rings;
        linksRef.clear();
        for (const link of links.value) linksRef.set(link.id, [link.from.node.id, link.to.node.id]);
        tick(performance.now(), 0);
      },
      { immediate: true, flush: "post" },
    );

    let stopLoop: (() => void) | undefined;
    watch(
      reduced,
      (snapshot) => {
        stopLoop?.();
        stopLoop = undefined;
        if (snapshot || typeof requestAnimationFrame !== "function") return;
        const root = rootRef.value;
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
        stopLoop = () => {
          if (raf) cancelAnimationFrame(raf);
          observer?.disconnect();
          document.removeEventListener("visibilitychange", visibility);
        };
      },
      { immediate: true, flush: "post" },
    );
    onScopeDispose(() => stopLoop?.());

    watch(
      [() => props.calls, () => clock(), () => props.nodes, reduced],
      () => {
        const nowMs = performance.now();
        const anim = animRef;
        const first = !pulseReady;
        const events: {
          id: string;
          from: string;
          to: string;
          status?: GraphCallStatus;
          appeared?: boolean;
        }[] = [];
        for (const call of props.calls) {
          if (call.from === call.to || call.at > clock() + 1) continue;
          const status = call.status ?? "ok";
          const previousStatus = seenCalls.get(call.id);
          if (previousStatus === undefined) {
            seenCalls.set(call.id, status);
            if (!first && clock() - call.at <= 4000) {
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
          seenCalls.set(call.id, status);
          if (status === "ok" || status === "error") {
            events.push({ id: call.id, from: call.from, to: call.to, status });
          }
        }
        if (first) pulseReady = true;
        if (seenCalls.size > props.calls.length * 2 + 100) {
          const live = new Set(props.calls.map((call) => call.id));
          for (const id of seenCalls.keys()) {
            if (!live.has(id)) seenCalls.delete(id);
          }
        }
        if (events.length === 0) return;
        if (reduced.value) {
          const timers: number[] = [];
          for (const event of events) {
            const edge = edgeRefs.get(edgeKeyOf(event.from, event.to));
            if (!edge) continue;
            edge.setAttribute("data-live", "");
            timers.push(window.setTimeout(() => edge.removeAttribute("data-live"), LIVE_MS));
            if (event.status !== "error") continue;
            edge.setAttribute("data-error", "");
            timers.push(window.setTimeout(() => edge.removeAttribute("data-error"), ERROR_MS));
          }
          return;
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
              event.status === "error"
                ? "err"
                : nodeOf(event.to)?.kind === "user"
                  ? "askres"
                  : "res",
            start: nowMs,
            dur: 0,
          });
        }
        tick(nowMs, 0);
      },
      { immediate: true, flush: "post" },
    );

    const focused = computed(() => lit.value ?? open.value);
    const related = computed(() => {
      if (!focused.value) return null;
      const set = new Set<string>([focused.value]);
      for (const link of links.value) {
        if (link.from.node.id === focused.value) set.add(link.to.node.id);
        if (link.to.node.id === focused.value) set.add(link.from.node.id);
      }
      return set;
    });

    const counts = computed(() => {
      const map = new Map<string, number>();
      const outgoing = new Map<string, Map<string, number>>();
      for (const call of props.calls) {
        if (clock() - call.at > MINUTE) continue;
        map.set(call.from, (map.get(call.from) ?? 0) + 1);
        map.set(call.to, (map.get(call.to) ?? 0) + 1);
        if (!outgoing.has(call.from)) outgoing.set(call.from, new Map());
        const targets = outgoing.get(call.from);
        targets?.set(call.to, (targets.get(call.to) ?? 0) + 1);
      }
      return { map, outgoing };
    });

    const perMinute = computed(
      () => props.calls.filter((call) => clock() - call.at <= MINUTE).length,
    );
    const total = computed(() => props.nodes.reduce((sum, node) => sum + (node.cost ?? 0), 0));
    const waiting = computed(() => props.nodes.filter((node) => node.status === "waiting"));
    const failed = computed(() => props.nodes.filter((node) => node.status === "error"));
    const toolCount = computed(() => props.nodes.filter((node) => node.kind === "tool").length);
    const openNode = computed(() => (open.value ? nodeOf(open.value) : null));

    const callCount = (id: string) => counts.value.map.get(id) ?? 0;
    const ariaLabel = (node: GraphNode): string => {
      const status = node.status ? `, ${STATUS_WORD[node.status].toLowerCase()}` : "";
      const doing = node.doing ? `: ${node.doing}` : "";
      return `${node.name}, ${kindWord(node)}${status}${doing}. ${callWord(callCount(node.id))}`;
    };

    const srLine = (node: GraphNode): string => {
      const status = node.status ? `, ${STATUS_WORD[node.status].toLowerCase()}` : "";
      const doing = node.doing ? `: ${node.doing}` : "";
      let line = `${node.name} (${kindWord(node)}${status})${doing}.`;
      const outgoing = counts.value.outgoing.get(node.id);
      if (outgoing && outgoing.size > 0) {
        const parts = [...outgoing.entries()]
          .map(([id, count]) => `${nodeOf(id)?.name ?? id} ${count}`)
          .join(", ");
        line += ` Calls in the last minute: ${parts}.`;
      }
      if (node.cost !== undefined) {
        line += ` Cost ${props.renderCost(node.cost)}.`;
      }
      return line;
    };

    const lineOf = (node: GraphNode): string | undefined => {
      if (narrow.value || node.kind !== "agent") return undefined;
      if (node.status === "waiting" || node.status === "error") return STATUS_WORD[node.status];
      return node.detail;
    };

    const focusNode = (nodeId: string) => {
      discRefs.get(nodeId)?.focus();
    };

    const closeCard = () => {
      const id = open.value;
      open.value = null;
      props.onSelect?.(null);
      if (id) focusNode(id);
    };

    watch(
      open,
      (value) => {
        if (value) closeRef.value?.focus();
      },
      { flush: "post" },
    );

    watch(
      [open, layout, box, narrow],
      () => {
        const element = cardRef.value;
        const spot = open.value && !narrow.value ? layout.value.placed.get(open.value) : undefined;
        if (!element || !spot) return;
        const half = spot.d / 2;
        const widthPx = element.offsetWidth;
        const heightPx = element.offsetHeight;
        const left =
          spot.x < layout.value.width / 2 ? spot.x + half + 18 : spot.x - half - 18 - widthPx;
        element.style.left = `${clamp(left, 8, layout.value.width - widthPx - 8)}px`;
        element.style.top = `${clamp(spot.y - heightPx / 2, 8, box.value - heightPx - 8)}px`;
      },
      { flush: "post" },
    );

    watch(
      open,
      (value, _old, onCleanup) => {
        if (!value) return;
        const outside = (event: PointerEvent) => {
          const target = event.target;
          if (!(target instanceof Node)) return;
          const element = target instanceof Element ? target : target.parentElement;
          if (cardRef.value?.contains(target) || element?.closest("[data-agg-node]")) return;
          open.value = null;
          props.onSelect?.(null);
        };
        document.addEventListener("pointerdown", outside);
        onCleanup(() => document.removeEventListener("pointerdown", outside));
      },
      { flush: "post" },
    );

    watch(
      () => props.nodes,
      (nodes) => {
        if (open.value && !nodes.some((node) => node.id === open.value)) open.value = null;
      },
      { flush: "post" },
    );

    const openCard = (node: GraphNode) => {
      const next = open.value === node.id ? null : node.id;
      open.value = next;
      props.onSelect?.(next ? node : null);
    };

    const legend: { kind: string; label: string }[] = [
      { kind: "call", label: "Call" },
      { kind: "answer", label: "Answer" },
      { kind: "ask", label: "Needs you" },
      { kind: "error", label: "Failed" },
    ];

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentLayout = layout.value;
      const currentOpen = openNode.value;
      const currentRelated = related.value;
      const waitList = narrow.value ? waiting.value.slice(0, 1) : waiting.value;
      const failList = narrow.value ? failed.value.slice(0, 1) : failed.value;

      const headerChildren = [
        h("span", { class: "ui-aggc__mark" }, [
          h(
            "svg",
            { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
            [
              h("path", {
                d: "M8 8.4 3.2 4M8 8.4l5-4.2M8 8.4l4.4 4",
                stroke: "currentColor",
                "stroke-width": 1.2,
                "stroke-linecap": "round",
                opacity: 0.5,
              }),
              h("circle", { cx: 8, cy: 8.4, r: 2.4, fill: "currentColor" }),
              h("circle", { cx: 3.2, cy: 4, r: 1.6, fill: "currentColor" }),
              h("circle", { cx: 13, cy: 4.2, r: 1.6, fill: "currentColor" }),
              h("circle", { cx: 12.4, cy: 12.4, r: 1.6, fill: "currentColor" }),
            ],
          ),
        ]),
        h("span", { class: "ui-aggc__title", title: props.title }, props.title),
        waiting.value.length > 0 || failed.value.length > 0
          ? h("div", { class: "ui-aggc__alerts", "aria-live": "polite" }, [
              ...waitList.map((node) =>
                h(
                  Button,
                  {
                    unstyled: true,
                    key: node.id,
                    type: "button",
                    className: "ui-aggc__chip",
                    "data-kind": "waiting",
                    onClick: () => openCard(node),
                  },
                  [
                    ClockIcon(),
                    narrow.value
                      ? waiting.value.length > 1
                        ? `${waiting.value.length} need you`
                        : "Needs you"
                      : `${node.short ?? node.name} needs you`,
                  ],
                ),
              ),
              ...failList.map((node) =>
                h(
                  Button,
                  {
                    unstyled: true,
                    key: node.id,
                    type: "button",
                    className: "ui-aggc__chip",
                    "data-kind": "error",
                    onClick: () => openCard(node),
                  },
                  [FailIcon(), narrow.value ? "Failed" : `${node.short ?? node.name} failed`],
                ),
              ),
            ])
          : null,
        h("span", { class: "ui-aggc__sum" }, [
          h("span", {}, [
            h("b", {}, String(currentLayout.agents.length)),
            currentLayout.agents.length === 1 ? " agent" : " agents",
          ]),
          h("span", {}, [
            h("b", {}, String(toolCount.value)),
            toolCount.value === 1 ? " tool" : " tools",
          ]),
          h("span", {}, [h("b", {}, perMinute.value.toLocaleString("en-US")), " calls/min"]),
          h("span", { class: "ui-aggc__sum-cost" }, props.renderCost(total.value)),
        ]),
      ];

      const stageChildren: VNodeChild[] = [];
      {
        stageChildren.push(
          h(
            "svg",
            {
              class: "ui-aggc__svg",
              width: currentLayout.width,
              height: currentLayout.height,
              "aria-hidden": "true",
            },
            [
              h("defs", {}, [
                h("radialGradient", { id: `${uid}-glow` }, [
                  h("stop", { offset: "0", style: { stopColor: "var(--ui-aggc-glow)" } }),
                  h("stop", {
                    offset: "1",
                    style: { stopColor: "var(--ui-aggc-glow)", stopOpacity: 0 },
                  }),
                ]),
                h(
                  "filter",
                  { id: `${uid}-blur`, x: "-50%", y: "-50%", width: "200%", height: "200%" },
                  [h("feGaussianBlur", { stdDeviation: "1.5" })],
                ),
              ]),
              h("ellipse", {
                class: "ui-aggc__halo",
                cx: currentLayout.midX,
                cy: currentLayout.cy,
                rx: currentLayout.rx * currentLayout.ix * 0.9,
                ry: currentLayout.ry * currentLayout.iy * 0.9,
                fill: `url(#${uid}-glow)`,
              }),
              h(
                "g",
                {},
                links.value.map((link) => {
                  const fromNode = link.from.node;
                  const toNode = link.to.node;
                  const ask =
                    (fromNode.status === "waiting" && toNode.kind === "user") ||
                    (toNode.status === "waiting" && fromNode.kind === "user");
                  const leavingLink =
                    leavingEntries.value.some((entry) => entry.node.id === fromNode.id) ||
                    leavingEntries.value.some((entry) => entry.node.id === toNode.id);
                  const near =
                    focused.value !== null &&
                    (fromNode.id === focused.value || toNode.id === focused.value);
                  return h("path", {
                    key: link.id,
                    ref: (element: unknown) => {
                      const path = element as SVGPathElement | null;
                      if (path) edgeRefs.set(link.id, path);
                      else edgeRefs.delete(link.id);
                    },
                    class: "ui-aggc__edge",
                    pathLength: 1,
                    "data-near": focused.value ? (near ? "" : undefined) : undefined,
                    "data-ask": ask ? "" : undefined,
                    "data-leaving": leavingLink ? "" : undefined,
                    style: {
                      animationDelay: `${enter.value.get(link.id) ?? 0}ms`,
                    },
                  });
                }),
              ),
              h("g", {
                ref: (element: unknown) => {
                  pulseLayer.value = (element as SVGGElement | null) ?? null;
                },
              }),
            ],
          ),
        );
      }
      const nodeChildren: VNodeChild[] = [];
      {
        for (const entry of [...currentLayout.placed.values(), ...leavingEntries.value]) {
          const node = entry.node;
          const isOpen = open.value === node.id;
          const isLeaving = leavingEntries.value.includes(entry);
          const dim = currentRelated !== null && !currentRelated.has(node.id);
          const badge =
            node.kind === "agent" &&
            (node.status === "waiting" || node.status === "error" || node.status === "done")
              ? node.status === "waiting"
                ? ClockIcon()
                : node.status === "error"
                  ? FailIcon()
                  : DoneIcon()
              : null;
          const line = lineOf(node);
          const lifted = isOpen || lit.value === node.id;
          const mark =
            node.icon ??
            (node.kind === "user"
              ? UserMark()
              : h("span", { class: "ui-aggc__initials" }, initialsOf(node.name)));
          nodeChildren.push(
            h(
              "div",
              {
                key: node.id,
                ref: (element: unknown) => {
                  const div = element as HTMLElement | null;
                  if (div) nodeRefs.set(node.id, div);
                  else nodeRefs.delete(node.id);
                },
                class: "ui-aggc__node",
                "data-kind": node.kind,
                "data-status": node.status ?? "idle",
                "data-lead": node === currentLayout.lead ? "" : undefined,
                "data-open": isOpen ? "" : undefined,
                "data-dim": dim ? "" : undefined,
                "data-leaving": isLeaving ? "" : undefined,
                style: {
                  "--d": `${entry.d}px`,
                  zIndex: lifted ? 3 : node === currentLayout.lead ? 2 : 1,
                } as GraphVars,
              },
              [
                h(
                  "div",
                  {
                    class: "ui-aggc__body",
                    style: { animationDelay: `${enter.value.get(node.id) ?? 0}ms` },
                  },
                  [
                    h("span", { class: "ui-aggc__ring", "aria-hidden": "true" }),
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-aggc__disc",
                        "data-agg-node": "",
                        "data-logo": node.icon || node.kind === "user" ? "" : undefined,
                        title: nodeTitleOf(node),
                        "aria-label": ariaLabel(node),
                        "aria-haspopup": "dialog",
                        "aria-expanded": isOpen,
                        "aria-controls": isOpen ? cardId : undefined,
                        tabindex: isLeaving ? -1 : undefined,
                        ref: (element: unknown) => {
                          const button = unwrapElement(element);
                          if (button) discRefs.set(node.id, button);
                          else discRefs.delete(node.id);
                        },
                        onFocus: () => {
                          lit.value = node.id;
                        },
                        onBlur: () => {
                          lit.value = null;
                        },
                        onPointerenter: (event: PointerEvent) => {
                          if (event.pointerType === "mouse") lit.value = node.id;
                        },
                        onPointerleave: () => {
                          lit.value = null;
                        },
                        onClick: () => openCard(node),
                      },
                      [mark],
                    ),
                    badge
                      ? h(
                          "span",
                          {
                            class: "ui-aggc__badge",
                            "data-status": node.status,
                            "aria-hidden": "true",
                          },
                          [badge],
                        )
                      : null,
                    h("span", { class: "ui-aggc__stroke", "aria-hidden": "true" }),
                    h(
                      "span",
                      {
                        class: "ui-aggc__label",
                        "data-above": entry.above ? "" : undefined,
                        "aria-hidden": "true",
                      },
                      [
                        h(
                          "span",
                          { class: "ui-aggc__name", dir: "auto" },
                          narrow.value && node.short ? node.short : node.name,
                        ),
                        line
                          ? h(
                              "span",
                              {
                                class: "ui-aggc__line",
                                dir: "auto",
                                "data-status":
                                  node.status === "waiting" || node.status === "error"
                                    ? node.status
                                    : undefined,
                              },
                              line,
                            )
                          : null,
                      ],
                    ),
                  ],
                ),
              ],
            ),
          );
        }
      }
      stageChildren.push(h("div", { class: "ui-aggc__nodes" }, nodeChildren));

      if (currentOpen) {
        const neighbours = links.value
          .filter(
            (link) => link.from.node.id === currentOpen.id || link.to.node.id === currentOpen.id,
          )
          .map((link) =>
            nodeOf(link.from.node.id === currentOpen.id ? link.to.node.id : link.from.node.id),
          )
          .filter((node): node is GraphNode => node !== null);
        const doingBlock = currentOpen.doing
          ? h("p", { class: "ui-aggc__doing", dir: "auto" }, currentOpen.doing)
          : neighbours.length === 0
            ? null
            : h("p", { class: "ui-aggc__doing" }, [
                currentOpen.kind === "agent" ? "Works with " : "Used by ",
                neighbours.map((node) => node.name).join(", "),
              ]);
        const rows = props.calls
          .filter((call) => call.from === currentOpen.id || call.to === currentOpen.id)
          .slice(-4)
          .toReversed();
        const callsList =
          rows.length === 0
            ? null
            : h(
                "ul",
                { class: "ui-aggc__calls", "aria-label": "Latest calls" },
                rows.map((call) => {
                  const outgoing = call.from === currentOpen.id;
                  const other = nodeOf(outgoing ? call.to : call.from);
                  return h(
                    "li",
                    { key: call.id, class: "ui-aggc__call", "data-status": call.status },
                    [
                      h("span", { class: "ui-aggc__call-dir" }, [
                        h(
                          "span",
                          {
                            "aria-hidden": "true",
                            style: outgoing ? undefined : { transform: "rotate(180deg)" },
                          },
                          [ArrowIcon()],
                        ),
                        h("span", { class: "ui-aggc__sr" }, outgoing ? "To" : "From"),
                      ]),
                      h("span", { class: "ui-aggc__call-icon", "aria-hidden": "true" }, [
                        other?.icon ??
                          (other?.kind === "user" ? UserMark() : initialsOf(other?.name ?? "")),
                      ]),
                      h(
                        "span",
                        {
                          class: "ui-aggc__call-text",
                          dir: "auto",
                          title: `${other?.name ?? ""}${call.label ? ` · ${call.label}` : ""}`,
                        },
                        [
                          h(
                            "span",
                            { class: "ui-aggc__call-who" },
                            other?.name ?? (outgoing ? call.to : call.from),
                          ),
                          call.label
                            ? h("span", { class: "ui-aggc__call-label" }, ` · ${call.label}`)
                            : null,
                        ],
                      ),
                      h(
                        "span",
                        { class: "ui-aggc__call-end" },
                        call.status === "pending"
                          ? h("span", { class: "ui-aggc__spin" }, [SpinnerIcon()])
                          : call.status === "error"
                            ? "Failed"
                            : call.ms !== undefined
                              ? formatDuration(Math.max(0, call.ms))
                              : "OK",
                      ),
                    ],
                  );
                }),
              );
        stageChildren.push(
          h(
            "div",
            {
              ref: (element: unknown) => {
                cardRef.value = (element as HTMLElement | null) ?? null;
              },
              id: cardId,
              class: "ui-aggc__card",
              role: "dialog",
              "aria-label": currentOpen.name,
              onKeydown: (event: KeyboardEvent) => {
                if (event.key !== "Escape") return;
                closeCard();
              },
            },
            [
              h("div", { class: "ui-aggc__card-head" }, [
                h(
                  "span",
                  {
                    class: "ui-aggc__card-icon",
                    "data-kind": currentOpen.kind,
                    "aria-hidden": "true",
                  },
                  [
                    currentOpen.icon ??
                      (currentOpen.kind === "user" ? UserMark() : initialsOf(currentOpen.name)),
                  ],
                ),
                h("span", { class: "ui-aggc__card-who" }, [
                  h(
                    "span",
                    { class: "ui-aggc__card-name", dir: "auto", title: currentOpen.name },
                    currentOpen.name,
                  ),
                  currentOpen.detail
                    ? h(
                        "span",
                        { class: "ui-aggc__card-detail", title: currentOpen.detail },
                        currentOpen.detail,
                      )
                    : null,
                ]),
                currentOpen.status
                  ? h(
                      "span",
                      { class: "ui-aggc__pill", "data-status": currentOpen.status },
                      STATUS_WORD[currentOpen.status],
                    )
                  : null,
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-aggc__close",
                    "aria-label": "Close",
                    ref: (element: unknown) => {
                      closeRef.value = unwrapElement(element);
                    },
                    autofocus: true,
                    onClick: closeCard,
                  },
                  [CloseIcon()],
                ),
              ]),
              doingBlock,
              callsList,
              h("div", { class: "ui-aggc__card-foot" }, [
                currentOpen.cost !== undefined
                  ? h("span", { class: "ui-aggc__card-cost" }, props.renderCost(currentOpen.cost))
                  : null,
                h("span", {}, callWord(callCount(currentOpen.id))),
              ]),
            ],
          ),
        );
      }

      const legendChildren = legend.map((entry) =>
        h("span", { key: entry.kind }, [
          h("svg", { width: 20, height: 8, viewBox: "0 0 20 8" }, [
            h("defs", {}, [
              h(
                "linearGradient",
                {
                  id: `${uid}-lg-${entry.kind}`,
                  gradientUnits: "userSpaceOnUse",
                  x1: 2,
                  y1: 4,
                  x2: 18,
                  y2: 4,
                },
                [
                  h("stop", {
                    offset: "0",
                    stopOpacity: "0",
                    class: "ui-aggc__legend-stop",
                    "data-kind": entry.kind,
                  }),
                  h("stop", {
                    offset: "1",
                    class: "ui-aggc__legend-stop",
                    "data-kind": entry.kind,
                  }),
                ],
              ),
            ]),
            h("path", {
              d: "M2 4H18",
              class: "ui-aggc__legend-streak",
              stroke: `url(#${uid}-lg-${entry.kind})`,
            }),
          ]),
          entry.label,
        ]),
      );

      return h(
        "div",
        {
          ref: rootRef,
          ...rest,
          class: cn("ui-aggc", props.className, attrClass as string | undefined) || undefined,
          "data-narrow": narrow.value ? "" : undefined,
          "data-focus": focused.value ? "" : undefined,
        },
        [
          h("header", { class: "ui-aggc__bar" }, headerChildren),
          h("div", { class: "ui-aggc__panel" }, [
            h(
              "div",
              {
                class: "ui-aggc__stage",
                role: "group",
                "aria-label": `${props.title}: ${currentLayout.agents.length} agents and ${toolCount.value} tools`,
                style: ready.value ? { height: `${box.value}px` } : undefined,
              },
              stageChildren,
            ),
            h("div", { class: "ui-aggc__legend", "aria-hidden": "true" }, legendChildren),
          ]),
          h(
            "ul",
            { class: "ui-aggc__sr" },
            props.nodes.map((node) => h("li", { key: node.id }, srLine(node))),
          ),
        ],
      );
    };
  },
});
