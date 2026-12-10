/* oxlint-disable typescript/no-unnecessary-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-org-chart/agent-org-chart.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";

export type OrgKind = "person" | "agent";
export type OrgStatus = "working" | "waiting" | "idle";

export interface OrgTool {
  name: string;
  logo?: JSX.Element;
}

export interface OrgNode {
  id: string;
  kind: OrgKind;
  name?: string;
  parent?: string;
  role?: string;
  avatar?: string;
  model?: string;
  logo?: JSX.Element;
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

function Mark(props: { cells: readonly boolean[]; busy: boolean }): JSX.Element {
  return (
    <span class="ui-aocc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      <For each={props.cells}>
        {(on, at) => (
          <i
            data-on={on ? "" : undefined}
            style={{ "animation-delay": `${CELL_DELAYS[at()]}ms` }}
          />
        )}
      </For>
    </span>
  );
}

function Avatar(props: { src: string }): JSX.Element {
  const [broken, setBroken] = createSignal(false);
  // A new avatar is a new picture: the React key remounted the image, so the state starts clean.
  createEffect(
    () => [props.src] as const,
    () => {
      setBroken(() => false);
    },
  );
  return (
    <Show when={!broken()} fallback={<Mark cells={ALL_CELLS} busy={false} />}>
      <img alt="" draggable={false} src={props.src} onError={() => setBroken(() => true)} />
    </Show>
  );
}

type LeadSize = "card" | "stack" | "small" | "tiny";

function Lead(props: {
  node: OrgNode;
  size: LeadSize;
  status?: OrgStatus;
  color?: string;
  dot?: boolean;
}): JSX.Element {
  const idle = () => props.status === "idle";
  const style = () =>
    props.node.kind === "agent" && props.color
      ? withVars({ "--ui-aocc-c": props.color })
      : undefined;
  return (
    <span
      class="ui-aocc__lead"
      data-kind={props.node.kind}
      data-size={props.size}
      data-idle={idle() ? "" : undefined}
      style={style()}
    >
      {props.node.kind === "person" ? (
        text(props.node.avatar) ? (
          <Show when={text(props.node.avatar)} keyed>
            {(src) => <Avatar src={src} />}
          </Show>
        ) : (
          <Mark cells={ALL_CELLS} busy={false} />
        )
      ) : (
        <Mark
          cells={pixelCells(props.node.id)}
          busy={props.status === "working" && props.size !== "tiny"}
        />
      )}
      {props.dot ? <span class="ui-aocc__dot" /> : null}
    </span>
  );
}

function Tiles(props: { tools: readonly OrgTool[]; max?: number }): JSX.Element {
  const max = () => (props.max === undefined ? 3 : props.max);
  return (
    <span class="ui-aocc__tiles" aria-hidden="true">
      <For each={props.tools.slice(0, max())}>
        {(tool, at) => (
          <span class="ui-aocc__tile" style={{ "z-index": max() - at() }}>
            {tool.logo ?? <b>{Array.from(text(tool.name))[0]?.toUpperCase()}</b>}
          </span>
        )}
      </For>
      {props.tools.length > max() ? (
        <span class="ui-aocc__more">+{Math.min(99, props.tools.length - max())}</span>
      ) : null}
    </span>
  );
}

function Roll(props: { n: number }): JSX.Element {
  const initial = untrack(() => props.n);
  return (
    <span class="ui-aocc__roll">
      <For each={[props.n]} keyed={(value) => value}>
        {(n) => <span data-still={n() === initial ? "" : undefined}>{n()}</span>}
      </For>
    </span>
  );
}

function Track(props: { d: string; progress: number }): JSX.Element {
  let path: SVGPathElement | undefined;
  const [length, setLength] = createSignal(0);
  createEffect(
    () => [props.d, length()] as const,
    ([, current]) => {
      const next = path?.getTotalLength?.() ?? 0;
      if (Math.abs(next - current) > 0.5) setLength(() => next);
    },
  );
  return (
    <path
      ref={(element) => {
        path = element;
      }}
      d={props.d}
      class="ui-aocc__trail"
      style={
        length()
          ? {
              "stroke-dasharray": `${length()}`,
              "stroke-dashoffset": `${length() * (1 - props.progress)}`,
            }
          : { opacity: 0 }
      }
    />
  );
}

function Light(props: { d: string }): JSX.Element {
  const paths: SVGPathElement[] = [];
  createEffect(
    () => [props.d] as const,
    () => {
      const list = paths.filter((element): element is SVGPathElement => Boolean(element));
      if (list.length === 0 || typeof list[0]?.animate !== "function" || reducedMotion()) {
        return undefined;
      }
      const length = list[0].getTotalLength();
      const relay = TRACK_MS / PULSE_MS;
      const animations = list.map((element, at) => {
        const lead = (PULSE_DASH * (at + 1)) / PULSE_STREAMS;
        element.style.strokeDasharray = `${lead} ${length + 192}`;
        return element.animate(
          [
            { strokeDashoffset: lead, easing: TRACE_EASE },
            { strokeDashoffset: -(length + PULSE_DASH) + lead, offset: relay },
            { strokeDashoffset: -(length + PULSE_DASH) + lead },
          ],
          { duration: PULSE_MS, iterations: Infinity, fill: "both" },
        );
      });
      return () => {
        for (const animation of animations) animation.cancel();
      };
    },
  );
  return (
    <g class="ui-aocc__light">
      <For each={Array.from({ length: PULSE_STREAMS }, (_, at) => at)}>
        {(at) => (
          <path
            ref={(element) => {
              paths[at] = element;
            }}
            d={props.d}
          />
        )}
      </For>
    </g>
  );
}

interface Link {
  id: string;
  parent: string;
  i: number;
  on: boolean;
  d: string;
  head: string;
  dot: Point;
}

export function AgentOrgChart(props: AgentOrgChartProps): JSX.Element {
  const titleId = createUniqueId();
  const chartTitle = () => (props.title === undefined ? "Org chart" : props.title);
  const model = createMemo(() => analyze(props.nodes, props.escalations ?? NO_ESCALATIONS));

  let section: HTMLElement | undefined;
  let chart: HTMLDivElement | undefined;
  let drawer: HTMLDivElement | undefined;
  const cards = new Map<string, HTMLElement>();

  const [width, setWidth] = createSignal(0);
  const [layout, setLayout] = createSignal<{
    key: string;
    boxes: Map<string, Box>;
    w: number;
    h: number;
  }>(() => ({ key: "", boxes: new Map(), w: 0, h: 0 }));
  const [hoverId, setHoverId] = createSignal<string | null>(null);
  const [focusId, setFocusId] = createSignal<string | null>(null);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [open, setOpen] = createSignal<{ id: string; focus: boolean } | null>(null);
  const [drawerPos, setDrawerPos] = createSignal<{
    left: number;
    top: number;
    side: "above" | "below";
  }>();
  const [announce, setAnnounce] = createSignal("");
  const [trackStarts, setTrackStarts] = createSignal<Map<string, number>>(new Map());
  const [now, setNow] = createSignal(0);
  let seen: Set<string> | null = null;

  const metrics = createMemo(() => {
    const leaves = Math.max(1, model().leaves.length);
    const available = width() - 32;
    const gap = leaves * MIN_CARD + (leaves - 1) * GAP <= available ? GAP : COMPACT_GAP;
    const cardWidth = Math.floor(
      Math.min(
        MAX_CARD,
        Math.max(
          MIN_CARD,
          model().leaves.length ? (available - (leaves - 1) * gap) / leaves : MAX_CARD,
        ),
      ),
    );
    const scale = Math.min(1, available / Math.max(1, leaves * cardWidth + (leaves - 1) * gap));
    const mode: "tree" | "list" =
      width() && (width() < LIST_BREAKPOINT || scale < MIN_SCALE) ? "list" : "tree";
    const zoom = mode === "tree" && scale < 1 ? scale : 1;
    return { leaves, available, gap, cardWidth, scale, mode, zoom };
  });
  const mode = () => metrics().mode;

  const activeId = () => {
    const opened = open();
    return hoverId() ?? focusId() ?? (opened && model().byId.has(opened.id) ? opened.id : null);
  };
  const chain = createMemo(() => {
    const id = activeId();
    return id ? new Set(ancestorsOf(model(), id)) : null;
  });
  const rovingId = () => {
    const selected = selectedId();
    return selected && model().byId.has(selected) ? selected : (model().order[0]?.id ?? null);
  };

  onSettled(() => {
    const element = section;
    if (!element) return undefined;
    const measure = () => setWidth(() => element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });

  // Card offsets are recorded after every commit: the SVG needs the settled geometry,
  // and the pop anchors on the same boxes.
  createEffect(
    () => [model(), width(), mode(), layout().key] as const,
    ([, , currentMode, currentKey]) => {
      const chartEl = chart;
      if (!chartEl) return;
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
        `${currentMode}|${chartEl.offsetWidth}x${chartEl.offsetHeight}|` +
        [...boxes].map(([id, box]) => `${id}:${box.x},${box.y},${box.w},${box.h}`).join(";");
      if (key !== currentKey) {
        setLayout(() => ({ key, boxes, w: chartEl.offsetWidth, h: chartEl.offsetHeight }));
      }
    },
  );

  createEffect(
    () => [model().escalations] as const,
    ([escalations]) => {
      const ids = escalations.map((escalation) => escalation.id);
      let tracked = seen;
      if (tracked === null) {
        seen = new Set(ids);
        return;
      }
      const fresh = escalations.filter((escalation) => !tracked!.has(escalation.id));
      for (const id of ids) tracked.add(id);
      const animate = fresh.length > 0 && !reducedMotion();
      const started = performance.now();
      setTrackStarts((current) => {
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
        return changed ? next : current;
      });
    },
  );

  createEffect(
    () => [trackStarts()] as const,
    ([starts]) => {
      if (starts.size === 0) return undefined;
      let frame = 0;
      const tick = (time: number) => {
        setNow(() => time);
        const running = [...starts.values()].some((start) => time - start < TRACK_MS);
        if (running) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    },
  );

  createEffect(
    () => {
      const value = model();
      return [value.escalations.at(-1), value.byId] as const;
    },
    ([last, byId]) => {
      if (!last) return;
      const from = byId.get(last.from);
      const to = byId.get(last.to);
      setAnnounce(
        () =>
          `${nameOf(from) || "An agent"} asks ${nameOf(to) || "its owner"}${
            last.label ? `: ${last.label}` : ""
          }`,
      );
    },
  );

  const progressOf = (id: string): number => {
    const started = trackStarts().get(id);
    if (started === undefined) return 1;
    return easeInOut(Math.min(1, Math.max(0, (now() - started) / TRACK_MS)));
  };

  const links = createMemo<Link[]>(() => {
    const tree = model();
    const chainIds = chain();
    const boxes = layout().boxes;
    const out: Link[] = [];
    tree.order
      .filter((node) => tree.parent.get(node.id))
      .forEach((node, at) => {
        const parentId = tree.parent.get(node.id)!;
        const parentBox = boxes.get(parentId);
        const childBox = boxes.get(node.id);
        if (!parentBox || !childBox) return;
        const points = routePoints(parentBox, childBox, mode());
        const trimmed = trimRoute(points, mode());
        out.push({
          id: node.id,
          parent: parentId,
          i: at,
          on: Boolean(chainIds?.has(node.id)),
          d: smoothPath(trimmed),
          head: arrowHead(trimmed[trimmed.length - 1]!, mode()),
          dot: points[0]!,
        });
      });
    return out;
  });

  const portList = createMemo(() => {
    const ports = new Map<string, Link>();
    for (const link of links()) ports.set(link.parent, link);
    return [...ports.values()];
  });

  const trackEscaped = createMemo(
    () => new Set(model().escalations.flatMap((escalation) => escalation.path.slice(0, -1))),
  );
  const trackOwners = createMemo(
    () => new Set(model().escalations.flatMap((escalation) => escalation.path.slice(1))),
  );

  const working = createMemo(
    () => model().agents.filter((node) => model().status.get(node.id) === "working").length,
  );
  const waiting = createMemo(
    () => model().agents.filter((node) => model().status.get(node.id) === "waiting").length,
  );

  const focusCard = (id: string) => {
    setSelectedId(() => id);
    setFocusId(() => id);
    cards.get(id)?.focus();
  };

  const toggleOpen = (id: string, withFocus: boolean) => {
    setOpen((current) => (current?.id === id ? null : { id, focus: withFocus }));
  };

  const closeDrawer = (restoreFocus: boolean) => {
    const id = open()?.id;
    setOpen(() => null);
    if (restoreFocus && id && model().byId.has(id)) focusCard(id);
  };

  const handleKey = (event: KeyboardEvent & { currentTarget: HTMLElement }, node: OrgNode) => {
    const tree = model();
    const siblings = siblingsOf(tree, node.id);
    const at = tree.index.get(node.id) ?? 0;
    const isTree = mode() === "tree";
    if (event.key === (isTree ? "ArrowUp" : "ArrowLeft")) {
      const next = tree.parent.get(node.id);
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowDown" : "ArrowRight")) {
      const next = tree.children.get(node.id)?.[0]?.id;
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowLeft" : "ArrowUp")) {
      const next = isTree ? siblings[siblings.indexOf(node.id) - 1] : tree.order[at - 1]?.id;
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowRight" : "ArrowDown")) {
      const next = isTree ? siblings[siblings.indexOf(node.id) + 1] : tree.order[at + 1]?.id;
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next = event.key === "Home" ? tree.order[0]?.id : tree.order[tree.order.length - 1]?.id;
      if (next) focusCard(next);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleOpen(node.id, true);
      return;
    }
    if (event.key === "Escape" && open()) {
      event.preventDefault();
      closeDrawer(true);
    }
  };

  createEffect(
    () => [open()] as const,
    ([current]) => {
      if (!current?.focus) return;
      drawer?.querySelector<HTMLElement>("[data-primary]")?.focus();
    },
  );

  // The pop is re-placed after every commit while it is open.
  createEffect(
    () => [open(), layout(), width(), drawerPos(), metrics()] as const,
    ([current, boxLayout, , pos, scale]) => {
      if (!current) return;
      const drawerEl = drawer;
      const sectionEl = section;
      const chartEl = chart;
      const box = boxLayout.boxes.get(current.id);
      if (!drawerEl || !sectionEl || !chartEl || !box) return;
      const drawerWidth = drawerEl.offsetWidth;
      const drawerHeight = drawerEl.offsetHeight;
      const left = Math.max(
        8,
        Math.min(
          sectionEl.clientWidth - drawerWidth - 8,
          chartEl.offsetLeft + (box.x + box.w / 2) * scale.zoom - drawerWidth / 2,
        ),
      );
      const below = chartEl.offsetTop + (box.y + box.h) * scale.zoom + 8;
      const above = chartEl.offsetTop + box.y * scale.zoom - drawerHeight - 8;
      let top = 0;
      let bottom = window.innerHeight;
      for (let element = sectionEl.parentElement; element; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (style.overflowY === "visible" && style.overflowX === "visible") continue;
        const rect = element.getBoundingClientRect();
        top = Math.max(top, rect.top);
        bottom = Math.min(bottom, rect.bottom);
      }
      const sectionTop = sectionEl.getBoundingClientRect().top;
      const spaceBelow = bottom - 8 - (sectionTop + below);
      const spaceAbove = sectionTop + above + drawerHeight - (top + 8);
      const aboveSide =
        spaceBelow < drawerHeight && (spaceAbove >= drawerHeight || spaceAbove > spaceBelow);
      const next = {
        left,
        top: aboveSide ? above : below,
        side: aboveSide ? ("above" as const) : ("below" as const),
      };
      if (pos?.left === next.left && pos.top === next.top && pos.side === next.side) {
        return;
      }
      setDrawerPos(() => next);
    },
  );

  const openNode = createMemo(() => {
    const current = open();
    return current ? model().byId.get(current.id) : undefined;
  });

  const who = (node: OrgNode): JSX.Element => (
    <span class="ui-aocc__who">
      <Lead
        node={node}
        size="tiny"
        status={model().status.get(node.id)}
        color={model().colors.get(node.id)}
      />
      <span dir="auto">{nameOf(node)}</span>
    </span>
  );

  const drawerFacts = createMemo<Array<{ label: string; value: JSX.Element | string }>>(() => {
    const facts: Array<{ label: string; value: JSX.Element | string }> = [];
    const node = openNode();
    if (!node) return facts;
    const tree = model();
    const parentId = tree.parent.get(node.id);
    const parentNode = parentId ? tree.byId.get(parentId) : undefined;
    if (node.kind === "agent") {
      const owner = ancestorsOf(tree, node.id)
        .map((id) => tree.byId.get(id))
        .find((entry) => entry?.kind === "person");
      if (owner && owner.id !== parentNode?.id) facts.push({ label: "Owner", value: who(owner) });
      if (parentNode) {
        facts.push({
          label: parentNode.kind === "agent" ? "Runs under" : "Owner",
          value: who(parentNode),
        });
      }
      if (text(node.task)) facts.push({ label: "Now", value: text(node.task) });
      const ask = tree.escalations.find((escalation) => escalation.from === node.id);
      if (ask) {
        facts.push({
          label: "Asks",
          value: `${nameOf(tree.byId.get(ask.to))}${ask.label ? ` – ${ask.label}` : ""}`,
        });
      }
    } else {
      if (parentNode) facts.push({ label: "Reports to", value: who(parentNode) });
    }
    return facts;
  });

  const drawerRequests = createMemo(() => {
    const node = openNode();
    return node ? (model().requestsTo.get(node.id) ?? []) : [];
  });
  const drawerTools = createMemo(() => {
    const node = openNode();
    return node && node.kind === "agent" ? toolsOf(node) : [];
  });
  const drawerReports = createMemo(() => {
    const node = openNode();
    if (!node) return [];
    return node.kind === "person"
      ? agentDescendants(model(), node.id)
      : (model().children.get(node.id) ?? []).filter((child) => child.kind === "agent");
  });

  const cardLabel = (node: OrgNode): string => {
    const tree = model();
    const parts: string[] = [nameOf(node), subOf(node)];
    if (node.kind === "agent") {
      parts.push(STATUS_WORD[tree.status.get(node.id) ?? "idle"]);
    } else {
      const reports = agentDescendants(tree, node.id);
      if (reports.length > 0) {
        parts.push(`owns ${reports.length} ${reports.length === 1 ? "agent" : "agents"}`);
      } else {
        const people = (tree.children.get(node.id) ?? []).filter(
          (child) => child.kind === "person",
        ).length;
        if (people > 0) parts.push(`leads ${people}`);
      }
    }
    const tools = toolsOf(node);
    if (node.kind === "agent" && tools.length > 0) {
      parts.push(`uses ${tools.map((tool) => text(tool.name)).join(", ")}`);
    }
    const requests = tree.requestsTo.get(node.id)?.length ?? 0;
    if (requests > 0) {
      parts.push(`${requests} ${requests === 1 ? "request" : "requests"} waiting`);
    }
    return parts.filter(Boolean).join(", ");
  };

  const renderCard = (node: Accessor<OrgNode>): JSX.Element => {
    const id = () => node().id;
    const siblings = createMemo(() => siblingsOf(model(), id()));
    const nodeChildren = createMemo(() => model().children.get(id()) ?? []);
    const status = createMemo(() => model().status.get(id()));
    const requests = createMemo(() => model().requestsTo.get(id()) ?? []);
    const doneAsk = createMemo(() =>
      requests().find((escalation) => progressOf(escalation.id) >= 1),
    );
    // Every read in the asking branch goes through this memo: a request can disappear
    // between its own reactive expressions, and dereferencing a late `doneAsk()` would
    // halt the reactive system. The card's own node keeps it total.
    const asker = createMemo(() => {
      const ask = doneAsk();
      return (ask ? model().byId.get(ask.from) : undefined) ?? node();
    });
    const tools = createMemo(() => toolsOf(node()));
    const reports = createMemo(() =>
      node().kind === "person" ? agentDescendants(model(), id()) : [],
    );
    const people = createMemo(() => nodeChildren().filter((child) => child.kind === "person"));
    const stack = createMemo(() => (reports().length > 0 ? reports() : people()));
    const isOpen = createMemo(() => open()?.id === id());
    const at = createMemo(() => model().index.get(id()) ?? 0);
    onSettled(() => () => cards.delete(id()));
    return (
      <div
        ref={(element) => {
          cards.set(id(), element);
        }}
        class="ui-aocc__card"
        data-kind={node().kind}
        data-dim={chain() && !chain()!.has(id()) ? "" : undefined}
        data-on={activeId() === id() ? "" : undefined}
        data-open={isOpen() ? "" : undefined}
        data-ask={doneAsk() ? "" : undefined}
        role="treeitem"
        aria-level={model().level.get(id()) ?? 1}
        aria-setsize={siblings().length}
        aria-posinset={siblings().indexOf(id()) + 1}
        aria-expanded={nodeChildren().length > 0 ? "true" : undefined}
        aria-selected={isOpen() ? "true" : "false"}
        aria-haspopup="dialog"
        aria-label={cardLabel(node())}
        tabindex={rovingId() === id() ? 0 : -1}
        style={withVars({
          "--ui-aocc-i": at(),
          "--ui-aocc-c": node().kind === "agent" ? model().colors.get(id()) : undefined,
        })}
        onMouseEnter={() => setHoverId(() => id())}
        onMouseLeave={() => setHoverId((current) => (current === id() ? null : current))}
        onFocusIn={(event) => {
          setSelectedId(() => id());
          if (event.currentTarget.matches(":focus-visible")) setFocusId(() => id());
        }}
        onFocusOut={() => setFocusId((current) => (current === id() ? null : current))}
        onKeyDown={(event) => handleKey(event, node())}
        onClick={() => toggleOpen(id(), false)}
      >
        <span class="ui-aocc__top">
          <Lead
            node={node()}
            size="card"
            status={status()}
            color={model().colors.get(id())}
            dot={node().kind === "agent" ? status() === "waiting" : requests().length > 0}
          />
          <span class="ui-aocc__text">
            <span class="ui-aocc__name" dir="auto">
              {nameOf(node())}
            </span>
            <span class="ui-aocc__sub" dir="auto">
              {node().kind === "agent" && node().logo ? (
                <span class="ui-aocc__logo" aria-hidden="true">
                  {node().logo}
                </span>
              ) : null}
              <span class="ui-aocc__sub-text">{subOf(node())}</span>
            </span>
          </span>
        </span>
        <span class="ui-aocc__foot">
          {node().kind === "agent" ? (
            <>
              {tools().length > 0 ? (
                <Tiles tools={tools()} />
              ) : (
                <span class="ui-aocc__none">No tools</span>
              )}
              <span class="ui-aocc__status" data-status={status() ?? "idle"}>
                {STATUS_WORD[status() ?? "idle"]}
              </span>
            </>
          ) : doneAsk() ? (
            <span class="ui-aocc__asking">
              <Lead
                node={asker()}
                size="tiny"
                status={model().status.get(asker().id)}
                color={model().colors.get(asker().id)}
              />
              <span class="ui-aocc__asking-text" dir="auto">
                {nameOf(asker())} asks
              </span>
              {requests().length > 1 ? (
                <span class="ui-aocc__more">+{requests().length - 1}</span>
              ) : null}
              <span class="ui-aocc__asking-go" aria-hidden="true">
                →
              </span>
            </span>
          ) : stack().length > 0 ? (
            <>
              <span class="ui-aocc__stack" aria-hidden="true">
                <For each={stack().slice(0, 3)} keyed={(child) => child.id}>
                  {(child, offset) => (
                    <span style={{ "z-index": 3 - offset() }}>
                      <Lead
                        node={child()}
                        size="stack"
                        status={model().status.get(child().id)}
                        color={model().colors.get(child().id)}
                      />
                    </span>
                  )}
                </For>
              </span>
              <span class="ui-aocc__owns">
                {reports().length > 0
                  ? `Owns ${reports().length} ${reports().length === 1 ? "agent" : "agents"}`
                  : `Leads ${people().length} ${people().length === 1 ? "person" : "people"}`}
              </span>
            </>
          ) : (
            <span class="ui-aocc__none">No reports</span>
          )}
        </span>
      </div>
    );
  };

  const renderBranch = (node: Accessor<OrgNode>): JSX.Element => {
    const kids = createMemo(() => model().children.get(node().id) ?? []);
    return (
      <div class="ui-aocc__branch" role="none">
        {renderCard(node)}
        {kids().length > 0 ? (
          <div
            class="ui-aocc__kids"
            role="group"
            data-deep={(model().level.get(node().id) ?? 1) >= 3 ? "" : undefined}
          >
            <For each={kids()} keyed={(child) => child.id}>
              {(child) => renderBranch(child)}
            </For>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <section
      ref={(element) => {
        section = element;
      }}
      class={cn("ui-aocc", props.className)}
      aria-labelledby={titleId}
      data-mode={mode()}
      style={withVars({
        "--ui-aocc-w": `${metrics().cardWidth}px`,
        "--ui-aocc-gap": `${metrics().gap}px`,
      })}
    >
      <header class="ui-aocc__bar">
        <span class="ui-aocc__title" id={titleId} dir="auto">
          {chartTitle() || "Org chart"}
        </span>
        <span class="ui-aocc__state">
          {waiting() > 0 ? (
            <span class="ui-aocc__badge">
              <Roll n={waiting()} /> waiting
            </span>
          ) : null}
          {model().order.length > 0 ? (
            <span class="ui-aocc__count">
              {model().people > 0
                ? `${model().people} ${model().people === 1 ? "person" : "people"}`
                : ""}
              {model().people > 0 && model().agents.length > 0 ? " · " : ""}
              {model().agents.length > 0 ? (
                <>
                  <Roll n={working()} />/{model().agents.length} working
                </>
              ) : null}
            </span>
          ) : null}
        </span>
      </header>
      <div
        ref={(element) => {
          chart = element;
        }}
        class="ui-aocc__chart"
        role="tree"
        tabindex={-1}
        aria-labelledby={titleId}
        data-active={activeId() ? "" : undefined}
        style={metrics().zoom < 1 ? { zoom: metrics().zoom } : undefined}
        onMouseLeave={() => setHoverId(() => null)}
      >
        <svg
          class="ui-aocc__lines"
          width={layout().w}
          height={layout().h}
          viewBox={`0 0 ${Math.max(1, layout().w)} ${Math.max(1, layout().h)}`}
          aria-hidden="true"
        >
          <For each={links()} keyed={(link) => link.id}>
            {(link) => (
              <g
                class="ui-aocc__edge"
                data-on={link().on ? "" : undefined}
                style={withVars({ "--ui-aocc-i": link().i })}
              >
                <path d={link().d} pathLength={1} />
              </g>
            )}
          </For>
          <g class="ui-aocc__lit">
            <For each={links().filter((link) => link.on)} keyed={(link) => link.id}>
              {(link) => (
                <g class="ui-aocc__edge" data-on="">
                  <path d={link().d} />
                </g>
              )}
            </For>
          </g>
          <For each={model().escalations} keyed={(escalation) => escalation.id}>
            {(escalation) => {
              const d = createMemo(() =>
                smoothPath(chainPolyline(escalation().path, layout().boxes, mode())),
              );
              return (
                <Show when={d()}>
                  {(path) => (
                    <g class="ui-aocc__esc">
                      <Track d={path()} progress={progressOf(escalation().id)} />
                      <Light d={path()} />
                    </g>
                  )}
                </Show>
              );
            }}
          </For>
          <For each={links()} keyed={(link) => link.id}>
            {(link) => (
              <g
                class="ui-aocc__edge ui-aocc__tip"
                data-on={link().on ? "" : undefined}
                data-esc={trackEscaped().has(link().id) ? "" : undefined}
                style={withVars({ "--ui-aocc-i": link().i })}
              >
                <path class="ui-aocc__head" d={link().head} />
              </g>
            )}
          </For>
        </svg>
        <svg
          class="ui-aocc__lines ui-aocc__dots"
          width={layout().w}
          height={layout().h}
          viewBox={`0 0 ${Math.max(1, layout().w)} ${Math.max(1, layout().h)}`}
          aria-hidden="true"
        >
          <For each={portList()} keyed={(link) => link.parent}>
            {(link) => (
              <circle
                cx={link().dot[0]}
                cy={link().dot[1]}
                r={3.25}
                class="ui-aocc__port"
                data-on={
                  links().some((edge) => edge.on && edge.parent === link().parent) ? "" : undefined
                }
                data-dim={chain() && !chain()!.has(link().parent) ? "" : undefined}
                data-esc={trackOwners().has(link().parent) ? "" : undefined}
              />
            )}
          </For>
        </svg>
        {model().roots.length === 0 ? <p class="ui-aocc__empty">No one here yet</p> : null}
        <div class="ui-aocc__roots" role="none">
          <For each={model().roots} keyed={(root) => root.id}>
            {(root) => renderBranch(root)}
          </For>
        </div>
      </div>
      <Show when={openNode()}>
        {(node) => (
          <Popover
            open
            onOpenChange={(next, details) => {
              if (next) return;
              if (details.reason === "focus-out") {
                details.cancel();
                return;
              }
              closeDrawer(details.reason === "escape-key");
            }}
          >
            <PopoverContent
              unstyled
              inline
              class="ui-aocc__pop"
              role="dialog"
              aria-label={`${nameOf(node())} – details`}
              data-side={drawerPos()?.side ?? "below"}
              style={{
                left: `${drawerPos()?.left ?? 0}px`,
                top: `${drawerPos()?.top ?? 0}px`,
              }}
              render={(partProps) => (
                <div
                  {...partProps}
                  ref={(element) => {
                    drawer = element;
                  }}
                />
              )}
            >
              <span class="ui-aocc__pop-head">
                <Lead
                  node={node()}
                  size="small"
                  status={model().status.get(node().id)}
                  color={model().colors.get(node().id)}
                />
                <span class="ui-aocc__pop-text">
                  <span class="ui-aocc__pop-name" dir="auto">
                    {nameOf(node())}
                  </span>
                  <span class="ui-aocc__pop-sub" dir="auto">
                    {node().kind === "agent" && node().logo ? (
                      <span class="ui-aocc__logo" aria-hidden="true">
                        {node().logo}
                      </span>
                    ) : null}
                    <span class="ui-aocc__sub-text">{subOf(node())}</span>
                  </span>
                </span>
                {node().kind === "agent" ? (
                  <span
                    class="ui-aocc__status"
                    data-status={model().status.get(node().id) ?? "idle"}
                    data-badge=""
                  >
                    {STATUS_WORD[model().status.get(node().id) ?? "idle"]}
                  </span>
                ) : null}
              </span>
              <For each={drawerRequests()} keyed={(request) => request.id}>
                {(request) => (
                  <div class="ui-aocc__ask">
                    <span class="ui-aocc__ask-head">
                      <Lead
                        node={model().byId.get(request().from)!}
                        size="tiny"
                        status={model().status.get(request().from)}
                        color={model().colors.get(request().from)}
                      />
                      <span class="ui-aocc__ask-from" dir="auto">
                        {nameOf(model().byId.get(request().from))} asks
                      </span>
                    </span>
                    <span class="ui-aocc__ask-text" dir="auto">
                      {request().label || "Needs a hand"}
                    </span>
                    {props.onApprove || props.onReply ? (
                      <span class="ui-aocc__actions">
                        {props.onReply ? (
                          <Button
                            unstyled
                            type="button"
                            class="ui-aocc__btn"
                            data-primary={props.onApprove ? undefined : ""}
                            onClick={() => {
                              props.onReply?.({
                                id: request().id,
                                from: request().from,
                                to: request().to,
                                label: request().label,
                              });
                              focusCard(node().id);
                            }}
                          >
                            Reply
                          </Button>
                        ) : null}
                        {props.onApprove ? (
                          <Button
                            unstyled
                            type="button"
                            class="ui-aocc__btn ui-aocc__btn--primary"
                            data-primary=""
                            onClick={() => {
                              props.onApprove?.({
                                id: request().id,
                                from: request().from,
                                to: request().to,
                                label: request().label,
                              });
                              focusCard(node().id);
                            }}
                          >
                            Approve
                          </Button>
                        ) : null}
                      </span>
                    ) : null}
                  </div>
                )}
              </For>
              {drawerFacts().length > 0 ? (
                <dl class="ui-aocc__facts">
                  <For each={drawerFacts()}>
                    {(fact) => (
                      <div>
                        <dt>{fact.label}</dt>
                        <dd dir="auto">{fact.value}</dd>
                      </div>
                    )}
                  </For>
                </dl>
              ) : null}
              {drawerTools().length > 0 ? (
                <>
                  <span class="ui-aocc__pop-label">Uses</span>
                  <ul class="ui-aocc__pop-tools">
                    <For each={drawerTools().slice(0, 8)}>
                      {(tool) => (
                        <li>
                          <Tiles tools={[tool]} max={1} />
                          <span class="ui-aocc__pop-item" dir="auto">
                            {text(tool.name)}
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                  {drawerTools().length > 8 ? (
                    <span class="ui-aocc__pop-more">and {drawerTools().length - 8} more</span>
                  ) : null}
                </>
              ) : null}
              {drawerReports().length > 0 ? (
                <>
                  <span class="ui-aocc__pop-label">
                    {node().kind === "person"
                      ? `Owns ${drawerReports().length} ${drawerReports().length === 1 ? "agent" : "agents"}`
                      : `${drawerReports().length} ${drawerReports().length === 1 ? "sub-agent" : "sub-agents"}`}
                  </span>
                  <ul class="ui-aocc__pop-list">
                    <For each={drawerReports().slice(0, 5)} keyed={(report) => report.id}>
                      {(report) => (
                        <li>
                          <Lead
                            node={report()}
                            size="tiny"
                            status={model().status.get(report().id)}
                            color={model().colors.get(report().id)}
                          />
                          <span class="ui-aocc__pop-item" dir="auto">
                            {nameOf(report())}
                          </span>
                          {report().logo ? (
                            <span class="ui-aocc__logo" aria-hidden="true">
                              {report().logo}
                            </span>
                          ) : null}
                          <span
                            class="ui-aocc__status"
                            data-status={model().status.get(report().id) ?? "idle"}
                          >
                            {STATUS_WORD[model().status.get(report().id) ?? "idle"]}
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                  {drawerReports().length > 5 ? (
                    <span class="ui-aocc__pop-more">and {drawerReports().length - 5} more</span>
                  ) : null}
                </>
              ) : null}
            </PopoverContent>
          </Popover>
        )}
      </Show>
      <span class="ui-aocc__sr" role="status" aria-live="polite">
        {announce()}
      </span>
    </section>
  );
}
