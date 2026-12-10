import { NgTemplateOutlet } from "@angular/common";
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
  viewChildren,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/handoff-swimlanes/handoff-swimlanes.css";

export interface SwimLane {
  id: string;
  name: string;
  kind?: "person" | "agent" | "tool";
  role?: string;
  logo?: TemplateRef<unknown>;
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

const HOST = ":where(:host) { display: contents; }";

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

interface OpenCard {
  kind: "task" | "lane";
  id: string;
  el: HTMLElement;
  kb: boolean;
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

interface Graph {
  tasks: SwimTask[];
  deps: Map<string, string[]>;
  depth: Map<string, number>;
  columns: number;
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
  return { tasks: retained, deps, depth, columns };
}

function routePath(x1: number, y1: number, x2: number, y2: number, columns: number): string {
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

function edgeHead(x: number, y: number): string {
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

/** A lane's pixel mark or its custom logo. */
@Component({
  selector: "span[dzMark]",
  imports: [NgTemplateOutlet],
  host: {
    "[class]": "hostClass()",
    "[attr.data-busy]": "busyAttr()",
    "[attr.aria-hidden]": "lane().logo ? null : 'true'",
    "[attr.style]": "styleText()",
  },
  template: `
    @if (lane().logo; as logo) {
      <ng-container *ngTemplateOutlet="logo" />
    } @else {
      @for (key of pixelKeys; track key; let index = $index) {
        <i [attr.data-on]="bit(index) ? '' : null" [attr.style]="delayStyle(index)"></i>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HscMark {
  readonly lane = input.required<SwimLane>();
  readonly busy = input(false);
  readonly color = input("var(--ui-hsc-blue)");

  protected readonly pixelKeys = PIXEL_KEYS;
  protected readonly hostClass = computed(() =>
    this.lane().logo ? "ui-hsc__logo" : "ui-hsc__mark",
  );
  protected readonly busyAttr = computed(() =>
    !this.lane().logo && this.busy() && (this.lane().kind ?? "agent") !== "person" ? "" : null,
  );
  protected readonly styleText = computed(() =>
    this.lane().logo ? null : cssText({ "--ui-hsc-c": this.color() }),
  );
  private readonly bits = computed(() => markBits(this.lane()));

  protected bit(index: number): number {
    return this.bits()[index] ?? 0;
  }

  protected delayStyle(index: number): string {
    return `animation-delay: ${PIXEL_DELAY[index] ?? 0}ms`;
  }
}

/** The check, cross, clock or dash a task's status puts inside its box. */
@Component({
  selector: "svg[dzGlyph]",
  host: { class: "ui-hsc__glyph" },
  template: `
    @switch (status()) {
      @case ("done") {
        <svg:path
          d="M5 12.5 9.5 17 19 7"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      }
      @case ("failed") {
        <svg:path
          d="M17 7 7 17M7 7l10 10"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
        />
      }
      @case ("waiting") {
        <svg:circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" />
        <svg:path
          d="M12 7.5V12l3 2"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      }
      @default {
        <svg:path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HscGlyph {
  readonly status = input.required<NodeStatus>();
}

/** The travelling light on a live edge. */
@Component({
  selector: "g[dzLight]",
  host: { class: "ui-hsc__light" },
  template: `
    @for (key of lightKeys; track key) {
      <svg:path #lightPath [attr.d]="d()"></svg:path>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HscLight {
  readonly d = input.required<string>();
  readonly delay = input(0);

  protected readonly lightKeys = LIGHT_KEYS;
  private readonly paths = viewChildren<ElementRef<SVGPathElement>>("lightPath");

  constructor() {
    afterRenderEffect((onCleanup) => {
      const d = this.d();
      const delay = this.delay();
      void d;
      void delay;
      const elements = this.paths().map((path) => path.nativeElement);
      if (
        !elements.length ||
        typeof elements[0]?.animate !== "function" ||
        typeof elements[0]?.getTotalLength !== "function" ||
        !window.matchMedia?.("(prefers-reduced-motion: reduce)")
      ) {
        return;
      }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      let length = 0;
      try {
        length = elements[0].getTotalLength();
      } catch {
        return;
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
      onCleanup(() => {
        for (const animation of animations) animation.cancel();
      });
    });
  }
}

@Component({
  selector: "dz-handoff-swimlanes",
  imports: [HscMark, HscGlyph, HscLight],
  styles: [HOST],
  template: `
    <section #section [attr.class]="rootClass()" [attr.aria-label]="title()">
      <div class="ui-hsc__head">
        <b class="ui-hsc__title" dir="auto">{{ title() }}</b>
        @if (rails().length) {
          <span class="ui-hsc__sum"><span class="ui-hsc__count">{{ doneCount() }} of {{ rails().length }}</span><span class="ui-hsc__state" [attr.data-state]="runState()" role="status">@if (runState() === "active") {<span class="ui-hsc__pulse" aria-hidden="true"></span>}{{ runWord() }}</span></span>
        }
      </div>
      <div #scroll class="ui-hsc__scroll" [attr.data-narrow]="layout().narrow ? '' : null">
        @if (lanes().length) {
          <div class="ui-hsc__canvas" [attr.style]="canvasStyle()">
            @for (lane of lanes(); track lane.id) {
              <div class="ui-hsc__lane" [attr.style]="laneStyle()">
                <button
                  type="button"
                  class="ui-hsc__lane-btn"
                  [attr.aria-label]="laneLabel(lane)"
                  [attr.aria-expanded]="isLaneOpen(lane.id)"
                  (click)="openLane(lane.id, $event)"
                >
                  <span
                    dzMark
                    [lane]="lane"
                    [busy]="busyLanes().has(lane.id)"
                    [color]="colorOf(lane)"
                  ></span>
                  @if (!layout().narrow) {
                    <span class="ui-hsc__lane-text">
                      <span class="ui-hsc__lane-name" dir="auto">{{ lane.name }}</span>
                      @if (lane.role) {
                        <span class="ui-hsc__lane-role" dir="auto">{{ lane.role }}</span>
                      }
                    </span>
                  }
                </button>
              </div>
            }
            @if (!layout().nodes.size) {
              <p class="ui-hsc__empty ui-hsc__empty--over">Nothing to hand over yet</p>
            }
            <svg
              class="ui-hsc__edges"
              [attr.width]="layout().width"
              [attr.height]="layout().height"
              [attr.viewBox]="'0 0 ' + layout().width + ' ' + layout().height"
              aria-hidden="true"
            >
              @for (edge of layout().edges; track edge.key; let index = $index) {
                <g
                  class="ui-hsc__edge"
                  [attr.data-state]="edge.state"
                  [attr.style]="edgeStyle(edge)"
                >
                  <path [attr.d]="edge.d" [attr.pathLength]="1"></path>
                  <path class="ui-hsc__head" [attr.d]="edge.head"></path>
                  @if (edge.state === "live") {
                    <g dzLight [d]="edge.d" [delay]="lightDelay(index)"></g>
                  }
                </g>
              }
            </svg>
            <svg
              class="ui-hsc__edges ui-hsc__dots"
              [attr.width]="layout().width"
              [attr.height]="layout().height"
              [attr.viewBox]="'0 0 ' + layout().width + ' ' + layout().height"
              aria-hidden="true"
            >
              @for (dot of layout().dots; track dot.key) {
                <circle
                  class="ui-hsc__dot"
                  [attr.cx]="dot.x"
                  [attr.cy]="dot.y"
                  [attr.r]="3.25"
                  [attr.data-state]="dot.state"
                  [attr.style]="dotStyle(dot)"
                ></circle>
              }
            </svg>
            @for (node of layout().order; track node.task.id) {
              @if (laneOf(node.task.lane); as lane) {
                <button
                  type="button"
                  class="ui-hsc__node"
                  [attr.data-kind]="node.kind"
                  [attr.data-status]="node.status"
                  [attr.data-open]="isTaskOpen(node.task.id) ? '' : null"
                  [attr.aria-expanded]="isTaskOpen(node.task.id)"
                  [attr.aria-label]="nodeLabel(node, lane)"
                  [attr.style]="nodeStyle(node)"
                  (click)="toggleTask(node.task.id, $event)"
                >
                  @if (node.kind === "task") {
                    <span class="ui-hsc__box-text" dir="auto">@if (node.status === "active") {<span dzMark [lane]="lane" [busy]="true" [color]="colorOf(lane)"></span>} @else if (node.status !== "queued") {<svg
                          dzGlyph
                          [status]="node.status"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        ></svg>}{{ node.task.title }}</span>
                  } @else if (node.kind === "gate") {
                    <span class="ui-hsc__diamond">
                      @if (node.status !== "queued") {
                        <svg
                          dzGlyph
                          [status]="node.status"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        ></svg>
                      }
                    </span>
                    <span class="ui-hsc__gate-text" dir="auto">{{ node.task.title }}</span>
                  } @else {
                    <span class="ui-hsc__event"></span>
                  }
                </button>
              }
            }
          </div>
        } @else {
          <p class="ui-hsc__empty">Nothing to hand over yet</p>
        }
      </div>
      @if (card(); as target) {
        @if (cardNode(); as node) {
          <div
            #cardEl
            popover="manual"
            role="dialog"
            [attr.aria-label]="node.task.title"
            class="ui-hsc__card"
            (keydown)="cardKeydown($event)"
          >
            <div class="ui-hsc__card-top">
              <span class="ui-hsc__chip">{{ taskWord(node.kind) }}</span>
              @if (node.kind === "task" || node.kind === "gate") {
                <span class="ui-hsc__chip" [attr.data-status]="node.status">{{
                  statusWord(node.status)
                }}</span>
              }
              @if (node.task.duration) {
                <span class="ui-hsc__card-time">{{ node.task.duration }}</span>
              }
              <button
                type="button"
                class="ui-hsc__card-close"
                aria-label="Close"
                (click)="close(true)"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M18 6 6 18M6 6l12 12"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                  />
                </svg>
              </button>
            </div>
            <p class="ui-hsc__card-title" dir="auto">{{ node.task.title }}</p>
            @if (cardOwner(); as owner) {
              <p class="ui-hsc__card-row">
                <span class="ui-hsc__card-who">
                  <span dzMark [lane]="owner" [busy]="cardBusy()" [color]="cardOwnerColor()"></span>
                  <span dir="auto">{{ owner.name }}</span>
                </span>
                @if (owner.role) {
                  <span class="ui-hsc__card-muted">{{ owner.role }}</span>
                }
              </p>
            }
            @if (node.task.detail) {
              <p class="ui-hsc__card-text" dir="auto">{{ node.task.detail }}</p>
            }
            @if (cardIncoming().length || cardOutgoing().length) {
              <dl class="ui-hsc__card-flow">
                @if (cardIncoming().length) {
                  <div>
                    <dt>From</dt>
                    <dd>
                      @for (who of cardIncomingWho(); track who.id) {
                        <span class="ui-hsc__card-who">
                          <span dzMark [lane]="who.lane" [busy]="false" [color]="who.color"></span>
                          <span dir="auto">{{ who.lane.name }}</span>
                        </span>
                      }
                    </dd>
                  </div>
                }
                @if (cardOutgoing().length) {
                  <div>
                    <dt>
                      To
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M5 12h14m-5-5 5 5-5 5"
                          stroke="currentColor"
                          stroke-width="1.8"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </dt>
                    <dd>
                      @for (who of cardOutgoingWho(); track who.id) {
                        <span class="ui-hsc__card-who">
                          <span dzMark [lane]="who.lane" [busy]="false" [color]="who.color"></span>
                          <span dir="auto">{{ who.lane.name }}</span>
                        </span>
                      }
                    </dd>
                  </div>
                }
              </dl>
            }
            @if (gateReady()) {
              <div class="ui-hsc__card-actions">
                @if (hasReject()) {
                  <button type="button" class="ui-hsc__btn" (click)="decide(node.task, 'reject')">
                    Reject
                  </button>
                }
                @if (hasApprove()) {
                  <button
                    type="button"
                    class="ui-hsc__btn ui-hsc__btn--primary"
                    (click)="decide(node.task, 'approve')"
                  >
                    Approve
                  </button>
                }
              </div>
            }
          </div>
        } @else if (cardOwner(); as owner) {
          <div
            #cardEl
            popover="manual"
            role="dialog"
            [attr.aria-label]="owner.name"
            class="ui-hsc__card"
            (keydown)="cardKeydown($event)"
          >
            <div class="ui-hsc__card-top">
              <span dzMark [lane]="owner" [busy]="cardBusy()" [color]="cardOwnerColor()"></span>
              <p class="ui-hsc__card-name" dir="auto">{{ owner.name }}</p>
              <button
                type="button"
                class="ui-hsc__card-close"
                aria-label="Close"
                (click)="close(true)"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M18 6 6 18M6 6l12 12"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                  />
                </svg>
              </button>
            </div>
            <p class="ui-hsc__card-tags">
              <span class="ui-hsc__chip">{{ kindWord(owner) }}</span>
              @if (owner.role) {
                <span class="ui-hsc__chip">{{ owner.role }}</span>
              }
              @if ((owner.kind ?? "agent") !== "person") {
                <span class="ui-hsc__chip" [attr.data-status]="cardBusy() ? 'active' : null">{{
                  cardBusy() ? "Working" : "Idle"
                }}</span>
              }
            </p>
            @if (owner.description) {
              <p class="ui-hsc__card-text" dir="auto">{{ owner.description }}</p>
            }
            <dl class="ui-hsc__card-stats">
              <div>
                <dt>Tasks</dt>
                <dd>{{ laneOwn().length }}</dd>
              </div>
              <div>
                <dt>Done</dt>
                <dd>{{ laneDone() }}</dd>
              </div>
              <div>
                <dt>Handed to it</dt>
                <dd>{{ laneHandedIn() }}</dd>
              </div>
              <div>
                <dt>Handed on</dt>
                <dd>{{ laneHandedOn() }}</dd>
              </div>
            </dl>
          </div>
        }
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HandoffSwimlanes {
  readonly lanes = input<SwimLane[]>([]);
  readonly tasks = input<SwimTask[]>([]);
  readonly title = input("Handoffs");
  readonly onSelect = output<SwimTask | null>();
  readonly onApprove = output<SwimTask>();
  readonly onReject = output<SwimTask>();
  readonly className = input("");

  protected readonly rootClass = computed(() => cn("ui-hsc", this.className()));
  protected readonly graph = computed(() => buildGraph(this.lanes(), this.tasks()));
  private readonly colors = computed(() => laneColor(this.lanes()));
  protected readonly laneById = computed(
    () => new Map(this.lanes().map((lane) => [lane.id, lane])),
  );
  private readonly available = signal(0);
  protected readonly card = signal<OpenCard | null>(null);
  protected readonly layout = computed(() =>
    computeLayout(this.lanes(), this.graph(), this.colors(), this.available()),
  );
  protected readonly rails = computed(() =>
    this.layout().order.filter((node) => node.kind === "task" || node.kind === "gate"),
  );
  protected readonly doneCount = computed(
    () => this.rails().filter((node) => node.status === "done" || node.status === "skipped").length,
  );
  protected readonly runState = computed<RunState>(() => {
    if (this.rails().some((node) => node.status === "failed")) return "failed";
    if (this.rails().some((node) => node.status === "waiting")) return "waiting";
    if (this.rails().some((node) => node.status === "active")) return "active";
    if (this.rails().length > 0 && this.doneCount() === this.rails().length) return "done";
    return "queued";
  });
  protected readonly runWord = computed(() => RUN_WORD[this.runState()]);
  protected readonly busyLanes = computed(
    () =>
      new Set(
        this.rails()
          .filter((node) => node.status === "active")
          .map((node) => node.task.lane),
      ),
  );
  protected readonly hasApprove = computed(() => hasListeners(this.onApprove));
  protected readonly hasReject = computed(() => hasListeners(this.onReject));
  protected readonly cardNode = computed(() => {
    const target = this.card();
    return target?.kind === "task" ? this.layout().nodes.get(target.id) : undefined;
  });
  protected readonly cardOwner = computed<SwimLane | undefined>(() => {
    const target = this.card();
    if (!target) return undefined;
    if (target.kind === "lane") return this.laneById().get(target.id);
    const task = this.layout().nodes.get(target.id)?.task;
    return task ? this.laneById().get(task.lane) : undefined;
  });
  protected readonly cardColor = computed(() => {
    const owner = this.cardOwner();
    return owner ? (this.colors().get(owner.id) ?? "var(--ui-hsc-blue)") : "var(--ui-hsc-blue)";
  });
  protected readonly cardOwnerColor = computed(() => this.cardColor());
  protected readonly cardBusy = computed(() => {
    const node = this.cardNode();
    return node ? node.status === "active" : this.busyLanes().has(this.cardOwner()?.id ?? "");
  });
  protected readonly cardIncoming = computed(() => {
    const node = this.cardNode();
    return node ? this.layout().edges.filter((edge) => edge.to.task.id === node.task.id) : [];
  });
  protected readonly cardOutgoing = computed(() => {
    const node = this.cardNode();
    return node ? this.layout().edges.filter((edge) => edge.from.task.id === node.task.id) : [];
  });
  protected readonly cardIncomingWho = computed(() =>
    this.whoOf(this.cardIncoming().map((edge) => edge.from)),
  );
  protected readonly cardOutgoingWho = computed(() =>
    this.whoOf(this.cardOutgoing().map((edge) => edge.to)),
  );
  protected readonly gateReady = computed(() => {
    const node = this.cardNode();
    return (
      node !== undefined &&
      node.kind === "gate" &&
      node.status === "waiting" &&
      (this.hasApprove() || this.hasReject())
    );
  });
  protected readonly laneOwn = computed(() => {
    const owner = this.cardOwner();
    return owner ? this.rails().filter((node) => node.task.lane === owner.id) : [];
  });
  protected readonly laneDone = computed(
    () => this.laneOwn().filter((node) => node.status === "done").length,
  );
  protected readonly laneHandedIn = computed(() => {
    const owner = this.cardOwner();
    return owner
      ? this.layout().edges.filter(
          (edge) => edge.to.task.lane === owner.id && edge.from.task.lane !== owner.id,
        ).length
      : 0;
  });
  protected readonly laneHandedOn = computed(() => {
    const owner = this.cardOwner();
    return owner
      ? this.layout().edges.filter(
          (edge) => edge.from.task.lane === owner.id && edge.to.task.lane !== owner.id,
        ).length
      : 0;
  });

  private readonly sectionRef = viewChild<ElementRef<HTMLElement>>("section");
  private readonly scrollRef = viewChild<ElementRef<HTMLDivElement>>("scroll");
  private readonly cardEl = viewChild<ElementRef<HTMLDivElement>>("cardEl");
  private focusedCard: string | null = null;

  constructor() {
    effect((onCleanup) => {
      const element = this.sectionRef()?.nativeElement;
      if (!element) return;
      const observer =
        typeof ResizeObserver === "undefined"
          ? undefined
          : new ResizeObserver(() => this.readAvailable());
      observer?.observe(element);
      this.readAvailable();
      onCleanup(() => observer?.disconnect());
    });

    afterRenderEffect((onCleanup) => {
      const target = this.card();
      const element = this.cardEl()?.nativeElement;
      if (!target || !element) return;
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
        const anchor = target.el;
        const rect = anchor.getBoundingClientRect();
        const clip = this.scrollRef()?.nativeElement.getBoundingClientRect();
        if (clip && clip.width > 0 && (rect.right < clip.left + 8 || rect.left > clip.right - 8)) {
          this.close();
          return;
        }
        const bounds = (this.sectionRef()?.nativeElement ?? document.body).getBoundingClientRect();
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
        element.dataset["side"] = side;
      };
      place();
      const observer =
        typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(place);
      observer?.observe(element);
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);
      onCleanup(() => {
        observer?.disconnect();
        window.removeEventListener("scroll", place, true);
        window.removeEventListener("resize", place);
        try {
          element.hidePopover?.();
        } catch {
          // The card already left the top layer.
        }
      });
    });

    afterRenderEffect(() => {
      const target = this.card();
      const element = this.cardEl()?.nativeElement;
      if (!target?.kb || !element) return;
      const key = `${target.kind}:${target.id}`;
      if (this.focusedCard === key) return;
      this.focusedCard = key;
      const primary = element.querySelector<HTMLElement>(".ui-hsc__btn--primary");
      const fallback = element.querySelector<HTMLElement>(".ui-hsc__btn");
      (primary ?? fallback)?.focus();
    });

    effect((onCleanup) => {
      const target = this.card();
      if (!target) return;
      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") this.close(true);
      };
      const onPointerDown = (event: PointerEvent) => {
        const element = event.target instanceof Element ? event.target : null;
        if (!element) return;
        if (this.cardEl()?.nativeElement.contains(element) || target.el.contains(element)) return;
        if (element.closest(".ui-hsc__node") || element.closest(".ui-hsc__lane-btn")) return;
        this.close();
      };
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onPointerDown);
      onCleanup(() => {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onPointerDown);
      });
    });
  }

  private readAvailable(): void {
    // The card's own border box is the space the canvas may occupy: the
    // scroll element's negative margins cancel its padding. Unlike that
    // element's client width, the border box is final on the first layout,
    // before stylesheet rules for padding or type size have applied, so a
    // container that sizes itself from its measured width settles at once.
    const element = this.sectionRef()?.nativeElement;
    if (!element) return;
    const width = element.clientWidth;
    if (width !== this.available()) this.available.set(width);
  }

  protected laneStyle(): string {
    return cssText({ height: `${LANE_H}px` });
  }

  protected canvasStyle(): string {
    const layout = this.layout();
    const style: Record<string, string | number | undefined> = {
      width: `${layout.width}px`,
      height: `${layout.height}px`,
      "--ui-hsc-label": `${layout.label}px`,
    };
    if (layout.fit < 1) style["zoom"] = layout.fit;
    return cssText(style);
  }

  protected colorOf(lane: SwimLane): string {
    return this.colors().get(lane.id) ?? "var(--ui-hsc-blue)";
  }

  protected laneLabel(lane: SwimLane): string {
    const own = this.rails().filter((node) => node.task.lane === lane.id).length;
    return `${lane.name}${lane.role ? `, ${lane.role}` : ""} – ${own} ${
      own === 1 ? "task" : "tasks"
    }`;
  }

  protected isLaneOpen(id: string): boolean {
    const target = this.card();
    return target?.kind === "lane" && target.id === id;
  }

  protected isTaskOpen(id: string): boolean {
    const target = this.card();
    return target?.kind === "task" && target.id === id;
  }

  protected edgeStyle(edge: EdgeGeom): string {
    return cssText({
      "--ui-hsc-c":
        edge.to.status === "waiting"
          ? "var(--ui-hsc-warn)"
          : (this.colors().get(edge.to.task.lane) ?? "var(--ui-hsc-blue)"),
      "--ui-hsc-i": edge.from.col,
    });
  }

  protected dotStyle(dot: DotGeom): string {
    const style: Record<string, string | number | undefined> = {
      "--ui-hsc-i": dot.from.col,
    };
    if (dot.color) style["--ui-hsc-c"] = dot.color;
    return cssText(style);
  }

  protected nodeStyle(node: NodeGeom): string {
    const style: Record<string, string | number | undefined> = {
      left: `${node.x}px`,
      top: `${node.y}px`,
      "--ui-hsc-c": this.colors().get(node.task.lane) ?? "var(--ui-hsc-blue)",
      "--ui-hsc-i": node.col,
    };
    if (node.kind === "task") style["width"] = `${this.layout().boxW}px`;
    return cssText(style);
  }

  protected nodeLabel(node: NodeGeom, lane: SwimLane): string {
    const prefix = node.kind === "start" ? "Start – " : node.kind === "end" ? "End – " : "";
    return `${prefix}${node.task.title} – ${lane.name}, ${STATUS_WORD[node.status]}`;
  }

  protected laneOf(id: string): SwimLane | undefined {
    return this.laneById().get(id);
  }

  protected lightDelay(index: number): number {
    return (index % 3) * LIGHT_MS;
  }

  protected statusWord(status: NodeStatus): string {
    return STATUS_WORD[status];
  }

  protected taskWord(kind: NodeKind): string {
    return TASK_WORD[kind];
  }

  protected kindWord(lane: SwimLane): string {
    return KIND_WORD[lane.kind ?? "agent"];
  }

  protected openLane(id: string, event: MouseEvent): void {
    const element = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined;
    if (!element) return;
    this.open("lane", id, element, event.detail === 0);
  }

  protected toggleTask(id: string, event: MouseEvent): void {
    const element = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined;
    if (!element) return;
    const same = this.card()?.kind === "task" && this.card()?.id === id;
    this.open("task", id, element, event.detail === 0);
    this.onSelect.emit(same ? null : (this.layout().nodes.get(id)?.task ?? null));
  }

  protected cardKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    this.close(true);
  }

  protected decide(task: SwimTask, action: "approve" | "reject"): void {
    if (action === "approve") this.onApprove.emit(task);
    else this.onReject.emit(task);
    this.close(true);
  }

  protected close(restore?: boolean): void {
    const target = this.card();
    if (restore && target) {
      const opener = target.el;
      window.requestAnimationFrame(() => opener.focus());
    }
    const askedTask = target?.kind === "task";
    this.focusedCard = null;
    this.card.set(null);
    if (askedTask) this.onSelect.emit(null);
  }

  private open(kind: "task" | "lane", id: string, element: HTMLElement, keyboard: boolean): void {
    const current = this.card();
    if (current && current.kind === kind && current.id === id) this.card.set(null);
    else this.card.set({ kind, id, el: element, kb: keyboard });
  }

  private whoOf(items: NodeGeom[]): Array<{ id: string; lane: SwimLane; color: string }> {
    const ids = Array.from(new Set(items.map((item) => item.task.lane)));
    return ids.flatMap((id) => {
      const lane = this.laneById().get(id);
      if (!lane) return [];
      return [{ id, lane, color: this.colors().get(id) ?? "var(--ui-hsc-blue)" }];
    });
  }
}
