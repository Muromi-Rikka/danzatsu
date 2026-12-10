import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-metro-map/agent-metro-map.css";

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
  logo?: TemplateRef<unknown> | null;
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
  logo?: TemplateRef<unknown> | null;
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

const LIGHT_STREAMS_RANGE = Array.from({ length: LIGHT_STREAMS }, (_, index) => index);
const DOT_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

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

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-metro-train",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (path()) {
      <svg class="ui-ammc__probe" aria-hidden="true">
        <path #probe [attr.d]="path()" />
      </svg>
    }
    <span
      #train
      class="ui-ammc__train"
      [attr.data-dim]="dim() ? '' : null"
      aria-hidden="true"
      [attr.style]="trainStyle()"
    >
      <span class="ui-ammc__mark" [attr.data-busy]="busy() ? '' : null">
        @for (slot of DOT_SLOTS; track slot) {
          <i
            [attr.data-on]="marks()[slot] ? '' : null"
            [attr.style]="'animation-delay: ' + DOT_DELAYS[slot] + 'ms'"
          ></i>
        }
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MetroTrain {
  readonly id = input("train");
  readonly color = input<string>();
  readonly busy = input(false);
  readonly x = input(0);
  readonly y = input(0);
  readonly path = input<string>();
  readonly token = input(0);
  readonly dim = input(false);

  readonly arrived = output<number>();

  protected readonly DOT_DELAYS = DOT_DELAYS;
  protected readonly DOT_SLOTS = DOT_SLOTS;

  private readonly trainRef = viewChild<ElementRef<HTMLSpanElement>>("train");
  private readonly probeRef = viewChild<ElementRef<SVGPathElement>>("probe");

  protected readonly marks = computed(() => bitsOf(this.id()));
  protected readonly trainStyle = computed(() => cssText({ "--ui-ammc-c": this.color() }));

  constructor() {
    afterRenderEffect((onCleanup) => {
      const element = this.trainRef()?.nativeElement;
      const token = this.token();
      const path = this.path();
      const x = this.x();
      const y = this.y();
      if (!element) return;
      const instant = (): void => {
        element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      };
      const track = this.probeRef()?.nativeElement;
      if (!path || !track || reducedMotion() || typeof track.getPointAtLength !== "function") {
        instant();
        if (path) this.arrived.emit(token);
        return;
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
        else this.arrived.emit(token);
      };
      frame = requestAnimationFrame(step);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }
}

@Component({
  selector: "dz-agent-metro-map",
  imports: [NgTemplateOutlet, MetroTrain],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section #root [attr.class]="rootClass()" [attr.aria-label]="title()">
      <div class="ui-ammc__head">
        <b class="ui-ammc__title" dir="auto">{{ title() }}</b>
        <ul class="ui-ammc__legend" aria-label="Lines">
          @for (route of diagram().routes; track route.line.id) {
            <li>
              <button
                type="button"
                class="ui-ammc__legend-item"
                [attr.aria-expanded]="isLineOpen(route.line.id)"
                [attr.aria-label]="legendAria(route)"
                [attr.data-dim]="isLineDim(route.line.id) ? '' : null"
                [attr.style]="cssText({ '--ui-ammc-c': colors().get(route.line.id) })"
                (pointerenter)="hover.set({ kind: 'line', id: route.line.id })"
                (pointerleave)="hover.set(null)"
                (focus)="hover.set({ kind: 'line', id: route.line.id })"
                (blur)="hover.set(null)"
                (click)="toggleLine(route, $event)"
              >
                <span class="ui-ammc__swatch" aria-hidden="true"></span>
                <span class="ui-ammc__legend-name" dir="auto">{{ route.line.name }}</span>
                @if (route.line.logo; as logo) {
                  <span class="ui-ammc__tile" aria-hidden="true">
                    <ng-container *ngTemplateOutlet="logo" />
                  </span>
                }
              </button>
            </li>
          }
        </ul>
      </div>
      <div #track class="ui-ammc__track">
        @if (diagram().list.length === 0) {
          <p class="ui-ammc__empty">No lines yet</p>
        } @else {
          <div
            class="ui-ammc__canvas"
            [attr.style]="canvasStyle()"
            [attr.data-focus]="focused() ? '' : null"
          >
            <svg
              class="ui-ammc__lines"
              [attr.width]="diagram().width"
              [attr.height]="diagram().height"
              [attr.viewBox]="'0 0 ' + diagram().width + ' ' + diagram().height"
              aria-hidden="true"
            >
              @for (route of diagram().routes; track route.line.id; let position = $index) {
                <g
                  class="ui-ammc__line"
                  [attr.data-lit]="litLine(route.line.id) ? '' : null"
                  [attr.style]="lineStyle(route.line.id, position)"
                >
                  <path class="ui-ammc__rail ui-ammc__rail--ahead" [attr.d]="aheadPath(route)" />
                  @if (passedPath(route); as passed) {
                    <path class="ui-ammc__rail" [attr.d]="passed" />
                  }
                  @if (grownPath(route); as grown) {
                    @for (token of [growthOf(route)?.n ?? 0]; track token) {
                      <path
                        class="ui-ammc__rail ui-ammc__rail--grow"
                        [attr.d]="grown"
                        pathLength="1"
                        [attr.style]="'animation-duration: ' + TRAIN_MS + 'ms'"
                      />
                      <g #light class="ui-ammc__light">
                        @for (stream of LIGHT_STREAMS_RANGE; track stream) {
                          <path [attr.d]="grown" />
                        }
                      </g>
                    }
                  }
                </g>
              }
              @for (station of diagram().list; track station.id) {
                <circle
                  class="ui-ammc__ring"
                  [attr.cx]="diagram().at(station)[0]"
                  [attr.cy]="diagram().at(station)[1]"
                  [attr.r]="RING"
                  [attr.data-big]="isBig(station.id) ? '' : null"
                  [attr.data-state]="stateOf(station)"
                  [attr.data-lit]="litStation(station.id) ? '' : null"
                  [attr.data-open]="isStationOpen(station.id) ? '' : null"
                  [attr.data-dim]="focused() && !litStation(station.id) ? '' : null"
                  [attr.style]="stationColour(station.id)"
                />
              }
            </svg>
            @for (station of diagram().list; track station.id) {
              <button
                type="button"
                class="ui-ammc__station"
                [attr.data-big]="isBig(station.id) ? '' : null"
                [attr.data-state]="stateOf(station)"
                [attr.data-side]="diagram().side.get(station.id)"
                [attr.data-lit]="litStation(station.id) ? '' : null"
                [attr.data-dim]="focused() && !litStation(station.id) ? '' : null"
                [attr.aria-expanded]="isStationOpen(station.id)"
                [attr.aria-label]="stationAria(station)"
                [attr.style]="stationStyle(station)"
                (pointerenter)="hover.set({ kind: 'station', id: station.id })"
                (pointerleave)="hover.set(null)"
                (focus)="hover.set({ kind: 'station', id: station.id })"
                (blur)="hover.set(null)"
                (click)="toggleStation(station, $event)"
              >
                <span class="ui-ammc__dot"></span>
                <span class="ui-ammc__name" dir="auto">{{ station.label }}</span>
              </button>
            }
            @for (route of diagram().routes; track route.line.id) {
              @if (trainVisible(route)) {
                <dz-metro-train
                  [id]="route.line.id"
                  [color]="colors().get(route.line.id)"
                  [busy]="isBusyLine(route.line)"
                  [x]="trainPoint(route)[0]"
                  [y]="trainPoint(route)[1]"
                  [token]="growthOf(route)?.n ?? 0"
                  [path]="trainPath(route)"
                  [dim]="focused() && !litLine(route.line.id)"
                  (arrived)="arrived(route.line.id, $event)"
                />
              }
            }
          </div>
        }
      </div>

      @if (openStation(); as station) {
        <div
          #card
          popover="manual"
          role="dialog"
          [attr.aria-label]="station.label"
          class="ui-ammc__card"
        >
          <div class="ui-ammc__card-top">
            <span class="ui-ammc__chip">{{ isBig(station.id) ? "Interchange" : "Station" }}</span>
            <span class="ui-ammc__chip" [attr.data-state]="stateOf(station)">
              {{ cardStateWord(station) }}
            </span>
            @if (station.duration) {
              <span class="ui-ammc__card-time">{{ formatDuration(station.duration) }}</span>
            }
            <button
              type="button"
              class="ui-ammc__card-close"
              aria-label="Close"
              (click)="close(true)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 6 6 18M6 6l12 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <p class="ui-ammc__card-title" dir="auto">{{ station.label }}</p>
          @if (station.detail) {
            <p class="ui-ammc__card-text" dir="auto">{{ station.detail }}</p>
          }
          <ul class="ui-ammc__card-list" aria-label="Lines">
            @for (id of lineIds(station.id); track id) {
              <li [attr.style]="cssText({ '--ui-ammc-c': colors().get(id) })">
                <span class="ui-ammc__swatch" aria-hidden="true"></span>
                <span class="ui-ammc__card-who" dir="auto">{{ lineName(id) }}</span>
                <span class="ui-ammc__card-muted">
                  stop {{ stopNumber(station.id, id) }} of {{ stopTotal(id) }}
                </span>
              </li>
            }
          </ul>
          @if (station.tools?.length) {
            <ul class="ui-ammc__card-tools" aria-label="Tools">
              @for (tool of station.tools ?? []; track $index) {
                <li>
                  <span class="ui-ammc__tile" aria-hidden="true">
                    @if (tool.logo; as logo) {
                      <ng-container *ngTemplateOutlet="logo" />
                    } @else {
                      <b>{{ initial(tool.name) }}</b>
                    }
                  </span>
                  <span dir="auto">{{ tool.name }}</span>
                </li>
              }
            </ul>
          }
          @if (stateOf(station) === "waiting" && (hasApprove() || hasReject())) {
            <div class="ui-ammc__card-actions">
              @if (hasReject()) {
                <button type="button" class="ui-ammc__btn" (click)="reject(station)">Reject</button>
              }
              @if (hasApprove()) {
                <button
                  type="button"
                  class="ui-ammc__btn ui-ammc__btn--primary"
                  (click)="approve(station)"
                >
                  Approve
                </button>
              }
            </div>
          }
        </div>
      } @else if (openLine(); as route) {
        <div
          #card
          popover="manual"
          role="dialog"
          [attr.aria-label]="route.line.name + ' line'"
          class="ui-ammc__card"
        >
          <div class="ui-ammc__card-top">
            <span
              class="ui-ammc__mark"
              [attr.data-busy]="isBusyLine(route.line) ? '' : null"
              [attr.style]="cssText({ '--ui-ammc-c': colors().get(route.line.id) })"
            >
              @for (slot of DOT_SLOTS; track slot) {
                <i
                  [attr.data-on]="marks(route.line.id)[slot] ? '' : null"
                  [attr.style]="'animation-delay: ' + DOT_DELAYS[slot] + 'ms'"
                ></i>
              }
            </span>
            <p class="ui-ammc__card-name" dir="auto">{{ route.line.name }}</p>
            <button
              type="button"
              class="ui-ammc__card-close"
              aria-label="Close"
              (click)="close(true)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 6 6 18M6 6l12 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          @if (route.line.model) {
            <p class="ui-ammc__card-model">
              @if (route.line.logo; as logo) {
                <span class="ui-ammc__tile" aria-hidden="true">
                  <ng-container *ngTemplateOutlet="logo" />
                </span>
              }
              <span dir="auto">{{ route.line.model }}</span>
            </p>
          }
          <ol
            class="ui-ammc__card-stops"
            [attr.style]="cssText({ '--ui-ammc-c': colors().get(route.line.id) })"
          >
            @for (id of route.stops; track id; let index = $index) {
              <li
                [attr.data-passed]="index < stopOf(route) ? '' : null"
                [attr.data-here]="isHere(route, index) ? '' : null"
              >
                <span class="ui-ammc__stop-dot" aria-hidden="true"></span>
                <span dir="auto">{{ stationLabel(id) }}</span>
                @if (isHere(route, index)) {
                  <span class="ui-ammc__chip" data-state="now">Now</span>
                }
              </li>
            }
          </ol>
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentMetroMap {
  readonly stations = input<MetroStation[]>([]);
  readonly lines = input<MetroLine[]>([]);
  readonly title = input("Metro map");
  readonly className = input("");

  readonly onApprove = output<MetroStation>();
  readonly onReject = output<MetroStation>();
  readonly onSelect = output<MetroSelection>();

  protected readonly RING = RING;
  protected readonly TRAIN_MS = TRAIN_MS;
  protected readonly LIGHT_STREAMS_RANGE = LIGHT_STREAMS_RANGE;
  protected readonly DOT_SLOTS = DOT_SLOTS;
  protected readonly DOT_DELAYS = DOT_DELAYS;
  protected readonly cssText = cssText;
  protected readonly formatDuration = formatDuration;

  protected readonly measured = signal(0);
  protected readonly hover = signal<{ kind: "station" | "line"; id: string } | null>(null);
  protected readonly open = signal<OpenItem | null>(null);
  protected readonly grow = signal<Map<string, Grow>>(new Map());

  private readonly seen = new Map<string, number>();
  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly destroyRef = inject(DestroyRef);
  private readonly trackRef = viewChild<ElementRef<HTMLDivElement>>("track");
  private readonly cardRef = viewChild<ElementRef<HTMLElement>>("card");
  private readonly lightGroups = viewChildren<ElementRef<SVGGElement>>("light");

  protected readonly rootClass = computed(() => cn("ui-ammc", this.className()));
  protected readonly colors = computed(() => {
    const map = new Map<string, string>();
    this.lines().forEach((line, index) => {
      map.set(line.id, line.color ?? COLORS[index % COLORS.length]!);
    });
    return map;
  });
  protected readonly diagram = computed(() =>
    buildDiagram(this.stations() ?? [], this.lines() ?? [], this.measured()),
  );
  protected readonly canvasStyle = computed(() => {
    const diagram = this.diagram();
    return cssText({
      width: `${diagram.width}px`,
      height: `${diagram.height}px`,
      zoom: diagram.fit < 1 ? diagram.fit : undefined,
    });
  });

  protected readonly focusLine = computed(() => {
    const hover = this.hover();
    const open = this.open();
    if (hover?.kind === "line") return hover.id;
    return open?.kind === "line" ? open.id : undefined;
  });
  protected readonly focusStation = computed(() => {
    const hover = this.hover();
    const open = this.open();
    if (hover?.kind === "station") return hover.id;
    return open?.kind === "station" ? open.id : undefined;
  });
  protected readonly focused = computed(() => Boolean(this.focusLine() || this.focusStation()));
  protected readonly openStation = computed(() => {
    const item = this.open();
    return item?.kind === "station" ? this.diagram().byId.get(item.id) : undefined;
  });
  protected readonly openLine = computed(() => {
    const item = this.open();
    return item?.kind === "line"
      ? this.diagram().routes.find((route) => route.line.id === item.id)
      : undefined;
  });
  protected readonly hasApprove = computed(() => hasListeners(this.onApprove));
  protected readonly hasReject = computed(() => hasListeners(this.onReject));

  constructor() {
    afterNextRender(() => {
      const element = this.trackRef()?.nativeElement;
      if (!element) return;
      const read = () => this.measured.set(element.clientWidth);
      read();
      const observer = new ResizeObserver(read);
      observer.observe(element);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    effect(() => {
      const diagram = this.diagram();
      const readings: Array<{ id: string; from: number | undefined; position: number }> = [];
      for (const route of diagram.routes) {
        const id = route.line.id;
        readings.push({ id, from: this.seen.get(id), position: route.position });
        this.seen.set(id, route.position);
      }
      const moved = readings.some(
        (reading) => reading.from !== undefined && reading.from !== reading.position,
      );
      if (!moved) return;
      this.grow.update((current) => {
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
    });

    afterRenderEffect((onCleanup) => {
      const grow = this.grow();
      const groups = this.lightGroups();
      if (!grow.size || !groups.length) return;
      const animations: Animation[] = [];
      for (const ref of groups) {
        const nodes = Array.from(ref.nativeElement.querySelectorAll("path")) as SVGPathElement[];
        const first = nodes[0];
        if (!first || typeof first.animate !== "function" || reducedMotion()) continue;
        if (typeof first.getTotalLength !== "function") continue;
        const length = first.getTotalLength();
        for (const [index, node] of nodes.entries()) {
          const lead = (LIGHT_DASH * (index + 1)) / LIGHT_STREAMS;
          node.style.strokeDasharray = `${lead} ${length + 128}`;
          animations.push(
            node.animate(
              [{ strokeDashoffset: lead }, { strokeDashoffset: -(length + LIGHT_DASH) + lead }],
              { duration: LIGHT_MS, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
            ),
          );
        }
      }
      onCleanup(() => {
        for (const animation of animations) animation.cancel();
      });
    });

    effect((onCleanup) => {
      const item = this.open();
      const el = this.cardRef()?.nativeElement;
      if (!item || !el) return;
      try {
        el.showPopover?.();
      } catch {
        /* already open, or no popover support */
      }
      const place = () => this.placeCard(el, item.el);
      place();
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(place);
        observer.observe(el);
      }
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);

      if (item.kb) {
        const target =
          el.querySelector<HTMLElement>(".ui-ammc__btn--primary") ??
          el.querySelector<HTMLElement>(".ui-ammc__card-close");
        target?.focus();
      }

      const onPointerDown = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (el.contains(target) || item.el.contains(target)) return;
        if (target instanceof Element && target.closest(".ui-ammc__station, .ui-ammc__legend-item"))
          return;
        this.close();
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") this.close(true);
      };
      document.addEventListener("pointerdown", onPointerDown);
      document.addEventListener("keydown", onKeyDown);

      onCleanup(() => {
        observer?.disconnect();
        window.removeEventListener("scroll", place, true);
        window.removeEventListener("resize", place);
        document.removeEventListener("pointerdown", onPointerDown);
        document.removeEventListener("keydown", onKeyDown);
        try {
          el.hidePopover?.();
        } catch {
          /* already closed */
        }
      });
    });
  }

  protected lineIds(id: string): string[] {
    return this.diagram().through.get(id) ?? [];
  }

  protected isBig(id: string): boolean {
    return this.lineIds(id).length > 1;
  }

  protected lineName(id: string): string | undefined {
    return this.diagram().routes.find((route) => route.line.id === id)?.line.name;
  }

  protected stationLabel(id: string): string {
    return this.diagram().byId.get(id)?.label ?? id;
  }

  protected stopNumber(stationId: string, lineId: string): number {
    const route = this.diagram().routes.find((item) => item.line.id === lineId);
    return (route?.stops.indexOf(stationId) ?? -1) + 1;
  }

  protected stopTotal(lineId: string): number {
    return this.diagram().routes.find((item) => item.line.id === lineId)?.stops.length ?? 0;
  }

  protected initial(name: string): string {
    return Array.from(name)[0]?.toUpperCase() ?? "";
  }

  protected marks(id: string): boolean[] {
    return bitsOf(id);
  }

  protected stateOf(station: MetroStation): string {
    if (station.status) return station.status;
    let here = false;
    let passed = false;
    for (const route of this.diagram().routes) {
      const index = route.stops.indexOf(station.id);
      if (index < 0) continue;
      const status = route.line.status ?? "idle";
      if (index === route.position && status !== "done" && status !== "idle") here = true;
      else if (index < route.position || (index === route.position && status === "done")) {
        passed = true;
      }
    }
    return here ? "now" : passed ? "done" : "ahead";
  }

  protected cardStateWord(station: MetroStation): string {
    const state = this.stateOf(station);
    return CARD_STATE_WORD[state] ?? state;
  }

  protected litLine(id: string): boolean {
    const focusLine = this.focusLine();
    const focusStation = this.focusStation();
    return focusLine
      ? focusLine === id
      : focusStation
        ? this.lineIds(focusStation).includes(id)
        : false;
  }

  protected litStation(id: string): boolean {
    const focusLine = this.focusLine();
    const focusStation = this.focusStation();
    return focusStation === id || (focusLine ? this.lineIds(id).includes(focusLine) : false);
  }

  protected isLineDim(id: string): boolean {
    return this.focused() && !this.litLine(id);
  }

  protected isLineOpen(id: string): boolean {
    const item = this.open();
    return item?.kind === "line" && item.id === id;
  }

  protected isStationOpen(id: string): boolean {
    const item = this.open();
    return item?.kind === "station" && item.id === id;
  }

  protected legendAria(route: Route): string {
    const { line, stops } = route;
    const stop = stops[route.position];
    const label = stop ? (this.diagram().byId.get(stop)?.label ?? "the start") : "the start";
    return (
      `${line.name} line${line.model ? `, ${line.model}` : ""} – ` +
      `${line.status === "done" ? "arrived" : `at ${label}`}, ` +
      `${stopOf(route)} of ${stops.length} stations`
    );
  }

  protected stationAria(station: MetroStation): string {
    const ids = this.lineIds(station.id);
    const names = ids.map((id) => this.lineName(id));
    const state = this.stateOf(station);
    return (
      `${station.label}${ids.length > 1 ? " – interchange" : ""}, ` +
      `${names.join(" and ")} line${names.length > 1 ? "s" : ""}, ` +
      `${STATE_WORD[state] ?? "not reached yet"}`
    );
  }

  protected lineStyle(id: string, position: number): string {
    return cssText({
      "--ui-ammc-c": this.colors().get(id),
      "--ui-ammc-i": position,
    });
  }

  protected stationColour(id: string): string {
    const ids = this.lineIds(id);
    return cssText({
      "--ui-ammc-c": ids.length === 1 ? this.colors().get(ids[0]!) : "var(--ui-ammc-hub)",
    });
  }

  protected stationStyle(station: MetroStation): string {
    const ids = this.lineIds(station.id);
    const [x, y] = this.diagram().at(station);
    return cssText({
      left: `${x}px`,
      top: `${y}px`,
      "--ui-ammc-c": ids.length === 1 ? this.colors().get(ids[0]!) : "var(--ui-ammc-hub)",
    });
  }

  protected averagePoint(route: Route): Point {
    return route.points[route.index[route.position]!]!;
  }

  protected trainPoint(route: Route): Point {
    return this.averagePoint(route);
  }

  protected growthOf(route: Route): Grow | undefined {
    return this.grow().get(route.line.id);
  }

  protected aheadPath(route: Route): string {
    return railPath(route.points, this.diagram().keep);
  }

  protected passedPath(route: Route): string | null {
    const growth = this.growthOf(route);
    const reached = growth
      ? growth.from
      : stopOf(route) >= route.stops.length
        ? route.stops.length - 1
        : route.position;
    const passed = route.points.slice(0, route.index[reached]! + 1);
    return passed.length > 1 ? railPath(passed, this.diagram().keep) : null;
  }

  protected grownPath(route: Route): string | null {
    const growth = this.growthOf(route);
    if (!growth) return null;
    const grown = route.points.slice(
      route.index[growth.from] ?? 0,
      (route.index[growth.to] ?? 0) + 1,
    );
    return grown.length > 1 ? railPath(grown, this.diagram().keep) : null;
  }

  protected trainVisible(route: Route): boolean {
    const status = route.line.status ?? "idle";
    return Boolean(this.growthOf(route)) || (status !== "idle" && status !== "done");
  }

  protected trainPath(route: Route): string | undefined {
    const growth = this.growthOf(route);
    if (!growth) return undefined;
    return railPath(
      route.points.slice(route.index[growth.from] ?? 0, (route.index[growth.to] ?? 0) + 1),
      this.diagram().keep,
    );
  }

  protected isBusyLine(line: MetroLine): boolean {
    return line.status !== "done" && line.status !== "idle";
  }

  protected isHere(route: Route, index: number): boolean {
    return index === route.position && route.line.status !== "done";
  }

  protected stopOf(route: Route): number {
    return stopOf(route);
  }

  protected arrived(id: string, token: number): void {
    this.grow.update((current) => {
      if (current.get(id)?.n !== token) return current;
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }

  protected toggleStation(station: MetroStation, event: Event): void {
    const el = event.currentTarget as HTMLElement;
    const kb = (event as MouseEvent).detail === 0;
    const item = this.open();
    const expanded = item?.kind === "station" && item.id === station.id;
    const next = expanded ? null : { kind: "station" as const, id: station.id, el, kb };
    this.open.set(next);
    this.onSelect.emit(next ? { station } : null);
  }

  protected toggleLine(route: Route, event: Event): void {
    const el = event.currentTarget as HTMLElement;
    const kb = (event as MouseEvent).detail === 0;
    const item = this.open();
    const expanded = item?.kind === "line" && item.id === route.line.id;
    const next = expanded ? null : { kind: "line" as const, id: route.line.id, el, kb };
    this.open.set(next);
    this.onSelect.emit(next ? { line: route.line } : null);
  }

  protected close(focus?: boolean): void {
    const item = this.open();
    if (focus && item) requestAnimationFrame(() => item.el.focus());
    if (item) this.onSelect.emit(null);
    this.open.set(null);
  }

  protected approve(station: MetroStation): void {
    this.onApprove.emit(station);
    this.close(true);
  }

  protected reject(station: MetroStation): void {
    this.onReject.emit(station);
    this.close(true);
  }

  private placeCard(element: HTMLElement, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    const frame = (this.rootRef()?.nativeElement ?? document.body).getBoundingClientRect();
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
  }
}
