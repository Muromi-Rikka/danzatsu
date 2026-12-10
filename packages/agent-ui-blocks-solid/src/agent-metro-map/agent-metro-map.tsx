import { For, Show, createEffect, createMemo, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-metro-map/agent-metro-map.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  logo?: JSX.Element;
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
  logo?: JSX.Element;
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

function TrainMark(props: { id: string; color?: string; busy?: boolean }): JSX.Element {
  const bits = createMemo(() => bitsOf(props.id));
  return (
    <span
      class="ui-ammc__mark"
      data-busy={props.busy ? "" : undefined}
      aria-hidden="true"
      style={withVars({ "--ui-ammc-c": props.color })}
    >
      <For each={DOT_SLOTS}>
        {(slot) => (
          <i
            data-on={bits()[slot] ? "" : undefined}
            style={{ "animation-delay": `${DOT_DELAYS[slot] ?? 0}ms` }}
          />
        )}
      </For>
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

function Light(props: { d: string; ms: number }): JSX.Element {
  const paths: Array<SVGPathElement | undefined> = [];
  // Solid 2 effects re-run whenever their compute re-runs, even with equal
  // values; a memo lets `equals` stop the sweep from restarting on unrelated
  // parent updates (the same string path still notifies through its source).
  const sweep = createMemo(() => ({ d: props.d, ms: props.ms }), {
    equals: (a, b) => a.d === b.d && a.ms === b.ms,
  });
  createEffect(sweep, ({ ms }) => {
    const elements = paths.filter((path): path is SVGPathElement => Boolean(path));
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
  });
  return (
    <g class="ui-ammc__light">
      {Array.from({ length: LIGHT_STREAMS }, (_, index) => (
        <path
          ref={(path) => {
            paths[index] = path;
          }}
          d={props.d}
        />
      ))}
    </g>
  );
}

function Train(props: {
  id: string;
  color?: string;
  busy?: boolean;
  x: number;
  y: number;
  path?: string;
  token: number;
  dim: boolean;
  onArrive: (id: string, token: number) => void;
}): JSX.Element {
  let trainEl: HTMLSpanElement | undefined;
  let probeEl: SVGPathElement | undefined;

  // React compares `[id, token, path, onArrive, x, y]` by value, so an
  // unrelated parent render keeps the glide running. Solid 2 effects never
  // compare: every notification of `grow()` (another line landing, a re-render
  // with the same stops) re-ran the apply and restarted the train from the
  // start of its rail. A memo with element-wise equality restores those
  // semantics; `onArrive` is read in the untracked apply, not in compute.
  const motion = createMemo(
    () => ({ id: props.id, token: props.token, path: props.path, x: props.x, y: props.y }),
    {
      equals: (a, b) =>
        a.id === b.id && a.token === b.token && a.path === b.path && a.x === b.x && a.y === b.y,
    },
  );
  createEffect(motion, ({ id, token, path, x, y }) => {
    const element = trainEl;
    if (!element) return undefined;
    const onArrive = props.onArrive;
    const instant = () => {
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };
    const track = probeEl;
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
  });

  return (
    <>
      <Show when={props.path}>
        <svg class="ui-ammc__probe" aria-hidden="true">
          <path
            ref={(node) => {
              probeEl = node;
            }}
            d={props.path}
          />
        </svg>
      </Show>
      <span
        ref={(node) => {
          trainEl = node;
        }}
        class="ui-ammc__train"
        data-dim={props.dim ? "" : undefined}
        aria-hidden="true"
        style={withVars({ "--ui-ammc-c": props.color })}
      >
        <TrainMark id={props.id} color={props.color} busy={props.busy} />
      </span>
    </>
  );
}

interface CardProps {
  anchor: HTMLElement | undefined;
  label: string;
  focusIn: boolean;
  onClose: (focus?: boolean) => void;
  children: JSX.Element;
}

function Card(props: CardProps): JSX.Element {
  let cardEl: HTMLDivElement | undefined;

  const place = (anchor: HTMLElement): void => {
    const element = cardEl;
    if (!element) return;
    const rect = anchor.getBoundingClientRect();
    const frame = (element.closest(".ui-ammc") ?? document.body).getBoundingClientRect();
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

  createEffect(
    () => [props.anchor] as const,
    ([anchor]) => {
      const element = cardEl;
      if (!element || !anchor) return undefined;
      place(anchor);
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => place(anchor));
        observer.observe(element);
      }
      const onPlace = () => place(anchor);
      window.addEventListener("scroll", onPlace, true);
      window.addEventListener("resize", onPlace);
      return () => {
        observer?.disconnect();
        window.removeEventListener("scroll", onPlace, true);
        window.removeEventListener("resize", onPlace);
      };
    },
  );

  createEffect(
    () => [props.focusIn] as const,
    ([focusIn]) => {
      if (!focusIn) return undefined;
      const element = cardEl;
      const target =
        element?.querySelector<HTMLElement>(".ui-ammc__btn--primary") ??
        element?.querySelector<HTMLElement>(".ui-ammc__card-close");
      target?.focus();
      return undefined;
    },
  );

  onSettled(() => {
    const element = cardEl;
    if (!element) return undefined;
    try {
      element.showPopover?.();
    } catch {
      /* already open, or no popover support */
    }
    return () => {
      try {
        element.hidePopover?.();
      } catch {
        /* already closed */
      }
    };
  });

  createEffect(
    () => [props.anchor] as const,
    ([anchor]) => {
      const onPointerDown = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (cardEl?.contains(target) || anchor?.contains(target)) return;
        if (
          target instanceof Element &&
          target.closest(".ui-ammc__station, .ui-ammc__legend-item")
        ) {
          return;
        }
        props.onClose();
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") props.onClose(true);
      };
      document.addEventListener("pointerdown", onPointerDown);
      document.addEventListener("keydown", onKeyDown);
      return () => {
        document.removeEventListener("pointerdown", onPointerDown);
        document.removeEventListener("keydown", onKeyDown);
      };
    },
  );

  return (
    <div
      ref={(node) => {
        cardEl = node;
      }}
      popover="manual"
      role="dialog"
      aria-label={props.label}
      class="ui-ammc__card"
    >
      {props.children}
    </div>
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

export function AgentMetroMap(props: AgentMetroMapProps): JSX.Element {
  let trackEl: HTMLDivElement | undefined;
  const [measured, setMeasured] = createSignal(0);
  const [hover, setHover] = createSignal<{ kind: "station" | "line"; id: string } | null>(null);
  const [open, setOpen] = createSignal<OpenItem | null>(null);
  let openRef: OpenItem | null = null;
  const [grow, setGrow] = createSignal<Map<string, Grow>>(new Map());
  const seen = new Map<string, number>();

  onSettled(() => {
    const element = trackEl;
    if (!element) return undefined;
    const read = () => setMeasured(() => element.clientWidth);
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  });

  const title = (): string => (props.title === undefined ? "Metro map" : props.title);

  const colors = createMemo(
    () =>
      new Map(
        props.lines.map((line, index) => [line.id, line.color ?? COLORS[index % COLORS.length]!]),
      ),
  );
  const diagram = createMemo(() => buildDiagram(props.stations, props.lines, measured()));

  createEffect(
    () => [diagram()] as const,
    ([layout]) => {
      const readings: Array<{ id: string; from: number | undefined; position: number }> = [];
      for (const route of layout.routes) {
        const id = route.line.id;
        readings.push({ id, from: seen.get(id), position: route.position });
        seen.set(id, route.position);
      }
      const moved = readings.some(
        (reading) => reading.from !== undefined && reading.from !== reading.position,
      );
      if (!moved) return undefined;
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
      return undefined;
    },
  );

  const arrived = (id: string, token: number): void => {
    setGrow((current) => {
      if (current.get(id)?.n !== token) return current;
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  };

  const close = (focus?: boolean): void => {
    const item = openRef;
    if (focus && item) requestAnimationFrame(() => item.el.focus());
    if (item) props.onSelect?.(null);
    openRef = null;
    setOpen(null);
  };

  const setItem = (item: OpenItem | null): void => {
    openRef = item;
    setOpen(() => item);
  };

  const lineIds = (id: string): string[] => diagram().through.get(id) ?? [];
  const isBig = (id: string): boolean => lineIds(id).length > 1;

  const stateOf = (station: MetroStation): string => {
    if (station.status) return station.status;
    let here = false;
    let passed = false;
    for (const route of diagram().routes) {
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

  const focusLine = (): string | undefined =>
    hover()?.kind === "line" ? hover()?.id : open()?.kind === "line" ? open()?.id : undefined;
  const focusStation = (): string | undefined =>
    hover()?.kind === "station" ? hover()?.id : open()?.kind === "station" ? open()?.id : undefined;
  const focused = (): boolean => Boolean(focusLine() || focusStation());
  const litLine = (id: string): boolean =>
    focusLine()
      ? focusLine() === id
      : focusStation()
        ? lineIds(focusStation()!).includes(id)
        : false;
  const litStation = (id: string): boolean =>
    focusStation() === id || (focusLine() ? lineIds(id).includes(focusLine()!) : false);

  const stationOpen = createMemo(() => {
    const item = open();
    return item?.kind === "station" ? diagram().byId.get(item.id) : undefined;
  });
  const lineOpen = createMemo(() => {
    const item = open();
    return item?.kind === "line"
      ? diagram().routes.find((route) => route.line.id === item.id)
      : undefined;
  });

  return (
    <section class={cn("ui-ammc", props.className)} aria-label={title()}>
      <div class="ui-ammc__head">
        <b class="ui-ammc__title" dir="auto">
          {title()}
        </b>
        <ul class="ui-ammc__legend" aria-label="Lines">
          <For each={diagram().routes} keyed={(route) => route.line.id}>
            {(route) => {
              const expanded = (): boolean =>
                open()?.kind === "line" && open()?.id === route().line.id;
              const dim = (): boolean => focused() && !litLine(route().line.id);
              const stopLabel = (): string => {
                const stop = route().stops[route().position];
                return stop ? (diagram().byId.get(stop)?.label ?? "the start") : "the start";
              };
              const ariaLabel = (): string =>
                `${route().line.name} line${
                  route().line.model ? `, ${route().line.model}` : ""
                } – ${
                  route().line.status === "done" ? "arrived" : `at ${stopLabel()}`
                }, ${stopOf(route())} of ${route().stops.length} stations`;
              return (
                <li>
                  <Button
                    unstyled
                    type="button"
                    class="ui-ammc__legend-item"
                    aria-expanded={expanded() ? "true" : "false"}
                    aria-label={ariaLabel()}
                    data-dim={dim() ? "" : undefined}
                    style={withVars({ "--ui-ammc-c": colors().get(route().line.id) })}
                    onPointerEnter={() => setHover({ kind: "line", id: route().line.id })}
                    onPointerLeave={() => setHover(null)}
                    onFocusIn={() => setHover({ kind: "line", id: route().line.id })}
                    onFocusOut={() => setHover(null)}
                    onClick={(event) => {
                      const expandedNow = expanded();
                      const item = expandedNow
                        ? null
                        : {
                            kind: "line" as const,
                            id: route().line.id,
                            el: event.currentTarget,
                            kb: event.detail === 0,
                          };
                      setItem(item);
                      props.onSelect?.(item ? { line: route().line } : null);
                    }}
                  >
                    <span class="ui-ammc__swatch" aria-hidden="true" />
                    <span class="ui-ammc__legend-name" dir="auto">
                      {route().line.name}
                    </span>
                    <Show when={route().line.logo}>
                      <span class="ui-ammc__tile" aria-hidden="true">
                        {route().line.logo}
                      </span>
                    </Show>
                  </Button>
                </li>
              );
            }}
          </For>
        </ul>
      </div>
      <div
        class="ui-ammc__track"
        ref={(node) => {
          trackEl = node;
        }}
      >
        <Show
          when={diagram().list.length > 0}
          fallback={<p class="ui-ammc__empty">No lines yet</p>}
        >
          <div
            class="ui-ammc__canvas"
            style={{
              width: `${diagram().width}px`,
              height: `${diagram().height}px`,
              zoom: diagram().fit < 1 ? diagram().fit : undefined,
            }}
            data-focus={focused() ? "" : undefined}
          >
            <svg
              class="ui-ammc__lines"
              width={diagram().width}
              height={diagram().height}
              viewBox={`0 0 ${diagram().width} ${diagram().height}`}
              aria-hidden="true"
            >
              <For each={diagram().routes} keyed={(route) => route.line.id}>
                {(route, position) => {
                  const movement = (): Grow | undefined => grow().get(route().line.id);
                  const passed = (): Point[] => {
                    const current = movement();
                    const next = route();
                    const reached = current
                      ? current.from
                      : stopOf(next) >= next.stops.length
                        ? next.stops.length - 1
                        : next.position;
                    return next.points.slice(0, (next.index[reached] ?? 0) + 1);
                  };
                  const grownFor = (spot: Grow): Point[] => {
                    const next = route();
                    return next.points.slice(
                      next.index[spot.from] ?? 0,
                      (next.index[spot.to] ?? 0) + 1,
                    );
                  };
                  return (
                    <g
                      class="ui-ammc__line"
                      data-lit={litLine(route().line.id) ? "" : undefined}
                      style={withVars({
                        "--ui-ammc-c": colors().get(route().line.id),
                        "--ui-ammc-i": position(),
                      })}
                    >
                      <path
                        class="ui-ammc__rail ui-ammc__rail--ahead"
                        d={railPath(route().points, diagram().keep)}
                      />
                      <Show when={passed().length > 1}>
                        <path class="ui-ammc__rail" d={railPath(passed(), diagram().keep)} />
                      </Show>
                      <Show when={movement()} keyed>
                        {(spot) => (
                          <>
                            <path
                              class="ui-ammc__rail ui-ammc__rail--grow"
                              d={railPath(grownFor(spot), diagram().keep)}
                              pathLength={1}
                              style={{ "animation-duration": `${TRAIN_MS}ms` }}
                            />
                            <Light d={railPath(grownFor(spot), diagram().keep)} ms={LIGHT_MS} />
                          </>
                        )}
                      </Show>
                    </g>
                  );
                }}
              </For>
              <For each={diagram().list} keyed={(station) => station.id}>
                {(station) => {
                  const ids = (): string[] => lineIds(station().id);
                  const point = (): Point => diagram().at(station());
                  return (
                    <circle
                      class="ui-ammc__ring"
                      cx={point()[0]}
                      cy={point()[1]}
                      r={RING}
                      data-big={ids().length > 1 ? "" : undefined}
                      data-state={stateOf(station())}
                      data-lit={litStation(station().id) ? "" : undefined}
                      data-open={
                        open()?.kind === "station" && open()?.id === station().id ? "" : undefined
                      }
                      data-dim={focused() && !litStation(station().id) ? "" : undefined}
                      style={withVars({
                        "--ui-ammc-c":
                          ids().length === 1 ? colors().get(ids()[0]!) : "var(--ui-ammc-hub)",
                      })}
                    />
                  );
                }}
              </For>
            </svg>
            <For each={diagram().list} keyed={(station) => station.id}>
              {(station) => {
                const point = (): Point => diagram().at(station());
                const ids = (): string[] => lineIds(station().id);
                const state = (): string => stateOf(station());
                const lit = (): boolean => litStation(station().id);
                const expanded = (): boolean =>
                  open()?.kind === "station" && open()?.id === station().id;
                const ariaLabel = (): string => {
                  const names = ids().map(
                    (id) => diagram().routes.find((route) => route.line.id === id)?.line.name,
                  );
                  return `${station().label}${
                    ids().length > 1 ? " – interchange" : ""
                  }, ${names.join(" and ")} line${names.length > 1 ? "s" : ""}, ${
                    STATE_WORD[state()] ?? "not reached yet"
                  }`;
                };
                return (
                  <Button
                    unstyled
                    type="button"
                    class="ui-ammc__station"
                    data-big={ids().length > 1 ? "" : undefined}
                    data-state={state()}
                    data-side={diagram().side.get(station().id)}
                    data-lit={lit() ? "" : undefined}
                    data-dim={focused() && !lit() ? "" : undefined}
                    aria-expanded={expanded() ? "true" : "false"}
                    aria-label={ariaLabel()}
                    style={withVars({
                      left: `${point()[0]}px`,
                      top: `${point()[1]}px`,
                      "--ui-ammc-c":
                        ids().length === 1 ? colors().get(ids()[0]!) : "var(--ui-ammc-hub)",
                    })}
                    onPointerEnter={() => setHover({ kind: "station", id: station().id })}
                    onPointerLeave={() => setHover(null)}
                    onFocusIn={() => setHover({ kind: "station", id: station().id })}
                    onFocusOut={() => setHover(null)}
                    onClick={(event) => {
                      const item = expanded()
                        ? null
                        : {
                            kind: "station" as const,
                            id: station().id,
                            el: event.currentTarget,
                            kb: event.detail === 0,
                          };
                      setItem(item);
                      props.onSelect?.(item ? { station: station() } : null);
                    }}
                  >
                    <span class="ui-ammc__dot" />
                    <span class="ui-ammc__name" dir="auto">
                      {station().label}
                    </span>
                  </Button>
                );
              }}
            </For>
            <For each={diagram().routes} keyed={(route) => route.line.id}>
              {(route) => {
                const status = (): MetroLineStatus => route().line.status ?? "idle";
                const movement = (): Grow | undefined => grow().get(route().line.id);
                const shown = (): boolean =>
                  Boolean(movement()) || (status() !== "idle" && status() !== "done");
                const point = (): Point => route().points[route().index[route().position]!]!;
                const path = (): string | undefined => {
                  const spot = movement();
                  if (!spot) return undefined;
                  const next = route();
                  return railPath(
                    next.points.slice(next.index[spot.from] ?? 0, (next.index[spot.to] ?? 0) + 1),
                    diagram().keep,
                  );
                };
                return (
                  <Show when={shown()}>
                    <Train
                      id={route().line.id}
                      color={colors().get(route().line.id)}
                      busy={status() !== "done" && status() !== "idle"}
                      x={point()[0]}
                      y={point()[1]}
                      token={movement()?.n ?? 0}
                      path={path()}
                      dim={focused() && !litLine(route().line.id)}
                      onArrive={arrived}
                    />
                  </Show>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
      <Show when={stationOpen()} keyed>
        {(station) => (
          <Card
            anchor={open()?.el}
            label={station.label}
            focusIn={open()?.kb ?? false}
            onClose={close}
          >
            <div class="ui-ammc__card-top">
              <span class="ui-ammc__chip">{isBig(station.id) ? "Interchange" : "Station"}</span>
              <span class="ui-ammc__chip" data-state={stateOf(station)}>
                {CARD_STATE_WORD[stateOf(station)] ?? stateOf(station)}
              </span>
              <Show when={station.duration}>
                <span class="ui-ammc__card-time">{formatDuration(station.duration ?? 0)}</span>
              </Show>
              <Button
                unstyled
                type="button"
                class="ui-ammc__card-close"
                aria-label="Close"
                onClick={() => close(true)}
              >
                <CloseIcon />
              </Button>
            </div>
            <p class="ui-ammc__card-title" dir="auto">
              {station.label}
            </p>
            <Show when={station.detail}>
              <p class="ui-ammc__card-text" dir="auto">
                {station.detail}
              </p>
            </Show>
            <ul class="ui-ammc__card-list" aria-label="Lines">
              <For each={lineIds(station.id)}>
                {(id) => {
                  const route = (): Route | undefined =>
                    diagram().routes.find((item) => item.line.id === id);
                  const stop = (): number => route()?.stops.indexOf(station.id) ?? -1;
                  return (
                    <li style={withVars({ "--ui-ammc-c": colors().get(id) })}>
                      <span class="ui-ammc__swatch" aria-hidden="true" />
                      <span class="ui-ammc__card-who" dir="auto">
                        {route()?.line.name}
                      </span>
                      <span class="ui-ammc__card-muted">
                        stop {stop() + 1} of {route()?.stops.length ?? 0}
                      </span>
                    </li>
                  );
                }}
              </For>
            </ul>
            <Show when={station.tools?.length}>
              <ul class="ui-ammc__card-tools" aria-label="Tools">
                {(station.tools ?? []).map((tool) => (
                  <li>
                    <span class="ui-ammc__tile" aria-hidden="true">
                      {tool.logo ?? <b>{Array.from(tool.name)[0]?.toUpperCase()}</b>}
                    </span>
                    <span dir="auto">{tool.name}</span>
                  </li>
                ))}
              </ul>
            </Show>
            <Show when={stateOf(station) === "waiting" && (props.onApprove || props.onReject)}>
              <div class="ui-ammc__card-actions">
                <Show when={props.onReject}>
                  <Button
                    unstyled
                    type="button"
                    class="ui-ammc__btn"
                    onClick={() => {
                      props.onReject?.(station);
                      close(true);
                    }}
                  >
                    Reject
                  </Button>
                </Show>
                <Show when={props.onApprove}>
                  <Button
                    unstyled
                    type="button"
                    class="ui-ammc__btn ui-ammc__btn--primary"
                    onClick={() => {
                      props.onApprove?.(station);
                      close(true);
                    }}
                  >
                    Approve
                  </Button>
                </Show>
              </div>
            </Show>
          </Card>
        )}
      </Show>
      <Show when={lineOpen()}>
        {(route) => (
          <Card
            anchor={open()?.el}
            label={`${route().line.name} line`}
            focusIn={open()?.kb ?? false}
            onClose={close}
          >
            <div class="ui-ammc__card-top">
              <TrainMark
                id={route().line.id}
                color={colors().get(route().line.id)}
                busy={route().line.status !== "done" && route().line.status !== "idle"}
              />
              <p class="ui-ammc__card-name" dir="auto">
                {route().line.name}
              </p>
              <Button
                unstyled
                type="button"
                class="ui-ammc__card-close"
                aria-label="Close"
                onClick={() => close(true)}
              >
                <CloseIcon />
              </Button>
            </div>
            <Show when={route().line.model}>
              <p class="ui-ammc__card-model">
                <Show when={route().line.logo}>
                  <span class="ui-ammc__tile" aria-hidden="true">
                    {route().line.logo}
                  </span>
                </Show>
                <span dir="auto">{route().line.model}</span>
              </p>
            </Show>
            <ol
              class="ui-ammc__card-stops"
              style={withVars({ "--ui-ammc-c": colors().get(route().line.id) })}
            >
              <For each={route().stops} keyed={(id) => id}>
                {(stopId) => {
                  const here = (): boolean =>
                    route().stops.indexOf(stopId()) === route().position &&
                    route().line.status !== "done";
                  return (
                    <li
                      data-passed={
                        route().stops.indexOf(stopId()) < stopOf(route()) ? "" : undefined
                      }
                      data-here={here() ? "" : undefined}
                    >
                      <span class="ui-ammc__stop-dot" aria-hidden="true" />
                      <span dir="auto">{diagram().byId.get(stopId())?.label ?? stopId()}</span>
                      <Show when={here()}>
                        <span class="ui-ammc__chip" data-state="now">
                          Now
                        </span>
                      </Show>
                    </li>
                  );
                }}
              </For>
            </ol>
          </Card>
        )}
      </Show>
    </section>
  );
}
