import { For, Show, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-state-machine/agent-state-machine.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type MachineStateKind = "normal" | "waiting" | "error" | "final";

export interface MachineTool {
  name: string;
  logo?: JSX.Element;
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
  logo?: JSX.Element;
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

/* Layout constants from the live chunk: a 150 x 58 card on a 196 px column
   pitch, 116 px rows, 44 px gutter, 14 px tail lane for back edges below. */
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

function Mark(props: { id: string; busy?: boolean }): JSX.Element {
  const pattern = createMemo(() => markPattern(props.id));
  return (
    <span class="ui-asmc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      <For each={DELAYS}>
        {(cell, index) => (
          <i
            data-on={pattern()[index()] ? "" : undefined}
            style={{ "animation-delay": `${cell.delay}ms` }}
          />
        )}
      </For>
    </span>
  );
}

function Glyph(props: { kind: MachineStateKind; current?: boolean }): JSX.Element {
  if (props.kind === "final") {
    return (
      <svg
        class="ui-asmc__glyph"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" />
        <circle cx="12" cy="12" r={props.current ? 5 : 4} fill="currentColor" />
      </svg>
    );
  }
  if (props.kind === "waiting") {
    return (
      <svg
        class="ui-asmc__glyph"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" />
        <path
          d="M12 7.5V12l3 2"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    );
  }
  if (props.kind === "error") {
    return (
      <svg
        class="ui-asmc__glyph"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" />
        <path
          d="M14.5 9.5l-5 5M9.5 9.5l5 5"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      class="ui-asmc__glyph"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="6" stroke="currentColor" stroke-width="2.2" />
    </svg>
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

function ArrowIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-5-5 5 5-5 5"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

interface DiagramNode {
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
  nodes: Map<string, DiagramNode>;
  order: DiagramNode[];
  edges: DiagramEdge[];
  width: number;
  height: number;
  fit: number;
  first?: DiagramNode;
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

  const nodes = new Map<string, DiagramNode>();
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

function Light(props: { d: string }): JSX.Element {
  const paths: Array<SVGPathElement | undefined> = [];
  createEffect(
    () => [props.d] as const,
    ([_d]) => {
      const nodes = paths.filter((node): node is SVGPathElement => node !== undefined);
      const first = nodes[0];
      if (!first || typeof first.animate !== "function") return undefined;
      if (
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return undefined;
      const length = first.getTotalLength();
      const duration = Math.max(520, Math.min(1300, length * 4.5));
      const animations = nodes.map((node, index) => {
        const headLen = (LIGHT_HEAD * (index + 1)) / LIGHT_PATHS;
        node.style.strokeDasharray = `${headLen} ${length + 112}`;
        return node.animate(
          [{ strokeDashoffset: headLen }, { strokeDashoffset: -(length + LIGHT_HEAD) + headLen }],
          { duration, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
        );
      });
      return () => animations.forEach((animation) => animation.cancel());
    },
  );
  return (
    <g class="ui-asmc__light">
      {Array.from({ length: LIGHT_PATHS }, (_, index) => (
        <path
          ref={(node) => {
            paths[index] = node;
          }}
          d={props.d}
        />
      ))}
    </g>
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
    const el = cardEl;
    if (!el) return;
    const rect = anchor.getBoundingClientRect();
    const frame = (el.closest(".ui-asmc") ?? document.body).getBoundingClientRect();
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

  createEffect(
    () => [props.anchor] as const,
    ([anchor]) => {
      const el = cardEl;
      if (!el || !anchor) return undefined;
      place(anchor);
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => place(anchor));
        observer.observe(el);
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
      const el = cardEl;
      const target =
        el?.querySelector<HTMLElement>(".ui-asmc__btn--primary") ??
        el?.querySelector<HTMLElement>(".ui-asmc__card-close");
      target?.focus();
      return undefined;
    },
  );

  onSettled(() => {
    const el = cardEl;
    if (!el) return undefined;
    try {
      el.showPopover?.();
    } catch {
      /* already open, or no popover support */
    }
    return () => {
      try {
        el.hidePopover?.();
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
        if (target instanceof Element && target.closest(".ui-asmc__state, .ui-asmc__count")) return;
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
      class="ui-asmc__card"
    >
      {props.children}
    </div>
  );
}

interface OpenItem {
  kind: "state" | "edge";
  id: string;
  el: HTMLElement;
  kb: boolean;
}

export function AgentStateMachine(props: AgentStateMachineProps): JSX.Element {
  let trackEl: HTMLDivElement | undefined;
  const [measured, setMeasured] = createSignal(0);
  const [open, setOpen] = createSignal<OpenItem | null>(null);
  let openRef: OpenItem | null = null;
  const [hover, setHover] = createSignal<string | null>(null);
  const [light, setLight] = createSignal<{ id: string; n: number } | null>(null);
  let previousCurrent: string | undefined = untrack(() => props.current);

  onSettled(() => {
    const el = trackEl;
    if (!el) return undefined;
    const read = () => setMeasured(() => el.clientWidth);
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  });

  const states = (): MachineState[] => props.states;
  const transitions = (): MachineTransition[] => props.transitions ?? [];
  const renderTime = (): ((ms: number) => string) => props.renderTime ?? defaultRenderTime;

  const diagram = createMemo(() => buildDiagram(states(), transitions(), measured()));
  const total = createMemo(() => diagram().edges.reduce((sum, edge) => sum + edge.count, 0));

  const setItem = (item: OpenItem | null): void => {
    openRef = item;
    setOpen(() => item);
  };

  const close = (focus?: boolean): void => {
    const item = openRef;
    if (focus && item) requestAnimationFrame(() => item.el.focus());
    if (item) props.onSelect?.(null);
    openRef = null;
    setOpen(null);
  };

  createEffect(
    () => [props.current, diagram().edges] as const,
    ([current, edges]) => {
      const from = previousCurrent;
      if (from !== undefined && current !== undefined && from !== current) {
        const edge = edges.find(
          (item) => item.transition.from === from && item.transition.to === current,
        );
        if (edge) setLight((before) => ({ id: edge.id, n: (before?.n ?? 0) + 1 }));
      }
      previousCurrent = current;
      return undefined;
    },
  );

  const currentNode = (): DiagramNode | undefined => {
    const id = props.current;
    return id === undefined ? undefined : diagram().nodes.get(id);
  };
  const status = (): string => {
    const node = currentNode();
    if (!node) return "idle";
    if (node.state.kind === "final") return "done";
    if (node.state.kind === "waiting") return "waiting";
    if (node.state.kind === "error") return "failed";
    return "active";
  };
  const word = (): string => {
    const map: Record<string, string> = {
      idle: "Not started",
      done: "Done",
      waiting: "Waiting for you",
      failed: "Failed",
      active: "Running",
    };
    return map[status()] ?? "Not started";
  };
  const badge = (): string => {
    const node = currentNode();
    return node && status() === "active" && node.state.label !== word()
      ? `${word()} · ${node.state.label}`
      : word();
  };
  const heading = (): string => props.title ?? props.agent?.name ?? "Agent";
  const focusId = (): string | null => (open()?.kind === "state" ? (open()?.id ?? null) : hover());

  const openNode = createMemo(() => {
    const item = open();
    return item?.kind === "state" ? diagram().nodes.get(item.id) : undefined;
  });
  const openState = createMemo(() => openNode()?.state);
  const openEdge = createMemo(() => {
    const item = open();
    return item?.kind === "edge" ? diagram().edges.find((edge) => edge.id === item.id) : undefined;
  });
  const label = (id: string): string => diagram().nodes.get(id)?.state.label ?? id;
  const outgoing = createMemo(() => {
    const state = openState();
    return state
      ? diagram().edges.filter((edge) => edge.transition.from === state.id)
      : ([] as DiagramEdge[]);
  });
  const share = createMemo(() => {
    const edge = openEdge();
    if (!edge) return "–";
    const exits = diagram()
      .edges.filter((item) => item.transition.from === edge.transition.from)
      .reduce((sum, item) => sum + Math.max(0, item.count), 0);
    return exits ? `${Math.round((Math.max(0, edge.count) / exits) * 100)}%` : "–";
  });

  const showState = (state: MachineState, el: HTMLElement, kb: boolean): void => {
    const openNow = openRef?.kind === "state" && openRef.id === state.id;
    const next = openNow ? null : { kind: "state" as const, id: state.id, el, kb };
    setItem(next);
    props.onSelect?.(next ? { state } : null);
  };

  const showEdge = (edge: DiagramEdge, el: HTMLElement, kb: boolean): void => {
    const openNow = openRef?.kind === "edge" && openRef.id === edge.id;
    const next = openNow ? null : { kind: "edge" as const, id: edge.id, el, kb };
    setItem(next);
    props.onSelect?.(next ? { transition: edge.transition } : null);
  };

  return (
    <section
      class={cn("ui-asmc", props.className)}
      aria-label={props.title ?? `${props.agent?.name ?? "Agent"} – states`}
    >
      <div class="ui-asmc__head">
        <span class="ui-asmc__who">
          <Mark id={props.agent?.id ?? props.agent?.name ?? "agent"} busy={status() === "active"} />
          <b dir="auto">{heading()}</b>
          <Show when={props.agent?.model}>
            <span class="ui-asmc__model" dir="auto">
              <Show when={props.agent?.logo}>
                <span class="ui-asmc__tile" aria-hidden="true">
                  {props.agent?.logo}
                </span>
              </Show>
              <span>{props.agent?.model}</span>
            </span>
          </Show>
        </span>
        <Show when={diagram().order.length}>
          <span class="ui-asmc__sum">
            <span class="ui-asmc__moves">
              {formatCount(total())} {plural(total(), "transition", "transitions")}
            </span>
            <span class="ui-asmc__state-badge" data-state={status()} role="status">
              {status() === "active" ? <span class="ui-asmc__pulse" aria-hidden="true" /> : null}
              {badge()}
            </span>
          </span>
        </Show>
      </div>

      <div
        class="ui-asmc__track"
        ref={(node) => {
          trackEl = node;
        }}
      >
        <Show when={diagram().order.length} fallback={<p class="ui-asmc__empty">No states yet</p>}>
          <div
            class="ui-asmc__canvas"
            data-focus={focusId() !== null ? "" : undefined}
            style={{
              width: `${diagram().width}px`,
              height: `${diagram().height}px`,
              zoom: diagram().fit < 1 ? diagram().fit : undefined,
            }}
          >
            <svg
              class="ui-asmc__edges"
              width={diagram().width}
              height={diagram().height}
              viewBox={`0 0 ${diagram().width} ${diagram().height}`}
              fill="none"
              aria-hidden="true"
            >
              <Show when={diagram().first}>
                {(first) => (
                  <g class="ui-asmc__edge" data-state="done">
                    <circle class="ui-asmc__start" cx={8} cy={first().y + CARD_H / 2} r={6} />
                    <path d={`M14 ${first().y + CARD_H / 2}H${first().x - 7}`} />
                    <path
                      class="ui-asmc__head"
                      d={`M${first().x - 8} ${first().y + CARD_H / 2 - 4}L${first().x - 1} ${first().y + CARD_H / 2}L${first().x - 8} ${first().y + CARD_H / 2 + 4}Z`}
                    />
                  </g>
                )}
              </Show>
              <For each={diagram().edges} keyed={(edge) => edge.id}>
                {(edge, index) => (
                  <g
                    class="ui-asmc__edge"
                    data-state={edge().count > 0 ? "done" : "never"}
                    data-lit={
                      focusId() !== null &&
                      (edge().transition.from === focusId() || edge().transition.to === focusId())
                        ? ""
                        : undefined
                    }
                    data-now={
                      light()?.id === edge().id && props.current === edge().transition.to
                        ? ""
                        : undefined
                    }
                    style={withVars({ "--ui-asmc-i": index() })}
                  >
                    <path d={edge().d} pathLength={1} />
                    <path class="ui-asmc__head" d={edge().head} />
                    <Show when={light()?.id === edge().id ? light() : undefined} keyed>
                      {(_lit) => <Light d={edge().d} />}
                    </Show>
                  </g>
                )}
              </For>
            </svg>

            <svg
              class="ui-asmc__edges ui-asmc__dots"
              width={diagram().width}
              height={diagram().height}
              viewBox={`0 0 ${diagram().width} ${diagram().height}`}
              aria-hidden="true"
            >
              <For each={diagram().edges} keyed={(edge) => edge.id}>
                {(edge) => (
                  <circle
                    class="ui-asmc__dot"
                    cx={edge().dot[0]}
                    cy={edge().dot[1]}
                    r={3.25}
                    data-state={edge().count > 0 ? "done" : "never"}
                    data-lit={
                      focusId() !== null &&
                      (edge().transition.from === focusId() || edge().transition.to === focusId())
                        ? ""
                        : undefined
                    }
                  />
                )}
              </For>
            </svg>

            <For each={diagram().order} keyed={(node) => node.state.id}>
              {(node, index) => {
                const state = (): MachineState => node().state;
                const kind = (): MachineStateKind => state().kind ?? "normal";
                const visits = (): number => Math.max(0, state().visits ?? 0);
                const hasTime = (): boolean =>
                  state().time !== undefined && Number.isFinite(state().time);
                const meta = (): string =>
                  [
                    hasTime() ? renderTime()(state().time ?? 0) : null,
                    visits() ? `${shortCount(visits())}×` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                const adjacent = (): boolean =>
                  focusId() === state().id ||
                  diagram().edges.some(
                    (edge) =>
                      (edge.transition.from === focusId() && edge.transition.to === state().id) ||
                      (edge.transition.to === focusId() && edge.transition.from === state().id),
                  );
                const expanded = (): boolean =>
                  open()?.kind === "state" && open()?.id === state().id;
                const shown = (): MachineTool[] => {
                  const tools = state().tools;
                  return !tools ? [] : tools.slice(0, tools.length > 3 ? 2 : 3);
                };
                const ariaLabel = (): string =>
                  `${state().label}${state().id === props.current ? " – current state" : ""}${
                    visits()
                      ? `, entered ${formatCount(visits())} ${plural(visits(), "time", "times")}`
                      : ", not reached yet"
                  }${hasTime() ? `, ${renderTime()(state().time ?? 0)}` : ""}`;
                return (
                  <Button
                    unstyled
                    type="button"
                    class="ui-asmc__state"
                    data-kind={kind()}
                    data-now={state().id === props.current ? "" : undefined}
                    data-seen={visits() > 0 || state().id === props.current ? "" : undefined}
                    data-dim={focusId() !== null && !adjacent() ? "" : undefined}
                    style={withVars({
                      left: `${node().x}px`,
                      top: `${node().y}px`,
                      "--ui-asmc-i": index(),
                      "--ui-asmc-sc": state().color,
                    })}
                    aria-expanded={expanded() ? "true" : "false"}
                    aria-label={ariaLabel()}
                    onPointerEnter={() => setHover(state().id)}
                    onPointerLeave={() => setHover(null)}
                    onFocusIn={() => setHover(state().id)}
                    onFocusOut={() => setHover(null)}
                    onClick={(event) => showState(state(), event.currentTarget, event.detail === 0)}
                  >
                    <span class="ui-asmc__state-top">
                      {state().id === props.current && kind() === "normal" ? (
                        <Mark id={props.agent?.id ?? props.agent?.name ?? "agent"} busy />
                      ) : (
                        <Glyph kind={kind()} current={state().id === props.current} />
                      )}
                      <span class="ui-asmc__state-name" dir="auto">
                        {state().label}
                      </span>
                    </span>
                    <span class="ui-asmc__state-bottom">
                      <span class="ui-asmc__state-meta">
                        {meta() || (state().id === props.current ? "Now" : "Not reached")}
                      </span>
                      <Show when={state().tools?.length}>
                        <span class="ui-asmc__tiles" aria-hidden="true">
                          <For each={shown()}>
                            {(tool) => (
                              <span class="ui-asmc__tile" title={tool.name}>
                                {tool.logo ?? <b>{Array.from(tool.name)[0]?.toUpperCase()}</b>}
                              </span>
                            )}
                          </For>
                          <Show when={state().tools && state().tools!.length > 3}>
                            <span class="ui-asmc__tile ui-asmc__tile--more">
                              +{state().tools!.length - 2}
                            </span>
                          </Show>
                        </span>
                      </Show>
                    </span>
                  </Button>
                );
              }}
            </For>

            <For each={diagram().edges} keyed={(edge) => edge.id}>
              {(edge) => {
                const expanded = (): boolean => open()?.kind === "edge" && open()?.id === edge().id;
                const ariaLabel = (): string =>
                  `${edge().transition.label}: ${label(edge().transition.from)} to ${label(
                    edge().transition.to,
                  )}, ${
                    edge().count
                      ? `${formatCount(edge().count)} ${plural(edge().count, "time", "times")}`
                      : "never"
                  }`;
                return (
                  <Button
                    unstyled
                    type="button"
                    class="ui-asmc__count"
                    data-never={edge().count ? undefined : ""}
                    data-lit={
                      focusId() !== null &&
                      (edge().transition.from === focusId() || edge().transition.to === focusId())
                        ? ""
                        : undefined
                    }
                    style={{ left: `${edge().chip[0]}px`, top: `${edge().chip[1]}px` }}
                    aria-expanded={expanded() ? "true" : "false"}
                    aria-label={ariaLabel()}
                    onClick={(event) => showEdge(edge(), event.currentTarget, event.detail === 0)}
                  >
                    <span class="ui-asmc__count-n">{`${shortCount(edge().count)}×`}</span>
                  </Button>
                );
              }}
            </For>
          </div>
        </Show>
      </div>

      <Show when={openState()}>
        {(state) => (
          <Card
            anchor={open()?.el}
            label={state().label}
            focusIn={open()?.kb ?? false}
            onClose={close}
          >
            <div class="ui-asmc__card-top">
              <span class="ui-asmc__chip" data-kind={state().kind ?? "normal"}>
                {CHIP_TEXT[state().kind ?? "normal"]}
              </span>
              <Show when={state().id === props.current}>
                <span class="ui-asmc__chip" data-kind="now">
                  Now
                </span>
              </Show>
              <Button
                unstyled
                type="button"
                class="ui-asmc__card-close"
                aria-label="Close"
                onClick={() => close(true)}
              >
                <CloseIcon />
              </Button>
            </div>
            <p class="ui-asmc__card-title" dir="auto">
              {state().label}
            </p>
            <Show when={state().description}>
              <p class="ui-asmc__card-text" dir="auto">
                {state().description}
              </p>
            </Show>
            <Show when={state().tools?.length}>
              <ul class="ui-asmc__card-tools" aria-label="Tools">
                <For each={state().tools ?? []}>
                  {(tool) => (
                    <li>
                      <span class="ui-asmc__tile" aria-hidden="true">
                        {tool.logo ?? <b>{Array.from(tool.name)[0]?.toUpperCase()}</b>}
                      </span>
                      <span dir="auto">{tool.name}</span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
            <dl class="ui-asmc__card-stats">
              <div>
                <dt>Time here</dt>
                <dd>
                  {state().time !== undefined && Number.isFinite(state().time)
                    ? renderTime()(state().time ?? 0)
                    : "–"}
                </dd>
              </div>
              <div>
                <dt>Entered</dt>
                <dd>{state().visits ? `${formatCount(state().visits ?? 0)}×` : "Not yet"}</dd>
              </div>
            </dl>
            <Show
              when={outgoing().length}
              fallback={
                <Show when={state().kind === "final"}>
                  <p class="ui-asmc__card-muted">The run ends here</p>
                </Show>
              }
            >
              <ul class="ui-asmc__card-list" aria-label="Leaves to">
                <For each={outgoing()}>
                  {(edge) => (
                    <li>
                      <span class="ui-asmc__card-trigger" dir="auto">
                        {edge.transition.label}
                      </span>
                      <ArrowIcon />
                      <span class="ui-asmc__card-to" dir="auto">
                        {label(edge.transition.to)}
                      </span>
                      <span class="ui-asmc__card-n">{`${formatCount(edge.count)}×`}</span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
            <Show
              when={
                state().kind === "waiting" &&
                state().id === props.current &&
                (props.onApprove || props.onReject)
              }
            >
              <div class="ui-asmc__card-actions">
                <Show when={props.onReject}>
                  <Button
                    unstyled
                    type="button"
                    class="ui-asmc__btn"
                    onClick={() => {
                      props.onReject?.(state());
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
                    class="ui-asmc__btn ui-asmc__btn--primary"
                    onClick={() => {
                      props.onApprove?.(state());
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

      <Show when={openEdge()}>
        {(edge) => (
          <Card
            anchor={open()?.el}
            label={edge().transition.label}
            focusIn={open()?.kb ?? false}
            onClose={close}
          >
            <div class="ui-asmc__card-top">
              <span class="ui-asmc__chip">
                {edge().kind === "self" ? "Retry" : edge().kind === "back" ? "Back" : "Transition"}
              </span>
              <Button
                unstyled
                type="button"
                class="ui-asmc__card-close"
                aria-label="Close"
                onClick={() => close(true)}
              >
                <CloseIcon />
              </Button>
            </div>
            <p class="ui-asmc__card-title" dir="auto">
              {edge().transition.label}
            </p>
            <p class="ui-asmc__card-route">
              <span dir="auto">{label(edge().transition.from)}</span>
              <ArrowIcon />
              <span dir="auto">{label(edge().transition.to)}</span>
            </p>
            <Show when={edge().transition.detail}>
              <p class="ui-asmc__card-text" dir="auto">
                {edge().transition.detail}
              </p>
            </Show>
            <dl class="ui-asmc__card-stats">
              <div>
                <dt>Taken</dt>
                <dd>{edge().count > 0 ? `${formatCount(edge().count)}×` : "Never"}</dd>
              </div>
              <div>
                <dt>Share of exits</dt>
                <dd>{share()}</dd>
              </div>
            </dl>
          </Card>
        )}
      </Show>
    </section>
  );
}
