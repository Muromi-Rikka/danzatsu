import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  onUpdated,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-tree/agent-tree.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";

export type TreeAgentStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

type NodeContent = VNode | string | number | null | undefined;

export interface TreeAgent {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: NodeContent;
  tools?: NodeContent[];
  status: TreeAgentStatus;
  ask?: string;
  error?: string;
  cost?: number;
  started?: number;
  ended?: number;
  extra?: NodeContent;
  children?: TreeAgent[];
}

export type TreeResolveAction = "approve" | "reject" | "retry" | "dismiss";

export interface AgentTreeProps {
  root: TreeAgent;
  companion?: TreeAgent;
  top?: NodeContent;
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  onSelect?: (agent: TreeAgent) => void;
  selected?: string;
  onResolve?: (agent: TreeAgent, action: TreeResolveAction) => void;
  now?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const STATUS_LABEL: Record<TreeAgentStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
  stopped: "Stopped",
};

const LEAVE_MS = 280;
const MOVE_MS = 420;
const STAGGER_MS = 60;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

type DrawerKind = "waiting" | "failed";

function costText(amount: number): string {
  if (!Number.isFinite(amount)) return "$0.00";
  if (amount > 0 && amount < 0.005) return "<$0.01";
  return `$${amount < 10 ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-US")}`;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word.replace(/^[^\p{L}\p{N}]+/u, ""))[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function SparkIcon(): VNode {
  return h("svg", { width: "14", height: "14", viewBox: "0 0 14 14", "aria-hidden": "true" }, [
    h("path", {
      d: "M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z",
      fill: "currentColor",
    }),
    h("circle", { cx: "11.6", cy: "11.4", r: "1.1", fill: "currentColor", opacity: "0.55" }),
  ]);
}

function ChevronIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9",
        stroke: "currentColor",
        "stroke-width": "1.8",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

function StatusGlyph(props: { status: TreeAgentStatus }): VNode {
  if (props.status === "running") {
    return h(
      "svg",
      {
        class: "ui-agtc__spin",
        width: "12",
        height: "12",
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("circle", {
          cx: "12",
          cy: "12",
          r: "8.5",
          stroke: "currentColor",
          "stroke-opacity": "0.25",
          "stroke-width": "2.5",
        }),
        h("path", {
          d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "2.5",
        }),
      ],
    );
  }
  if (props.status === "done") {
    return h(
      "svg",
      { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M5 14L8.5 17.5L19 6.5",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "2.4",
        }),
      ],
    );
  }
  if (props.status === "failed") {
    return h(
      "svg",
      { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "2",
        }),
        h("path", {
          d: "M12 9V13",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "2.2",
        }),
        h("path", {
          d: "M12 16.8V17",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-width": "2.6",
        }),
      ],
    );
  }
  if (props.status === "waiting") {
    return h(
      "svg",
      { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z",
          stroke: "currentColor",
          "stroke-width": "2",
        }),
        h("path", {
          d: "M12 7.5V12L14.5 14.5",
          stroke: "currentColor",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "stroke-width": "2",
        }),
      ],
    );
  }
  if (props.status === "stopped") {
    return h(
      "svg",
      { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
      [
        h("rect", {
          x: "6",
          y: "6",
          width: "12",
          height: "12",
          rx: "2.5",
          stroke: "currentColor",
          "stroke-width": "2.2",
        }),
      ],
    );
  }
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [h("circle", { cx: "12", cy: "12", r: "3.5", fill: "currentColor" })],
  );
}

const Elapsed = defineComponent({
  name: "Elapsed",
  props: {
    since: { type: Number, required: true },
    until: { type: Number, default: undefined },
    now: { type: Number, default: undefined },
  },
  setup(props) {
    const tick = useNow(
      () => props.until === undefined && props.now === undefined,
      () => props.now,
    );
    return () => formatDuration((props.until ?? props.now ?? tick()) - props.since);
  },
});

interface DisplayNode {
  agent: TreeAgent;
  kids: DisplayNode[];
  leaving?: number;
}

interface LeavingEntry {
  shown: DisplayNode;
  parent: string;
  index: number;
}

interface Edge {
  id: string;
  d: string;
  dot: [number, number];
  muted: boolean;
  leaving?: number;
  enter: number;
  dashed?: boolean;
}

interface Dot {
  key: string;
  x: number;
  y: number;
  muted: boolean;
  leaving?: number;
}

function buildDisplay(agent: TreeAgent, folded: string[]): DisplayNode {
  const isFolded = folded.includes(agent.id);
  const kids = isFolded ? [] : (agent.children ?? []).map((child) => buildDisplay(child, folded));
  return { agent, kids };
}

function flattenDisplay(node: DisplayNode, out: DisplayNode[] = []): DisplayNode[] {
  out.push(node);
  for (const child of node.kids) flattenDisplay(child, out);
  return out;
}

function maxDepth(node: DisplayNode): number {
  let depth = 0;
  for (const child of node.kids) depth = Math.max(depth, maxDepth(child) + 1);
  return depth;
}

function collectAgents(agent: TreeAgent, out: TreeAgent[] = []): TreeAgent[] {
  out.push(agent);
  for (const child of agent.children ?? []) collectAgents(child, out);
  return out;
}

function branchCost(agent: TreeAgent): number {
  let total = agent.cost ?? 0;
  for (const child of agent.children ?? []) total += branchCost(child);
  return total;
}

function hasRunning(agent: TreeAgent): boolean {
  if (agent.status === "running") return true;
  return (agent.children ?? []).some((child) => hasRunning(child));
}

function descendantsOf(agent: TreeAgent, out: TreeAgent[] = []): TreeAgent[] {
  out.push(agent);
  for (const child of agent.children ?? []) descendantsOf(child, out);
  return out;
}

/** Insert fading cards back into their old slot while they animate out. */
function insertLeaving(root: DisplayNode, entries: LeavingEntry[]): DisplayNode {
  const visible = new Set(flattenDisplay(root).map((node) => node.agent.id));
  const pending = entries.filter((entry) => !visible.has(entry.shown.agent.id));
  const place = (node: DisplayNode): DisplayNode => {
    const kids = node.kids.map((child) => place(child));
    const mine = pending
      .filter((entry) => entry.parent === node.agent.id)
      .toSorted((a, b) => a.index - b.index);
    for (const entry of mine) kids.splice(Math.min(entry.index, kids.length), 0, entry.shown);
    return { agent: node.agent, kids, leaving: node.leaving };
  };
  return place(root);
}

function shift(node: DisplayNode, delays: Map<string, number>): DisplayNode {
  const kids: DisplayNode[] = [];
  for (const child of node.kids) kids.push(shift(child, delays));
  return { agent: node.agent, kids, leaving: node.leaving ?? delays.get(node.agent.id) ?? 0 };
}

function offsetTo(element: HTMLElement, container: HTMLElement) {
  let x = 0;
  let y = 0;
  let current: HTMLElement | null = element;
  while (current && current !== container) {
    x += current.offsetLeft;
    y += current.offsetTop;
    current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null;
  }
  return { x, y, w: element.offsetWidth, h: element.offsetHeight };
}

function prefersReduced(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const NO_COLLAPSED: string[] = [];

export const AgentTree = defineComponent({
  name: "AgentTree",
  inheritAttrs: false,
  props: {
    root: { type: Object as PropType<TreeAgent>, required: true },
    companion: { type: Object as PropType<TreeAgent>, default: undefined },
    top: { type: [String, Number, Object, Array] as PropType<NodeContent>, default: undefined },
    collapsed: { type: Array as PropType<string[]>, default: undefined },
    defaultCollapsed: { type: Array as PropType<string[]>, default: () => NO_COLLAPSED },
    onCollapsedChange: {
      type: Function as PropType<(collapsed: string[]) => void>,
      default: undefined,
    },
    onSelect: { type: Function as PropType<(agent: TreeAgent) => void>, default: undefined },
    selected: { type: String, default: undefined },
    onResolve: {
      type: Function as PropType<(agent: TreeAgent, action: TreeResolveAction) => void>,
      default: undefined,
    },
    now: { type: Number, default: undefined },
    renderCost: {
      type: Function as PropType<(amount: number) => string>,
      default: undefined,
    },
    title: { type: String, default: "Agents" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [folded, setFolded] = useChange<string[]>(
      () => props.collapsed,
      props.defaultCollapsed,
      (next) => props.onCollapsedChange?.(next),
    );
    const drawer = shallowRef<DrawerKind | null>(null);
    const metrics = shallowRef<{ w: number; card: number; indent: number } | null>(null);
    const edges = shallowRef<Edge[]>([]);
    const dots = shallowRef<Dot[]>([]);
    const size = shallowRef({ w: 0, h: 0 });
    const leaving = shallowRef<LeavingEntry[]>([]);
    const freshEdges = shallowRef<string[]>([]);
    const enterDelays = shallowRef<Record<string, number>>(
      (() => {
        const record: Record<string, number> = {};
        let index = 0;
        for (const node of flattenDisplay(buildDisplay(props.root, folded()))) {
          record[node.agent.id] =
            node.agent.id === props.root.id ? 0 : 200 + Math.min(index, 12) * STAGGER_MS;
          index += 1;
        }
        return record;
      })(),
    );

    const treeRef = shallowRef<HTMLDivElement | null>(null);
    const nodeRefs = new Map<string, HTMLElement>();
    const extraRefs = new Set<HTMLElement>();
    const flipState = new Map<string, { x: number; y: number }>();
    const previousDisplay = { value: null as DisplayNode | null };
    const enterCounter = { value: 0 };
    const firstRender = { value: true };
    const heightUntil = { value: 0 };
    const settleUntil = { value: 0 };
    const frame = { value: 0 };
    const edgeSignature = { value: "" };
    const sizeSignature = { value: "" };
    const knownEdges = new Set<string>();
    const extraHeights = new WeakMap<HTMLElement, number>();
    let measure = () => {};

    const displayTree = computed(() => buildDisplay(props.root, folded()));
    const shownTree = computed(() => insertLeaving(displayTree.value, leaving.value));
    const allAgents = computed(() => {
      const found = collectAgents(props.root);
      if (props.companion) collectAgents(props.companion, found);
      return found;
    });

    const totalCost = computed(() => branchCost(props.root));
    const runningCount = computed(
      () => allAgents.value.filter((agent) => agent.status === "running").length,
    );
    const waitingCount = computed(
      () => allAgents.value.filter((agent) => agent.status === "waiting").length,
    );
    const failedCount = computed(
      () => allAgents.value.filter((agent) => agent.status === "failed").length,
    );

    const pickedAgent = computed(() =>
      props.selected && props.selected !== props.root.id
        ? allAgents.value.find((agent) => agent.id === props.selected)
        : undefined,
    );
    const retained = computed(() =>
      pickedAgent.value ? new Set(descendantsOf(pickedAgent.value).map((agent) => agent.id)) : null,
    );

    const pending = computed(() =>
      drawer.value ? allAgents.value.filter((agent) => agent.status === drawer.value) : [],
    );

    const wide = computed(() => {
      const m = metrics.value;
      if (!m) return true;
      const minimum = Math.max(
        560,
        shownTree.value.kids.reduce(
          (sum, child) => sum + m.card + m.indent * Math.max(1, maxDepth(child)),
          0,
        ) +
          Math.max(0, shownTree.value.kids.length - 1) * 8,
      );
      return m.w >= minimum;
    });

    const layoutKey = computed(() =>
      JSON.stringify([
        wide.value,
        folded(),
        flattenDisplay(shownTree.value).map((node) => [
          node.agent.id,
          node.agent.status,
          node.leaving,
          node.kids.map((child) => child.agent.id),
        ]),
        props.companion ? [props.companion.id, props.companion.status] : null,
      ]),
    );

    const kick = (duration: number) => {
      settleUntil.value = Math.max(settleUntil.value, performance.now() + duration);
      if (frame.value || typeof requestAnimationFrame !== "function") return;
      const loop = () => {
        measure();
        frame.value = performance.now() < settleUntil.value ? requestAnimationFrame(loop) : 0;
      };
      frame.value = requestAnimationFrame(loop);
    };

    const setNode = (id: string, element: HTMLElement | null) => {
      if (element) nodeRefs.set(id, element);
      else nodeRefs.delete(id);
    };

    const setExtra = (element: HTMLElement | null) => {
      if (!element) return;
      extraRefs.add(element);
    };

    const toggle = (id: string) => {
      const current = folded();
      setFolded(current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    };

    const resolve = (agent: TreeAgent, action: TreeResolveAction) => {
      props.onResolve?.(agent, action);
      if (pending.value.length <= 1) drawer.value = null;
    };

    const pickCard = (agent: TreeAgent) => {
      props.onSelect?.(agent);
    };

    const cardKey = (agent: TreeAgent) => (event: KeyboardEvent) => {
      if (!props.onSelect || event.target !== event.currentTarget) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      pickCard(agent);
    };

    onScopeDispose(() => {
      if (frame.value) cancelAnimationFrame(frame.value);
    });

    watch(
      layoutKey,
      () => {
        const ids = flattenDisplay(shownTree.value).map((node) => node.agent.id);
        const current = enterDelays.value;
        const next: Record<string, number> = {};
        let changed = false;
        for (const id of ids) {
          const known = current[id];
          if (known !== undefined) {
            next[id] = known;
          } else {
            next[id] =
              id === props.root.id
                ? 0
                : (firstRender.value ? 200 : 160) + Math.min(enterCounter.value++, 12) * STAGGER_MS;
            changed = true;
          }
        }
        for (const id of Object.keys(current)) {
          if (!ids.includes(id)) changed = true;
        }
        firstRender.value = false;
        if (changed) enterDelays.value = next;
      },
      { immediate: true, flush: "post" },
    );

    watch(
      layoutKey,
      () => {
        const previous = previousDisplay.value;
        previousDisplay.value = displayTree.value;
        if (!previous || prefersReduced()) return;
        const visible = new Set(flattenDisplay(displayTree.value).map((node) => node.agent.id));
        const removed: LeavingEntry[] = [];
        const visit = (node: DisplayNode) => {
          node.kids.forEach((child, index) => {
            if (visible.has(child.agent.id)) visit(child);
            else removed.push({ shown: child, parent: node.agent.id, index });
          });
        };
        visit(previous);
        if (removed.length === 0) return;
        const faded = removed.flatMap((entry) => flattenDisplay(entry.shown)).toReversed();
        const delays = new Map<string, number>(
          faded.map((node, index) => [node.agent.id, index * STAGGER_MS]),
        );
        const stamped = removed
          .filter((entry) => visible.has(entry.parent) || entry.parent === props.root.id)
          .map((entry) => ({
            shown: shift(entry.shown, delays),
            parent: entry.parent,
            index: entry.index,
          }));
        if (stamped.length === 0) return;
        const ids = new Set(stamped.map((entry) => entry.shown.agent.id));
        leaving.value = [
          ...leaving.value.filter((entry) => !ids.has(entry.shown.agent.id)),
          ...stamped,
        ];
        const span = LEAVE_MS + (faded.length - 1) * STAGGER_MS;
        kick(span + MOVE_MS + 60);
      },
      { immediate: true, flush: "post" },
    );

    watch(
      () => leaving.value.length,
      (length, _old, onCleanup) => {
        if (length === 0) return;
        const span = LEAVE_MS + Math.max(...leaving.value.map((entry) => entry.shown.leaving ?? 0));
        const timer = window.setTimeout(() => {
          leaving.value = [];
        }, span + 30);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    watch(
      () => freshEdges.value.length,
      (length, _old, onCleanup) => {
        if (length === 0) return;
        const timer = window.setTimeout(() => {
          freshEdges.value = [];
        }, 1800);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    const runMeasure = () => {
      const tree = treeRef.value;
      if (!tree) return;
      const box = tree.getBoundingClientRect();
      const scale = tree.offsetWidth ? box.width / tree.offsetWidth : 1;
      const rectOf = (element: HTMLElement) => {
        const rect = element.getBoundingClientRect();
        return {
          x: (rect.left - box.left) / scale,
          y: (rect.top - box.top) / scale,
          w: rect.width / scale,
          h: rect.height / scale,
        };
      };
      const level = tree.querySelector(":scope > .ui-agtc__level");
      const levelTop = level instanceof HTMLElement ? rectOf(level).y : null;
      const companionElement = props.companion ? nodeRefs.get(props.companion.id) : undefined;
      const companionBottom = companionElement
        ? rectOf(companionElement).y + rectOf(companionElement).h
        : 0;

      const nextEdges: Edge[] = [];
      const addEdge = (edge: Edge) => {
        nextEdges.push(edge);
      };

      const walk = (node: DisplayNode, depth: number) => {
        const parentElement = nodeRefs.get(node.agent.id);
        for (const child of node.kids) {
          const childElement = nodeRefs.get(child.agent.id);
          if (!parentElement || !childElement) continue;
          const parent = rectOf(parentElement);
          const kid = rectOf(childElement);
          const muted = child.agent.status === "queued" || child.agent.status === "stopped";
          const enter = enterDelays.value[child.agent.id] ?? 0;
          const edge: Edge = {
            id: `${node.agent.id}>${child.agent.id}`,
            d: "",
            dot: [0, 0],
            muted,
            leaving: child.leaving,
            enter,
          };
          if (wide.value && depth === 0) {
            const fromX = parent.x + parent.w / 2;
            const fromY = parent.y + parent.h;
            const toX = kid.x + kid.w / 2;
            const toY = kid.y;
            const flatBottom = Math.max(fromY, companionBottom);
            const mid = Math.round(flatBottom + ((levelTop ?? toY) - flatBottom) / 2);
            const dx = toX - fromX;
            const dir = Math.sign(dx);
            const corner = Math.max(0, Math.min(8, Math.abs(dx) / 2, (toY - mid) / 2));
            const rise = Math.max(0, Math.min(8, Math.abs(dx) / 2 - corner, (mid - fromY) / 2));
            const curve = muted
              ? `M${fromX + dir * rise} ${mid}`
              : `M${fromX} ${fromY}V${mid - rise}Q${fromX} ${mid} ${fromX + dir * rise} ${mid}`;
            edge.d =
              Math.abs(dx) < 12
                ? `${muted ? `M${fromX} ${mid}` : `M${fromX} ${fromY}V${mid}`}V${toY}`
                : `${curve}H${toX - dir * corner}Q${toX} ${mid} ${toX} ${mid + corner}V${toY}`;
            edge.dot = [fromX, fromY];
            addEdge(edge);
            const stemId = `${node.agent.id}>stem`;
            const stem = nextEdges.find((item) => item.id === stemId);
            if (stem) {
              stem.muted = stem.muted && muted;
              stem.leaving =
                stem.leaving === undefined || edge.leaving === undefined
                  ? undefined
                  : Math.max(stem.leaving, edge.leaving);
              stem.enter = Math.min(stem.enter, enter);
            } else {
              addEdge({
                id: stemId,
                d: `M${fromX} ${fromY}V${mid}`,
                dot: [fromX, fromY],
                muted,
                leaving: edge.leaving,
                enter,
              });
            }
          } else {
            const fromX = parent.x + 21;
            const fromY = parent.y + parent.h;
            const toX = kid.x;
            const toY = kid.y + 20;
            const radius = Math.max(0, Math.min(8, (toX - fromX) / 2, (toY - fromY) / 2));
            edge.d =
              toX - fromX < 2
                ? `M${fromX} ${fromY}V${kid.y}`
                : `M${fromX} ${fromY}V${toY - radius}Q${fromX} ${toY} ${fromX + radius} ${toY}H${toX}`;
            edge.dot = [fromX, fromY];
            addEdge(edge);
          }
          walk(child, depth + 1);
        }
      };
      walk(shownTree.value, 0);

      const rootElement = nodeRefs.get(props.root.id);
      if (rootElement && companionElement && props.companion) {
        const from = rectOf(rootElement);
        const to = rectOf(companionElement);
        const muted = props.companion.status === "queued" || props.companion.status === "stopped";
        if (to.x > from.x + from.w) {
          const y = Math.round(from.y + Math.min(from.h, to.h) / 2);
          addEdge({
            id: "beside",
            d: `M${from.x + from.w} ${y}H${to.x}`,
            dot: [from.x + from.w, y],
            muted,
            enter: 0,
            dashed: true,
          });
        } else {
          const fromX = from.x + 21;
          const fromY = from.y + from.h;
          const toY = to.y + 20;
          const radius = Math.max(0, Math.min(8, (to.x - fromX) / 2, (toY - fromY) / 2));
          addEdge({
            id: "beside",
            d: `M${fromX} ${fromY}V${toY - radius}Q${fromX} ${toY} ${fromX + radius} ${toY}H${to.x}`,
            dot: [fromX, fromY],
            muted,
            enter: 0,
            dashed: true,
          });
        }
      }

      const signature = JSON.stringify(nextEdges);
      if (signature !== edgeSignature.value) {
        edgeSignature.value = signature;
        edges.value = nextEdges;

        const born = nextEdges.filter(
          (edge) => edge.leaving === undefined && !knownEdges.has(edge.id),
        );
        for (const edge of born) knownEdges.add(edge.id);
        if (born.length > 0 && !prefersReduced()) {
          const ids = born.map((edge) => edge.id);
          freshEdges.value = [...freshEdges.value.filter((id) => !ids.includes(id)), ...ids];
        }
      }

      const dotMap = new Map<string, Dot>();
      for (const edge of nextEdges) {
        const [x, y] = edge.dot;
        const key = `${x},${y}`;
        const previous = dotMap.get(key);
        if (previous) {
          previous.muted = previous.muted && edge.muted;
          previous.leaving =
            previous.leaving === undefined || edge.leaving === undefined
              ? undefined
              : Math.max(previous.leaving, edge.leaving);
        } else {
          dotMap.set(key, { key, x, y, muted: edge.muted, leaving: edge.leaving });
        }
      }
      const nextDots = [...dotMap.values()];
      const dotSignature = JSON.stringify(nextDots);
      if (dotSignature !== edgeSignature.value + "|dots") {
        dots.value = nextDots;
      }

      const extents = [...nodeRefs.values()].map(rectOf);
      const w = Math.ceil(Math.max(tree.clientWidth, ...extents.map((rect) => rect.x + rect.w)));
      const h = Math.ceil(Math.max(tree.clientHeight, ...extents.map((rect) => rect.y + rect.h)));
      const nextSize = `${w}:${h}`;
      if (nextSize !== sizeSignature.value) {
        sizeSignature.value = nextSize;
        size.value = { w, h };
      }
    };
    measure = runMeasure;

    watch(
      [
        layoutKey,
        wide,
        () => props.root,
        () => props.companion,
        () => freshEdges.value.length,
        enterDelays,
      ],
      (_values, _old, onCleanup) => {
        runMeasure();
        kick(900 + Math.min(flattenDisplay(shownTree.value).length, 12) * STAGGER_MS);
        onCleanup(() => {
          if (frame.value) {
            cancelAnimationFrame(frame.value);
            frame.value = 0;
          }
        });
      },
      { immediate: true, flush: "post" },
    );

    const runFlip = () => {
      const tree = treeRef.value;
      if (!tree) return;
      const reduced = prefersReduced();
      const previous = flipState;
      const next = new Map<string, { x: number; y: number }>();
      let moved = false;
      for (const [id, element] of nodeRefs) {
        const position = offsetTo(element, tree);
        const before = previous.get(id);
        const distance = before
          ? Math.max(Math.abs(before.x - position.x), Math.abs(before.y - position.y))
          : 0;
        if (
          before &&
          distance > 0.5 &&
          !(performance.now() < heightUntil.value && distance < 40) &&
          !reduced &&
          typeof element.animate === "function"
        ) {
          element.animate(
            [
              { transform: `translate(${before.x - position.x}px, ${before.y - position.y}px)` },
              { transform: "translate(0px, 0px)" },
            ],
            { duration: MOVE_MS, easing: EASE },
          );
          moved = true;
        }
        next.set(id, { x: position.x, y: position.y });
      }
      flipState.clear();
      for (const [id, position] of next) flipState.set(id, position);
      if (moved) kick(460);
    };

    const runExtras = () => {
      if (prefersReduced()) return;
      for (const element of extraRefs) {
        const parent = element.parentElement;
        if (!parent) continue;
        const height = element.offsetHeight;
        const previous = extraHeights.get(element);
        extraHeights.set(element, height);
        if (previous === undefined || Math.abs(previous - height) < 0.5) continue;
        heightUntil.value = performance.now() + 460;
        parent.style.transition = "none";
        parent.style.height = `${previous}px`;
        parent.style.overflow = "hidden";
        void parent.getBoundingClientRect();
        parent.style.transition = `height ${MOVE_MS}ms ${EASE}`;
        parent.style.height = `${height}px`;
        kick(460);
      }
    };

    onUpdated(() => {
      runFlip();
      runExtras();
    });

    onMounted(() => {
      const tree = treeRef.value;
      if (!tree) return;
      const observer = new ResizeObserver(() => {
        const style = getComputedStyle(tree);
        metrics.value = {
          w: tree.offsetWidth,
          card: Number.parseFloat(style.getPropertyValue("--ui-agtc-card-w")) || 216,
          indent: Number.parseFloat(style.getPropertyValue("--ui-agtc-indent")) || 32,
        };
        runMeasure();
      });
      observer.observe(tree);
      onScopeDispose(() => observer.disconnect());
    });

    const renderCard = (node: DisplayNode, depth: number, companionCard = false) => {
      const agent = node.agent;
      const children = companionCard ? [] : (agent.children ?? []);
      const isFolded = folded().includes(agent.id);
      const isLeaving = node.leaving !== undefined;
      const branch = children.length > 0 ? branchCost(agent) : (agent.cost ?? 0);
      const until =
        agent.ended ??
        (agent.status === "running" || agent.status === "waiting" ? undefined : agent.started);
      const descendants = isFolded ? descendantsOf(agent).length - 1 : 0;
      const delay = isLeaving ? node.leaving : (enterDelays.value[agent.id] ?? 0);
      const tools = agent.tools ?? [];
      const shownTools = tools.length > 4 ? tools.slice(0, 3) : tools;
      const clickable = Boolean(props.onSelect) && !isLeaving;

      return h(
        "div",
        {
          ref: (element: unknown) => setNode(agent.id, element as HTMLElement | null),
          class: "ui-agtc__node",
          "data-status": agent.status,
          "data-depth": depth,
          "data-leaving": isLeaving ? "" : undefined,
          "aria-hidden": isLeaving ? "true" : undefined,
          "data-clickable": props.onSelect ? "" : undefined,
          "data-kept": retained.value?.has(agent.id) ? "" : undefined,
          "aria-current": props.selected === agent.id ? "true" : undefined,
          tabindex: clickable ? 0 : undefined,
          onClick: clickable ? () => pickCard(agent) : undefined,
          onKeydown: clickable ? cardKey(agent) : undefined,
          style: { animationDelay: `${delay}ms` },
        },
        [
          h("div", { class: "ui-agtc__top" }, [
            h("span", { class: "ui-agtc__avatar", "data-logo": agent.avatar ? "" : undefined }, [
              agent.avatar ?? initialsOf(agent.name),
            ]),
            h("span", { class: "ui-agtc__who" }, [
              h("span", { class: "ui-agtc__name", dir: "auto", title: agent.name }, agent.name),
              agent.model
                ? h("span", { class: "ui-agtc__model", title: agent.model }, agent.model)
                : null,
            ]),
            h("span", { class: "ui-agtc__status", "data-status": agent.status }, [
              StatusGlyph({ status: agent.status }),
              STATUS_LABEL[agent.status],
            ]),
          ]),
          agent.task || tools.length > 0
            ? h("p", { class: "ui-agtc__task", dir: "auto", title: agent.task }, [
                tools.length > 0
                  ? h("span", { class: "ui-agtc__tools", "aria-hidden": "true" }, [
                      shownTools.map((tool, index) =>
                        h("span", { class: "ui-agtc__tool", key: index }, [tool]),
                      ),
                      tools.length > 4
                        ? h(
                            "span",
                            { class: "ui-agtc__tool ui-agtc__tool--more" },
                            `+${tools.length - 3}`,
                          )
                        : null,
                    ])
                  : null,
                agent.task,
              ])
            : null,
          agent.extra
            ? h(
                "div",
                {
                  class: "ui-agtc__extra",
                  onTransitionend: (event: TransitionEvent) => {
                    if (event.propertyName !== "height" || event.target !== event.currentTarget)
                      return;
                    const element = event.currentTarget as HTMLElement;
                    element.style.height = "";
                    element.style.transition = "";
                    element.style.overflow = "";
                  },
                },
                [h("div", { class: "ui-agtc__extra-in", ref: setExtra as never }, [agent.extra])],
              )
            : null,
          h("div", { class: "ui-agtc__meta" }, [
            h(
              "span",
              {
                class: "ui-agtc__cost",
                title: children.length > 0 ? "This branch, with its sub-agents" : undefined,
              },
              [
                h(
                  "span",
                  {
                    class: "ui-agtc__amount",
                    "data-live": hasRunning(agent) ? "" : undefined,
                  },
                  (props.renderCost ?? costText)(branch),
                ),
                agent.started
                  ? h("span", { class: "ui-agtc__time" }, [
                      " · ",
                      h(Elapsed, { since: agent.started, until, now: props.now }),
                    ])
                  : null,
              ],
            ),
            children.length > 0
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-agtc__fold",
                    "aria-expanded": !isFolded,
                    "aria-label": isFolded
                      ? `Show ${descendants} sub-agents of ${agent.name}`
                      : `Fold the sub-agents of ${agent.name}`,
                    tabindex: isLeaving ? -1 : undefined,
                    onClick: (event: MouseEvent) => {
                      event.stopPropagation();
                      toggle(agent.id);
                    },
                  },
                  () => [isFolded ? `+${descendants}` : children.length, ChevronIcon()],
                )
              : null,
          ]),
        ],
      );
    };

    const renderHang = (node: DisplayNode, depth: number): VNode =>
      h(
        "div",
        {
          class: "ui-agtc__hang",
          role: "treeitem",
          "aria-expanded": node.agent.children?.length
            ? !folded().includes(node.agent.id)
            : undefined,
          "aria-label": `${node.agent.name}: ${STATUS_LABEL[node.agent.status]}`,
          style:
            depth === 1 ? withVars({ "--ui-agtc-col": Math.max(1, maxDepth(node)) }) : undefined,
          key: node.agent.id,
        },
        [
          renderCard(node, depth),
          node.kids.length > 0
            ? h(
                "div",
                { class: "ui-agtc__below", role: "group" },
                node.kids.map((child) => renderHang(child, depth + 1)),
              )
            : null,
        ],
      );

    const actionLabel: Record<TreeResolveAction, string> = {
      reject: "Reject",
      approve: "Approve",
      dismiss: "Dismiss",
      retry: "Retry",
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const drawerOpen = drawer.value !== null;
      const actions: TreeResolveAction[] =
        drawer.value === "waiting" ? ["reject", "approve"] : ["dismiss", "retry"];
      const pendingNodes = pending.value.map((agent) => {
        const text = drawer.value === "waiting" ? agent.ask : agent.error;
        return h("div", { class: "ui-agtc__pop-item", key: agent.id }, [
          h("span", { class: "ui-agtc__pop-head" }, [
            h("span", { class: "ui-agtc__status", "data-status": agent.status }, [
              StatusGlyph({ status: agent.status }),
            ]),
            h("span", { class: "ui-agtc__pop-name", dir: "auto" }, agent.name),
            h("span", { class: "ui-agtc__pop-task", dir: "auto" }, agent.task),
          ]),
          text ? h("span", { class: "ui-agtc__pop-text", dir: "auto" }, text) : null,
          h("span", { class: "ui-agtc__pop-actions" }, [
            actions.map((action, actionIndex) =>
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: cn("ui-agtc__btn", actionIndex === 1 && "ui-agtc__btn--primary"),
                  key: action,
                  onClick: () => resolve(agent, action),
                },
                () => actionLabel[action],
              ),
            ),
          ]),
        ]);
      });

      return h(
        "div",
        {
          class: cn("ui-agtc", props.className, attrClass as string | undefined),
          "data-wide": wide.value ? "" : undefined,
          "data-picking": retained.value ? "" : undefined,
          ...rest,
        },
        [
          h("header", { class: "ui-agtc__bar" }, [
            h("span", { class: "ui-agtc__spark" }, [SparkIcon()]),
            h("span", { class: "ui-agtc__title", dir: "auto", title: props.title }, props.title),
            h(
              Popover,
              {
                open: drawerOpen,
                onOpenChange: (open: boolean) => {
                  if (!open) drawer.value = null;
                },
              },
              () => [
                h("span", { class: "ui-agtc__sum", "aria-live": "polite" }, [
                  h(
                    "span",
                    {},
                    allAgents.value.length === 1
                      ? "1 agent"
                      : `${formatCount(allAgents.value.length)} agents`,
                  ),
                  runningCount.value > 0
                    ? h(
                        "span",
                        { class: "ui-agtc__sum-run" },
                        `${formatCount(runningCount.value)} running`,
                      )
                    : null,
                  waitingCount.value > 0
                    ? h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-agtc__sum-btn",
                          "data-kind": "waiting",
                          "aria-expanded": drawer.value === "waiting",
                          "aria-haspopup": "dialog",
                          onClick: () => {
                            drawer.value = drawer.value === "waiting" ? null : "waiting";
                          },
                        },
                        () => [
                          h(
                            "span",
                            { class: "ui-agtc__sum-wait" },
                            `${formatCount(waitingCount.value)} needs you`,
                          ),
                          ChevronIcon(),
                        ],
                      )
                    : null,
                  failedCount.value > 0
                    ? h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-agtc__sum-btn",
                          "data-kind": "failed",
                          "aria-expanded": drawer.value === "failed",
                          "aria-haspopup": "dialog",
                          onClick: () => {
                            drawer.value = drawer.value === "failed" ? null : "failed";
                          },
                        },
                        () => [
                          h(
                            "span",
                            { class: "ui-agtc__sum-fail" },
                            `${formatCount(failedCount.value)} failed`,
                          ),
                          ChevronIcon(),
                        ],
                      )
                    : null,
                  h("span", { class: "ui-agtc__sum-cost" }, [
                    h(
                      "span",
                      {
                        class: "ui-agtc__amount",
                        "data-live": runningCount.value > 0 ? "" : undefined,
                      },
                      (props.renderCost ?? costText)(totalCost.value),
                    ),
                  ]),
                ]),
                drawer.value && pending.value.length > 0
                  ? h(
                      PopoverContent,
                      {
                        unstyled: true,
                        inline: true,
                        className: "ui-agtc__pop",
                        role: "dialog",
                        "aria-label":
                          drawer.value === "waiting"
                            ? "Agents that need you"
                            : "Agents that failed",
                        initialFocus: ".ui-agtc__btn--primary" as never,
                      },
                      {
                        default: () => pendingNodes,
                        render: ({
                          props: partProps,
                          children,
                        }: {
                          props: Record<string, unknown>;
                          children: unknown;
                        }) => h("div", partProps, children as never),
                      },
                    )
                  : null,
              ],
            ),
          ]),
          props.top ? h("div", { class: "ui-agtc__lead" }, [props.top]) : null,
          h(
            "div",
            {
              class: "ui-agtc__tree",
              ref: treeRef,
              role: "tree",
              "aria-label": props.title,
              style: withVars({ "--ui-agtc-depth": maxDepth(shownTree.value) }),
            },
            [
              h(
                "svg",
                {
                  class: "ui-agtc__links",
                  width: size.value.w,
                  height: size.value.h,
                  "aria-hidden": "true",
                },
                edges.value.map((edge) =>
                  h(
                    "g",
                    {
                      key: edge.id,
                      "data-dashed": edge.dashed ? "" : undefined,
                      "data-muted": edge.muted ? "" : undefined,
                      "data-fresh": freshEdges.value.includes(edge.id) ? "" : undefined,
                      "data-leaving": edge.leaving === undefined ? undefined : "",
                    },
                    [
                      h("path", {
                        class: "ui-agtc__link",
                        d: edge.d,
                        pathLength: edge.dashed ? undefined : 1,
                        style: {
                          animationDelay: `${edge.leaving === undefined ? Math.max(0, edge.enter - 160) : edge.leaving}ms`,
                        },
                      }),
                    ],
                  ),
                ),
              ),
              h(
                "div",
                {
                  class: "ui-agtc__root",
                  "data-beside": props.companion ? "" : undefined,
                  role: "treeitem",
                  "aria-expanded": props.root.children?.length
                    ? !folded().includes(props.root.id)
                    : undefined,
                  "aria-label": `${props.root.name}: ${STATUS_LABEL[props.root.status]}`,
                },
                [
                  renderCard(shownTree.value, 0),
                  props.companion
                    ? h(
                        "div",
                        {
                          class: "ui-agtc__beside",
                          role: "treeitem",
                          "aria-label": `${props.companion.name}: ${STATUS_LABEL[props.companion.status]}, beside ${props.root.name}`,
                        },
                        [renderCard({ agent: props.companion, kids: [] }, 0, true)],
                      )
                    : null,
                ],
              ),
              shownTree.value.kids.length > 0
                ? h(
                    "div",
                    { class: "ui-agtc__level", role: "group" },
                    shownTree.value.kids.map((child) => renderHang(child, 1)),
                  )
                : null,
              h(
                "svg",
                {
                  class: "ui-agtc__links ui-agtc__dots",
                  width: size.value.w,
                  height: size.value.h,
                  "aria-hidden": "true",
                },
                dots.value.map((dot) =>
                  h("circle", {
                    key: dot.key,
                    class: "ui-agtc__dot",
                    cx: dot.x,
                    cy: dot.y,
                    r: 3.25,
                    "data-muted": dot.muted ? "" : undefined,
                    "data-leaving": dot.leaving === undefined ? undefined : "",
                    style:
                      dot.leaving === undefined
                        ? undefined
                        : { animationDelay: `${dot.leaving}ms` },
                  }),
                ),
              ),
            ],
          ),
        ],
      );
    };
  },
});
