/* oxlint-disable */

import {
  computed,
  defineComponent,
  h,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/handoff-swimlanes/handoff-swimlanes.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { withVars } from "../lib/css";

export interface SwimLane {
  id: string;
  name: string;
  kind?: "person" | "agent" | "tool";
  role?: string;
  logo?: VNode | string | number | null;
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

function dotStyle(dot: DotGeom): Record<string, string | number> {
  const style: Record<string, string | number> = { "--ui-hsc-i": dot.from.col };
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

  const order = Array.from(nodes.values())
    .slice()
    .sort((left, right) => left.col - right.col || left.lane - right.lane);
  const width = columns
    ? (starts[columns - 1] ?? label + 8) + (widths[columns - 1] ?? 0) + 4
    : Math.max(label + 160, canvas);
  const fit = available && width > canvas ? Math.max(0.4, canvas / width) : 1;
  return {
    nodes,
    edges,
    dots: Array.from(dots.values()),
    order,
    width,
    height: lanes.length * LANE_H,
    boxW,
    fit,
    label,
    narrow,
  };
}

function markVNode(lane: SwimLane, busy: boolean, color: string): VNode {
  if (lane.logo) return h("span", { class: "ui-hsc__logo" }, [lane.logo]);
  const bits = markBits(lane);
  return h(
    "span",
    {
      class: "ui-hsc__mark",
      "data-busy": busy && (lane.kind ?? "agent") !== "person" ? "" : undefined,
      "aria-hidden": "true",
      style: { "--ui-hsc-c": color },
    },
    PIXEL_KEYS.map((key, index) =>
      h("i", {
        key,
        "data-on": bits[index] ? "" : undefined,
        style: { animationDelay: `${PIXEL_DELAY[index] ?? 0}ms` },
      }),
    ),
  );
}

function glyph(status: NodeStatus): VNode | null {
  if (status === "queued") return null;
  const attrs = {
    stroke: "currentColor",
    "stroke-width": "2.2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  };
  return h(
    "svg",
    {
      class: "ui-hsc__glyph",
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    status === "done"
      ? [h("path", { d: "M5 12.5 9.5 17 19 7", ...attrs })]
      : status === "failed"
        ? [h("path", { d: "M17 7 7 17M7 7l10 10", ...attrs })]
        : status === "waiting"
          ? [
              h("circle", {
                cx: "12",
                cy: "12",
                r: "8.5",
                stroke: "currentColor",
                "stroke-width": "2",
              }),
              h("path", {
                d: "M12 7.5V12l3 2",
                stroke: "currentColor",
                "stroke-width": "2",
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
              }),
            ]
          : [
              h("path", {
                d: "M6 12h12",
                stroke: "currentColor",
                "stroke-width": "2.2",
                "stroke-linecap": "round",
              }),
            ],
  );
}

function closeIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 6 6 18M6 6l12 12",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
      }),
    ],
  );
}

function arrowIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 12h14m-5-5 5 5-5 5",
        stroke: "currentColor",
        "stroke-width": "1.8",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

const Light = defineComponent({
  name: "HandoffLight",
  props: {
    d: { type: String, required: true },
    delay: { type: Number, required: true },
  },
  setup(props) {
    const paths: Array<SVGPathElement | null> = [];
    function animate(): (() => void) | undefined {
      const elements = paths.filter((path): path is SVGPathElement => path !== null);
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
            delay: props.delay,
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
    }
    let cleanup: (() => void) | undefined;
    onMounted(() => {
      cleanup = animate();
    });
    watch(
      () => [props.d, props.delay],
      () => {
        cleanup?.();
        cleanup = animate();
      },
      { flush: "post" },
    );
    onScopeDispose(() => cleanup?.());
    return () =>
      h(
        "g",
        { class: "ui-hsc__light" },
        LIGHT_KEYS.map((key, index) =>
          h("path", {
            key,
            ref: (element: unknown) => {
              paths[index] = element as SVGPathElement | null;
            },
            d: props.d,
          }),
        ),
      );
  },
});

interface OpenCard {
  kind: "task" | "lane";
  id: string;
  el: HTMLElement;
  kb: boolean;
}

const SwimCard = defineComponent({
  name: "HandoffSwimCard",
  props: {
    target: { type: Object as PropType<OpenCard>, required: true },
    nodes: { type: Object as PropType<Map<string, NodeGeom>>, required: true },
    edges: { type: Array as PropType<EdgeGeom[]>, required: true },
    lanes: { type: Object as PropType<Map<string, SwimLane>>, required: true },
    colors: { type: Object as PropType<Map<string, string>>, required: true },
    busyLanes: { type: Object as PropType<Set<string>>, required: true },
    bounds: { type: Function as PropType<() => HTMLElement | null>, required: true },
    clip: { type: Function as PropType<() => HTMLElement | null>, required: true },
    onClose: { type: Function as PropType<(restore?: boolean) => void>, required: true },
    onApprove: { type: Function as PropType<(task: SwimTask) => void>, default: undefined },
    onReject: { type: Function as PropType<(task: SwimTask) => void>, default: undefined },
  },
  setup(props) {
    const ref = shallowRef<HTMLDivElement | null>(null);
    let observer: ResizeObserver | undefined;

    function place(): void {
      const element = ref.value;
      if (!element) return;
      const anchor = props.target.el;
      const rect = anchor.getBoundingClientRect();
      const clip = props.clip()?.getBoundingClientRect();
      if (clip && clip.width > 0 && (rect.right < clip.left + 8 || rect.left > clip.right - 8)) {
        props.onClose();
        return;
      }
      const bounds = (props.bounds() ?? document.body).getBoundingClientRect();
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
    }

    onMounted(() => {
      const element = ref.value;
      if (!element) return;
      void nextTick(() => {
        if (props.target.kb) {
          const primary = element.querySelector<HTMLElement>(".ui-hsc__btn--primary");
          const fallback = element.querySelector<HTMLElement>(".ui-hsc__btn");
          (primary ?? fallback)?.focus();
        }
      });
      if (typeof element.showPopover === "function") {
        try {
          element.showPopover();
        } catch {
          // The card is already in the top layer.
        }
      } else {
        element.style.display = "grid";
      }
      place();
      observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(place);
      observer?.observe(element);
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);

      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") props.onClose(true);
      };
      const onPointerDown = (event: PointerEvent) => {
        const element = event.target instanceof Element ? event.target : null;
        if (!element) return;
        if (ref.value?.contains(element) || props.target.el.contains(element)) return;
        if (element.closest(".ui-hsc__node") || element.closest(".ui-hsc__lane-btn")) return;
        props.onClose();
      };
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onPointerDown);

      onScopeDispose(() => {
        observer?.disconnect();
        window.removeEventListener("scroll", place, true);
        window.removeEventListener("resize", place);
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onPointerDown);
        try {
          ref.value?.hidePopover?.();
        } catch {
          // The card already left the top layer.
        }
      });
    });

    return () => {
      const node = props.target.kind === "task" ? props.nodes.get(props.target.id) : undefined;
      const lane = props.target.kind === "lane" ? props.lanes.get(props.target.id) : undefined;
      const owner = lane ?? (node ? props.lanes.get(node.task.lane) : undefined);
      if (!owner) return null;

      const color = props.colors.get(owner.id) ?? "var(--ui-hsc-blue)";
      const busy = node ? node.status === "active" : props.busyLanes.has(owner.id);
      const rails = Array.from(props.nodes.values()).filter(
        (entry) => entry.kind === "task" || entry.kind === "gate",
      );

      const laneWho = (items: NodeGeom[]): (VNode | null)[] => {
        const ids = Array.from(new Set(items.map((item) => item.task.lane)));
        return ids.map((id) => {
          const laneEntry = props.lanes.get(id);
          if (!laneEntry) return null;
          return h("span", { key: id, class: "ui-hsc__card-who" }, [
            markVNode(laneEntry, false, props.colors.get(id) ?? "var(--ui-hsc-blue)"),
            h("span", { dir: "auto" }, laneEntry.name),
          ]);
        });
      };

      const cardKeydown = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        props.onClose(true);
      };

      const label = node?.task.title ?? owner.name;
      const incoming = node ? props.edges.filter((edge) => edge.to.task.id === node.task.id) : [];
      const outgoing = node ? props.edges.filter((edge) => edge.from.task.id === node.task.id) : [];
      const gateReady =
        node !== undefined &&
        node.kind === "gate" &&
        node.status === "waiting" &&
        (props.onApprove !== undefined || props.onReject !== undefined);

      if (node) {
        return h(
          "div",
          {
            ref,
            popover: "manual",
            role: "dialog",
            "aria-label": label,
            class: "ui-hsc__card",
            onKeydown: cardKeydown,
          },
          [
            h("div", { class: "ui-hsc__card-top" }, [
              h("span", { class: "ui-hsc__chip" }, TASK_WORD[node.kind]),
              node.kind === "task" || node.kind === "gate"
                ? h(
                    "span",
                    { class: "ui-hsc__chip", "data-status": node.status },
                    STATUS_WORD[node.status],
                  )
                : null,
              node.task.duration
                ? h("span", { class: "ui-hsc__card-time" }, node.task.duration)
                : null,
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  class: "ui-hsc__card-close",
                  "aria-label": "Close",
                  onClick: () => props.onClose(true),
                },
                { default: () => closeIcon() },
              ),
            ]),
            h("p", { class: "ui-hsc__card-title", dir: "auto" }, node.task.title),
            h("p", { class: "ui-hsc__card-row" }, [
              h("span", { class: "ui-hsc__card-who" }, [
                markVNode(owner, busy, color),
                h("span", { dir: "auto" }, owner.name),
              ]),
              owner.role ? h("span", { class: "ui-hsc__card-muted" }, owner.role) : null,
            ]),
            node.task.detail
              ? h("p", { class: "ui-hsc__card-text", dir: "auto" }, node.task.detail)
              : null,
            incoming.length || outgoing.length
              ? h("dl", { class: "ui-hsc__card-flow" }, [
                  incoming.length
                    ? h("div", {}, [
                        h("dt", {}, "From"),
                        h("dd", {}, laneWho(incoming.map((edge) => edge.from))),
                      ])
                    : null,
                  outgoing.length
                    ? h("div", {}, [
                        h("dt", {}, ["To ", arrowIcon()]),
                        h("dd", {}, laneWho(outgoing.map((edge) => edge.to))),
                      ])
                    : null,
                ])
              : null,
            gateReady
              ? h("div", { class: "ui-hsc__card-actions" }, [
                  props.onReject
                    ? h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          class: "ui-hsc__btn",
                          onClick: () => {
                            props.onReject?.(node.task);
                            props.onClose(true);
                          },
                        },
                        { default: () => "Reject" },
                      )
                    : null,
                  props.onApprove
                    ? h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          class: "ui-hsc__btn ui-hsc__btn--primary",
                          onClick: () => {
                            props.onApprove?.(node.task);
                            props.onClose(true);
                          },
                        },
                        { default: () => "Approve" },
                      )
                    : null,
                ])
              : null,
          ],
        );
      }

      const own = rails.filter((entry) => entry.task.lane === owner.id);
      const handedIn = props.edges.filter(
        (edge) => edge.to.task.lane === owner.id && edge.from.task.lane !== owner.id,
      ).length;
      const handedOn = props.edges.filter(
        (edge) => edge.from.task.lane === owner.id && edge.to.task.lane !== owner.id,
      ).length;
      const ownerKind = owner.kind ?? "agent";
      return h(
        "div",
        {
          ref,
          popover: "manual",
          role: "dialog",
          "aria-label": label,
          class: "ui-hsc__card",
          onKeydown: cardKeydown,
        },
        [
          h("div", { class: "ui-hsc__card-top" }, [
            markVNode(owner, busy, color),
            h("p", { class: "ui-hsc__card-name", dir: "auto" }, owner.name),
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                class: "ui-hsc__card-close",
                "aria-label": "Close",
                onClick: () => props.onClose(true),
              },
              { default: () => closeIcon() },
            ),
          ]),
          h("p", { class: "ui-hsc__card-tags" }, [
            h("span", { class: "ui-hsc__chip" }, KIND_WORD[ownerKind]),
            owner.role ? h("span", { class: "ui-hsc__chip" }, owner.role) : null,
            ownerKind === "person"
              ? null
              : h(
                  "span",
                  { class: "ui-hsc__chip", "data-status": busy ? "active" : undefined },
                  busy ? "Working" : "Idle",
                ),
          ]),
          owner.description
            ? h("p", { class: "ui-hsc__card-text", dir: "auto" }, owner.description)
            : null,
          h("dl", { class: "ui-hsc__card-stats" }, [
            h("div", {}, [h("dt", {}, "Tasks"), h("dd", {}, own.length)]),
            h("div", {}, [
              h("dt", {}, "Done"),
              h("dd", {}, own.filter((entry) => entry.status === "done").length),
            ]),
            h("div", {}, [h("dt", {}, "Handed to it"), h("dd", {}, handedIn)]),
            h("div", {}, [h("dt", {}, "Handed on"), h("dd", {}, handedOn)]),
          ]),
        ],
      );
    };
  },
});

export const HandoffSwimlanes = defineComponent({
  name: "HandoffSwimlanes",
  inheritAttrs: false,
  props: {
    lanes: { type: Array as PropType<SwimLane[]>, required: true },
    tasks: { type: Array as PropType<SwimTask[]>, required: true },
    title: { type: String, default: "Handoffs" },
    onSelect: { type: Function as PropType<(task: SwimTask | null) => void>, default: undefined },
    onApprove: { type: Function as PropType<(task: SwimTask) => void>, default: undefined },
    onReject: { type: Function as PropType<(task: SwimTask) => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;
    const graph = computed(() => buildGraph(props.lanes, props.tasks));
    const colors = computed(() => laneColor(props.lanes));
    const laneById = computed(() => new Map(props.lanes.map((lane) => [lane.id, lane])));
    const sectionRef = shallowRef<HTMLElement | null>(null);
    const scrollRef = shallowRef<HTMLDivElement | null>(null);
    const available = shallowRef(0);
    const card = shallowRef<OpenCard | null>(null);

    onMounted(() => {
      const element = scrollRef.value;
      if (!element) return;
      const read = () => {
        available.value = element.clientWidth;
      };
      const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(read);
      observer?.observe(element);
      read();
      onScopeDispose(() => observer?.disconnect());
    });

    const layout = computed(() =>
      computeLayout(props.lanes, graph.value, colors.value, available.value),
    );
    const rails = computed(() =>
      layout.value.order.filter((node) => node.kind === "task" || node.kind === "gate"),
    );
    const doneCount = computed(
      () =>
        rails.value.filter((node) => node.status === "done" || node.status === "skipped").length,
    );
    const runState = computed<RunState>(() => {
      if (rails.value.some((node) => node.status === "failed")) return "failed";
      if (rails.value.some((node) => node.status === "waiting")) return "waiting";
      if (rails.value.some((node) => node.status === "active")) return "active";
      if (rails.value.length > 0 && doneCount.value === rails.value.length) return "done";
      return "queued";
    });
    const busyLanes = computed(
      () =>
        new Set(
          rails.value.filter((node) => node.status === "active").map((node) => node.task.lane),
        ),
    );

    function close(restore?: boolean): void {
      const current = card.value;
      if (restore && current) {
        const opener = current.el;
        requestAnimationFrame(() => opener.focus());
      }
      const askedTask = current?.kind === "task";
      card.value = null;
      if (askedTask) props.onSelect?.(null);
    }

    function open(
      kind: "task" | "lane",
      id: string,
      element: HTMLElement,
      keyboard: boolean,
    ): void {
      const current = card.value;
      if (current && current.kind === kind && current.id === id) {
        card.value = null;
        return;
      }
      card.value = { kind, id, el: element, kb: keyboard };
    }

    function taskAt(id: string): SwimTask | undefined {
      return layout.value.nodes.get(id)?.task;
    }

    function toggleTask(id: string, element: HTMLElement, keyboard: boolean): void {
      const same = card.value?.kind === "task" && card.value.id === id;
      open("task", id, element, keyboard);
      props.onSelect?.(same ? null : (taskAt(id) ?? null));
    }

    return () => {
      const layoutNow = layout.value;
      const canvasStyle = withVars({
        width: `${layoutNow.width}px`,
        height: `${layoutNow.height}px`,
        "--ui-hsc-label": `${layoutNow.label}px`,
        ...(layoutNow.fit < 1 ? { zoom: String(layoutNow.fit) } : {}),
      });

      return h(
        "section",
        {
          ...rest,
          ref: sectionRef,
          class: cn("ui-hsc", props.className, attrClass as string | undefined),
          "aria-label": props.title,
        },
        [
          h("div", { class: "ui-hsc__head" }, [
            h("b", { class: "ui-hsc__title", dir: "auto" }, props.title),
            rails.value.length
              ? h("span", { class: "ui-hsc__sum" }, [
                  h(
                    "span",
                    { class: "ui-hsc__count" },
                    `${doneCount.value} of ${rails.value.length}`,
                  ),
                  h(
                    "span",
                    { class: "ui-hsc__state", "data-state": runState.value, role: "status" },
                    [
                      runState.value === "active"
                        ? h("span", { class: "ui-hsc__pulse", "aria-hidden": "true" })
                        : null,
                      RUN_WORD[runState.value],
                    ],
                  ),
                ])
              : null,
          ]),
          h(
            "div",
            {
              class: "ui-hsc__scroll",
              ref: scrollRef,
              "data-narrow": layoutNow.narrow ? "" : undefined,
            },
            [
              props.lanes.length
                ? h("div", { class: "ui-hsc__canvas", style: canvasStyle }, [
                    ...props.lanes.map((lane) => {
                      const own = rails.value.filter((node) => node.task.lane === lane.id);
                      const laneOpen = card.value?.kind === "lane" && card.value.id === lane.id;
                      return h(
                        "div",
                        { key: lane.id, class: "ui-hsc__lane", style: { height: `${LANE_H}px` } },
                        [
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              class: "ui-hsc__lane-btn",
                              "aria-label": `${lane.name}${lane.role ? `, ${lane.role}` : ""} – ${own.length} ${
                                own.length === 1 ? "task" : "tasks"
                              }`,
                              "aria-expanded": laneOpen ? "true" : "false",
                              onClick: (event: MouseEvent) =>
                                open(
                                  "lane",
                                  lane.id,
                                  event.currentTarget as HTMLElement,
                                  event.detail === 0,
                                ),
                            },
                            {
                              default: () => [
                                markVNode(
                                  lane,
                                  busyLanes.value.has(lane.id),
                                  colors.value.get(lane.id) ?? "var(--ui-hsc-blue)",
                                ),
                                layoutNow.narrow
                                  ? null
                                  : h("span", { class: "ui-hsc__lane-text" }, [
                                      h(
                                        "span",
                                        { class: "ui-hsc__lane-name", dir: "auto" },
                                        lane.name,
                                      ),
                                      lane.role
                                        ? h(
                                            "span",
                                            { class: "ui-hsc__lane-role", dir: "auto" },
                                            lane.role,
                                          )
                                        : null,
                                    ]),
                              ],
                            },
                          ),
                        ],
                      );
                    }),
                    layoutNow.nodes.size
                      ? null
                      : h(
                          "p",
                          { class: "ui-hsc__empty ui-hsc__empty--over" },
                          "Nothing to hand over yet",
                        ),
                    h(
                      "svg",
                      {
                        class: "ui-hsc__edges",
                        width: layoutNow.width,
                        height: layoutNow.height,
                        viewBox: `0 0 ${layoutNow.width} ${layoutNow.height}`,
                        "aria-hidden": "true",
                      },
                      layoutNow.edges.map((edge, index) =>
                        h(
                          "g",
                          {
                            key: edge.key,
                            class: "ui-hsc__edge",
                            "data-state": edge.state,
                            style: withVars({
                              "--ui-hsc-c":
                                edge.to.status === "waiting"
                                  ? "var(--ui-hsc-warn)"
                                  : (colors.value.get(edge.to.task.lane) ?? "var(--ui-hsc-blue)"),
                              "--ui-hsc-i": edge.from.col,
                            }),
                          },
                          [
                            h("path", { d: edge.d, pathLength: 1 }),
                            h("path", { class: "ui-hsc__head", d: edge.head }),
                            edge.state === "live"
                              ? h(Light, { d: edge.d, delay: (index % 3) * LIGHT_MS })
                              : null,
                          ],
                        ),
                      ),
                    ),
                    h(
                      "svg",
                      {
                        class: "ui-hsc__edges ui-hsc__dots",
                        width: layoutNow.width,
                        height: layoutNow.height,
                        viewBox: `0 0 ${layoutNow.width} ${layoutNow.height}`,
                        "aria-hidden": "true",
                      },
                      layoutNow.dots.map((dot) =>
                        h("circle", {
                          key: dot.key,
                          class: "ui-hsc__dot",
                          cx: dot.x,
                          cy: dot.y,
                          r: "3.25",
                          "data-state": dot.state,
                          style: dotStyle(dot),
                        }),
                      ),
                    ),
                    ...layoutNow.order.map((node) => {
                      const lane = laneById.value.get(node.task.lane);
                      if (!lane) return null;
                      const prefix =
                        node.kind === "start" ? "Start – " : node.kind === "end" ? "End – " : "";
                      const color = colors.value.get(lane.id) ?? "var(--ui-hsc-blue)";
                      const nodeStyle = `left:${node.x}px;top:${node.y}px;--ui-hsc-c:${color};--ui-hsc-i:${node.col};${
                        node.kind === "task" ? `width:${layoutNow.boxW}px;` : ""
                      }`;
                      const openTask =
                        card.value?.kind === "task" && card.value.id === node.task.id;
                      return h(
                        Button,
                        {
                          unstyled: true,
                          key: node.task.id,
                          type: "button",
                          class: "ui-hsc__node",
                          "data-kind": node.kind,
                          "data-status": node.status,
                          "data-open": openTask ? "" : undefined,
                          "aria-expanded": openTask ? "true" : "false",
                          "aria-label": `${prefix}${node.task.title} – ${lane.name}, ${STATUS_WORD[node.status]}`,
                          style: nodeStyle,
                          onClick: (event: MouseEvent) =>
                            toggleTask(
                              node.task.id,
                              event.currentTarget as HTMLElement,
                              event.detail === 0,
                            ),
                        },
                        {
                          default: () =>
                            node.kind === "task"
                              ? h("span", { class: "ui-hsc__box-text", dir: "auto" }, [
                                  node.status === "active"
                                    ? markVNode(
                                        lane,
                                        true,
                                        colors.value.get(lane.id) ?? "var(--ui-hsc-blue)",
                                      )
                                    : glyph(node.status),
                                  node.task.title,
                                ])
                              : node.kind === "gate"
                                ? [
                                    h("span", { class: "ui-hsc__diamond" }, [glyph(node.status)]),
                                    h(
                                      "span",
                                      { class: "ui-hsc__gate-text", dir: "auto" },
                                      node.task.title,
                                    ),
                                  ]
                                : h("span", { class: "ui-hsc__event" }),
                        },
                      );
                    }),
                  ])
                : h("p", { class: "ui-hsc__empty" }, "Nothing to hand over yet"),
            ],
          ),
          card.value
            ? h(SwimCard, {
                key: `${card.value.kind}:${card.value.id}`,
                target: card.value,
                nodes: layoutNow.nodes,
                edges: layoutNow.edges,
                lanes: laneById.value,
                colors: colors.value,
                busyLanes: busyLanes.value,
                bounds: () => sectionRef.value,
                clip: () => scrollRef.value,
                onClose: close,
                onApprove: props.onApprove,
                onReject: props.onReject,
              })
            : null,
        ],
      );
    };
  },
});
