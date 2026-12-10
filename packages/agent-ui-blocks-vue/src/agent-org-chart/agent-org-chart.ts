import {
  computed,
  defineComponent,
  h,
  nextTick,
  onMounted,
  onUpdated,
  onUnmounted,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-org-chart/agent-org-chart.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";

export type OrgKind = "person" | "agent";
export type OrgStatus = "working" | "waiting" | "idle";

export interface OrgTool {
  name: string;
  logo?: VNodeChild;
}

export interface OrgNode {
  id: string;
  kind: OrgKind;
  name?: string;
  parent?: string;
  role?: string;
  avatar?: string;
  model?: string;
  logo?: VNodeChild;
  tools?: readonly OrgTool[];
  status?: OrgStatus;
  task?: string;
  color?: string;
}

export interface OrgEscalation {
  id: string;
  from: string;
  to?: string;
  label?: string;
}

export interface AgentOrgChartProps {
  nodes: readonly OrgNode[];
  escalations?: readonly OrgEscalation[];
  onApprove?: (escalation: OrgEscalation) => void;
  onReply?: (escalation: OrgEscalation) => void;
  title?: string;
  className?: string;
}

const CELL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const ALL_CELLS = [true, true, true, true, true, true, true, true, true];
const PALETTE = [
  "var(--ui-aocc-p1)",
  "var(--ui-aocc-p2)",
  "var(--ui-aocc-p3)",
  "var(--ui-aocc-p4)",
  "var(--ui-aocc-p5)",
  "var(--ui-aocc-p6)",
];
const STATUS_WORD: Record<OrgStatus, string> = {
  working: "Working",
  waiting: "Waiting",
  idle: "Idle",
};

const MIN_CARD = 160;
const MAX_CARD = 200;
const GAP = 14;
const COMPACT_GAP = 8;
const LIST_BREAKPOINT = 480;
const MIN_SCALE = 0.7;
const TRACK_MS = 1400;
const PULSE_MS = 2300;
const PULSE_DASH = 96;
const PULSE_STREAMS = 8;
const TRACE_EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

const NO_ESCALATIONS: readonly OrgEscalation[] = [];

type Point = [number, number];

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function easeInOut(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value < 0.5 ? 4 * value * value * value : 1 - (-2 * value + 2) ** 3 / 2;
}

function text(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function pixelCells(id: string): boolean[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const bits = (seed >> (attempt % 26)) & 63;
    const cells = [0, 1, 2].flatMap((cell) => {
      const on = (bits >> (cell * 2)) & 1;
      return [on, (bits >> (cell * 2 + 1)) & 1, on];
    });
    if (cells.filter(Boolean).length >= 5) return cells.map((cell) => cell === 1);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [true, false, true, false, true, false, true, false, true];
}

/** Smooths a polyline with quadratic corners, using grounded corner geometry. */
function smoothPath(points: readonly Point[], radius = 8): string {
  if (points.length < 2) return "";
  let d = `M${points[0]![0]},${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const previous = points[i - 1]!;
    const current = points[i]!;
    const next = points[i + 1]!;
    const incoming = Math.hypot(current[0] - previous[0], current[1] - previous[1]);
    const outgoing = Math.hypot(next[0] - current[0], next[1] - current[1]);
    const cut = Math.min(radius, incoming / 2, outgoing / 2);
    if (!incoming || !outgoing || !cut) {
      d += ` L${current[0]},${current[1]}`;
      continue;
    }
    d +=
      ` L${current[0] - ((current[0] - previous[0]) / incoming) * cut},` +
      `${current[1] - ((current[1] - previous[1]) / incoming) * cut}` +
      ` Q${current[0]},${current[1]}` +
      ` ${current[0] + ((next[0] - current[0]) / outgoing) * cut},` +
      `${current[1] + ((next[1] - current[1]) / outgoing) * cut}`;
  }
  const last = points[points.length - 1]!;
  return `${d} L${last[0]},${last[1]}`;
}

function arrowHead(point: Point, mode: "tree" | "list"): string {
  const [x, y] = point;
  return mode === "tree"
    ? `M${x - 4},${y - 7}L${x},${y}L${x + 4},${y - 7}Z`
    : `M${x - 7},${y - 4}L${x},${y}L${x - 7},${y + 4}Z`;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ResolvedEscalation {
  id: string;
  from: string;
  to: string;
  label?: string;
  path: string[];
}

interface OrgModel {
  order: OrgNode[];
  byId: Map<string, OrgNode>;
  parent: Map<string, string | undefined>;
  children: Map<string, OrgNode[]>;
  roots: OrgNode[];
  level: Map<string, number>;
  index: Map<string, number>;
  agents: OrgNode[];
  people: number;
  leaves: OrgNode[];
  colors: Map<string, string>;
  status: Map<string, OrgStatus>;
  escalations: ResolvedEscalation[];
  requestsTo: Map<string, ResolvedEscalation[]>;
}

function analyze(nodes: readonly OrgNode[], escalations: readonly OrgEscalation[]): OrgModel {
  const seen = new Set<string>();
  const byId = new Map<string, OrgNode>();
  for (const node of nodes) {
    if (!node || typeof node.id !== "string" || !node.id) continue;
    if (node.kind !== "person" && node.kind !== "agent") continue;
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    byId.set(node.id, node);
  }

  const parent = new Map<string, string | undefined>();
  for (const node of byId.values()) {
    const declared =
      typeof node.parent === "string" && byId.has(node.parent) && node.parent !== node.id
        ? node.parent
        : undefined;
    let resolved = declared;
    if (resolved) {
      const chain = new Set([node.id]);
      let cursor: string | undefined = resolved;
      while (cursor) {
        if (chain.has(cursor)) {
          resolved = undefined;
          break;
        }
        chain.add(cursor);
        const next: OrgNode | undefined = byId.get(cursor);
        if (!next) break;
        cursor = next.parent;
      }
    }
    parent.set(node.id, resolved);
  }

  const children = new Map<string, OrgNode[]>();
  const roots: OrgNode[] = [];
  for (const node of byId.values()) {
    const parentId = parent.get(node.id);
    if (parentId) {
      const list = children.get(parentId) ?? [];
      list.push(node);
      children.set(parentId, list);
    } else {
      roots.push(node);
    }
  }

  const order: OrgNode[] = [];
  const level = new Map<string, number>();
  const index = new Map<string, number>();
  const walk = (node: OrgNode, depth: number) => {
    level.set(node.id, depth);
    index.set(node.id, order.length);
    order.push(node);
    for (const child of children.get(node.id) ?? []) walk(child, depth + 1);
  };
  for (const root of roots) walk(root, 1);

  const agents = order.filter((node) => node.kind === "agent");
  const colors = new Map<string, string>();
  agents.forEach((node, at) => {
    colors.set(node.id, text(node.color) || PALETTE[at % PALETTE.length]!);
  });

  const chainFrom = (id: string): string[] => {
    const chain: string[] = [];
    let cursor: string | undefined = id;
    let guard = 0;
    while (cursor && guard < 64) {
      chain.push(cursor);
      cursor = parent.get(cursor);
      guard += 1;
    }
    return chain;
  };

  const resolved: ResolvedEscalation[] = [];
  const escalationSeen = new Set<string>();
  for (const escalation of escalations) {
    if (!escalation || typeof escalation.id !== "string" || !escalation.id) continue;
    if (escalationSeen.has(escalation.id)) continue;
    const from = byId.get(escalation.from);
    if (!from || from.kind !== "agent") continue;
    const chain = chainFrom(from.id);
    const upwards = chain.slice(1);
    const owner =
      typeof escalation.to === "string" && upwards.includes(escalation.to)
        ? escalation.to
        : upwards.find((id) => byId.get(id)?.kind === "person");
    if (!owner) continue;
    escalationSeen.add(escalation.id);
    const label = text(escalation.label);
    resolved.push({
      id: escalation.id,
      from: from.id,
      to: owner,
      label: label || undefined,
      path: chain.slice(0, chain.indexOf(owner) + 1),
    });
  }

  const askers = new Set(resolved.map((escalation) => escalation.from));
  const status = new Map<string, OrgStatus>();
  for (const node of agents) {
    status.set(
      node.id,
      askers.has(node.id)
        ? "waiting"
        : node.status === "working" || node.status === "waiting"
          ? node.status
          : "idle",
    );
  }

  const requestsTo = new Map<string, ResolvedEscalation[]>();
  for (const escalation of resolved) {
    const list = requestsTo.get(escalation.to) ?? [];
    list.push(escalation);
    requestsTo.set(escalation.to, list);
  }

  const leaves = order.filter((node) => (children.get(node.id) ?? []).length === 0);

  return {
    order,
    byId,
    parent,
    children,
    roots,
    level,
    index,
    agents,
    people: order.length - agents.length,
    leaves,
    colors,
    status,
    escalations: resolved,
    requestsTo,
  };
}

function siblingsOf(tree: OrgModel, id: string): string[] {
  const parentId = tree.parent.get(id);
  return parentId
    ? (tree.children.get(parentId) ?? []).map((child) => child.id)
    : tree.roots.map((root) => root.id);
}

function nameOf(node: OrgNode | undefined): string {
  return node ? text(node.name) || (node.kind === "agent" ? "Agent" : "Someone") : "";
}

function subOf(node: OrgNode): string {
  return node.kind === "agent" ? text(node.model) || "Agent" : text(node.role) || "Person";
}

function toolsOf(node: OrgNode): OrgTool[] {
  if (!Array.isArray(node.tools)) return [];
  return node.tools.filter((tool) => tool && text(tool.name));
}

function agentDescendants(model: OrgModel, id: string): OrgNode[] {
  const agents: OrgNode[] = [];
  for (const child of model.children.get(id) ?? []) {
    if (child.kind !== "agent") continue;
    agents.push(child);
    agents.push(...agentDescendants(model, child.id));
  }
  return agents;
}

function ancestorsOf(model: OrgModel, id: string | null): string[] {
  const chain: string[] = [];
  let cursor = id ?? undefined;
  let guard = 0;
  while (cursor && guard < 64) {
    chain.push(cursor);
    cursor = model.parent.get(cursor);
    guard += 1;
  }
  return chain;
}

function routePoints(parent: Box, child: Box, mode: "tree" | "list"): Point[] {
  if (mode === "tree") {
    const x1 = parent.x + parent.w / 2;
    const y1 = parent.y + parent.h;
    const x2 = child.x + child.w / 2;
    const mid = y1 + (child.y - y1) / 2;
    return Math.abs(x1 - x2) < 0.5
      ? [
          [x1, y1],
          [x2, child.y],
        ]
      : [
          [x1, y1],
          [x1, mid],
          [x2, mid],
          [x2, child.y],
        ];
  }
  const x = Math.min(parent.x + 25, child.x - 14);
  const y = child.y + 26;
  return [
    [x, parent.y + parent.h],
    [x, y],
    [child.x, y],
  ];
}

function trimRoute(points: readonly Point[], mode: "tree" | "list"): Point[] {
  const copy = points.map((point): Point => [...point]);
  const last = copy[copy.length - 1];
  if (!last) return copy;
  if (mode === "tree") last[1] -= 6;
  else last[0] -= 6;
  return copy;
}

function chainPolyline(
  path: readonly string[],
  boxes: ReadonlyMap<string, Box>,
  mode: "tree" | "list",
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < path.length - 1; i += 1) {
    const deeper = boxes.get(path[i]!);
    const shallower = boxes.get(path[i + 1]!);
    if (!deeper || !shallower) return [];
    points.push(...routePoints(shallower, deeper, mode).toReversed());
  }
  return points.filter(
    (point, at) => at === 0 || point[0] !== points[at - 1]![0] || point[1] !== points[at - 1]![1],
  );
}

const Mark = defineComponent({
  name: "Mark",
  props: {
    cells: { type: Array as PropType<readonly boolean[]>, required: true },
    busy: { type: Boolean, default: false },
  },
  setup(props) {
    return () =>
      h(
        "span",
        {
          className: "ui-aocc__mark",
          "data-busy": props.busy ? "" : undefined,
          "aria-hidden": "true",
        },
        props.cells.map((on, at) =>
          h("i", {
            key: at,
            "data-on": on ? "" : undefined,
            style: { animationDelay: `${CELL_DELAYS[at]}ms` },
          }),
        ),
      );
  },
});

const Avatar = defineComponent({
  name: "Avatar",
  props: {
    src: { type: String, required: true },
  },
  setup(props) {
    const broken = shallowRef(false);
    return () =>
      broken.value
        ? h(Mark, { cells: ALL_CELLS, busy: false })
        : h("img", {
            alt: "",
            draggable: false,
            src: props.src,
            onError: () => {
              broken.value = true;
            },
          });
  },
});

type LeadSize = "card" | "stack" | "small" | "tiny";

const Lead = defineComponent({
  name: "Lead",
  props: {
    node: { type: Object as PropType<OrgNode>, required: true },
    size: { type: String as PropType<LeadSize>, required: true },
    status: { type: String as PropType<OrgStatus>, default: undefined },
    color: { type: String, default: undefined },
    dot: { type: Boolean, default: false },
  },
  setup(props) {
    return () => {
      const idle = props.status === "idle";
      const style =
        props.node.kind === "agent" && props.color
          ? withVars({ "--ui-aocc-c": props.color })
          : undefined;
      return h(
        "span",
        {
          className: "ui-aocc__lead",
          "data-kind": props.node.kind,
          "data-size": props.size,
          "data-idle": idle ? "" : undefined,
          style,
        },
        [
          props.node.kind === "person"
            ? text(props.node.avatar)
              ? h(Avatar, { key: text(props.node.avatar), src: text(props.node.avatar) })
              : h(Mark, { cells: ALL_CELLS, busy: false })
            : h(Mark, {
                cells: pixelCells(props.node.id),
                busy: props.status === "working" && props.size !== "tiny",
              }),
          props.dot ? h("span", { className: "ui-aocc__dot" }) : null,
        ],
      );
    };
  },
});

const Tiles = defineComponent({
  name: "Tiles",
  props: {
    tools: { type: Array as PropType<readonly OrgTool[]>, required: true },
    max: { type: Number, default: 3 },
  },
  setup(props) {
    return () =>
      h("span", { className: "ui-aocc__tiles", "aria-hidden": "true" }, [
        ...props.tools.slice(0, props.max).map((tool, at) =>
          h(
            "span",
            {
              key: `${tool.name}-${at}`,
              className: "ui-aocc__tile",
              style: { zIndex: props.max - at },
            },
            tool.logo ?? h("b", {}, Array.from(text(tool.name))[0]?.toUpperCase()),
          ),
        ),
        props.tools.length > props.max
          ? h(
              "span",
              { className: "ui-aocc__more" },
              `+${Math.min(99, props.tools.length - props.max)}`,
            )
          : null,
      ]);
  },
});

const Roll = defineComponent({
  name: "Roll",
  props: {
    n: { type: Number, required: true },
  },
  setup(props) {
    const first = props.n;
    return () =>
      h("span", { className: "ui-aocc__roll" }, [
        h("span", { key: props.n, "data-still": props.n === first ? "" : undefined }, props.n),
      ]);
  },
});

const Track = defineComponent({
  name: "Track",
  props: {
    d: { type: String, required: true },
    progress: { type: Number, required: true },
  },
  setup(props) {
    const pathRef = ref<SVGPathElement | null>(null);
    const length = shallowRef(0);
    const measure = () => {
      const next = pathRef.value?.getTotalLength?.() ?? 0;
      if (Math.abs(next - length.value) > 0.5) length.value = next;
    };
    onMounted(measure);
    watch([() => props.d, length], measure, { flush: "post" });
    return () =>
      h("path", {
        ref: pathRef,
        d: props.d,
        class: "ui-aocc__trail",
        style: length.value
          ? {
              strokeDasharray: `${length.value}`,
              strokeDashoffset: `${length.value * (1 - props.progress)}`,
            }
          : { opacity: 0 },
      });
  },
});

const Light = defineComponent({
  name: "Light",
  props: {
    d: { type: String, required: true },
  },
  setup(props) {
    const paths = shallowRef<Array<SVGPathElement | null>>([]);
    let animations: Animation[] = [];
    const run = () => {
      for (const animation of animations) animation.cancel();
      animations = [];
      const nodes = paths.value.filter((path): path is SVGPathElement => Boolean(path));
      if (nodes.length === 0 || typeof nodes[0]?.animate !== "function" || reducedMotion()) {
        return;
      }
      const length = nodes[0].getTotalLength();
      const relay = TRACK_MS / PULSE_MS;
      animations = nodes.map((path, at) => {
        const lead = (PULSE_DASH * (at + 1)) / PULSE_STREAMS;
        path.style.strokeDasharray = `${lead} ${length + 192}`;
        return path.animate(
          [
            { strokeDashoffset: lead, easing: TRACE_EASE },
            { strokeDashoffset: -(length + PULSE_DASH) + lead, offset: relay },
            { strokeDashoffset: -(length + PULSE_DASH) + lead },
          ],
          { duration: PULSE_MS, iterations: Infinity, fill: "both" },
        );
      });
    };
    onMounted(run);
    watch(() => props.d, run, { flush: "post" });
    onUnmounted(() => {
      for (const animation of animations) animation.cancel();
    });
    return () =>
      h(
        "g",
        { class: "ui-aocc__light" },
        Array.from({ length: PULSE_STREAMS }, (_, at) =>
          h("path", {
            key: at,
            ref: ((path: SVGPathElement | null) => {
              paths.value[at] = path;
            }) as never,
            d: props.d,
          }),
        ),
      );
  },
});

interface Link {
  id: string;
  parent: string;
  i: number;
  on: boolean;
  d: string;
  head: string;
  dot: Point;
}

export const AgentOrgChart = defineComponent({
  name: "AgentOrgChart",
  inheritAttrs: false,
  props: {
    nodes: { type: Array as PropType<readonly OrgNode[]>, required: true },
    escalations: {
      type: Array as PropType<readonly OrgEscalation[]>,
      default: () => NO_ESCALATIONS,
    },
    onApprove: {
      type: Function as PropType<(escalation: OrgEscalation) => void>,
      default: undefined,
    },
    onReply: {
      type: Function as PropType<(escalation: OrgEscalation) => void>,
      default: undefined,
    },
    title: { type: String, default: "Org chart" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const titleId = useId();
    const model = computed(() => analyze(props.nodes, props.escalations ?? NO_ESCALATIONS));

    const sectionRef = ref<HTMLElement | null>(null);
    const chartRef = ref<HTMLDivElement | null>(null);
    const drawerRef = ref<HTMLDivElement | null>(null);
    const cards = new Map<string, HTMLElement>();

    const width = shallowRef(0);
    const layout = shallowRef<{ key: string; boxes: Map<string, Box>; w: number; h: number }>({
      key: "",
      boxes: new Map(),
      w: 0,
      h: 0,
    });
    const hoverId = shallowRef<string | null>(null);
    const focusId = shallowRef<string | null>(null);
    const selectedId = shallowRef<string | null>(null);
    const open = shallowRef<{ id: string; focus: boolean } | null>(null);
    const drawerPos = shallowRef<{ left: number; top: number; side: "above" | "below" }>();
    const announce = shallowRef("");
    const trackStarts = shallowRef<Map<string, number>>(new Map());
    const now = shallowRef(0);
    const seen = shallowRef<Set<string> | null>(null);

    const leaves = computed(() => Math.max(1, model.value.leaves.length));
    const available = computed(() => width.value - 32);
    const gap = computed(() =>
      leaves.value * MIN_CARD + (leaves.value - 1) * GAP <= available.value ? GAP : COMPACT_GAP,
    );
    const cardWidth = computed(() =>
      Math.floor(
        Math.min(
          MAX_CARD,
          Math.max(
            MIN_CARD,
            model.value.leaves.length
              ? (available.value - (leaves.value - 1) * gap.value) / leaves.value
              : MAX_CARD,
          ),
        ),
      ),
    );
    const scale = computed(() =>
      Math.min(
        1,
        available.value /
          Math.max(1, leaves.value * cardWidth.value + (leaves.value - 1) * gap.value),
      ),
    );
    const mode = computed<"tree" | "list">(() =>
      width.value && (width.value < LIST_BREAKPOINT || scale.value < MIN_SCALE) ? "list" : "tree",
    );
    const zoom = computed(() => (mode.value === "tree" && scale.value < 1 ? scale.value : 1));

    const activeId = computed(
      () =>
        hoverId.value ??
        focusId.value ??
        (open.value && model.value.byId.has(open.value.id) ? open.value.id : null),
    );
    const chain = computed(() =>
      activeId.value ? new Set(ancestorsOf(model.value, activeId.value)) : null,
    );
    const rovingId = computed(() =>
      selectedId.value && model.value.byId.has(selectedId.value)
        ? selectedId.value
        : (model.value.order[0]?.id ?? null),
    );

    let observer: ResizeObserver | undefined;
    onMounted(() => {
      const section = sectionRef.value;
      if (!section) return;
      const measure = () => {
        width.value = section.clientWidth;
      };
      measure();
      observer = new ResizeObserver(measure);
      observer.observe(section);
    });
    onUnmounted(() => observer?.disconnect());

    const measureLayout = () => {
      const chart = chartRef.value;
      if (!chart) return;
      const boxes = new Map<string, Box>();
      for (const [id, element] of cards) {
        boxes.set(id, {
          x: element.offsetLeft,
          y: element.offsetTop,
          w: element.offsetWidth,
          h: element.offsetHeight,
        });
      }
      const key =
        `${mode.value}|${chart.offsetWidth}x${chart.offsetHeight}|` +
        [...boxes].map(([id, box]) => `${id}:${box.x},${box.y},${box.w},${box.h}`).join(";");
      if (key !== layout.value.key) {
        layout.value = { key, boxes, w: chart.offsetWidth, h: chart.offsetHeight };
      }
    };
    onMounted(measureLayout);
    onUpdated(measureLayout);

    const lastEscalation = computed(() => model.value.escalations.at(-1));
    watch(
      model,
      () => {
        const ids = model.value.escalations.map((escalation) => escalation.id);
        let tracked = seen.value;
        if (tracked === null) {
          seen.value = new Set(ids);
          return;
        }
        const fresh = model.value.escalations.filter((escalation) => !tracked!.has(escalation.id));
        for (const id of ids) tracked.add(id);
        const animate = fresh.length > 0 && !reducedMotion();
        const started = performance.now();
        const current = trackStarts.value;
        const next = new Map(current);
        let changed = false;
        for (const id of next.keys()) {
          if (!ids.includes(id)) {
            next.delete(id);
            changed = true;
          }
        }
        if (animate) {
          for (const escalation of fresh) {
            next.set(escalation.id, started);
            changed = true;
          }
        }
        if (changed) trackStarts.value = next;
      },
      { immediate: true, flush: "post" },
    );

    watch(
      trackStarts,
      (starts, _previous, onCleanup) => {
        if (starts.size === 0) return;
        let frame = 0;
        const tick = (time: number) => {
          now.value = time;
          const running = [...starts.values()].some((start) => time - start < TRACK_MS);
          if (running) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        onCleanup(() => cancelAnimationFrame(frame));
      },
      { immediate: true, flush: "post" },
    );

    watch(
      lastEscalation,
      (last) => {
        if (!last) return;
        const from = model.value.byId.get(last.from);
        const to = model.value.byId.get(last.to);
        announce.value = `${nameOf(from) || "An agent"} asks ${nameOf(to) || "its owner"}${
          last.label ? `: ${last.label}` : ""
        }`;
      },
      { immediate: true, flush: "post" },
    );

    const progressOf = (id: string): number => {
      const started = trackStarts.value.get(id);
      if (started === undefined) return 1;
      return easeInOut(Math.min(1, Math.max(0, (now.value - started) / TRACK_MS)));
    };

    const links = computed<Link[]>(() =>
      model.value.order
        .filter((node) => model.value.parent.get(node.id))
        .map((node, at) => {
          const parentId = model.value.parent.get(node.id)!;
          const parentBox = layout.value.boxes.get(parentId);
          const childBox = layout.value.boxes.get(node.id);
          if (!parentBox || !childBox) return null;
          const points = routePoints(parentBox, childBox, mode.value);
          const trimmed = trimRoute(points, mode.value);
          return {
            id: node.id,
            parent: parentId,
            i: at,
            on: Boolean(chain.value?.has(node.id)),
            d: smoothPath(trimmed),
            head: arrowHead(trimmed[trimmed.length - 1]!, mode.value),
            dot: points[0]!,
          };
        })
        .filter((link): link is Link => Boolean(link)),
    );

    const ports = computed(() => {
      const map = new Map<string, Link>();
      for (const link of links.value) map.set(link.parent, link);
      return map;
    });
    const portList = computed(() => [...ports.value.values()]);

    const trackEscaped = computed(
      () => new Set(model.value.escalations.flatMap((escalation) => escalation.path.slice(0, -1))),
    );
    const trackOwners = computed(
      () => new Set(model.value.escalations.flatMap((escalation) => escalation.path.slice(1))),
    );

    const working = computed(
      () =>
        model.value.agents.filter((node) => model.value.status.get(node.id) === "working").length,
    );
    const waiting = computed(
      () =>
        model.value.agents.filter((node) => model.value.status.get(node.id) === "waiting").length,
    );

    const focusCard = (id: string) => {
      selectedId.value = id;
      focusId.value = id;
      cards.get(id)?.focus();
    };

    const toggleOpen = (id: string, withFocus: boolean) => {
      open.value = open.value?.id === id ? null : { id, focus: withFocus };
    };

    const closeDrawer = (restoreFocus: boolean) => {
      const id = open.value?.id;
      open.value = null;
      if (restoreFocus && id && model.value.byId.has(id)) focusCard(id);
    };

    const handleKey = (event: KeyboardEvent, node: OrgNode) => {
      const siblings = siblingsOf(model.value, node.id);
      const at = model.value.index.get(node.id) ?? 0;
      const isTree = mode.value === "tree";
      if (event.key === (isTree ? "ArrowUp" : "ArrowLeft")) {
        const next = model.value.parent.get(node.id);
        event.preventDefault();
        if (next) focusCard(next);
        return;
      }
      if (event.key === (isTree ? "ArrowDown" : "ArrowRight")) {
        const next = model.value.children.get(node.id)?.[0]?.id;
        event.preventDefault();
        if (next) focusCard(next);
        return;
      }
      if (event.key === (isTree ? "ArrowLeft" : "ArrowUp")) {
        const next = isTree
          ? siblings[siblings.indexOf(node.id) - 1]
          : model.value.order[at - 1]?.id;
        event.preventDefault();
        if (next) focusCard(next);
        return;
      }
      if (event.key === (isTree ? "ArrowRight" : "ArrowDown")) {
        const next = isTree
          ? siblings[siblings.indexOf(node.id) + 1]
          : model.value.order[at + 1]?.id;
        event.preventDefault();
        if (next) focusCard(next);
        return;
      }
      if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        const next =
          event.key === "Home"
            ? model.value.order[0]?.id
            : model.value.order[model.value.order.length - 1]?.id;
        if (next) focusCard(next);
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleOpen(node.id, true);
        return;
      }
      if (event.key === "Escape" && open.value) {
        event.preventDefault();
        closeDrawer(true);
      }
    };

    watch(
      open,
      (current) => {
        if (!current?.focus) return;
        void nextTick(() => {
          drawerRef.value?.querySelector<HTMLElement>("[data-primary]")?.focus();
        });
      },
      { immediate: true, flush: "post" },
    );

    const placeDrawer = () => {
      const current = open.value;
      if (!current) return;
      const drawer = drawerRef.value;
      const section = sectionRef.value;
      const chart = chartRef.value;
      const box = layout.value.boxes.get(current.id);
      if (!drawer || !section || !chart || !box) return;
      const drawerWidth = drawer.offsetWidth;
      const drawerHeight = drawer.offsetHeight;
      const left = Math.max(
        8,
        Math.min(
          section.clientWidth - drawerWidth - 8,
          chart.offsetLeft + (box.x + box.w / 2) * zoom.value - drawerWidth / 2,
        ),
      );
      const below = chart.offsetTop + (box.y + box.h) * zoom.value + 8;
      const above = chart.offsetTop + box.y * zoom.value - drawerHeight - 8;
      let top = 0;
      let bottom = window.innerHeight;
      for (let element = section.parentElement; element; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (style.overflowY === "visible" && style.overflowX === "visible") continue;
        const rect = element.getBoundingClientRect();
        top = Math.max(top, rect.top);
        bottom = Math.min(bottom, rect.bottom);
      }
      const sectionTop = section.getBoundingClientRect().top;
      const spaceBelow = bottom - 8 - (sectionTop + below);
      const spaceAbove = sectionTop + above + drawerHeight - (top + 8);
      const aboveSide =
        spaceBelow < drawerHeight && (spaceAbove >= drawerHeight || spaceAbove > spaceBelow);
      const next = {
        left,
        top: aboveSide ? above : below,
        side: aboveSide ? ("above" as const) : ("below" as const),
      };
      const previous = drawerPos.value;
      if (
        previous?.left === next.left &&
        previous.top === next.top &&
        previous.side === next.side
      ) {
        return;
      }
      drawerPos.value = next;
    };
    onUpdated(placeDrawer);

    const openNode = computed(() => (open.value ? model.value.byId.get(open.value.id) : undefined));

    const who = (node: OrgNode) =>
      h("span", { className: "ui-aocc__who" }, [
        h(Lead, {
          node,
          size: "tiny",
          status: model.value.status.get(node.id),
          color: model.value.colors.get(node.id),
        }),
        h("span", { dir: "auto" }, nameOf(node)),
      ]);

    const drawerFacts = computed<Array<{ label: string; value: VNodeChild }>>(() => {
      const node = openNode.value;
      const facts: Array<{ label: string; value: VNodeChild }> = [];
      if (!node) return facts;
      const parentNode = model.value.parent.get(node.id)
        ? model.value.byId.get(model.value.parent.get(node.id)!)
        : undefined;
      if (node.kind === "agent") {
        const owner = ancestorsOf(model.value, node.id)
          .map((id) => model.value.byId.get(id))
          .find((entry) => entry?.kind === "person");
        if (owner && owner.id !== parentNode?.id) facts.push({ label: "Owner", value: who(owner) });
        if (parentNode) {
          facts.push({
            label: parentNode.kind === "agent" ? "Runs under" : "Owner",
            value: who(parentNode),
          });
        }
        if (text(node.task)) facts.push({ label: "Now", value: text(node.task) });
        const ask = model.value.escalations.find((escalation) => escalation.from === node.id);
        if (ask) {
          facts.push({
            label: "Asks",
            value: `${nameOf(model.value.byId.get(ask.to))}${ask.label ? ` – ${ask.label}` : ""}`,
          });
        }
      } else if (parentNode) {
        facts.push({ label: "Reports to", value: who(parentNode) });
      }
      return facts;
    });

    const drawerRequests = computed(() =>
      openNode.value ? (model.value.requestsTo.get(openNode.value.id) ?? []) : [],
    );
    const drawerTools = computed(() =>
      openNode.value && openNode.value.kind === "agent" ? toolsOf(openNode.value) : [],
    );
    const drawerReports = computed(() =>
      openNode.value
        ? openNode.value.kind === "person"
          ? agentDescendants(model.value, openNode.value.id)
          : (model.value.children.get(openNode.value.id) ?? []).filter(
              (node) => node.kind === "agent",
            )
        : [],
    );

    const cardLabel = (node: OrgNode): string => {
      const parts: string[] = [nameOf(node), subOf(node)];
      if (node.kind === "agent") {
        parts.push(STATUS_WORD[model.value.status.get(node.id) ?? "idle"]);
      } else {
        const reports = agentDescendants(model.value, node.id);
        if (reports.length > 0) {
          parts.push(`owns ${reports.length} ${reports.length === 1 ? "agent" : "agents"}`);
        } else {
          const people = (model.value.children.get(node.id) ?? []).filter(
            (child) => child.kind === "person",
          ).length;
          if (people > 0) parts.push(`leads ${people}`);
        }
      }
      const tools = toolsOf(node);
      if (node.kind === "agent" && tools.length > 0) {
        parts.push(`uses ${tools.map((tool) => text(tool.name)).join(", ")}`);
      }
      const requests = model.value.requestsTo.get(node.id)?.length ?? 0;
      if (requests > 0) {
        parts.push(`${requests} ${requests === 1 ? "request" : "requests"} waiting`);
      }
      return parts.filter(Boolean).join(", ");
    };

    const renderCard = (node: OrgNode, at: number): VNodeChild => {
      const siblings = siblingsOf(model.value, node.id);
      const nodeChildren = model.value.children.get(node.id) ?? [];
      const status = model.value.status.get(node.id);
      const requests = model.value.requestsTo.get(node.id) ?? [];
      const doneAsk = requests.find((escalation) => progressOf(escalation.id) >= 1);
      const tools = toolsOf(node);
      const reports = node.kind === "person" ? agentDescendants(model.value, node.id) : [];
      const people = nodeChildren.filter((child) => child.kind === "person");
      const stack = reports.length > 0 ? reports : people;
      const isOpen = open.value?.id === node.id;
      return h(
        "div",
        {
          key: node.id,
          ref: ((element: HTMLElement | null) => {
            if (element) cards.set(node.id, element);
            else cards.delete(node.id);
          }) as never,
          className: "ui-aocc__card",
          "data-kind": node.kind,
          "data-dim": chain.value && !chain.value.has(node.id) ? "" : undefined,
          "data-on": activeId.value === node.id ? "" : undefined,
          "data-open": isOpen ? "" : undefined,
          "data-ask": doneAsk ? "" : undefined,
          role: "treeitem",
          "aria-level": model.value.level.get(node.id) ?? 1,
          "aria-setsize": siblings.length,
          "aria-posinset": siblings.indexOf(node.id) + 1,
          "aria-expanded": nodeChildren.length > 0 ? true : undefined,
          "aria-selected": isOpen,
          "aria-haspopup": "dialog",
          "aria-label": cardLabel(node),
          tabindex: rovingId.value === node.id ? 0 : -1,
          style: withVars({
            "--ui-aocc-i": at,
            "--ui-aocc-c": node.kind === "agent" ? model.value.colors.get(node.id) : undefined,
          }),
          onMouseenter: () => {
            hoverId.value = node.id;
          },
          onMouseleave: () => {
            if (hoverId.value === node.id) hoverId.value = null;
          },
          onFocusin: (event: FocusEvent) => {
            selectedId.value = node.id;
            if ((event.currentTarget as HTMLElement).matches(":focus-visible"))
              focusId.value = node.id;
          },
          onFocusout: () => {
            if (focusId.value === node.id) focusId.value = null;
          },
          onKeydown: (event: KeyboardEvent) => handleKey(event, node),
          onClick: () => toggleOpen(node.id, false),
        },
        [
          h("span", { className: "ui-aocc__top" }, [
            h(Lead, {
              node,
              size: "card",
              status,
              color: model.value.colors.get(node.id),
              dot: node.kind === "agent" ? status === "waiting" : requests.length > 0,
            }),
            h("span", { className: "ui-aocc__text" }, [
              h("span", { className: "ui-aocc__name", dir: "auto" }, nameOf(node)),
              h("span", { className: "ui-aocc__sub", dir: "auto" }, [
                node.kind === "agent" && node.logo
                  ? h("span", { className: "ui-aocc__logo", "aria-hidden": "true" }, node.logo)
                  : null,
                h("span", { className: "ui-aocc__sub-text" }, subOf(node)),
              ]),
            ]),
          ]),
          h("span", { className: "ui-aocc__foot" }, [
            node.kind === "agent"
              ? [
                  tools.length > 0
                    ? h(Tiles, { tools })
                    : h("span", { className: "ui-aocc__none" }, "No tools"),
                  h(
                    "span",
                    { className: "ui-aocc__status", "data-status": status ?? "idle" },
                    STATUS_WORD[status ?? "idle"],
                  ),
                ]
              : doneAsk
                ? h("span", { className: "ui-aocc__asking" }, [
                    h(Lead, {
                      node: model.value.byId.get(doneAsk.from)!,
                      size: "tiny",
                      status: model.value.status.get(doneAsk.from),
                      color: model.value.colors.get(doneAsk.from),
                    }),
                    h(
                      "span",
                      { className: "ui-aocc__asking-text", dir: "auto" },
                      `${nameOf(model.value.byId.get(doneAsk.from))} asks`,
                    ),
                    requests.length > 1
                      ? h("span", { className: "ui-aocc__more" }, `+${requests.length - 1}`)
                      : null,
                    h("span", { className: "ui-aocc__asking-go", "aria-hidden": "true" }, "→"),
                  ])
                : stack.length > 0
                  ? [
                      h(
                        "span",
                        { className: "ui-aocc__stack", "aria-hidden": "true" },
                        stack.slice(0, 3).map((child, offset) =>
                          h("span", { key: child.id, style: { zIndex: 3 - offset } }, [
                            h(Lead, {
                              node: child,
                              size: "stack",
                              status: model.value.status.get(child.id),
                              color: model.value.colors.get(child.id),
                            }),
                          ]),
                        ),
                      ),
                      h(
                        "span",
                        { className: "ui-aocc__owns" },
                        reports.length > 0
                          ? `Owns ${reports.length} ${reports.length === 1 ? "agent" : "agents"}`
                          : `Leads ${people.length} ${people.length === 1 ? "person" : "people"}`,
                      ),
                    ]
                  : h("span", { className: "ui-aocc__none" }, "No reports"),
          ]),
        ],
      );
    };

    const renderBranch = (node: OrgNode): VNodeChild => {
      const kids = model.value.children.get(node.id) ?? [];
      return h("div", { className: "ui-aocc__branch", role: "none", key: node.id }, [
        renderCard(node, model.value.index.get(node.id) ?? 0),
        kids.length > 0
          ? h(
              "div",
              {
                className: "ui-aocc__kids",
                role: "group",
                "data-deep": (model.value.level.get(node.id) ?? 1) >= 3 ? "" : undefined,
              },
              kids.map((child) => renderBranch(child)),
            )
          : null,
      ]);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-aocc", props.className, attrClass as string | undefined);
      return h(
        "section",
        {
          ...rest,
          ref: sectionRef,
          className: classValue,
          "aria-labelledby": titleId,
          "data-mode": mode.value,
          style: withVars({
            "--ui-aocc-w": `${cardWidth.value}px`,
            "--ui-aocc-gap": `${gap.value}px`,
          }),
        },
        [
          h("header", { className: "ui-aocc__bar" }, [
            h(
              "span",
              { className: "ui-aocc__title", id: titleId, dir: "auto" },
              props.title || "Org chart",
            ),
            h("span", { className: "ui-aocc__state" }, [
              waiting.value > 0
                ? h("span", { className: "ui-aocc__badge" }, [
                    h(Roll, { n: waiting.value }),
                    " waiting",
                  ])
                : null,
              model.value.order.length > 0
                ? h("span", { className: "ui-aocc__count" }, [
                    model.value.people > 0
                      ? `${model.value.people} ${model.value.people === 1 ? "person" : "people"}`
                      : "",
                    model.value.people > 0 && model.value.agents.length > 0 ? " · " : "",
                    model.value.agents.length > 0
                      ? [h(Roll, { n: working.value }), `/${model.value.agents.length} working`]
                      : null,
                  ])
                : null,
            ]),
          ]),
          h(
            "div",
            {
              ref: chartRef,
              className: "ui-aocc__chart",
              role: "tree",
              tabindex: -1,
              "aria-labelledby": titleId,
              "data-active": activeId.value ? "" : undefined,
              style: zoom.value < 1 ? { zoom: zoom.value } : undefined,
              onMouseleave: () => {
                hoverId.value = null;
              },
            },
            [
              h(
                "svg",
                {
                  class: "ui-aocc__lines",
                  width: layout.value.w,
                  height: layout.value.h,
                  viewBox: `0 0 ${Math.max(1, layout.value.w)} ${Math.max(1, layout.value.h)}`,
                  "aria-hidden": "true",
                },
                [
                  ...links.value.map((link) =>
                    h(
                      "g",
                      {
                        key: `${link.id}-${mode.value}`,
                        class: "ui-aocc__edge",
                        "data-on": link.on ? "" : undefined,
                        style: withVars({ "--ui-aocc-i": link.i }),
                      },
                      [h("path", { d: link.d, pathLength: 1 })],
                    ),
                  ),
                  h(
                    "g",
                    { class: "ui-aocc__lit" },
                    links.value
                      .filter((link) => link.on)
                      .map((link) =>
                        h("g", { key: link.id, class: "ui-aocc__edge", "data-on": "" }, [
                          h("path", { d: link.d }),
                        ]),
                      ),
                  ),
                  ...model.value.escalations.map((escalation) => {
                    const points = chainPolyline(escalation.path, layout.value.boxes, mode.value);
                    const d = smoothPath(points);
                    return d
                      ? h("g", { key: escalation.id, class: "ui-aocc__esc" }, [
                          h(Track, { d, progress: progressOf(escalation.id) }),
                          h(Light, { d }),
                        ])
                      : null;
                  }),
                  ...links.value.map((link) =>
                    h(
                      "g",
                      {
                        key: `${link.id}-${mode.value}`,
                        class: "ui-aocc__edge ui-aocc__tip",
                        "data-on": link.on ? "" : undefined,
                        "data-esc": trackEscaped.value.has(link.id) ? "" : undefined,
                        style: withVars({ "--ui-aocc-i": link.i }),
                      },
                      [h("path", { class: "ui-aocc__head", d: link.head })],
                    ),
                  ),
                ],
              ),
              h(
                "svg",
                {
                  class: "ui-aocc__lines ui-aocc__dots",
                  width: layout.value.w,
                  height: layout.value.h,
                  viewBox: `0 0 ${Math.max(1, layout.value.w)} ${Math.max(1, layout.value.h)}`,
                  "aria-hidden": "true",
                },
                portList.value.map((link) =>
                  h("circle", {
                    key: `${link.parent}-${mode.value}`,
                    cx: link.dot[0],
                    cy: link.dot[1],
                    r: 3.25,
                    class: "ui-aocc__port",
                    "data-on": links.value.some((edge) => edge.on && edge.parent === link.parent)
                      ? ""
                      : undefined,
                    "data-dim": chain.value && !chain.value.has(link.parent) ? "" : undefined,
                    "data-esc": trackOwners.value.has(link.parent) ? "" : undefined,
                  }),
                ),
              ),
              model.value.roots.length === 0
                ? h("p", { className: "ui-aocc__empty" }, "No one here yet")
                : null,
              h(
                "div",
                { className: "ui-aocc__roots", role: "none" },
                model.value.roots.map((node) => renderBranch(node)),
              ),
            ],
          ),
          openNode.value
            ? h(
                Popover,
                {
                  open: true,
                  onOpenChange: ((
                    next: boolean,
                    details: { reason?: string; cancel?: () => void },
                  ) => {
                    if (next) return;
                    if (details.reason === "focus-out") {
                      details.cancel?.();
                      return;
                    }
                    closeDrawer(details.reason === "escape-key");
                  }) as never,
                },
                {
                  default: () =>
                    h(
                      PopoverContent,
                      {
                        unstyled: true,
                        inline: true,
                        className: "ui-aocc__pop",
                        role: "dialog",
                        "aria-label": `${nameOf(openNode.value)} – details`,
                        "data-side": drawerPos.value?.side ?? "below",
                        style: {
                          left: drawerPos.value?.left ?? 0,
                          top: drawerPos.value?.top ?? 0,
                        },
                      },
                      {
                        default: () => [
                          h("span", { className: "ui-aocc__pop-head" }, [
                            h(Lead, {
                              node: openNode.value!,
                              size: "small",
                              status: model.value.status.get(openNode.value!.id),
                              color: model.value.colors.get(openNode.value!.id),
                            }),
                            h("span", { className: "ui-aocc__pop-text" }, [
                              h(
                                "span",
                                { className: "ui-aocc__pop-name", dir: "auto" },
                                nameOf(openNode.value),
                              ),
                              h("span", { className: "ui-aocc__pop-sub", dir: "auto" }, [
                                openNode.value!.kind === "agent" && openNode.value!.logo
                                  ? h(
                                      "span",
                                      { className: "ui-aocc__logo", "aria-hidden": "true" },
                                      openNode.value!.logo,
                                    )
                                  : null,
                                h(
                                  "span",
                                  { className: "ui-aocc__sub-text" },
                                  subOf(openNode.value!),
                                ),
                              ]),
                            ]),
                            openNode.value!.kind === "agent"
                              ? h(
                                  "span",
                                  {
                                    className: "ui-aocc__status",
                                    "data-status":
                                      model.value.status.get(openNode.value!.id) ?? "idle",
                                    "data-badge": "",
                                  },
                                  STATUS_WORD[model.value.status.get(openNode.value!.id) ?? "idle"],
                                )
                              : null,
                          ]),
                          ...drawerRequests.value.map((request) =>
                            h("div", { key: request.id, className: "ui-aocc__ask" }, [
                              h("span", { className: "ui-aocc__ask-head" }, [
                                h(Lead, {
                                  node: model.value.byId.get(request.from)!,
                                  size: "tiny",
                                  status: model.value.status.get(request.from),
                                  color: model.value.colors.get(request.from),
                                }),
                                h(
                                  "span",
                                  { className: "ui-aocc__ask-from", dir: "auto" },
                                  `${nameOf(model.value.byId.get(request.from))} asks`,
                                ),
                              ]),
                              h(
                                "span",
                                { className: "ui-aocc__ask-text", dir: "auto" },
                                request.label || "Needs a hand",
                              ),
                              props.onApprove || props.onReply
                                ? h("span", { className: "ui-aocc__actions" }, [
                                    props.onReply
                                      ? h(
                                          Button,
                                          {
                                            unstyled: true,
                                            type: "button",
                                            className: "ui-aocc__btn",
                                            "data-primary": props.onApprove ? undefined : "",
                                            onClick: () => {
                                              props.onReply!({
                                                id: request.id,
                                                from: request.from,
                                                to: request.to,
                                                label: request.label,
                                              });
                                              focusCard(openNode.value!.id);
                                            },
                                          },
                                          { default: () => "Reply" },
                                        )
                                      : null,
                                    props.onApprove
                                      ? h(
                                          Button,
                                          {
                                            unstyled: true,
                                            type: "button",
                                            className: "ui-aocc__btn ui-aocc__btn--primary",
                                            "data-primary": "",
                                            onClick: () => {
                                              props.onApprove!({
                                                id: request.id,
                                                from: request.from,
                                                to: request.to,
                                                label: request.label,
                                              });
                                              focusCard(openNode.value!.id);
                                            },
                                          },
                                          { default: () => "Approve" },
                                        )
                                      : null,
                                  ])
                                : null,
                            ]),
                          ),
                          drawerFacts.value.length > 0
                            ? h(
                                "dl",
                                { className: "ui-aocc__facts" },
                                drawerFacts.value.map((fact) =>
                                  h("div", { key: fact.label }, [
                                    h("dt", {}, fact.label),
                                    h("dd", { dir: "auto" }, fact.value as never),
                                  ]),
                                ),
                              )
                            : null,
                          drawerTools.value.length > 0
                            ? [
                                h("span", { className: "ui-aocc__pop-label" }, "Uses"),
                                h(
                                  "ul",
                                  { className: "ui-aocc__pop-tools" },
                                  drawerTools.value
                                    .slice(0, 8)
                                    .map((tool, at) =>
                                      h("li", { key: `${tool.name}-${at}` }, [
                                        h(Tiles, { tools: [tool], max: 1 }),
                                        h(
                                          "span",
                                          { className: "ui-aocc__pop-item", dir: "auto" },
                                          text(tool.name),
                                        ),
                                      ]),
                                    ),
                                ),
                                drawerTools.value.length > 8
                                  ? h(
                                      "span",
                                      { className: "ui-aocc__pop-more" },
                                      `and ${drawerTools.value.length - 8} more`,
                                    )
                                  : null,
                              ]
                            : null,
                          drawerReports.value.length > 0
                            ? [
                                h(
                                  "span",
                                  { className: "ui-aocc__pop-label" },
                                  openNode.value!.kind === "person"
                                    ? `Owns ${drawerReports.value.length} ${
                                        drawerReports.value.length === 1 ? "agent" : "agents"
                                      }`
                                    : `${drawerReports.value.length} ${
                                        drawerReports.value.length === 1
                                          ? "sub-agent"
                                          : "sub-agents"
                                      }`,
                                ),
                                h(
                                  "ul",
                                  { className: "ui-aocc__pop-list" },
                                  drawerReports.value.slice(0, 5).map((report) =>
                                    h("li", { key: report.id }, [
                                      h(Lead, {
                                        node: report,
                                        size: "tiny",
                                        status: model.value.status.get(report.id),
                                        color: model.value.colors.get(report.id),
                                      }),
                                      h(
                                        "span",
                                        { className: "ui-aocc__pop-item", dir: "auto" },
                                        nameOf(report),
                                      ),
                                      report.logo
                                        ? h(
                                            "span",
                                            { className: "ui-aocc__logo", "aria-hidden": "true" },
                                            report.logo,
                                          )
                                        : null,
                                      h(
                                        "span",
                                        {
                                          className: "ui-aocc__status",
                                          "data-status":
                                            model.value.status.get(report.id) ?? "idle",
                                        },
                                        STATUS_WORD[model.value.status.get(report.id) ?? "idle"],
                                      ),
                                    ]),
                                  ),
                                ),
                                drawerReports.value.length > 5
                                  ? h(
                                      "span",
                                      { className: "ui-aocc__pop-more" },
                                      `and ${drawerReports.value.length - 5} more`,
                                    )
                                  : null,
                              ]
                            : null,
                        ],
                        render: ({
                          props: partProps,
                          children,
                        }: {
                          props: Record<string, unknown>;
                          children: () => VNodeChild;
                        }) => h("div", { ...partProps, ref: drawerRef }, children() as never),
                      },
                    ),
                },
              )
            : null,
          h(
            "span",
            { className: "ui-aocc__sr", role: "status", "aria-live": "polite" },
            announce.value,
          ),
        ],
      );
    };
  },
});
