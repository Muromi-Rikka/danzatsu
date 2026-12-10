"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-metro-map/agent-metro-map.css";
import { Button } from "@danzatsu/agent-ui/button";

export type MetroStatus = "waiting" | "failed";
export type MetroSide = "below" | "above" | "left" | "right";
export type MetroLabelSide =
  | MetroSide
  | "below-right"
  | "below-left"
  | "above-right"
  | "above-left";
export type MetroLineStatus = "running" | "done" | "idle";

export interface MetroTool {
  name: string;
  logo?: ReactNode;
}

export interface MetroStation {
  id: string;
  label: string;
  col: number;
  row: number;
  labelSide?: MetroLabelSide;
  status?: MetroStatus;
  detail?: string;
  tools?: MetroTool[];
  duration?: number;
}

export interface MetroLine {
  id: string;
  name: string;
  stations: string[];
  at?: string;
  status?: MetroLineStatus;
  color?: string;
  model?: string;
  logo?: ReactNode;
}

export type MetroSelection = { station: MetroStation } | { line: MetroLine } | null;

export interface AgentMetroMapProps {
  stations: MetroStation[];
  lines: MetroLine[];
  title?: string;
  onApprove?: (station: MetroStation) => void;
  onReject?: (station: MetroStation) => void;
  onSelect?: (selection: MetroSelection) => void;
  className?: string;
}

const PAD_X = 34;
const PAD_Y = 22;
const ROW_STEP = 88;
const STEP_MIN = 76;
const STEP_MAX = 128;
const LABEL_LIFT = 30;
const LABEL_MAX = 126;
const CORNER = 10;
const LANE = 3.5;
const RING = 5;
const TRAIN_MS = 1100;
const LIGHT_MS = 1300;
const LIGHT_DASH = 64;
const LIGHT_STREAMS = 8;

const COLORS = ["var(--ui-ammc-blue)", "#a651f0", "#14b3a0", "#f28a2e", "#ee3e9e", "#5e6ad2"];

const DOT_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const SIDE_ORDER: MetroLabelSide[] = [
  "below",
  "above",
  "right",
  "left",
  "below-right",
  "below-left",
  "above-right",
  "above-left",
];

const SIDE_SECTORS: Record<MetroLabelSide, number[]> = {
  below: [1, 2, 3],
  above: [5, 6, 7],
  right: [0],
  left: [4],
  "below-right": [1],
  "below-left": [3],
  "above-right": [7],
  "above-left": [5],
};

const STATE_WORD: Record<string, string> = {
  now: "a train is here",
  done: "passed",
  waiting: "waiting for you",
  failed: "failed",
  ahead: "not reached yet",
};

const CARD_STATE_WORD: Record<string, string> = {
  now: "Train here",
  done: "Passed",
  ahead: "Not reached",
  waiting: "Waiting for you",
  failed: "Failed",
};

type Point = [number, number];
type Box = [number, number, number, number];

interface Route {
  line: MetroLine;
  stops: string[];
  points: Point[];
  index: number[];
  position: number;
}

interface Diagram {
  byId: Map<string, MetroStation>;
  list: MetroStation[];
  routes: Route[];
  through: Map<string, string[]>;
  side: Map<string, MetroLabelSide>;
  width: number;
  height: number;
  fit: number;
  at: (station: MetroStation) => Point;
  keep: Set<string>;
}

interface Grow {
  from: number;
  to: number;
  n: number;
}

interface OpenItem {
  kind: "station" | "line";
  id: string;
  el: HTMLElement;
  kb: boolean;
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The pixel mark's 3×3 pattern, grown from the id. */
const bitsOf = (id: string): boolean[] => {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt++) {
    const window = (seed >> (attempt % 26)) & 63;
    const bits = [0, 1, 2].flatMap((cell) => {
      const low = (window >> (cell * 2)) & 1;
      const high = (window >> (cell * 2 + 1)) & 1;
      return [low, high, low];
    });
    if (bits.filter(Boolean).length >= 5) return bits.map(Boolean);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1].map(Boolean);
};

const DOT_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

function TrainMark({ id, color, busy }: { id: string; color?: string; busy?: boolean }) {
  const bits = useMemo(() => bitsOf(id), [id]);
  return (
    <span
      className="ui-ammc__mark"
      data-busy={busy ? "" : undefined}
      aria-hidden="true"
      style={withVars({ "--ui-ammc-c": color })}
    >
      {DOT_SLOTS.map((slot) => (
        <i
          key={slot}
          data-on={bits[slot] ? "" : undefined}
          style={{ animationDelay: `${DOT_DELAYS[slot]}ms` }}
        />
      ))}
    </span>
  );
}

/** One leg between two stops: straight, or two 45° elbows meeting at the middle. */
function elbow(from: Point, to: Point, lane: "first" | "last" | "middle"): Point[] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (Math.abs(dy) < 0.5 || Math.abs(dx) < 0.5) return [from, to];
  const reach = Math.min(Math.abs(dy), Math.abs(dx));
  if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 24) return [from, to];
  const sx = Math.sign(dx);
  if (Math.abs(dx) >= Math.abs(dy) && lane === "first") {
    return [from, [from[0] + sx * reach, to[1]], to];
  }
  if (Math.abs(dx) >= Math.abs(dy) && lane === "last") {
    return [from, [to[0] - sx * reach, from[1]], to];
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    const mid = (from[0] + to[0]) / 2;
    return [from, [mid - (sx * reach) / 2, from[1]], [mid + (sx * reach) / 2, to[1]], to];
  }
  const sy = Math.sign(dy);
  const mid = (from[1] + to[1]) / 2;
  return [from, [from[0], mid - (sy * reach) / 2], [to[0], mid + (sy * reach) / 2], to];
}

const normal = (from: Point, to: Point): Point => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  return [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
};

/** Offset a polyline sideways so parallel lines between the same stops keep their own rail. */
function shift(points: Point[], amount: number): Point[] {
  if (!amount || points.length < 2) return points;
  return points.map((point, index) => {
    const before = index > 0 ? normal(points[index - 1]!, point) : null;
    const after = index < points.length - 1 ? normal(point, points[index + 1]!) : null;
    if (!before || !after) {
      const one = (before ?? after)!;
      return [point[0] + one[0] * amount, point[1] + one[1] * amount];
    }
    const sum: Point = [before[0] + after[0], before[1] + after[1]];
    const length = Math.hypot(sum[0], sum[1]) || 1;
    const scale = amount / ((sum[0] / length) * before[0] + (sum[1] / length) * before[1] || 1);
    return [point[0] + (sum[0] / length) * scale, point[1] + (sum[1] / length) * scale];
  });
}

/** The rail as a path: duplicate points dropped, every corner rounded unless kept square. */
function railPath(points: Point[], keep?: Set<string>): string {
  const clean = points.filter(
    (point, index) =>
      index === 0 || point[0] !== points[index - 1]![0] || point[1] !== points[index - 1]![1],
  );
  if (clean.length < 2) {
    return clean.length ? `M${clean[0]![0]} ${clean[0]![1]}` : "";
  }
  let path = `M${clean[0]![0]} ${clean[0]![1]}`;
  for (let index = 1; index < clean.length - 1; index++) {
    const [ax, ay] = clean[index - 1]!;
    const [bx, by] = clean[index]!;
    const [ex, ey] = clean[index + 1]!;
    const into = Math.hypot(bx - ax, by - ay);
    const out = Math.hypot(ex - bx, ey - by);
    const cross = (bx - ax) * (ey - by) - (by - ay) * (ex - bx);
    if (Math.abs(cross) < 0.01 || !into || !out || keep?.has(`${bx},${by}`)) {
      path += `L${bx} ${by}`;
      continue;
    }
    const radius = Math.min(CORNER, into / 2, out / 2);
    path +=
      `L${bx - ((bx - ax) / into) * radius} ${by - ((by - ay) / into) * radius}` +
      `Q${bx} ${by} ${bx + ((ex - bx) / out) * radius} ${by + ((ey - by) / out) * radius}`;
  }
  const last = clean[clean.length - 1]!;
  return `${path}L${last[0]} ${last[1]}`;
}

const edgeKey = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);

const stopOf = (route: Route) =>
  route.line.status === "done" ? route.stops.length : route.position;

const OVERLAP_X = 4;
const OVERLAP_Y = 2;

const overlaps = (a: Box, b: Box) =>
  a[0] < b[0] + b[2] + OVERLAP_X &&
  b[0] < a[0] + a[2] + OVERLAP_X &&
  a[1] < b[1] + b[3] + OVERLAP_Y &&
  b[1] < a[1] + a[3] + OVERLAP_Y;

const hits = (a: Box, b: Box) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

const labelBox = (station: MetroStation, point: Point, side: MetroLabelSide): Box => {
  const width = Math.min(LABEL_MAX, Array.from(station.label).length * 6.6 + 6);
  const [x, y] = point;
  const where: Record<MetroLabelSide, [number, number]> = {
    below: [x - width / 2, y + 12],
    above: [x - width / 2, y - 12 - 16],
    right: [x + 14, y - 8],
    left: [x - 14 - width, y - 8],
    "below-right": [x + 6, y + 8],
    "below-left": [x - 6 - width, y + 8],
    "above-right": [x + 6, y - 8 - 16],
    "above-left": [x - 6 - width, y - 8 - 16],
  };
  return [where[side][0], where[side][1], width, 16];
};

function buildDiagram(stations: MetroStation[], lines: MetroLine[], measured: number): Diagram {
  const byId = new Map<string, MetroStation>();
  for (const station of stations) {
    if (!byId.has(station.id) && Number.isFinite(station.col) && Number.isFinite(station.row)) {
      byId.set(station.id, station);
    }
  }
  const list = [...byId.values()];
  const maxCol = list.length ? Math.max(...list.map((station) => station.col)) : 0;
  const minCol = list.length ? Math.min(...list.map((station) => station.col)) : 0;
  const maxRow = list.length ? Math.max(...list.map((station) => station.row)) : 0;
  const minRow = list.length ? Math.min(...list.map((station) => station.row)) : 0;
  const colSpan = list.length ? maxCol - minCol : 0;
  const rowSpan = list.length ? maxRow - minRow : 0;
  const step = colSpan
    ? Math.max(STEP_MIN, Math.min(STEP_MAX, ((measured || 800) - 68) / colSpan))
    : STEP_MAX;
  const width = 68 + colSpan * step;
  const padTop =
    PAD_Y +
    (list.some((station) => station.row === minRow && station.labelSide === "above")
      ? LABEL_LIFT
      : 0);
  const padBottom =
    PAD_Y +
    (list.some((station) => station.row === maxRow && (station.labelSide ?? "below") === "below")
      ? LABEL_LIFT
      : 0);
  const height = padTop + rowSpan * ROW_STEP + padBottom;

  const at = (station: MetroStation): Point => [
    Math.round(PAD_X + (station.col - minCol) * step),
    Math.round(padTop + (station.row - minRow) * ROW_STEP),
  ];

  const routes = lines
    .map((line) => ({
      line,
      stops: line.stations.filter((id, index, all) => byId.has(id) && all.indexOf(id) === index),
    }))
    .filter((route) => route.stops.length > 0);

  const through = new Map<string, string[]>();
  for (const { line, stops } of routes) {
    for (const id of stops) through.set(id, [...(through.get(id) ?? []), line.id]);
  }
  const big = (id: string) => (through.get(id)?.length ?? 0) > 1;

  const edgeLanes = new Map<string, string[]>();
  for (const { line, stops } of routes) {
    stops.slice(1).forEach((id, index) => {
      const from = stops[index]!;
      const key = edgeKey(from, id);
      if (!edgeLanes.get(key)?.includes(line.id)) {
        edgeLanes.set(key, [...(edgeLanes.get(key) ?? []), line.id]);
      }
    });
  }

  const built: Route[] = routes.map(({ line, stops }) => {
    const points: Point[] = [at(byId.get(stops[0]!)!)];
    const index: number[] = [0];
    stops.slice(1).forEach((id, slot) => {
      const from = stops[slot]!;
      const [low, high] = from < id ? [from, id] : [id, from];
      const mode = big(high) ? "last" : big(low) ? "first" : "middle";
      const leg = elbow(at(byId.get(low)!), at(byId.get(high)!), mode);
      const lanes = edgeLanes.get(edgeKey(from, id)) ?? [line.id];
      const offset = (lanes.indexOf(line.id) - (lanes.length - 1) / 2) * LANE;
      let shifted = shift(leg, offset);
      if (from !== low) shifted = shifted.toReversed();
      if (
        shifted[0]![0] !== points[points.length - 1]![0] ||
        shifted[0]![1] !== points[points.length - 1]![1]
      ) {
        points.push(shifted[0]!);
      }
      points.push(...shifted.slice(1));
      index.push(points.length - 1);
    });
    const position = Math.max(0, stops.indexOf(line.at ?? stops[0]!));
    return { line, stops, points, index, position };
  });

  // Which way the rail enters each stop decides where its name can sit without crossing it.
  const sectors = new Map<string, Set<number>>();
  for (const { stops, points, index } of built) {
    for (let stop = 0; stop < stops.length; stop++) {
      const point = points[index[stop]!]!;
      const taken = sectors.get(stops[stop]!) ?? new Set<number>();
      for (const direction of [-1, 1] as const) {
        let scan = index[stop]! + direction;
        while (
          points[scan] &&
          Math.hypot(points[scan]![0] - point[0], points[scan]![1] - point[1]) < 14
        ) {
          scan += direction;
        }
        const next = points[scan];
        if (next) {
          const sector =
            ((Math.round(Math.atan2(next[1] - point[1], next[0] - point[0]) / (Math.PI / 4)) % 8) +
              8) %
            8;
          taken.add(sector);
        }
      }
      sectors.set(stops[stop]!, taken);
    }
  }

  const keep = new Set(list.map((station) => at(station).join(",")));
  const fit = measured && width > measured ? measured / width : 1;

  const side = new Map<string, MetroLabelSide>();
  const placed: Box[] = [];
  const dots: Box[] = list.map((station): Box => {
    const [x, y] = at(station);
    return [x - 6, y - 6, 12, 12];
  });
  list.forEach((station, stationIndex) => {
    const blocked = sectors.get(station.id) ?? new Set<number>();
    const preferred = station.labelSide ?? "below";
    const order = [preferred, ...SIDE_ORDER.filter((item) => item !== preferred)];
    const clear = (item: MetroLabelSide) => !SIDE_SECTORS[item].some((s) => blocked.has(s));
    const free = (item: MetroLabelSide) => {
      const box = labelBox(station, at(station), item);
      return (
        !placed.some((other) => overlaps(other, box)) &&
        !dots.some((dot, index) => index !== stationIndex && hits(box, dot))
      );
    };
    const chosen =
      order.find((item) => clear(item) && free(item)) ??
      order.find((item) => clear(item)) ??
      preferred;
    side.set(station.id, chosen);
    placed.push(labelBox(station, at(station), chosen));
  });

  return { byId, list, routes: built, through, side, width, height, fit, at, keep };
}

function Light({ d, ms }: { d: string; ms: number }) {
  const paths = useRef<Array<SVGPathElement | null>>([]);
  useLayoutEffect(() => {
    const elements = paths.current.filter((path): path is SVGPathElement => Boolean(path));
    if (elements.length === 0 || typeof elements[0]?.animate !== "function" || reducedMotion()) {
      return undefined;
    }
    const length = elements[0].getTotalLength();
    const animations = elements.map((path, index) => {
      const lead = (LIGHT_DASH * (index + 1)) / LIGHT_STREAMS;
      path.style.strokeDasharray = `${lead} ${length + 128}`;
      return path.animate(
        [{ strokeDashoffset: lead }, { strokeDashoffset: -(length + LIGHT_DASH) + lead }],
        {
          duration: ms,
          easing: "cubic-bezier(0.45, 0, 0.3, 1)",
          fill: "both",
        },
      );
    });
    return () => {
      for (const animation of animations) animation.cancel();
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the sweep restarts when the path or duration changes
  }, [d, ms]);
  return (
    <g className="ui-ammc__light">
      {Array.from({ length: LIGHT_STREAMS }, (_, index) => (
        <path
          // eslint-disable-next-line react/no-array-index-key -- the streams are positional
          key={index}
          ref={(path) => {
            paths.current[index] = path;
          }}
          d={d}
        />
      ))}
    </g>
  );
}

function Train({
  id,
  color,
  busy,
  x,
  y,
  path,
  token,
  dim,
  onArrive,
}: {
  id: string;
  color?: string;
  busy?: boolean;
  x: number;
  y: number;
  path?: string;
  token: number;
  dim: boolean;
  onArrive: (id: string, token: number) => void;
}) {
  const train = useRef<HTMLSpanElement>(null);
  const probe = useRef<SVGPathElement>(null);

  useLayoutEffect(() => {
    const element = train.current;
    if (!element) return;
    const instant = () => {
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };
    const track = probe.current;
    if (!path || !track || reducedMotion() || typeof track.getPointAtLength !== "function") {
      instant();
      if (path) onArrive(id, token);
      return undefined;
    }
    const length = track.getTotalLength();
    const started = performance.now();
    let frame = 0;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const step = (now: number) => {
      const at = Math.min(1, (now - started) / TRAIN_MS);
      const point = track.getPointAtLength(length * ease(at));
      element.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -50%)`;
      if (at < 1) frame = requestAnimationFrame(step);
      else onArrive(id, token);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [id, token, path, onArrive, x, y]);

  return (
    <>
      {path ? (
        <svg className="ui-ammc__probe" aria-hidden="true">
          <path ref={probe} d={path} />
        </svg>
      ) : null}
      <span
        ref={train}
        className="ui-ammc__train"
        data-dim={dim ? "" : undefined}
        aria-hidden="true"
        style={withVars({ "--ui-ammc-c": color })}
      >
        <TrainMark id={id} color={color} busy={busy} />
      </span>
    </>
  );
}

interface CardProps {
  anchor: HTMLElement;
  bounds: RefObject<HTMLElement | null>;
  label: string;
  focusIn: boolean;
  onClose: (focus?: boolean) => void;
  children: ReactNode;
}

function Card({ anchor, bounds, label, focusIn, onClose, children }: CardProps) {
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusIn) return;
    const element = card.current;
    const target =
      element?.querySelector<HTMLElement>(".ui-ammc__btn--primary") ??
      element?.querySelector<HTMLElement>(".ui-ammc__card-close");
    target?.focus();
  }, [focusIn]);

  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    try {
      element.showPopover?.();
    } catch {
      /* already open, or no popover support */
    }
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const frame = (bounds.current ?? document.body).getBoundingClientRect();
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const left = Math.max(8, frame.left);
      const right = Math.min(window.innerWidth - 8, frame.right);
      const x = Math.min(
        Math.max(rect.left + rect.width / 2 - width / 2, left),
        Math.max(left, right - width),
      );
      let y = rect.bottom + 10;
      let side = "below";
      if (y + height > window.innerHeight - 8 && rect.top - 10 - height > 8) {
        y = rect.top - 10 - height;
        side = "above";
      }
      element.style.left = `${Math.round(x)}px`;
      element.style.top = `${Math.round(y)}px`;
      element.dataset.side = side;
    };
    place();
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(place);
      observer.observe(element);
    }
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      try {
        element.hidePopover?.();
      } catch {
        /* already closed */
      }
    };
  }, [anchor, bounds]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (card.current?.contains(target) || anchor.contains(target)) return;
      if (target instanceof Element && target.closest(".ui-ammc__station, .ui-ammc__legend-item")) {
        return;
      }
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose(true);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [anchor, onClose]);

  return (
    <div ref={card} popover="manual" role="dialog" aria-label={label} className="ui-ammc__card">
      {children}
    </div>
  );
}

const CLOSE_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export function AgentMetroMap({
  stations,
  lines,
  title = "Metro map",
  onApprove,
  onReject,
  onSelect,
  className,
}: AgentMetroMapProps) {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  const [hover, setHover] = useState<{ kind: "station" | "line"; id: string } | null>(null);
  const [open, setOpen] = useState<OpenItem | null>(null);
  const openRef = useRef<OpenItem | null>(null);
  const [grow, setGrow] = useState<Map<string, Grow>>(new Map());
  const seen = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const element = track.current;
    if (!element) return;
    const read = () => setMeasured(element.clientWidth);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const colors = useMemo(
    () =>
      new Map(lines.map((line, index) => [line.id, line.color ?? COLORS[index % COLORS.length]!])),
    [lines],
  );
  const diagram = useMemo(
    () => buildDiagram(stations, lines, measured),
    [stations, lines, measured],
  );

  useEffect(() => {
    const readings: Array<{ id: string; from: number | undefined; position: number }> = [];
    for (const route of diagram.routes) {
      const id = route.line.id;
      readings.push({ id, from: seen.current.get(id), position: route.position });
      seen.current.set(id, route.position);
    }
    const moved = readings.some(
      (reading) => reading.from !== undefined && reading.from !== reading.position,
    );
    if (!moved) return;
    // eslint-disable-next-line react/set-state-in-effect -- growth follows the previous render's train positions
    setGrow((current) => {
      const next = new Map(current);
      for (const { id, from, position } of readings) {
        if (from === undefined) continue;
        if (position > from) {
          next.set(id, { from, to: position, n: (current.get(id)?.n ?? 0) + 1 });
        } else if (position < from) {
          next.delete(id);
        }
      }
      return next;
    });
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- only a new diagram moves the trains
  }, [diagram]);

  const arrived = useCallback((id: string, token: number) => {
    setGrow((current) => {
      if (current.get(id)?.n !== token) return current;
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }, []);

  const close = useCallback(
    (focus?: boolean) => {
      const item = openRef.current;
      if (focus && item) requestAnimationFrame(() => item.el.focus());
      if (item) onSelect?.(null);
      openRef.current = null;
      setOpen(null);
    },
    [onSelect],
  );

  const setItem = useCallback((item: OpenItem | null) => {
    openRef.current = item;
    setOpen(item);
  }, []);

  const lineIds = (id: string) => diagram.through.get(id) ?? [];
  const isBig = (id: string) => lineIds(id).length > 1;

  const stateOf = (station: MetroStation) => {
    if (station.status) return station.status;
    let here = false;
    let passed = false;
    for (const route of diagram.routes) {
      const index = route.stops.indexOf(station.id);
      if (index < 0) continue;
      const status = route.line.status ?? "idle";
      if (index === route.position && status !== "done" && status !== "idle") here = true;
      else if (index < route.position || (index === route.position && status === "done")) {
        passed = true;
      }
    }
    return here ? "now" : passed ? "done" : "ahead";
  };

  const focusLine = hover?.kind === "line" ? hover.id : open?.kind === "line" ? open.id : undefined;
  const focusStation =
    hover?.kind === "station" ? hover.id : open?.kind === "station" ? open.id : undefined;
  const focused = Boolean(focusLine || focusStation);
  const litLine = (id: string) =>
    focusLine ? focusLine === id : focusStation ? lineIds(focusStation).includes(id) : false;
  const litStation = (id: string) =>
    focusStation === id || (focusLine ? lineIds(id).includes(focusLine) : false);

  const stationOpen = open?.kind === "station" ? diagram.byId.get(open.id) : undefined;
  const lineOpen =
    open?.kind === "line" ? diagram.routes.find((route) => route.line.id === open.id) : undefined;

  return (
    <section ref={root} className={cn("ui-ammc", className)} aria-label={title}>
      <div className="ui-ammc__head">
        <b className="ui-ammc__title" dir="auto">
          {title}
        </b>
        <ul className="ui-ammc__legend" aria-label="Lines">
          {diagram.routes.map((route) => {
            const { line, stops } = route;
            const expanded = open?.kind === "line" && open.id === line.id;
            const dim = focused && !litLine(line.id);
            const stop = stops[route.position];
            const label = stop ? (diagram.byId.get(stop)?.label ?? "the start") : "the start";
            return (
              <li key={line.id}>
                <Button
                  unstyled
                  type="button"
                  className="ui-ammc__legend-item"
                  aria-expanded={expanded}
                  aria-label={`${line.name} line${line.model ? `, ${line.model}` : ""} – ${
                    line.status === "done" ? "arrived" : `at ${label}`
                  }, ${stopOf(route)} of ${stops.length} stations`}
                  data-dim={dim ? "" : undefined}
                  style={withVars({ "--ui-ammc-c": colors.get(line.id) })}
                  onPointerEnter={() => setHover({ kind: "line", id: line.id })}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover({ kind: "line", id: line.id })}
                  onBlur={() => setHover(null)}
                  onClick={(event) => {
                    const item = expanded
                      ? null
                      : {
                          kind: "line" as const,
                          id: line.id,
                          el: event.currentTarget,
                          kb: event.detail === 0,
                        };
                    setItem(item);
                    onSelect?.(item ? { line } : null);
                  }}
                >
                  <span className="ui-ammc__swatch" aria-hidden="true" />
                  <span className="ui-ammc__legend-name" dir="auto">
                    {line.name}
                  </span>
                  {line.logo ? (
                    <span className="ui-ammc__tile" aria-hidden="true">
                      {line.logo}
                    </span>
                  ) : null}
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="ui-ammc__track" ref={track}>
        {diagram.list.length === 0 ? (
          <p className="ui-ammc__empty">No lines yet</p>
        ) : (
          <div
            className="ui-ammc__canvas"
            style={{
              width: diagram.width,
              height: diagram.height,
              zoom: diagram.fit < 1 ? diagram.fit : undefined,
            }}
            data-focus={focused ? "" : undefined}
          >
            <svg
              className="ui-ammc__lines"
              width={diagram.width}
              height={diagram.height}
              viewBox={`0 0 ${diagram.width} ${diagram.height}`}
              aria-hidden="true"
            >
              {diagram.routes.map((route, position) => {
                const { line, points } = route;
                const movement = grow.get(line.id);
                const reached = movement
                  ? movement.from
                  : stopOf(route) >= route.stops.length
                    ? route.stops.length - 1
                    : route.position;
                const passed = points.slice(0, route.index[reached]! + 1);
                const grown = movement
                  ? points.slice(
                      route.index[movement.from] ?? 0,
                      (route.index[movement.to] ?? 0) + 1,
                    )
                  : null;
                return (
                  <g
                    key={line.id}
                    className="ui-ammc__line"
                    data-lit={litLine(line.id) ? "" : undefined}
                    style={withVars({
                      "--ui-ammc-c": colors.get(line.id),
                      "--ui-ammc-i": position,
                    })}
                  >
                    <path
                      className="ui-ammc__rail ui-ammc__rail--ahead"
                      d={railPath(points, diagram.keep)}
                    />
                    {passed.length > 1 ? (
                      <path className="ui-ammc__rail" d={railPath(passed, diagram.keep)} />
                    ) : null}
                    {grown && grown.length > 1 ? (
                      <>
                        <path
                          key={`g${movement!.n}`}
                          className="ui-ammc__rail ui-ammc__rail--grow"
                          d={railPath(grown, diagram.keep)}
                          pathLength={1}
                          style={{ animationDuration: `${TRAIN_MS}ms` }}
                        />
                        <Light
                          key={`l${movement!.n}`}
                          d={railPath(grown, diagram.keep)}
                          ms={LIGHT_MS}
                        />
                      </>
                    ) : null}
                  </g>
                );
              })}
              {diagram.list.map((station) => {
                const [x, y] = diagram.at(station);
                const ids = lineIds(station.id);
                const lit = litStation(station.id);
                return (
                  <circle
                    key={station.id}
                    className="ui-ammc__ring"
                    cx={x}
                    cy={y}
                    r={RING}
                    data-big={ids.length > 1 ? "" : undefined}
                    data-state={stateOf(station)}
                    data-lit={lit ? "" : undefined}
                    data-open={open?.kind === "station" && open.id === station.id ? "" : undefined}
                    data-dim={focused && !lit ? "" : undefined}
                    style={withVars({
                      "--ui-ammc-c": ids.length === 1 ? colors.get(ids[0]!) : "var(--ui-ammc-hub)",
                    })}
                  />
                );
              })}
            </svg>
            {diagram.list.map((station) => {
              const [x, y] = diagram.at(station);
              const ids = lineIds(station.id);
              const names = ids.map(
                (id) => diagram.routes.find((route) => route.line.id === id)?.line.name,
              );
              const expanded = open?.kind === "station" && open.id === station.id;
              const lit = litStation(station.id);
              const state = stateOf(station);
              return (
                <Button
                  unstyled
                  key={station.id}
                  type="button"
                  className="ui-ammc__station"
                  data-big={ids.length > 1 ? "" : undefined}
                  data-state={state}
                  data-side={diagram.side.get(station.id)}
                  data-lit={lit ? "" : undefined}
                  data-dim={focused && !lit ? "" : undefined}
                  aria-expanded={expanded}
                  aria-label={`${station.label}${ids.length > 1 ? " – interchange" : ""}, ${names.join(" and ")} line${names.length > 1 ? "s" : ""}, ${
                    STATE_WORD[state] ?? "not reached yet"
                  }`}
                  style={withVars({
                    left: `${x}px`,
                    top: `${y}px`,
                    "--ui-ammc-c": ids.length === 1 ? colors.get(ids[0]!) : "var(--ui-ammc-hub)",
                  })}
                  onPointerEnter={() => setHover({ kind: "station", id: station.id })}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover({ kind: "station", id: station.id })}
                  onBlur={() => setHover(null)}
                  onClick={(event) => {
                    const item = expanded
                      ? null
                      : {
                          kind: "station" as const,
                          id: station.id,
                          el: event.currentTarget,
                          kb: event.detail === 0,
                        };
                    setItem(item);
                    onSelect?.(item ? { station } : null);
                  }}
                >
                  <span className="ui-ammc__dot" />
                  <span className="ui-ammc__name" dir="auto">
                    {station.label}
                  </span>
                </Button>
              );
            })}
            {diagram.routes.map((route) => {
              const { line, points, index, position } = route;
              const status = line.status ?? "idle";
              const movement = grow.get(line.id);
              if (!movement && (status === "idle" || status === "done")) return null;
              const [x, y] = points[index[position]!]!;
              return (
                <Train
                  key={line.id}
                  id={line.id}
                  color={colors.get(line.id)}
                  busy={status !== "done" && status !== "idle"}
                  x={x}
                  y={y}
                  token={movement?.n ?? 0}
                  path={
                    movement
                      ? railPath(
                          points.slice(index[movement.from] ?? 0, (index[movement.to] ?? 0) + 1),
                          diagram.keep,
                        )
                      : undefined
                  }
                  dim={focused && !litLine(line.id)}
                  onArrive={arrived}
                />
              );
            })}
          </div>
        )}
      </div>
      {stationOpen && open ? (
        <Card
          key={`station:${stationOpen.id}`}
          anchor={open.el}
          bounds={root}
          label={stationOpen.label}
          focusIn={open.kb}
          onClose={close}
        >
          <div className="ui-ammc__card-top">
            <span className="ui-ammc__chip">
              {isBig(stationOpen.id) ? "Interchange" : "Station"}
            </span>
            <span className="ui-ammc__chip" data-state={stateOf(stationOpen)}>
              {CARD_STATE_WORD[stateOf(stationOpen)] ?? stateOf(stationOpen)}
            </span>
            {stationOpen.duration ? (
              <span className="ui-ammc__card-time">{formatDuration(stationOpen.duration)}</span>
            ) : null}
            <Button
              unstyled
              type="button"
              className="ui-ammc__card-close"
              aria-label="Close"
              onClick={() => close(true)}
            >
              {CLOSE_ICON}
            </Button>
          </div>
          <p className="ui-ammc__card-title" dir="auto">
            {stationOpen.label}
          </p>
          {stationOpen.detail ? (
            <p className="ui-ammc__card-text" dir="auto">
              {stationOpen.detail}
            </p>
          ) : null}
          <ul className="ui-ammc__card-list" aria-label="Lines">
            {lineIds(stationOpen.id).map((id) => {
              const route = diagram.routes.find((item) => item.line.id === id)!;
              const stop = route.stops.indexOf(stationOpen.id);
              return (
                <li key={id} style={withVars({ "--ui-ammc-c": colors.get(id) })}>
                  <span className="ui-ammc__swatch" aria-hidden="true" />
                  <span className="ui-ammc__card-who" dir="auto">
                    {route.line.name}
                  </span>
                  <span className="ui-ammc__card-muted">
                    stop {stop + 1} of {route.stops.length}
                  </span>
                </li>
              );
            })}
          </ul>
          {stationOpen.tools?.length ? (
            <ul className="ui-ammc__card-tools" aria-label="Tools">
              {stationOpen.tools.map((tool, slot) => {
                // A station can list the same tool twice, so the slot is part of the key.
                const toolKey = `${tool.name}:${slot}`;
                return (
                  <li key={toolKey}>
                    <span className="ui-ammc__tile" aria-hidden="true">
                      {tool.logo ?? <b>{Array.from(tool.name)[0]?.toUpperCase()}</b>}
                    </span>
                    <span dir="auto">{tool.name}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {stateOf(stationOpen) === "waiting" && (onApprove || onReject) ? (
            <div className="ui-ammc__card-actions">
              {onReject ? (
                <Button
                  unstyled
                  type="button"
                  className="ui-ammc__btn"
                  onClick={() => {
                    onReject(stationOpen);
                    close(true);
                  }}
                >
                  Reject
                </Button>
              ) : null}
              {onApprove ? (
                <Button
                  unstyled
                  type="button"
                  className="ui-ammc__btn ui-ammc__btn--primary"
                  onClick={() => {
                    onApprove(stationOpen);
                    close(true);
                  }}
                >
                  Approve
                </Button>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}
      {lineOpen && open ? (
        <Card
          key={`line:${lineOpen.line.id}`}
          anchor={open.el}
          bounds={root}
          label={`${lineOpen.line.name} line`}
          focusIn={open.kb}
          onClose={close}
        >
          <div className="ui-ammc__card-top">
            <TrainMark
              id={lineOpen.line.id}
              color={colors.get(lineOpen.line.id)}
              busy={lineOpen.line.status !== "done" && lineOpen.line.status !== "idle"}
            />
            <p className="ui-ammc__card-name" dir="auto">
              {lineOpen.line.name}
            </p>
            <Button
              unstyled
              type="button"
              className="ui-ammc__card-close"
              aria-label="Close"
              onClick={() => close(true)}
            >
              {CLOSE_ICON}
            </Button>
          </div>
          {lineOpen.line.model ? (
            <p className="ui-ammc__card-model">
              {lineOpen.line.logo ? (
                <span className="ui-ammc__tile" aria-hidden="true">
                  {lineOpen.line.logo}
                </span>
              ) : null}
              <span dir="auto">{lineOpen.line.model}</span>
            </p>
          ) : null}
          <ol
            className="ui-ammc__card-stops"
            style={withVars({ "--ui-ammc-c": colors.get(lineOpen.line.id) })}
          >
            {lineOpen.stops.map((id, index) => {
              const station = diagram.byId.get(id);
              const here = index === lineOpen.position && lineOpen.line.status !== "done";
              return (
                <li
                  key={id}
                  data-passed={index < stopOf(lineOpen) ? "" : undefined}
                  data-here={here ? "" : undefined}
                >
                  <span className="ui-ammc__stop-dot" aria-hidden="true" />
                  <span dir="auto">{station?.label ?? id}</span>
                  {here ? (
                    <span className="ui-ammc__chip" data-state="now">
                      Now
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </Card>
      ) : null}
    </section>
  );
}
