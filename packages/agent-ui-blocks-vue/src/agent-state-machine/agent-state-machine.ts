import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  onScopeDispose,
  ref,
  watch,
  type PropType,
  type Ref,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-state-machine/agent-state-machine.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type MachineStateKind = "normal" | "waiting" | "error" | "final";

export interface MachineTool {
  name: string;
  logo?: VNode | string | number | null;
  what?: string;
}

export interface MachineState {
  id: string;
  label: string;
  kind?: MachineStateKind;
  description?: string;
  color?: string;
  tools?: MachineTool[];
  time?: number;
  visits?: number;
  col?: number;
  row?: number;
}

export interface MachineTransition {
  id?: string;
  from: string;
  to: string;
  label: string;
  count?: number;
  detail?: string;
}

export interface MachineAgent {
  id?: string;
  name: string;
  model?: string;
  logo?: VNode | string | number | null;
}

export interface AgentStateMachineProps {
  states: MachineState[];
  transitions: MachineTransition[];
  current?: string;
  agent?: MachineAgent;
  onApprove?: (state: MachineState) => void;
  onReject?: (state: MachineState) => void;
  onSelect?: (
    selection: { state: MachineState } | { transition: MachineTransition } | null,
  ) => void;
  renderTime?: (ms: number) => string;
  title?: string;
  className?: string;
}

const CARD_W = 150;
const CARD_H = 58;
const PITCH = 196;
const ROW_PITCH = 116;
const GUTTER = 44;
const TAIL = 14;
const LOOP_LANE = 20;
const ABOVE_GAP = 14;
const LIGHT_PATHS = 8;
const LIGHT_HEAD = 56;
const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480].map((delay, index) => ({
  id: `cell-${index}`,
  delay,
}));

const compactFormat = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const defaultRenderTime = (ms: number) => formatDuration(ms);

function shortCount(value: number): string {
  return value >= 10_000 ? compactFormat.format(value) : formatCount(value);
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

function transitionId(transition: MachineTransition): string {
  return transition.id ?? `${transition.from}->${transition.to}`;
}

const CHIP_TEXT: Record<MachineStateKind, string> = {
  normal: "State",
  waiting: "Waits for a person",
  error: "Error",
  final: "Final state",
};

function markPattern(seed: string): number[] {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round += 1) {
    const value = (hash >> (round % 26)) & 63;
    const pattern = [0, 1, 2].flatMap((index) => {
      const bit = (value >> (index * 2)) & 1;
      return [bit, (value >> (index * 2 + 1)) & 1, bit];
    });
    if (pattern.filter(Boolean).length >= 5) return pattern;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function Mark(props: { id: string; busy?: boolean }): VNode {
  const pattern = markPattern(props.id);
  return h(
    "span",
    { class: "ui-asmc__mark", "data-busy": props.busy ? "" : undefined, "aria-hidden": "true" },
    [
      ...DELAYS.map((cell, index) =>
        h("i", {
          key: cell.id,
          "data-on": pattern[index] ? "" : undefined,
          style: { animationDelay: `${cell.delay}ms` },
        }),
      ),
    ],
  );
}

function Glyph(props: { kind: MachineStateKind; current?: boolean }): VNode {
  if (props.kind === "final") {
    return h(
      "svg",
      {
        class: "ui-asmc__glyph",
        width: "12",
        height: "12",
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("circle", { cx: "12", cy: "12", r: "9", stroke: "currentColor", "stroke-width": "2" }),
        h("circle", { cx: "12", cy: "12", r: props.current ? "5" : "4", fill: "currentColor" }),
      ],
    );
  }
  if (props.kind === "waiting") {
    return h(
      "svg",
      {
        class: "ui-asmc__glyph",
        width: "12",
        height: "12",
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("circle", { cx: "12", cy: "12", r: "8.5", stroke: "currentColor", "stroke-width": "2" }),
        h("path", {
          d: "M12 7.5V12l3 2",
          stroke: "currentColor",
          "stroke-width": "2",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      ],
    );
  }
  if (props.kind === "error") {
    return h(
      "svg",
      {
        class: "ui-asmc__glyph",
        width: "12",
        height: "12",
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("circle", { cx: "12", cy: "12", r: "8.5", stroke: "currentColor", "stroke-width": "2" }),
        h("path", {
          d: "M14.5 9.5l-5 5M9.5 9.5l5 5",
          stroke: "currentColor",
          "stroke-width": "2",
          "stroke-linecap": "round",
        }),
      ],
    );
  }
  return h(
    "svg",
    {
      class: "ui-asmc__glyph",
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    [h("circle", { cx: "12", cy: "12", r: "6", stroke: "currentColor", "stroke-width": "2.2" })],
  );
}

function CloseIcon(): VNode {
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

function ArrowIcon(): VNode {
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

interface Node {
  state: MachineState;
  col: number;
  row: number;
  x: number;
  y: number;
}

type EdgeKind = "self" | "forward" | "down" | "up" | "back";

interface DiagramEdge {
  transition: MachineTransition;
  id: string;
  kind: EdgeKind;
  d: string;
  head: string;
  dot: [number, number];
  chip: [number, number];
  count: number;
}

interface Diagram {
  nodes: Map<string, Node>;
  order: Node[];
  edges: DiagramEdge[];
  width: number;
  height: number;
  fit: number;
  first?: Node;
}

function buildDiagram(
  states: MachineState[],
  transitions: MachineTransition[],
  measured: number,
): Diagram {
  const known = new Map<string, MachineState>();
  for (const state of states) if (!known.has(state.id)) known.set(state.id, state);
  const order = [...known.values()];
  const links = transitions.filter(
    (transition, index, all) =>
      known.has(transition.from) &&
      known.has(transition.to) &&
      all.findIndex((other) => transitionId(other) === transitionId(transition)) === index,
  );

  // Column depth follows the first transition chain; explicit cols win after.
  const colOf = new Map<string, number>();
  const first = order[0];
  if (first) {
    colOf.set(first.id, 0);
    const queue = [first.id];
    while (queue.length) {
      const id = queue.shift();
      if (id === undefined) break;
      for (const link of links) {
        if (link.from !== id || colOf.has(link.to)) continue;
        colOf.set(link.to, (colOf.get(id) ?? 0) + 1);
        queue.push(link.to);
      }
    }
  }
  let nextCol = Math.max(-1, ...colOf.values()) + 1;
  for (const state of order) {
    if (colOf.has(state.id)) continue;
    colOf.set(state.id, nextCol);
    nextCol += 1;
  }
  for (const state of order) {
    if (state.col === undefined || !Number.isFinite(state.col)) continue;
    colOf.set(state.id, Math.max(0, Math.round(state.col)));
  }

  // Explicit rows are kept; the rest take the first free slot in their column.
  const rowOf = new Map<string, number>();
  const rowsPerCol = new Map<number, Set<number>>();
  for (const state of order) {
    if (state.row === undefined || !Number.isFinite(state.row)) continue;
    const row = Math.max(0, Math.round(state.row));
    rowOf.set(state.id, row);
    const col = colOf.get(state.id) ?? 0;
    let taken = rowsPerCol.get(col);
    if (!taken) {
      taken = new Set();
      rowsPerCol.set(col, taken);
    }
    taken.add(row);
  }
  for (const state of order) {
    if (rowOf.has(state.id)) continue;
    const col = colOf.get(state.id) ?? 0;
    let taken = rowsPerCol.get(col);
    if (!taken) {
      taken = new Set();
      rowsPerCol.set(col, taken);
    }
    let row = 0;
    while (taken.has(row)) row += 1;
    taken.add(row);
    rowOf.set(state.id, row);
  }

  const cols = Math.max(0, ...colOf.values()) + (order.length ? 1 : 0);
  const rows = Math.max(0, ...rowOf.values()) + (order.length ? 1 : 0);
  const selfLoops = links.some((link) => link.from === link.to);
  const position = (state: MachineState) => ({
    col: colOf.get(state.id) ?? 0,
    row: rowOf.get(state.id) ?? 0,
  });
  const isTop = (state: MachineState) => {
    const spot = position(state);
    return !order.some(
      (other) => (colOf.get(other.id) ?? 0) === spot.col && (rowOf.get(other.id) ?? 0) < spot.row,
    );
  };
  const drop = (link: MachineTransition) => {
    const from = known.get(link.from);
    const to = known.get(link.to);
    if (!from || !to) return 0;
    return position(from).col - position(to).col;
  };

  const backward = links.filter((link) => drop(link) > 0).toSorted((a, b) => drop(a) - drop(b));
  const above = backward.filter((link) => {
    const from = known.get(link.from);
    const to = known.get(link.to);
    return from !== undefined && to !== undefined && isTop(from) && isTop(to);
  });
  const below = backward.filter((link) => !above.includes(link));

  const base = selfLoops ? GUTTER : 22;
  const laneStep = selfLoops ? 48 : 18;
  const top = Math.max(base, above.length ? laneStep + (above.length - 1) * 12 + 16 : 0);

  const available = measured || 800;
  const nominal = GUTTER + cols * PITCH - 46 + 4;
  const gap =
    cols > 1 ? Math.max(178, Math.min(236, PITCH + (available - nominal) / (cols - 1))) : PITCH;

  const nodes = new Map<string, Node>();
  for (const state of order) {
    const spot = position(state);
    nodes.set(state.id, {
      state,
      col: spot.col,
      row: spot.row,
      x: GUTTER + spot.col * gap,
      y: top + spot.row * ROW_PITCH,
    });
  }
  const bottom = top + (rows - 1) * ROW_PITCH + CARD_H;
  const floor = below.length ? TAIL + (below.length - 1) * 12 + 26 : 22;

  const edges: DiagramEdge[] = [];
  for (const link of links) {
    const from = nodes.get(link.from);
    const to = nodes.get(link.to);
    if (!from || !to) continue;
    const id = transitionId(link);
    const count = Math.max(0, link.count ?? 0);

    if (from === to) {
      const right = from.x + CARD_W * 0.68;
      const back = from.x + CARD_W * 0.32;
      const topY = from.y;
      const laneY = topY - LOOP_LANE;
      edges.push({
        transition: link,
        id,
        kind: "self",
        d: `M${right} ${topY}V${laneY + 4}Q${right} ${laneY} ${right - 4} ${laneY}H${back + 4}Q${back} ${laneY} ${back} ${laneY + 4}V${topY - 7}`,
        head: `M${back - 4} ${topY - 7}L${back} ${topY - 0.5}L${back + 4} ${topY - 7}Z`,
        dot: [right, topY],
        chip: [(right + back) / 2, laneY],
        count,
      });
      continue;
    }

    if (to.col > from.col) {
      const startX = from.x + CARD_W;
      const startY = from.y + CARD_H / 2;
      const tipX = to.x - 1;
      const tipY = to.y + CARD_H / 2;
      if (Math.abs(startY - tipY) < 1) {
        edges.push({
          transition: link,
          id,
          kind: "forward",
          d: `M${startX} ${startY}H${tipX - 6}`,
          head: `M${tipX - 7} ${tipY - 4}L${tipX} ${tipY}L${tipX - 7} ${tipY + 4}Z`,
          dot: [startX, startY],
          chip: [(startX + tipX) / 2, startY],
          count,
        });
        continue;
      }
      const down = tipY > startY ? 1 : -1;
      const run = gap - CARD_W;
      const corridor = to.col - from.col > 1 ? tipX - run / 2 : startX + run / 2;
      edges.push({
        transition: link,
        id,
        kind: "forward",
        d:
          `M${startX} ${startY}H${corridor - 4}` +
          `Q${corridor} ${startY} ${corridor} ${startY + down * 4}` +
          `V${tipY - down * 4}Q${corridor} ${tipY} ${corridor + 4} ${tipY}` +
          `H${tipX - 6}`,
        head: `M${tipX - 7} ${tipY - 4}L${tipX} ${tipY}L${tipX - 7} ${tipY + 4}Z`,
        dot: [startX, startY],
        chip: [corridor, (startY + tipY) / 2],
        count,
      });
      continue;
    }

    if (to.col === from.col) {
      const down = to.row > from.row;
      const x = from.x + CARD_W / 2 + (down ? 18 : -18);
      const y1 = down ? from.y + CARD_H : from.y;
      const y2 = down ? to.y - 1 : to.y + CARD_H + 1;
      edges.push({
        transition: link,
        id,
        kind: down ? "down" : "up",
        d: down ? `M${x} ${y1}V${y2 - 6}` : `M${x} ${y1}V${y2 + 6}`,
        head: down
          ? `M${x - 4} ${y2 - 7}L${x} ${y2}L${x + 4} ${y2 - 7}Z`
          : `M${x - 4} ${y2 + 7}L${x} ${y2}L${x + 4} ${y2 + 7}Z`,
        dot: [x, y1],
        chip: [x, (y1 + y2) / 2],
        count,
      });
      continue;
    }

    if (above.includes(link)) {
      const lane = above.indexOf(link);
      const sameTarget = above.filter((other) => other.to === link.to);
      const startX = from.x + CARD_W / 2 - ABOVE_GAP;
      const endX = to.x + CARD_W / 2 + ABOVE_GAP + sameTarget.indexOf(link) * 12;
      const startY = from.y;
      const tipY = to.y - 1;
      const laneY = top - laneStep - lane * 12;
      edges.push({
        transition: link,
        id,
        kind: "back",
        d: `M${startX} ${startY}V${laneY + 4}Q${startX} ${laneY} ${startX - 4} ${laneY}H${endX + 4}Q${endX} ${laneY} ${endX} ${laneY + 4}V${tipY - 6}`,
        head: `M${endX - 4} ${tipY - 7}L${endX} ${tipY}L${endX + 4} ${tipY - 7}Z`,
        dot: [startX, startY],
        chip: [(startX + endX) / 2, laneY],
        count,
      });
      continue;
    }

    const lane = below.indexOf(link);
    const sameTarget = below.filter((other) => other.to === link.to);
    const startX = from.x + CARD_W / 2 + ABOVE_GAP;
    const endX = to.x + CARD_W / 2 - ABOVE_GAP - sameTarget.indexOf(link) * 12;
    const startY = from.y + CARD_H;
    const tipY = to.y + CARD_H + 1;
    const laneY = bottom + TAIL + lane * 12;
    edges.push({
      transition: link,
      id,
      kind: "back",
      d: `M${startX} ${startY}V${laneY - 4}Q${startX} ${laneY} ${startX - 4} ${laneY}H${endX + 4}Q${endX} ${laneY} ${endX} ${laneY - 4}V${tipY + 6}`,
      head: `M${endX - 4} ${tipY + 7}L${endX} ${tipY}L${endX + 4} ${tipY + 7}Z`,
      dot: [startX, startY],
      chip: [(startX + endX) / 2, laneY],
      count,
    });
  }

  const list = [...nodes.values()];
  const width = list.length ? GUTTER + (cols - 1) * gap + CARD_W + 4 : 0;
  const height = bottom + floor;
  const fit = measured && width > measured ? measured / width : 1;
  return {
    nodes,
    order: list,
    edges,
    width,
    height,
    fit,
    first: list[0],
  };
}

const Light = defineComponent({
  name: "MachineLight",
  props: {
    d: { type: String, required: true },
  },
  setup(props) {
    const paths: Array<SVGPathElement | null> = [];
    let animations: Animation[] = [];
    let cleanup: (() => void) | undefined;

    const start = (d: string) => {
      cleanup?.();
      cleanup = undefined;
      animations = [];
      const nodes = paths.filter((node): node is SVGPathElement => node !== null);
      const first = nodes[0];
      if (!first || typeof first.animate !== "function") return;
      if (
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      const length = first.getTotalLength();
      const duration = Math.max(520, Math.min(1300, length * 4.5));
      animations = nodes.map((node, index) => {
        const headLen = (LIGHT_HEAD * (index + 1)) / LIGHT_PATHS;
        node.style.strokeDasharray = `${headLen} ${length + 112}`;
        return node.animate(
          [{ strokeDashoffset: headLen }, { strokeDashoffset: -(length + LIGHT_HEAD) + headLen }],
          { duration, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
        );
      });
      cleanup = () => animations.forEach((animation) => animation.cancel());
    };

    onMounted(() => {
      start(props.d);
    });
    watch(
      () => props.d,
      (d) => {
        start(d);
      },
      { flush: "post" },
    );
    onScopeDispose(() => cleanup?.());

    return () =>
      h("g", { class: "ui-asmc__light" }, [
        ...Array.from({ length: LIGHT_PATHS }, (_, index) =>
          h("path", {
            key: index,
            ref: (node: unknown) => {
              paths[index] = node as SVGPathElement | null;
            },
            d: props.d,
          }),
        ),
      ]);
  },
});

interface CardProps {
  anchor: HTMLElement;
  bounds: Ref<HTMLElement | null>;
  label: string;
  focusIn: boolean;
  onClose: (focus?: boolean) => void;
}

const Card = defineComponent({
  name: "MachineCard",
  props: {
    anchor: { type: Object as PropType<HTMLElement>, required: true },
    bounds: { type: Object as PropType<Ref<HTMLElement | null>>, required: true },
    label: { type: String, required: true },
    focusIn: { type: Boolean, default: false },
    onClose: { type: Function as PropType<(focus?: boolean) => void>, required: true },
  },
  setup(props, { slots }) {
    const cardRef = ref<HTMLElement | null>(null);
    let observer: ResizeObserver | undefined;

    const place = () => {
      const el = cardRef.value;
      if (!el) return;
      const rect = props.anchor.getBoundingClientRect();
      const frame = (props.bounds.value ?? document.body).getBoundingClientRect();
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      const left = Math.max(8, frame.left);
      const right = Math.min(window.innerWidth - 8, frame.right);
      const x = Math.min(
        Math.max(rect.left + rect.width / 2 - width / 2, left),
        Math.max(left, right - width),
      );
      let y = rect.bottom + 8;
      let side = "below";
      if (y + height > window.innerHeight - 8 && rect.top - 8 - height > 8) {
        y = rect.top - 8 - height;
        side = "above";
      }
      el.style.left = `${Math.round(x)}px`;
      el.style.top = `${Math.round(y)}px`;
      el.dataset.side = side;
    };

    const focusCard = () => {
      const el = cardRef.value;
      const target =
        el?.querySelector<HTMLElement>(".ui-asmc__btn--primary") ??
        el?.querySelector<HTMLElement>(".ui-asmc__card-close");
      target?.focus();
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (cardRef.value?.contains(target) || props.anchor.contains(target)) return;
      if (target instanceof Element && target.closest(".ui-asmc__state, .ui-asmc__count")) return;
      props.onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose(true);
    };

    onMounted(() => {
      const el = cardRef.value;
      if (!el) return;
      try {
        el.showPopover?.();
      } catch {
        /* already open, or no popover support */
      }
      place();
      if (props.focusIn) focusCard();
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(place);
        observer.observe(el);
      }
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);
      document.addEventListener("pointerdown", onPointerDown);
      document.addEventListener("keydown", onKeyDown);
    });

    watch(
      () => props.anchor,
      () => {
        const el = cardRef.value;
        if (!el) return;
        try {
          el.hidePopover?.();
          el.showPopover?.();
        } catch {
          /* already open, or no popover support */
        }
        place();
      },
      { flush: "post" },
    );

    watch(
      () => props.focusIn,
      (value) => {
        if (value) focusCard();
      },
      { flush: "post" },
    );

    onBeforeUnmount(() => {
      observer?.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      try {
        cardRef.value?.hidePopover?.();
      } catch {
        /* already closed */
      }
    });

    return () =>
      h(
        "div",
        {
          ref: cardRef,
          popover: "manual",
          role: "dialog",
          "aria-label": props.label,
          class: "ui-asmc__card",
        },
        slots.default?.(),
      );
  },
});

interface OpenItem {
  kind: "state" | "edge";
  id: string;
  el: HTMLElement;
  kb: boolean;
}

export const AgentStateMachine = defineComponent({
  name: "AgentStateMachine",
  inheritAttrs: false,
  props: {
    states: { type: Array as PropType<MachineState[]>, required: true },
    transitions: { type: Array as PropType<MachineTransition[]>, required: true },
    current: { type: String, default: undefined },
    agent: { type: Object as PropType<MachineAgent>, default: undefined },
    onApprove: { type: Function as PropType<(state: MachineState) => void>, default: undefined },
    onReject: { type: Function as PropType<(state: MachineState) => void>, default: undefined },
    onSelect: {
      type: Function as PropType<
        (selection: { state: MachineState } | { transition: MachineTransition } | null) => void
      >,
      default: undefined,
    },
    renderTime: {
      type: Function as PropType<(ms: number) => string>,
      default: defaultRenderTime,
    },
    title: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const sectionRef = ref<HTMLElement | null>(null);
    const trackRef = ref<HTMLElement | null>(null);
    const measured = ref(0);
    const open = ref<OpenItem | null>(null);
    const openRef = ref<OpenItem | null>(null);
    const hover = ref<string | null>(null);
    const light = ref<{ id: string; n: number } | null>(null);
    const previousCurrent = ref<string | undefined>(props.current);

    let observer: ResizeObserver | undefined;
    onMounted(() => {
      const el = trackRef.value;
      if (!el) return;
      const read = () => {
        measured.value = el.clientWidth;
      };
      read();
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(read);
        observer.observe(el);
      }
    });
    onScopeDispose(() => observer?.disconnect());

    const diagram = computed(() =>
      buildDiagram(props.states, props.transitions ?? [], measured.value),
    );
    const total = computed(() => diagram.value.edges.reduce((sum, edge) => sum + edge.count, 0));

    const setItem = (item: OpenItem | null) => {
      openRef.value = item;
      open.value = item;
    };

    const close = (focus?: boolean) => {
      const item = openRef.value;
      if (focus && item) requestAnimationFrame(() => item.el.focus());
      if (item) props.onSelect?.(null);
      openRef.value = null;
      open.value = null;
    };

    watch(
      () => props.current,
      (current, from) => {
        if (from !== undefined && current !== undefined && from !== current) {
          const edge = diagram.value.edges.find(
            (item) => item.transition.from === from && item.transition.to === current,
          );
          if (edge) light.value = { id: edge.id, n: (light.value?.n ?? 0) + 1 };
        }
        previousCurrent.value = current;
      },
      { flush: "post" },
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const dg = diagram.value;
      const current = props.current;
      const currentNode = current === undefined ? undefined : dg.nodes.get(current);
      const status = !currentNode
        ? "idle"
        : currentNode.state.kind === "final"
          ? "done"
          : currentNode.state.kind === "waiting"
            ? "waiting"
            : currentNode.state.kind === "error"
              ? "failed"
              : "active";
      const word = {
        idle: "Not started",
        done: "Done",
        waiting: "Waiting for you",
        failed: "Failed",
        active: "Running",
      }[status];
      const badge =
        currentNode && status === "active" && currentNode.state.label !== word
          ? `${word} · ${currentNode.state.label}`
          : word;
      const heading = props.title ?? props.agent?.name ?? "Agent";
      const focusId = open.value?.kind === "state" ? open.value.id : hover.value;

      const openNode = open.value?.kind === "state" ? dg.nodes.get(open.value.id) : undefined;
      const openState = openNode?.state;
      const openEdge =
        open.value?.kind === "edge"
          ? dg.edges.find((item) => item.id === open.value!.id)
          : undefined;
      const label = (id: string) => dg.nodes.get(id)?.state.label ?? id;
      const outgoing = openState
        ? dg.edges.filter((edge) => edge.transition.from === openState.id)
        : [];

      const showState = (state: MachineState, el: HTMLElement, kb: boolean) => {
        const openNow = openRef.value?.kind === "state" && openRef.value.id === state.id;
        const next = openNow ? null : { kind: "state" as const, id: state.id, el, kb };
        setItem(next);
        props.onSelect?.(next ? { state } : null);
      };

      const showEdge = (edge: DiagramEdge, el: HTMLElement, kb: boolean) => {
        const openNow = openRef.value?.kind === "edge" && openRef.value.id === edge.id;
        const next = openNow ? null : { kind: "edge" as const, id: edge.id, el, kb };
        setItem(next);
        props.onSelect?.(next ? { transition: edge.transition } : null);
      };

      const stateCard =
        openState && open.value
          ? h(
              Card,
              {
                anchor: open.value.el,
                bounds: sectionRef,
                label: openState.label,
                focusIn: open.value.kb,
                onClose: close,
              },
              () => [
                h("div", { class: "ui-asmc__card-top" }, [
                  h("span", { class: "ui-asmc__chip", "data-kind": openState.kind ?? "normal" }, [
                    CHIP_TEXT[openState.kind ?? "normal"],
                  ]),
                  openState.id === current
                    ? h("span", { class: "ui-asmc__chip", "data-kind": "now" }, "Now")
                    : null,
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-asmc__card-close",
                      "aria-label": "Close",
                      onClick: () => close(true),
                    },
                    () => [CloseIcon()],
                  ),
                ]),
                h("p", { class: "ui-asmc__card-title", dir: "auto" }, openState.label),
                openState.description
                  ? h("p", { class: "ui-asmc__card-text", dir: "auto" }, openState.description)
                  : null,
                openState.tools?.length
                  ? h(
                      "ul",
                      { class: "ui-asmc__card-tools", "aria-label": "Tools" },
                      openState.tools.map((tool) =>
                        h("li", { key: tool.name }, [
                          h("span", { class: "ui-asmc__tile", "aria-hidden": "true" }, [
                            tool.logo ?? h("b", null, Array.from(tool.name)[0]?.toUpperCase()),
                          ]),
                          h("span", { dir: "auto" }, tool.name),
                        ]),
                      ),
                    )
                  : null,
                h("dl", { class: "ui-asmc__card-stats" }, [
                  h("div", null, [
                    h("dt", null, "Time here"),
                    h(
                      "dd",
                      null,
                      openState.time !== undefined && Number.isFinite(openState.time)
                        ? props.renderTime(openState.time)
                        : "–",
                    ),
                  ]),
                  h("div", null, [
                    h("dt", null, "Entered"),
                    h(
                      "dd",
                      null,
                      openState.visits ? `${formatCount(openState.visits)}×` : "Not yet",
                    ),
                  ]),
                ]),
                outgoing.length
                  ? h(
                      "ul",
                      { class: "ui-asmc__card-list", "aria-label": "Leaves to" },
                      outgoing.map((edge) =>
                        h("li", { key: edge.id }, [
                          h(
                            "span",
                            { class: "ui-asmc__card-trigger", dir: "auto" },
                            edge.transition.label,
                          ),
                          ArrowIcon(),
                          h(
                            "span",
                            { class: "ui-asmc__card-to", dir: "auto" },
                            label(edge.transition.to),
                          ),
                          h("span", { class: "ui-asmc__card-n" }, `${formatCount(edge.count)}×`),
                        ]),
                      ),
                    )
                  : openState.kind === "final"
                    ? h("p", { class: "ui-asmc__card-muted" }, "The run ends here")
                    : null,
                openState.kind === "waiting" &&
                openState.id === current &&
                (props.onApprove || props.onReject)
                  ? h("div", { class: "ui-asmc__card-actions" }, [
                      props.onReject
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-asmc__btn",
                              onClick: () => {
                                props.onReject?.(openState);
                                close(true);
                              },
                            },
                            () => "Reject",
                          )
                        : null,
                      props.onApprove
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-asmc__btn ui-asmc__btn--primary",
                              onClick: () => {
                                props.onApprove?.(openState);
                                close(true);
                              },
                            },
                            () => "Approve",
                          )
                        : null,
                    ])
                  : null,
              ],
            )
          : null;

      const edgeCard =
        openEdge && open.value
          ? h(
              Card,
              {
                anchor: open.value.el,
                bounds: sectionRef,
                label: openEdge.transition.label,
                focusIn: open.value.kb,
                onClose: close,
              },
              () => [
                h("div", { class: "ui-asmc__card-top" }, [
                  h("span", { class: "ui-asmc__chip" }, [
                    openEdge.kind === "self"
                      ? "Retry"
                      : openEdge.kind === "back"
                        ? "Back"
                        : "Transition",
                  ]),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-asmc__card-close",
                      "aria-label": "Close",
                      onClick: () => close(true),
                    },
                    () => [CloseIcon()],
                  ),
                ]),
                h("p", { class: "ui-asmc__card-title", dir: "auto" }, openEdge.transition.label),
                h("p", { class: "ui-asmc__card-route" }, [
                  h("span", { dir: "auto" }, label(openEdge.transition.from)),
                  ArrowIcon(),
                  h("span", { dir: "auto" }, label(openEdge.transition.to)),
                ]),
                openEdge.transition.detail
                  ? h("p", { class: "ui-asmc__card-text", dir: "auto" }, openEdge.transition.detail)
                  : null,
                h("dl", { class: "ui-asmc__card-stats" }, [
                  h("div", null, [
                    h("dt", null, "Taken"),
                    h("dd", null, openEdge.count > 0 ? `${formatCount(openEdge.count)}×` : "Never"),
                  ]),
                  h("div", null, [
                    h("dt", null, "Share of exits"),
                    h(
                      "dd",
                      null,
                      (() => {
                        const exits = dg.edges
                          .filter((edge) => edge.transition.from === openEdge.transition.from)
                          .reduce((sum, edge) => sum + Math.max(0, edge.count), 0);
                        return exits
                          ? `${Math.round((Math.max(0, openEdge.count) / exits) * 100)}%`
                          : "–";
                      })(),
                    ),
                  ]),
                ]),
              ],
            )
          : null;

      return h(
        "section",
        {
          ...rest,
          ref: sectionRef,
          class: cn("ui-asmc", props.className, attrClass as string | undefined),
          "aria-label": props.title ?? `${props.agent?.name ?? "Agent"} – states`,
        },
        [
          h("div", { class: "ui-asmc__head" }, [
            h("span", { class: "ui-asmc__who" }, [
              Mark({
                id: props.agent?.id ?? props.agent?.name ?? "agent",
                busy: status === "active",
              }),
              h("b", { dir: "auto" }, heading),
              props.agent?.model
                ? h("span", { class: "ui-asmc__model", dir: "auto" }, [
                    props.agent.logo
                      ? h("span", { class: "ui-asmc__tile", "aria-hidden": "true" }, [
                          props.agent.logo,
                        ])
                      : null,
                    h("span", null, props.agent.model),
                  ])
                : null,
            ]),
            dg.order.length
              ? h("span", { class: "ui-asmc__sum" }, [
                  h(
                    "span",
                    { class: "ui-asmc__moves" },
                    `${formatCount(total.value)} ${plural(total.value, "transition", "transitions")}`,
                  ),
                  h(
                    "span",
                    { class: "ui-asmc__state-badge", "data-state": status, role: "status" },
                    [
                      status === "active"
                        ? h("span", { class: "ui-asmc__pulse", "aria-hidden": "true" })
                        : null,
                      badge,
                    ],
                  ),
                ])
              : null,
          ]),
          h("div", { class: "ui-asmc__track", ref: trackRef }, [
            dg.order.length
              ? h(
                  "div",
                  {
                    class: "ui-asmc__canvas",
                    "data-focus": focusId !== null ? "" : undefined,
                    style: {
                      width: `${dg.width}px`,
                      height: `${dg.height}px`,
                      zoom: dg.fit < 1 ? dg.fit : undefined,
                    },
                  },
                  [
                    h(
                      "svg",
                      {
                        class: "ui-asmc__edges",
                        width: dg.width,
                        height: dg.height,
                        viewBox: `0 0 ${dg.width} ${dg.height}`,
                        fill: "none",
                        "aria-hidden": "true",
                      },
                      [
                        dg.first
                          ? h("g", { class: "ui-asmc__edge", "data-state": "done" }, [
                              h("circle", {
                                class: "ui-asmc__start",
                                cx: 8,
                                cy: dg.first.y + CARD_H / 2,
                                r: 6,
                              }),
                              h("path", { d: `M14 ${dg.first.y + CARD_H / 2}H${dg.first.x - 7}` }),
                              h("path", {
                                class: "ui-asmc__head",
                                d: `M${dg.first.x - 8} ${dg.first.y + CARD_H / 2 - 4}L${dg.first.x - 1} ${dg.first.y + CARD_H / 2}L${dg.first.x - 8} ${dg.first.y + CARD_H / 2 + 4}Z`,
                              }),
                            ])
                          : null,
                        ...dg.edges.map((edge, index) =>
                          h(
                            "g",
                            {
                              key: edge.id,
                              class: "ui-asmc__edge",
                              "data-state": edge.count > 0 ? "done" : "never",
                              "data-lit":
                                focusId !== null &&
                                (edge.transition.from === focusId || edge.transition.to === focusId)
                                  ? ""
                                  : undefined,
                              "data-now":
                                light.value?.id === edge.id && current === edge.transition.to
                                  ? ""
                                  : undefined,
                              style: withVars({ "--ui-asmc-i": index }),
                            },
                            [
                              h("path", { d: edge.d, pathLength: 1 }),
                              h("path", { class: "ui-asmc__head", d: edge.head }),
                              light.value?.id === edge.id
                                ? h(Light, { key: light.value.n, d: edge.d })
                                : null,
                            ],
                          ),
                        ),
                      ],
                    ),
                    h(
                      "svg",
                      {
                        class: "ui-asmc__edges ui-asmc__dots",
                        width: dg.width,
                        height: dg.height,
                        viewBox: `0 0 ${dg.width} ${dg.height}`,
                        "aria-hidden": "true",
                      },
                      dg.edges.map((edge) =>
                        h("circle", {
                          key: edge.id,
                          class: "ui-asmc__dot",
                          cx: edge.dot[0],
                          cy: edge.dot[1],
                          r: 3.25,
                          "data-state": edge.count > 0 ? "done" : "never",
                          "data-lit":
                            focusId !== null &&
                            (edge.transition.from === focusId || edge.transition.to === focusId)
                              ? ""
                              : undefined,
                        }),
                      ),
                    ),
                    ...dg.order.map((node, index) => {
                      const state = node.state;
                      const kind = state.kind ?? "normal";
                      const isCurrent = state.id === current;
                      const visits = Math.max(0, state.visits ?? 0);
                      const meta = [
                        state.time !== undefined && Number.isFinite(state.time)
                          ? props.renderTime(state.time)
                          : null,
                        visits ? `${shortCount(visits)}×` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      const hasTime = state.time !== undefined && Number.isFinite(state.time);
                      const adjacent =
                        focusId === state.id ||
                        dg.edges.some(
                          (edge) =>
                            (edge.transition.from === focusId && edge.transition.to === state.id) ||
                            (edge.transition.to === focusId && edge.transition.from === state.id),
                        );
                      const expanded = open.value?.kind === "state" && open.value.id === state.id;
                      return h(
                        Button,
                        {
                          unstyled: true,
                          key: state.id,
                          type: "button",
                          className: "ui-asmc__state",
                          "data-kind": kind,
                          "data-now": isCurrent ? "" : undefined,
                          "data-seen": visits > 0 || isCurrent ? "" : undefined,
                          "data-dim": focusId !== null && !adjacent ? "" : undefined,
                          style: withVars({
                            left: `${node.x}px`,
                            top: `${node.y}px`,
                            "--ui-asmc-i": index,
                            "--ui-asmc-sc": state.color,
                          }),
                          "aria-expanded": expanded,
                          "aria-label": `${state.label}${isCurrent ? " – current state" : ""}${
                            visits
                              ? `, entered ${formatCount(visits)} ${plural(visits, "time", "times")}`
                              : ", not reached yet"
                          }${hasTime ? `, ${props.renderTime(state.time ?? 0)}` : ""}`,
                          onPointerenter: () => {
                            hover.value = state.id;
                          },
                          onPointerleave: () => {
                            hover.value = null;
                          },
                          onFocusin: () => {
                            hover.value = state.id;
                          },
                          onFocusout: () => {
                            hover.value = null;
                          },
                          onClick: (event: MouseEvent) => {
                            showState(
                              state,
                              event.currentTarget as HTMLElement,
                              event.detail === 0,
                            );
                          },
                        },
                        () => [
                          h("span", { class: "ui-asmc__state-top" }, [
                            isCurrent && kind === "normal"
                              ? Mark({
                                  id: props.agent?.id ?? props.agent?.name ?? "agent",
                                  busy: true,
                                })
                              : Glyph({ kind, current: isCurrent }),
                            h("span", { class: "ui-asmc__state-name", dir: "auto" }, state.label),
                          ]),
                          h("span", { class: "ui-asmc__state-bottom" }, [
                            h(
                              "span",
                              { class: "ui-asmc__state-meta" },
                              meta || (isCurrent ? "Now" : "Not reached"),
                            ),
                            state.tools?.length
                              ? h("span", { class: "ui-asmc__tiles", "aria-hidden": "true" }, [
                                  ...state.tools
                                    .slice(0, state.tools.length > 3 ? 2 : 3)
                                    .map((tool) =>
                                      h(
                                        "span",
                                        {
                                          key: tool.name,
                                          class: "ui-asmc__tile",
                                          title: tool.name,
                                        },
                                        [
                                          tool.logo ??
                                            h("b", null, Array.from(tool.name)[0]?.toUpperCase()),
                                        ],
                                      ),
                                    ),
                                  state.tools.length > 3
                                    ? h(
                                        "span",
                                        { class: "ui-asmc__tile ui-asmc__tile--more" },
                                        `+${state.tools.length - 2}`,
                                      )
                                    : null,
                                ])
                              : null,
                          ]),
                        ],
                      );
                    }),
                    ...dg.edges.map((edge) => {
                      const expanded = open.value?.kind === "edge" && open.value.id === edge.id;
                      return h(
                        Button,
                        {
                          unstyled: true,
                          key: `count-${edge.id}`,
                          type: "button",
                          className: "ui-asmc__count",
                          "data-never": edge.count ? undefined : "",
                          "data-lit":
                            focusId !== null &&
                            (edge.transition.from === focusId || edge.transition.to === focusId)
                              ? ""
                              : undefined,
                          style: { left: `${edge.chip[0]}px`, top: `${edge.chip[1]}px` },
                          "aria-expanded": expanded,
                          "aria-label": `${edge.transition.label}: ${label(edge.transition.from)} to ${label(
                            edge.transition.to,
                          )}, ${
                            edge.count
                              ? `${formatCount(edge.count)} ${plural(edge.count, "time", "times")}`
                              : "never"
                          }`,
                          onClick: (event: MouseEvent) => {
                            showEdge(edge, event.currentTarget as HTMLElement, event.detail === 0);
                          },
                        },
                        () => [
                          h("span", { class: "ui-asmc__count-n" }, `${shortCount(edge.count)}×`),
                        ],
                      );
                    }),
                  ],
                )
              : h("p", { class: "ui-asmc__empty" }, "No states yet"),
          ]),
          stateCard,
          edgeCard,
        ],
      );
    };
  },
});
