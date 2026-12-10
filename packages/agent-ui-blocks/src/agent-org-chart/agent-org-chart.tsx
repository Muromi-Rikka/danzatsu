"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-org-chart/agent-org-chart.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";

export type OrgKind = "person" | "agent";
export type OrgStatus = "working" | "waiting" | "idle";

export interface OrgTool {
  name: string;
  logo?: ReactNode;
}

export interface OrgNode {
  id: string;
  kind: OrgKind;
  name?: string;
  parent?: string;
  role?: string;
  avatar?: string;
  model?: string;
  logo?: ReactNode;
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

function Mark({ cells, busy }: { cells: readonly boolean[]; busy: boolean }) {
  return (
    <span className="ui-aocc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {cells.map((on, at) => (
        <i
          // eslint-disable-next-line react/no-array-index-key -- the nine cells are positional
          key={at}
          data-on={on ? "" : undefined}
          style={{ animationDelay: `${CELL_DELAYS[at]}ms` }}
        />
      ))}
    </span>
  );
}

function Avatar({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return <Mark cells={ALL_CELLS} busy={false} />;
  return <img alt="" draggable={false} src={src} onError={() => setBroken(true)} />;
}

type LeadSize = "card" | "stack" | "small" | "tiny";

function Lead({
  node,
  size,
  status,
  color,
  dot,
}: {
  node: OrgNode;
  size: LeadSize;
  status?: OrgStatus;
  color?: string;
  dot?: boolean;
}) {
  const idle = status === "idle";
  const style = node.kind === "agent" && color ? withVars({ "--ui-aocc-c": color }) : undefined;
  return (
    <span
      className="ui-aocc__lead"
      data-kind={node.kind}
      data-size={size}
      data-idle={idle ? "" : undefined}
      style={style}
    >
      {node.kind === "person" ? (
        text(node.avatar) ? (
          <Avatar key={text(node.avatar)} src={text(node.avatar)} />
        ) : (
          <Mark cells={ALL_CELLS} busy={false} />
        )
      ) : (
        <Mark cells={pixelCells(node.id)} busy={status === "working" && size !== "tiny"} />
      )}
      {dot ? <span className="ui-aocc__dot" /> : null}
    </span>
  );
}

function Tiles({ tools, max = 3 }: { tools: readonly OrgTool[]; max?: number }) {
  return (
    <span className="ui-aocc__tiles" aria-hidden="true">
      {tools.slice(0, max).map((tool, at) => (
        <span
          // eslint-disable-next-line react/no-array-index-key -- tiles carry no id
          key={`${tool.name}-${at}`}
          className="ui-aocc__tile"
          style={{ zIndex: max - at }}
        >
          {tool.logo ?? <b>{Array.from(text(tool.name))[0]?.toUpperCase()}</b>}
        </span>
      ))}
      {tools.length > max ? (
        <span className="ui-aocc__more">+{Math.min(99, tools.length - max)}</span>
      ) : null}
    </span>
  );
}

function Roll({ n }: { n: number }) {
  const [first] = useState(n);
  return (
    <span className="ui-aocc__roll">
      <span key={n} data-still={n === first ? "" : undefined}>
        {n}
      </span>
    </span>
  );
}

function Track({ d, progress }: { d: string; progress: number }) {
  const ref = useRef<SVGPathElement>(null);
  const [length, setLength] = useState(0);
  useLayoutEffect(() => {
    const next = ref.current?.getTotalLength?.() ?? 0;
    // eslint-disable-next-line react/set-state-in-effect -- the path length arrives after layout
    if (Math.abs(next - length) > 0.5) setLength(next);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new path must be measured again
  }, [d, length]);
  return (
    <path
      ref={ref}
      d={d}
      className="ui-aocc__trail"
      style={
        length
          ? { strokeDasharray: `${length}`, strokeDashoffset: `${length * (1 - progress)}` }
          : { opacity: 0 }
      }
    />
  );
}

function Light({ d }: { d: string }) {
  const refs = useRef<Array<SVGPathElement | null>>([]);
  useLayoutEffect(() => {
    const paths = refs.current.filter((path): path is SVGPathElement => Boolean(path));
    if (paths.length === 0 || typeof paths[0]?.animate !== "function" || reducedMotion()) {
      return undefined;
    }
    const length = paths[0].getTotalLength();
    const relay = TRACK_MS / PULSE_MS;
    const animations = paths.map((path, at) => {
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
    return () => {
      for (const animation of animations) animation.cancel();
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new path restarts the pulse
  }, [d]);
  return (
    <g className="ui-aocc__light">
      {Array.from({ length: PULSE_STREAMS }, (_, at) => (
        <path
          // eslint-disable-next-line react/no-array-index-key -- the eight streams are positional
          key={at}
          ref={(path) => {
            refs.current[at] = path;
          }}
          d={d}
        />
      ))}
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

export function AgentOrgChart({
  nodes,
  escalations = NO_ESCALATIONS,
  onApprove,
  onReply,
  title = "Org chart",
  className,
}: AgentOrgChartProps) {
  const titleId = useId();
  const model = useMemo(() => analyze(nodes, escalations), [nodes, escalations]);

  const sectionRef = useRef<HTMLElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());

  const [width, setWidth] = useState(0);
  const [layout, setLayout] = useState<{
    key: string;
    boxes: Map<string, Box>;
    w: number;
    h: number;
  }>(() => ({ key: "", boxes: new Map(), w: 0, h: 0 }));
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; focus: boolean } | null>(null);
  const [drawerPos, setDrawerPos] = useState<{
    left: number;
    top: number;
    side: "above" | "below";
  }>();
  const [announce, setAnnounce] = useState("");
  const [trackStarts, setTrackStarts] = useState<Map<string, number>>(() => new Map());
  const [now, setNow] = useState(0);
  const seen = useRef<Set<string> | null>(null);

  const leaves = Math.max(1, model.leaves.length);
  const available = width - 32;
  const gap = leaves * MIN_CARD + (leaves - 1) * GAP <= available ? GAP : COMPACT_GAP;
  const cardWidth = Math.floor(
    Math.min(
      MAX_CARD,
      Math.max(
        MIN_CARD,
        model.leaves.length ? (available - (leaves - 1) * gap) / leaves : MAX_CARD,
      ),
    ),
  );
  const scale = Math.min(1, available / Math.max(1, leaves * cardWidth + (leaves - 1) * gap));
  const mode: "tree" | "list" =
    width && (width < LIST_BREAKPOINT || scale < MIN_SCALE) ? "list" : "tree";
  const zoom = mode === "tree" && scale < 1 ? scale : 1;

  const activeId = hoverId ?? focusId ?? (open && model.byId.has(open.id) ? open.id : null);
  const chain = useMemo(
    () => (activeId ? new Set(ancestorsOf(model, activeId)) : null),
    [activeId, model],
  );
  const rovingId =
    selectedId && model.byId.has(selectedId) ? selectedId : (model.order[0]?.id ?? null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const measure = () => setWidth(section.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // Card offsets are recorded after every commit: the SVG needs the settled geometry,
  // and the pop anchors on the same boxes.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- it reads offsets after every commit by design
  useLayoutEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const boxes = new Map<string, Box>();
    for (const [id, element] of cards.current) {
      boxes.set(id, {
        x: element.offsetLeft,
        y: element.offsetTop,
        w: element.offsetWidth,
        h: element.offsetHeight,
      });
    }
    const key =
      `${mode}|${chart.offsetWidth}x${chart.offsetHeight}|` +
      [...boxes].map(([id, box]) => `${id}:${box.x},${box.y},${box.w},${box.h}`).join(";");
    if (key !== layout.key) {
      setLayout({ key, boxes, w: chart.offsetWidth, h: chart.offsetHeight });
    }
  });

  useEffect(() => {
    const ids = model.escalations.map((escalation) => escalation.id);
    let tracked = seen.current;
    if (tracked === null) {
      seen.current = new Set(ids);
      return;
    }
    const fresh = model.escalations.filter((escalation) => !tracked.has(escalation.id));
    for (const id of ids) tracked.add(id);
    const animate = fresh.length > 0 && !reducedMotion();
    const started = performance.now();
    // eslint-disable-next-line react/set-state-in-effect -- arrivals start their 1400ms trail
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
  }, [model.escalations]);

  useEffect(() => {
    if (trackStarts.size === 0) return;
    let frame = 0;
    const tick = (time: number) => {
      setNow(time);
      const running = [...trackStarts.values()].some((start) => time - start < TRACK_MS);
      if (running) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [trackStarts]);

  const last = model.escalations.at(-1);
  useEffect(() => {
    if (!last) return;
    const from = model.byId.get(last.from);
    const to = model.byId.get(last.to);
    // eslint-disable-next-line react/set-state-in-effect -- the live region follows the newest request
    setAnnounce(
      `${nameOf(from) || "An agent"} asks ${nameOf(to) || "its owner"}${
        last.label ? `: ${last.label}` : ""
      }`,
    );
  }, [last, model.byId]);

  const progressOf = (id: string): number => {
    const started = trackStarts.get(id);
    if (started === undefined) return 1;
    return easeInOut(Math.min(1, Math.max(0, (now - started) / TRACK_MS)));
  };

  const links: Link[] = model.order
    .filter((node) => model.parent.get(node.id))
    .map((node, at) => {
      const parentId = model.parent.get(node.id)!;
      const parentBox = layout.boxes.get(parentId);
      const childBox = layout.boxes.get(node.id);
      if (!parentBox || !childBox) return null;
      const points = routePoints(parentBox, childBox, mode);
      const trimmed = trimRoute(points, mode);
      return {
        id: node.id,
        parent: parentId,
        i: at,
        on: Boolean(chain?.has(node.id)),
        d: smoothPath(trimmed),
        head: arrowHead(trimmed[trimmed.length - 1]!, mode),
        dot: points[0]!,
      };
    })
    .filter((link): link is Link => Boolean(link));

  const ports = new Map<string, Link>();
  for (const link of links) ports.set(link.parent, link);
  const portList = [...ports.values()];

  const trackEscaped = new Set(
    model.escalations.flatMap((escalation) => escalation.path.slice(0, -1)),
  );
  const trackOwners = new Set(model.escalations.flatMap((escalation) => escalation.path.slice(1)));

  const working = model.agents.filter((node) => model.status.get(node.id) === "working").length;
  const waiting = model.agents.filter((node) => model.status.get(node.id) === "waiting").length;

  const focusCard = (id: string) => {
    setSelectedId(id);
    setFocusId(id);
    cards.current.get(id)?.focus();
  };

  const toggleOpen = (id: string, withFocus: boolean) => {
    setOpen((current) => (current?.id === id ? null : { id, focus: withFocus }));
  };

  const closeDrawer = (restoreFocus: boolean) => {
    const id = open?.id;
    setOpen(null);
    if (restoreFocus && id && model.byId.has(id)) focusCard(id);
  };

  const handleKey = (event: KeyboardEvent<HTMLElement>, node: OrgNode) => {
    const siblings = siblingsOf(model, node.id);
    const at = model.index.get(node.id) ?? 0;
    const isTree = mode === "tree";
    if (event.key === (isTree ? "ArrowUp" : "ArrowLeft")) {
      const next = model.parent.get(node.id);
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowDown" : "ArrowRight")) {
      const next = model.children.get(node.id)?.[0]?.id;
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowLeft" : "ArrowUp")) {
      const next = isTree ? siblings[siblings.indexOf(node.id) - 1] : model.order[at - 1]?.id;
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowRight" : "ArrowDown")) {
      const next = isTree ? siblings[siblings.indexOf(node.id) + 1] : model.order[at + 1]?.id;
      event.preventDefault();
      if (next) focusCard(next);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next =
        event.key === "Home" ? model.order[0]?.id : model.order[model.order.length - 1]?.id;
      if (next) focusCard(next);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleOpen(node.id, true);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      closeDrawer(true);
    }
  };

  // Popovers do not pull focus on a controlled open; a keyboard-opened drawer lands on Approve.
  useEffect(() => {
    if (!open?.focus) return;
    drawerRef.current?.querySelector<HTMLElement>("[data-primary]")?.focus();
  }, [open]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the pop is re-placed after every commit while open
  useLayoutEffect(() => {
    if (!open) return;
    const drawer = drawerRef.current;
    const section = sectionRef.current;
    const chart = chartRef.current;
    const box = layout.boxes.get(open.id);
    if (!drawer || !section || !chart || !box) return;
    const drawerWidth = drawer.offsetWidth;
    const drawerHeight = drawer.offsetHeight;
    const left = Math.max(
      8,
      Math.min(
        section.clientWidth - drawerWidth - 8,
        chart.offsetLeft + (box.x + box.w / 2) * zoom - drawerWidth / 2,
      ),
    );
    const below = chart.offsetTop + (box.y + box.h) * zoom + 8;
    const above = chart.offsetTop + box.y * zoom - drawerHeight - 8;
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
    if (
      drawerPos?.left === next.left &&
      drawerPos.top === next.top &&
      drawerPos.side === next.side
    ) {
      return;
    }
    // eslint-disable-next-line react/set-state-in-effect -- the pop is placed after it has a height
    setDrawerPos(next);
  });

  const openNode = open ? model.byId.get(open.id) : undefined;

  const who = (node: OrgNode) => (
    <span className="ui-aocc__who">
      <Lead
        node={node}
        size="tiny"
        status={model.status.get(node.id)}
        color={model.colors.get(node.id)}
      />
      <span dir="auto">{nameOf(node)}</span>
    </span>
  );

  const drawerFacts: Array<{ label: string; value: ReactNode }> = [];
  if (openNode) {
    const parentNode = model.parent.get(openNode.id)
      ? model.byId.get(model.parent.get(openNode.id)!)
      : undefined;
    if (openNode.kind === "agent") {
      const owner = ancestorsOf(model, openNode.id)
        .map((id) => model.byId.get(id))
        .find((node) => node?.kind === "person");
      if (owner && owner.id !== parentNode?.id)
        drawerFacts.push({ label: "Owner", value: who(owner) });
      if (parentNode) {
        drawerFacts.push({
          label: parentNode.kind === "agent" ? "Runs under" : "Owner",
          value: who(parentNode),
        });
      }
      if (text(openNode.task)) drawerFacts.push({ label: "Now", value: text(openNode.task) });
      const ask = model.escalations.find((escalation) => escalation.from === openNode.id);
      if (ask) {
        drawerFacts.push({
          label: "Asks",
          value: `${nameOf(model.byId.get(ask.to))}${ask.label ? ` – ${ask.label}` : ""}`,
        });
      }
    } else {
      if (parentNode) drawerFacts.push({ label: "Reports to", value: who(parentNode) });
    }
  }

  const drawerRequests = openNode ? (model.requestsTo.get(openNode.id) ?? []) : [];
  const drawerTools = openNode && openNode.kind === "agent" ? toolsOf(openNode) : [];
  const drawerReports = openNode
    ? openNode.kind === "person"
      ? agentDescendants(model, openNode.id)
      : (model.children.get(openNode.id) ?? []).filter((node) => node.kind === "agent")
    : [];

  const cardLabel = (node: OrgNode): string => {
    const parts: string[] = [nameOf(node), subOf(node)];
    if (node.kind === "agent") {
      parts.push(STATUS_WORD[model.status.get(node.id) ?? "idle"]);
    } else {
      const reports = agentDescendants(model, node.id);
      if (reports.length > 0) {
        parts.push(`owns ${reports.length} ${reports.length === 1 ? "agent" : "agents"}`);
      } else {
        const people = (model.children.get(node.id) ?? []).filter(
          (child) => child.kind === "person",
        ).length;
        if (people > 0) parts.push(`leads ${people}`);
      }
    }
    const tools = toolsOf(node);
    if (node.kind === "agent" && tools.length > 0) {
      parts.push(`uses ${tools.map((tool) => text(tool.name)).join(", ")}`);
    }
    const requests = model.requestsTo.get(node.id)?.length ?? 0;
    if (requests > 0) {
      parts.push(`${requests} ${requests === 1 ? "request" : "requests"} waiting`);
    }
    return parts.filter(Boolean).join(", ");
  };

  const renderCard = (node: OrgNode, at: number): ReactNode => {
    const siblings = siblingsOf(model, node.id);
    const nodeChildren = model.children.get(node.id) ?? [];
    const status = model.status.get(node.id);
    const requests = model.requestsTo.get(node.id) ?? [];
    const doneAsk = requests.find((escalation) => progressOf(escalation.id) >= 1);
    const tools = toolsOf(node);
    const reports = node.kind === "person" ? agentDescendants(model, node.id) : [];
    const people = nodeChildren.filter((child) => child.kind === "person");
    const stack = reports.length > 0 ? reports : people;
    const isOpen = open?.id === node.id;
    return (
      <div
        key={node.id}
        ref={(element) => {
          if (element) cards.current.set(node.id, element);
          else cards.current.delete(node.id);
        }}
        className="ui-aocc__card"
        data-kind={node.kind}
        data-dim={chain && !chain.has(node.id) ? "" : undefined}
        data-on={activeId === node.id ? "" : undefined}
        data-open={isOpen ? "" : undefined}
        data-ask={doneAsk ? "" : undefined}
        role="treeitem"
        aria-level={model.level.get(node.id) ?? 1}
        aria-setsize={siblings.length}
        aria-posinset={siblings.indexOf(node.id) + 1}
        aria-expanded={nodeChildren.length > 0 ? true : undefined}
        aria-selected={isOpen}
        aria-haspopup="dialog"
        aria-label={cardLabel(node)}
        tabIndex={rovingId === node.id ? 0 : -1}
        style={withVars({
          "--ui-aocc-i": at,
          "--ui-aocc-c": node.kind === "agent" ? model.colors.get(node.id) : undefined,
        })}
        onMouseEnter={() => setHoverId(node.id)}
        onMouseLeave={() => setHoverId((current) => (current === node.id ? null : current))}
        onFocus={(event) => {
          setSelectedId(node.id);
          if (event.currentTarget.matches(":focus-visible")) setFocusId(node.id);
        }}
        onBlur={() => setFocusId((current) => (current === node.id ? null : current))}
        onKeyDown={(event) => handleKey(event, node)}
        onClick={() => toggleOpen(node.id, false)}
      >
        <span className="ui-aocc__top">
          <Lead
            node={node}
            size="card"
            status={status}
            color={model.colors.get(node.id)}
            dot={node.kind === "agent" ? status === "waiting" : requests.length > 0}
          />
          <span className="ui-aocc__text">
            <span className="ui-aocc__name" dir="auto">
              {nameOf(node)}
            </span>
            <span className="ui-aocc__sub" dir="auto">
              {node.kind === "agent" && node.logo ? (
                <span className="ui-aocc__logo" aria-hidden="true">
                  {node.logo}
                </span>
              ) : null}
              <span className="ui-aocc__sub-text">{subOf(node)}</span>
            </span>
          </span>
        </span>
        <span className="ui-aocc__foot">
          {node.kind === "agent" ? (
            <>
              {tools.length > 0 ? (
                <Tiles tools={tools} />
              ) : (
                <span className="ui-aocc__none">No tools</span>
              )}
              <span className="ui-aocc__status" data-status={status ?? "idle"}>
                {STATUS_WORD[status ?? "idle"]}
              </span>
            </>
          ) : doneAsk ? (
            <span className="ui-aocc__asking">
              <Lead
                node={model.byId.get(doneAsk.from)!}
                size="tiny"
                status={model.status.get(doneAsk.from)}
                color={model.colors.get(doneAsk.from)}
              />
              <span className="ui-aocc__asking-text" dir="auto">
                {nameOf(model.byId.get(doneAsk.from))} asks
              </span>
              {requests.length > 1 ? (
                <span className="ui-aocc__more">+{requests.length - 1}</span>
              ) : null}
              <span className="ui-aocc__asking-go" aria-hidden="true">
                →
              </span>
            </span>
          ) : stack.length > 0 ? (
            <>
              <span className="ui-aocc__stack" aria-hidden="true">
                {stack.slice(0, 3).map((child, offset) => (
                  <span key={child.id} style={{ zIndex: 3 - offset }}>
                    <Lead
                      node={child}
                      size="stack"
                      status={model.status.get(child.id)}
                      color={model.colors.get(child.id)}
                    />
                  </span>
                ))}
              </span>
              <span className="ui-aocc__owns">
                {reports.length > 0
                  ? `Owns ${reports.length} ${reports.length === 1 ? "agent" : "agents"}`
                  : `Leads ${people.length} ${people.length === 1 ? "person" : "people"}`}
              </span>
            </>
          ) : (
            <span className="ui-aocc__none">No reports</span>
          )}
        </span>
      </div>
    );
  };

  const renderBranch = (node: OrgNode): ReactNode => {
    const kids = model.children.get(node.id) ?? [];
    return (
      <div className="ui-aocc__branch" role="none" key={node.id}>
        {renderCard(node, model.index.get(node.id) ?? 0)}
        {kids.length > 0 ? (
          <div
            className="ui-aocc__kids"
            role="group"
            data-deep={(model.level.get(node.id) ?? 1) >= 3 ? "" : undefined}
          >
            {kids.map((child) => renderBranch(child))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      className={cn("ui-aocc", className)}
      aria-labelledby={titleId}
      data-mode={mode}
      style={withVars({
        "--ui-aocc-w": `${cardWidth}px`,
        "--ui-aocc-gap": `${gap}px`,
      })}
    >
      <header className="ui-aocc__bar">
        <span className="ui-aocc__title" id={titleId} dir="auto">
          {title || "Org chart"}
        </span>
        <span className="ui-aocc__state">
          {waiting > 0 ? (
            <span className="ui-aocc__badge">
              <Roll n={waiting} /> waiting
            </span>
          ) : null}
          {model.order.length > 0 ? (
            <span className="ui-aocc__count">
              {model.people > 0
                ? `${model.people} ${model.people === 1 ? "person" : "people"}`
                : ""}
              {model.people > 0 && model.agents.length > 0 ? " · " : ""}
              {model.agents.length > 0 ? (
                <>
                  <Roll n={working} />/{model.agents.length} working
                </>
              ) : null}
            </span>
          ) : null}
        </span>
      </header>
      <div
        ref={chartRef}
        className="ui-aocc__chart"
        role="tree"
        tabIndex={-1}
        aria-labelledby={titleId}
        data-active={activeId ? "" : undefined}
        style={zoom < 1 ? { zoom } : undefined}
        onMouseLeave={() => setHoverId(null)}
      >
        <svg
          className="ui-aocc__lines"
          width={layout.w}
          height={layout.h}
          viewBox={`0 0 ${Math.max(1, layout.w)} ${Math.max(1, layout.h)}`}
          aria-hidden="true"
        >
          {links.map((link) => (
            <g
              key={`${link.id}-${mode}`}
              className="ui-aocc__edge"
              data-on={link.on ? "" : undefined}
              style={withVars({ "--ui-aocc-i": link.i })}
            >
              <path d={link.d} pathLength={1} />
            </g>
          ))}
          <g className="ui-aocc__lit">
            {links
              .filter((link) => link.on)
              .map((link) => (
                <g key={link.id} className="ui-aocc__edge" data-on="">
                  <path d={link.d} />
                </g>
              ))}
          </g>
          {model.escalations.map((escalation) => {
            const points = chainPolyline(escalation.path, layout.boxes, mode);
            const d = smoothPath(points);
            return d ? (
              <g key={escalation.id} className="ui-aocc__esc">
                <Track d={d} progress={progressOf(escalation.id)} />
                <Light d={d} />
              </g>
            ) : null;
          })}
          {links.map((link) => (
            <g
              key={`${link.id}-${mode}`}
              className="ui-aocc__edge ui-aocc__tip"
              data-on={link.on ? "" : undefined}
              data-esc={trackEscaped.has(link.id) ? "" : undefined}
              style={withVars({ "--ui-aocc-i": link.i })}
            >
              <path className="ui-aocc__head" d={link.head} />
            </g>
          ))}
        </svg>
        <svg
          className="ui-aocc__lines ui-aocc__dots"
          width={layout.w}
          height={layout.h}
          viewBox={`0 0 ${Math.max(1, layout.w)} ${Math.max(1, layout.h)}`}
          aria-hidden="true"
        >
          {portList.map((link) => (
            <circle
              key={`${link.parent}-${mode}`}
              cx={link.dot[0]}
              cy={link.dot[1]}
              r={3.25}
              className="ui-aocc__port"
              data-on={
                links.some((edge) => edge.on && edge.parent === link.parent) ? "" : undefined
              }
              data-dim={chain && !chain.has(link.parent) ? "" : undefined}
              data-esc={trackOwners.has(link.parent) ? "" : undefined}
            />
          ))}
        </svg>
        {model.roots.length === 0 ? <p className="ui-aocc__empty">No one here yet</p> : null}
        <div className="ui-aocc__roots" role="none">
          {model.roots.map((node) => renderBranch(node))}
        </div>
      </div>
      {openNode ? (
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
            className="ui-aocc__pop"
            role="dialog"
            aria-label={`${nameOf(openNode)} – details`}
            data-side={drawerPos?.side ?? "below"}
            style={{ left: drawerPos?.left ?? 0, top: drawerPos?.top ?? 0 }}
            render={<div ref={drawerRef} />}
          >
            <span className="ui-aocc__pop-head">
              <Lead
                node={openNode}
                size="small"
                status={model.status.get(openNode.id)}
                color={model.colors.get(openNode.id)}
              />
              <span className="ui-aocc__pop-text">
                <span className="ui-aocc__pop-name" dir="auto">
                  {nameOf(openNode)}
                </span>
                <span className="ui-aocc__pop-sub" dir="auto">
                  {openNode.kind === "agent" && openNode.logo ? (
                    <span className="ui-aocc__logo" aria-hidden="true">
                      {openNode.logo}
                    </span>
                  ) : null}
                  <span className="ui-aocc__sub-text">{subOf(openNode)}</span>
                </span>
              </span>
              {openNode.kind === "agent" ? (
                <span
                  className="ui-aocc__status"
                  data-status={model.status.get(openNode.id) ?? "idle"}
                  data-badge=""
                >
                  {STATUS_WORD[model.status.get(openNode.id) ?? "idle"]}
                </span>
              ) : null}
            </span>
            {drawerRequests.map((request) => (
              <div key={request.id} className="ui-aocc__ask">
                <span className="ui-aocc__ask-head">
                  <Lead
                    node={model.byId.get(request.from)!}
                    size="tiny"
                    status={model.status.get(request.from)}
                    color={model.colors.get(request.from)}
                  />
                  <span className="ui-aocc__ask-from" dir="auto">
                    {nameOf(model.byId.get(request.from))} asks
                  </span>
                </span>
                <span className="ui-aocc__ask-text" dir="auto">
                  {request.label || "Needs a hand"}
                </span>
                {onApprove || onReply ? (
                  <span className="ui-aocc__actions">
                    {onReply ? (
                      <Button
                        unstyled
                        type="button"
                        className="ui-aocc__btn"
                        data-primary={onApprove ? undefined : ""}
                        onClick={() => {
                          onReply({
                            id: request.id,
                            from: request.from,
                            to: request.to,
                            label: request.label,
                          });
                          focusCard(openNode.id);
                        }}
                      >
                        Reply
                      </Button>
                    ) : null}
                    {onApprove ? (
                      <Button
                        unstyled
                        type="button"
                        className="ui-aocc__btn ui-aocc__btn--primary"
                        data-primary=""
                        onClick={() => {
                          onApprove({
                            id: request.id,
                            from: request.from,
                            to: request.to,
                            label: request.label,
                          });
                          focusCard(openNode.id);
                        }}
                      >
                        Approve
                      </Button>
                    ) : null}
                  </span>
                ) : null}
              </div>
            ))}
            {drawerFacts.length > 0 ? (
              <dl className="ui-aocc__facts">
                {drawerFacts.map((fact) => (
                  <div key={fact.label}>
                    <dt>{fact.label}</dt>
                    <dd dir="auto">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {drawerTools.length > 0 ? (
              <>
                <span className="ui-aocc__pop-label">Uses</span>
                <ul className="ui-aocc__pop-tools">
                  {drawerTools.slice(0, 8).map((tool, at) => (
                    <li
                      // eslint-disable-next-line react/no-array-index-key -- duplicate tool names need the slot
                      key={`${tool.name}-${at}`}
                    >
                      <Tiles tools={[tool]} max={1} />
                      <span className="ui-aocc__pop-item" dir="auto">
                        {text(tool.name)}
                      </span>
                    </li>
                  ))}
                </ul>
                {drawerTools.length > 8 ? (
                  <span className="ui-aocc__pop-more">and {drawerTools.length - 8} more</span>
                ) : null}
              </>
            ) : null}
            {drawerReports.length > 0 ? (
              <>
                <span className="ui-aocc__pop-label">
                  {openNode.kind === "person"
                    ? `Owns ${drawerReports.length} ${drawerReports.length === 1 ? "agent" : "agents"}`
                    : `${drawerReports.length} ${drawerReports.length === 1 ? "sub-agent" : "sub-agents"}`}
                </span>
                <ul className="ui-aocc__pop-list">
                  {drawerReports.slice(0, 5).map((report) => (
                    <li key={report.id}>
                      <Lead
                        node={report}
                        size="tiny"
                        status={model.status.get(report.id)}
                        color={model.colors.get(report.id)}
                      />
                      <span className="ui-aocc__pop-item" dir="auto">
                        {nameOf(report)}
                      </span>
                      {report.logo ? (
                        <span className="ui-aocc__logo" aria-hidden="true">
                          {report.logo}
                        </span>
                      ) : null}
                      <span
                        className="ui-aocc__status"
                        data-status={model.status.get(report.id) ?? "idle"}
                      >
                        {STATUS_WORD[model.status.get(report.id) ?? "idle"]}
                      </span>
                    </li>
                  ))}
                </ul>
                {drawerReports.length > 5 ? (
                  <span className="ui-aocc__pop-more">and {drawerReports.length - 5} more</span>
                ) : null}
              </>
            ) : null}
          </PopoverContent>
        </Popover>
      ) : null}
      <span className="ui-aocc__sr" role="status" aria-live="polite">
        {announce}
      </span>
    </section>
  );
}
