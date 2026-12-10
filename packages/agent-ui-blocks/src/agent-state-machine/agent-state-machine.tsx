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
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-state-machine/agent-state-machine.css";
import { Button } from "@danzatsu/agent-ui/button";

export type MachineStateKind = "normal" | "waiting" | "error" | "final";

export interface MachineTool {
  name: string;
  logo?: ReactNode;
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
  logo?: ReactNode;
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

function Mark({ id, busy }: { id: string; busy?: boolean }) {
  const pattern = markPattern(id);
  return (
    <span className="ui-asmc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {DELAYS.map((cell, index) => (
        <i
          key={cell.id}
          data-on={pattern[index] ? "" : undefined}
          style={{ animationDelay: `${cell.delay}ms` }}
        />
      ))}
    </span>
  );
}

function Glyph({ kind, current }: { kind: MachineStateKind; current?: boolean }) {
  if (kind === "final") {
    return (
      <svg
        className="ui-asmc__glyph"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r={current ? 5 : 4} fill="currentColor" />
      </svg>
    );
  }
  if (kind === "waiting") {
    return (
      <svg
        className="ui-asmc__glyph"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
        <path
          d="M12 7.5V12l3 2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === "error") {
    return (
      <svg
        className="ui-asmc__glyph"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
        <path
          d="M14.5 9.5l-5 5M9.5 9.5l5 5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      className="ui-asmc__glyph"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-5-5 5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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

function Light({ d }: { d: string }) {
  const paths = useRef<Array<SVGPathElement | null>>([]);
  useLayoutEffect(() => {
    const nodes = paths.current.filter((node): node is SVGPathElement => node !== null);
    const first = nodes[0];
    if (!first || typeof first.animate !== "function") return;
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new path restarts the run
  }, [d]);
  return (
    <g className="ui-asmc__light">
      {Array.from({ length: LIGHT_PATHS }, (_, index) => (
        <path
          // oxlint-disable-next-line react/no-array-index-key -- the eight streams are positional
          key={index}
          ref={(node) => {
            paths.current[index] = node;
          }}
          d={d}
        />
      ))}
    </g>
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
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focusIn) return;
    const el = cardRef.current;
    const target =
      el?.querySelector<HTMLElement>(".ui-asmc__btn--primary") ??
      el?.querySelector<HTMLElement>(".ui-asmc__card-close");
    target?.focus();
  }, [focusIn]);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    try {
      el.showPopover?.();
    } catch {
      /* already open, or no popover support */
    }
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const frame = (bounds.current ?? document.body).getBoundingClientRect();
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
    place();
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(place);
      observer.observe(el);
    }
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      try {
        el.hidePopover?.();
      } catch {
        /* already closed */
      }
    };
  }, [anchor, bounds]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (cardRef.current?.contains(target) || anchor.contains(target)) return;
      if (target instanceof Element && target.closest(".ui-asmc__state, .ui-asmc__count")) return;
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
    <div ref={cardRef} popover="manual" role="dialog" aria-label={label} className="ui-asmc__card">
      {children}
    </div>
  );
}

interface OpenItem {
  kind: "state" | "edge";
  id: string;
  el: HTMLElement;
  kb: boolean;
}

export function AgentStateMachine({
  states,
  transitions,
  current,
  agent,
  onApprove,
  onReject,
  onSelect,
  renderTime = defaultRenderTime,
  title,
  className,
}: AgentStateMachineProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [measured, setMeasured] = useState(0);
  const [open, setOpen] = useState<OpenItem | null>(null);
  const openRef = useRef<OpenItem | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [light, setLight] = useState<{ id: string; n: number } | null>(null);
  const previousCurrent = useRef<string | undefined>(current);

  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const read = () => setMeasured(el.clientWidth);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const diagram = useMemo(
    () => buildDiagram(states, transitions ?? [], measured),
    [states, transitions, measured],
  );
  const total = diagram.edges.reduce((sum, edge) => sum + edge.count, 0);

  const setItem = useCallback((item: OpenItem | null) => {
    openRef.current = item;
    setOpen(item);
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

  useEffect(() => {
    const from = previousCurrent.current;
    if (from !== undefined && current !== undefined && from !== current) {
      const edge = diagram.edges.find(
        (item) => item.transition.from === from && item.transition.to === current,
      );
      if (edge) setLight((before) => ({ id: edge.id, n: (before?.n ?? 0) + 1 }));
    }
    previousCurrent.current = current;
  }, [current, diagram.edges]);

  const currentNode = current === undefined ? undefined : diagram.nodes.get(current);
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
  const heading = title ?? agent?.name ?? "Agent";
  const focusId = open?.kind === "state" ? open.id : hover;

  const openNode = open?.kind === "state" ? diagram.nodes.get(open.id) : undefined;
  const openState = openNode?.state;
  const openEdge =
    open?.kind === "edge" ? diagram.edges.find((item) => item.id === open.id) : undefined;
  const label = (id: string) => diagram.nodes.get(id)?.state.label ?? id;
  const outgoing = openState
    ? diagram.edges.filter((edge) => edge.transition.from === openState.id)
    : [];

  const showState = (state: MachineState, el: HTMLElement, kb: boolean) => {
    const openNow = openRef.current?.kind === "state" && openRef.current.id === state.id;
    const next = openNow ? null : { kind: "state" as const, id: state.id, el, kb };
    setItem(next);
    onSelect?.(next ? { state } : null);
  };

  const showEdge = (edge: DiagramEdge, el: HTMLElement, kb: boolean) => {
    const openNow = openRef.current?.kind === "edge" && openRef.current.id === edge.id;
    const next = openNow ? null : { kind: "edge" as const, id: edge.id, el, kb };
    setItem(next);
    onSelect?.(next ? { transition: edge.transition } : null);
  };

  return (
    <section
      ref={sectionRef}
      className={cn("ui-asmc", className)}
      aria-label={title ?? `${agent?.name ?? "Agent"} – states`}
    >
      <div className="ui-asmc__head">
        <span className="ui-asmc__who">
          <Mark id={agent?.id ?? agent?.name ?? "agent"} busy={status === "active"} />
          <b dir="auto">{heading}</b>
          {agent?.model ? (
            <span className="ui-asmc__model" dir="auto">
              {agent.logo ? (
                <span className="ui-asmc__tile" aria-hidden="true">
                  {agent.logo}
                </span>
              ) : null}
              <span>{agent.model}</span>
            </span>
          ) : null}
        </span>
        {diagram.order.length ? (
          <span className="ui-asmc__sum">
            <span className="ui-asmc__moves">
              {formatCount(total)} {plural(total, "transition", "transitions")}
            </span>
            <span className="ui-asmc__state-badge" data-state={status} role="status">
              {status === "active" ? <span className="ui-asmc__pulse" aria-hidden="true" /> : null}
              {badge}
            </span>
          </span>
        ) : null}
      </div>

      <div className="ui-asmc__track" ref={trackRef}>
        {diagram.order.length ? (
          <div
            className="ui-asmc__canvas"
            data-focus={focusId !== null ? "" : undefined}
            style={{
              width: diagram.width,
              height: diagram.height,
              zoom: diagram.fit < 1 ? diagram.fit : undefined,
            }}
          >
            <svg
              className="ui-asmc__edges"
              width={diagram.width}
              height={diagram.height}
              viewBox={`0 0 ${diagram.width} ${diagram.height}`}
              fill="none"
              aria-hidden="true"
            >
              {diagram.first ? (
                <g className="ui-asmc__edge" data-state="done">
                  <circle
                    className="ui-asmc__start"
                    cx={8}
                    cy={diagram.first.y + CARD_H / 2}
                    r={6}
                  />
                  <path d={`M14 ${diagram.first.y + CARD_H / 2}H${diagram.first.x - 7}`} />
                  <path
                    className="ui-asmc__head"
                    d={`M${diagram.first.x - 8} ${diagram.first.y + CARD_H / 2 - 4}L${diagram.first.x - 1} ${diagram.first.y + CARD_H / 2}L${diagram.first.x - 8} ${diagram.first.y + CARD_H / 2 + 4}Z`}
                  />
                </g>
              ) : null}
              {diagram.edges.map((edge, index) => (
                <g
                  key={edge.id}
                  className="ui-asmc__edge"
                  data-state={edge.count > 0 ? "done" : "never"}
                  data-lit={
                    focusId !== null &&
                    (edge.transition.from === focusId || edge.transition.to === focusId)
                      ? ""
                      : undefined
                  }
                  data-now={
                    light?.id === edge.id && current === edge.transition.to ? "" : undefined
                  }
                  style={withVars({ "--ui-asmc-i": index })}
                >
                  <path d={edge.d} pathLength={1} />
                  <path className="ui-asmc__head" d={edge.head} />
                  {light?.id === edge.id ? <Light key={light.n} d={edge.d} /> : null}
                </g>
              ))}
            </svg>

            <svg
              className="ui-asmc__edges ui-asmc__dots"
              width={diagram.width}
              height={diagram.height}
              viewBox={`0 0 ${diagram.width} ${diagram.height}`}
              aria-hidden="true"
            >
              {diagram.edges.map((edge) => (
                <circle
                  key={edge.id}
                  className="ui-asmc__dot"
                  cx={edge.dot[0]}
                  cy={edge.dot[1]}
                  r={3.25}
                  data-state={edge.count > 0 ? "done" : "never"}
                  data-lit={
                    focusId !== null &&
                    (edge.transition.from === focusId || edge.transition.to === focusId)
                      ? ""
                      : undefined
                  }
                />
              ))}
            </svg>

            {diagram.order.map((node, index) => {
              const state = node.state;
              const kind = state.kind ?? "normal";
              const isCurrent = state.id === current;
              const visits = Math.max(0, state.visits ?? 0);
              const meta = [
                state.time !== undefined && Number.isFinite(state.time)
                  ? renderTime(state.time)
                  : null,
                visits ? `${shortCount(visits)}×` : null,
              ]
                .filter(Boolean)
                .join(" · ");
              const hasTime = state.time !== undefined && Number.isFinite(state.time);
              const adjacent =
                focusId === state.id ||
                diagram.edges.some(
                  (edge) =>
                    (edge.transition.from === focusId && edge.transition.to === state.id) ||
                    (edge.transition.to === focusId && edge.transition.from === state.id),
                );
              const expanded = open?.kind === "state" && open.id === state.id;
              return (
                <Button
                  unstyled
                  key={state.id}
                  type="button"
                  className="ui-asmc__state"
                  data-kind={kind}
                  data-now={isCurrent ? "" : undefined}
                  data-seen={visits > 0 || isCurrent ? "" : undefined}
                  data-dim={focusId !== null && !adjacent ? "" : undefined}
                  style={withVars({
                    left: node.x,
                    top: node.y,
                    "--ui-asmc-i": index,
                    "--ui-asmc-sc": state.color,
                  })}
                  aria-expanded={expanded}
                  aria-label={`${state.label}${isCurrent ? " – current state" : ""}${
                    visits
                      ? `, entered ${formatCount(visits)} ${plural(visits, "time", "times")}`
                      : ", not reached yet"
                  }${hasTime ? `, ${renderTime(state.time ?? 0)}` : ""}`}
                  onPointerEnter={() => setHover(state.id)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(state.id)}
                  onBlur={() => setHover(null)}
                  onClick={(event) => showState(state, event.currentTarget, event.detail === 0)}
                >
                  <span className="ui-asmc__state-top">
                    {isCurrent && kind === "normal" ? (
                      <Mark id={agent?.id ?? agent?.name ?? "agent"} busy />
                    ) : (
                      <Glyph kind={kind} current={isCurrent} />
                    )}
                    <span className="ui-asmc__state-name" dir="auto">
                      {state.label}
                    </span>
                  </span>
                  <span className="ui-asmc__state-bottom">
                    <span className="ui-asmc__state-meta">
                      {meta || (isCurrent ? "Now" : "Not reached")}
                    </span>
                    {state.tools?.length ? (
                      <span className="ui-asmc__tiles" aria-hidden="true">
                        {state.tools.slice(0, state.tools.length > 3 ? 2 : 3).map((tool) => (
                          <span key={tool.name} className="ui-asmc__tile" title={tool.name}>
                            {tool.logo ?? <b>{Array.from(tool.name)[0]?.toUpperCase()}</b>}
                          </span>
                        ))}
                        {state.tools.length > 3 ? (
                          <span className="ui-asmc__tile ui-asmc__tile--more">
                            +{state.tools.length - 2}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                </Button>
              );
            })}

            {diagram.edges.map((edge) => {
              const expanded = open?.kind === "edge" && open.id === edge.id;
              return (
                <Button
                  unstyled
                  key={`count-${edge.id}`}
                  type="button"
                  className="ui-asmc__count"
                  data-never={edge.count ? undefined : ""}
                  data-lit={
                    focusId !== null &&
                    (edge.transition.from === focusId || edge.transition.to === focusId)
                      ? ""
                      : undefined
                  }
                  style={{ left: edge.chip[0], top: edge.chip[1] }}
                  aria-expanded={expanded}
                  aria-label={`${edge.transition.label}: ${label(edge.transition.from)} to ${label(
                    edge.transition.to,
                  )}, ${
                    edge.count
                      ? `${formatCount(edge.count)} ${plural(edge.count, "time", "times")}`
                      : "never"
                  }`}
                  onClick={(event) => showEdge(edge, event.currentTarget, event.detail === 0)}
                >
                  <span className="ui-asmc__count-n">{`${shortCount(edge.count)}×`}</span>
                </Button>
              );
            })}
          </div>
        ) : (
          <p className="ui-asmc__empty">No states yet</p>
        )}
      </div>

      {openState && open ? (
        <Card
          anchor={open.el}
          bounds={sectionRef}
          label={openState.label}
          focusIn={open.kb}
          onClose={close}
        >
          <div className="ui-asmc__card-top">
            <span className="ui-asmc__chip" data-kind={openState.kind ?? "normal"}>
              {CHIP_TEXT[openState.kind ?? "normal"]}
            </span>
            {openState.id === current ? (
              <span className="ui-asmc__chip" data-kind="now">
                Now
              </span>
            ) : null}
            <Button
              unstyled
              type="button"
              className="ui-asmc__card-close"
              aria-label="Close"
              onClick={() => close(true)}
            >
              <CloseIcon />
            </Button>
          </div>
          <p className="ui-asmc__card-title" dir="auto">
            {openState.label}
          </p>
          {openState.description ? (
            <p className="ui-asmc__card-text" dir="auto">
              {openState.description}
            </p>
          ) : null}
          {openState.tools?.length ? (
            <ul className="ui-asmc__card-tools" aria-label="Tools">
              {openState.tools.map((tool) => (
                <li key={tool.name}>
                  <span className="ui-asmc__tile" aria-hidden="true">
                    {tool.logo ?? <b>{Array.from(tool.name)[0]?.toUpperCase()}</b>}
                  </span>
                  <span dir="auto">{tool.name}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <dl className="ui-asmc__card-stats">
            <div>
              <dt>Time here</dt>
              <dd>
                {openState.time !== undefined && Number.isFinite(openState.time)
                  ? renderTime(openState.time)
                  : "–"}
              </dd>
            </div>
            <div>
              <dt>Entered</dt>
              <dd>{openState.visits ? `${formatCount(openState.visits)}×` : "Not yet"}</dd>
            </div>
          </dl>
          {outgoing.length ? (
            <ul className="ui-asmc__card-list" aria-label="Leaves to">
              {outgoing.map((edge) => (
                <li key={edge.id}>
                  <span className="ui-asmc__card-trigger" dir="auto">
                    {edge.transition.label}
                  </span>
                  <ArrowIcon />
                  <span className="ui-asmc__card-to" dir="auto">
                    {label(edge.transition.to)}
                  </span>
                  <span className="ui-asmc__card-n">{`${formatCount(edge.count)}×`}</span>
                </li>
              ))}
            </ul>
          ) : openState.kind === "final" ? (
            <p className="ui-asmc__card-muted">The run ends here</p>
          ) : null}
          {openState.kind === "waiting" && openState.id === current && (onApprove || onReject) ? (
            <div className="ui-asmc__card-actions">
              {onReject ? (
                <Button
                  unstyled
                  type="button"
                  className="ui-asmc__btn"
                  onClick={() => {
                    onReject(openState);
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
                  className="ui-asmc__btn ui-asmc__btn--primary"
                  onClick={() => {
                    onApprove(openState);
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

      {openEdge && open ? (
        <Card
          anchor={open.el}
          bounds={sectionRef}
          label={openEdge.transition.label}
          focusIn={open.kb}
          onClose={close}
        >
          <div className="ui-asmc__card-top">
            <span className="ui-asmc__chip">
              {openEdge.kind === "self"
                ? "Retry"
                : openEdge.kind === "back"
                  ? "Back"
                  : "Transition"}
            </span>
            <Button
              unstyled
              type="button"
              className="ui-asmc__card-close"
              aria-label="Close"
              onClick={() => close(true)}
            >
              <CloseIcon />
            </Button>
          </div>
          <p className="ui-asmc__card-title" dir="auto">
            {openEdge.transition.label}
          </p>
          <p className="ui-asmc__card-route">
            <span dir="auto">{label(openEdge.transition.from)}</span>
            <ArrowIcon />
            <span dir="auto">{label(openEdge.transition.to)}</span>
          </p>
          {openEdge.transition.detail ? (
            <p className="ui-asmc__card-text" dir="auto">
              {openEdge.transition.detail}
            </p>
          ) : null}
          <dl className="ui-asmc__card-stats">
            <div>
              <dt>Taken</dt>
              <dd>{openEdge.count > 0 ? `${formatCount(openEdge.count)}×` : "Never"}</dd>
            </div>
            <div>
              <dt>Share of exits</dt>
              <dd>
                {(() => {
                  const exits = diagram.edges
                    .filter((edge) => edge.transition.from === openEdge.transition.from)
                    .reduce((sum, edge) => sum + Math.max(0, edge.count), 0);
                  return exits
                    ? `${Math.round((Math.max(0, openEdge.count) / exits) * 100)}%`
                    : "–";
                })()}
              </dd>
            </div>
          </dl>
        </Card>
      ) : null}
    </section>
  );
}
