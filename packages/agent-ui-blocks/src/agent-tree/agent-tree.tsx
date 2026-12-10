"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-tree/agent-tree.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";

// oxlint-disable react/exhaustive-effect-dependencies react-hooks/exhaustive-deps -- the tree re-renders on every storyboard tick; effects key off layoutKey, measured frames and transition sets, not the derived maps they read

export type TreeAgentStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

export interface TreeAgent {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: ReactNode;
  tools?: ReactNode[];
  status: TreeAgentStatus;
  ask?: string;
  error?: string;
  cost?: number;
  started?: number;
  ended?: number;
  extra?: ReactNode;
  children?: TreeAgent[];
}

export type TreeResolveAction = "approve" | "reject" | "retry" | "dismiss";

export interface AgentTreeProps {
  root: TreeAgent;
  companion?: TreeAgent;
  top?: ReactNode;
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

function SparkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      />
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StatusGlyph({ status }: { status: TreeAgentStatus }) {
  if (status === "running") {
    return (
      <svg
        className="ui-agtc__spin"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="8.5"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="2.5"
        />
        <path
          d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2.5"
        />
      </svg>
    );
  }
  if (status === "done") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 14L8.5 17.5L19 6.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.4"
        />
      </svg>
    );
  }
  if (status === "failed") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
        <path d="M12 9V13" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2" />
        <path d="M12 16.8V17" stroke="currentColor" strokeLinecap="round" strokeWidth="2.6" />
      </svg>
    );
  }
  if (status === "waiting") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M12 7.5V12L14.5 14.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
      </svg>
    );
  }
  if (status === "stopped") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="6" y="6" width="12" height="12" rx="2.5" stroke="currentColor" strokeWidth="2.2" />
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    </svg>
  );
}

function Elapsed({ since, until, now }: { since: number; until?: number; now?: number }) {
  const tick = useNow(until === undefined && now === undefined, now);
  return <>{formatDuration((until ?? now ?? tick) - since)}</>;
}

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

export function AgentTree({
  root,
  companion,
  top,
  collapsed,
  defaultCollapsed = NO_COLLAPSED,
  onCollapsedChange,
  onSelect,
  selected,
  onResolve,
  now,
  renderCost = costText,
  title = "Agents",
  className,
}: AgentTreeProps) {
  const [folded, setFolded] = useChange(collapsed, defaultCollapsed, onCollapsedChange);
  const [drawer, setDrawer] = useState<DrawerKind | null>(null);
  const [metrics, setMetrics] = useState<{ w: number; card: number; indent: number } | null>(null);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [dots, setDots] = useState<Dot[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [leaving, setLeaving] = useState<LeavingEntry[]>([]);
  const [freshEdges, setFreshEdges] = useState<string[]>([]);
  const [enterDelays, setEnterDelays] = useState<Record<string, number>>(() => {
    const record: Record<string, number> = {};
    let index = 0;
    for (const node of flattenDisplay(buildDisplay(root, folded))) {
      record[node.agent.id] =
        node.agent.id === root.id ? 0 : 200 + Math.min(index, 12) * STAGGER_MS;
      index += 1;
    }
    return record;
  });

  const treeRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());
  const extraRefs = useRef(new Set<HTMLElement>());
  const flipState = useRef(new Map<string, { x: number; y: number }>());
  const previousDisplay = useRef<DisplayNode | null>(null);
  const enterCounter = useRef(0);
  const firstRender = useRef(true);
  const heightUntil = useRef(0);
  const settleUntil = useRef(0);
  const frame = useRef(0);
  const measureRef = useRef<() => void>(() => {});
  const edgeSignature = useRef("");
  const sizeSignature = useRef("");
  const knownEdges = useRef(new Set<string>());
  const extraHeights = useRef(new WeakMap<HTMLElement, number>());

  const displayTree = buildDisplay(root, folded);
  const shownTree = insertLeaving(displayTree, leaving);
  const allAgents = collectAgents(root);
  if (companion) collectAgents(companion, allAgents);

  const totalCost = branchCost(root);
  const runningCount = allAgents.filter((agent) => agent.status === "running").length;
  const waitingCount = allAgents.filter((agent) => agent.status === "waiting").length;
  const failedCount = allAgents.filter((agent) => agent.status === "failed").length;

  const pickedAgent =
    selected && selected !== root.id ? allAgents.find((agent) => agent.id === selected) : undefined;
  const retained = pickedAgent
    ? new Set(descendantsOf(pickedAgent).map((agent) => agent.id))
    : null;

  const pending = drawer ? allAgents.filter((agent) => agent.status === drawer) : [];

  const wide =
    !metrics ||
    metrics.w >=
      Math.max(
        560,
        shownTree.kids.reduce(
          (sum, child) => sum + metrics.card + metrics.indent * Math.max(1, maxDepth(child)),
          0,
        ) +
          Math.max(0, shownTree.kids.length - 1) * 8,
      );

  const layoutKey = JSON.stringify([
    wide,
    folded,
    flattenDisplay(shownTree).map((node) => [
      node.agent.id,
      node.agent.status,
      node.leaving,
      node.kids.map((child) => child.agent.id),
    ]),
    companion ? [companion.id, companion.status] : null,
  ]);

  const kick = (duration: number) => {
    settleUntil.current = Math.max(settleUntil.current, performance.now() + duration);
    if (frame.current || typeof requestAnimationFrame !== "function") return;
    const loop = () => {
      measureRef.current();
      frame.current = performance.now() < settleUntil.current ? requestAnimationFrame(loop) : 0;
    };
    frame.current = requestAnimationFrame(loop);
  };

  const setNode = (id: string, element: HTMLElement | null) => {
    if (element) nodeRefs.current.set(id, element);
    else nodeRefs.current.delete(id);
  };

  const setExtra = (element: HTMLElement | null) => {
    if (!element) return;
    extraRefs.current.add(element);
  };

  const toggle = (id: string) => {
    setFolded(folded.includes(id) ? folded.filter((item) => item !== id) : [...folded, id]);
  };

  const resolve = (agent: TreeAgent, action: TreeResolveAction) => {
    onResolve?.(agent, action);
    if (pending.length <= 1) setDrawer(null);
  };

  const pickCard = (agent: TreeAgent) => {
    onSelect?.(agent);
  };

  const cardKey = (agent: TreeAgent) => (event: KeyboardEvent<HTMLElement>) => {
    if (!onSelect || event.target !== event.currentTarget) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    pickCard(agent);
  };

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    },
    [],
  );

  // Enter delays are assigned before the next paint so the rise animation keeps its beat.
  useLayoutEffect(() => {
    const ids = flattenDisplay(shownTree).map((node) => node.agent.id);
    const next: Record<string, number> = {};
    let changed = false;
    for (const id of ids) {
      const known = enterDelays[id];
      if (known !== undefined) {
        next[id] = known;
      } else {
        next[id] =
          id === root.id
            ? 0
            : (firstRender.current ? 200 : 160) + Math.min(enterCounter.current++, 12) * STAGGER_MS;
        changed = true;
      }
    }
    for (const id of Object.keys(enterDelays)) {
      if (!ids.includes(id)) changed = true;
    }
    firstRender.current = false;
    // eslint-disable-next-line react/set-state-in-effect
    if (changed) setEnterDelays(next);
  }, [layoutKey]);

  // Folding a branch leaves its cards behind for one staggered fade.
  useLayoutEffect(() => {
    const previous = previousDisplay.current;
    previousDisplay.current = displayTree;
    if (!previous || prefersReduced()) return;
    const visible = new Set(flattenDisplay(displayTree).map((node) => node.agent.id));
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
      .filter((entry) => visible.has(entry.parent) || entry.parent === root.id)
      .map((entry) => ({
        shown: shift(entry.shown, delays),
        parent: entry.parent,
        index: entry.index,
      }));
    if (stamped.length === 0) return;
    const ids = new Set(stamped.map((entry) => entry.shown.agent.id));
    // eslint-disable-next-line react/set-state-in-effect
    setLeaving((current) => [
      ...current.filter((entry) => !ids.has(entry.shown.agent.id)),
      ...stamped,
    ]);
    const span = LEAVE_MS + (faded.length - 1) * STAGGER_MS;
    kick(span + MOVE_MS + 60);
  }, [layoutKey]);

  useEffect(() => {
    if (leaving.length === 0) return undefined;
    const span = LEAVE_MS + Math.max(...leaving.map((entry) => entry.shown.leaving ?? 0));
    const timer = window.setTimeout(() => setLeaving([]), span + 30);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  useEffect(() => {
    if (freshEdges.length === 0) return undefined;
    const timer = window.setTimeout(() => setFreshEdges([]), 1800);
    return () => window.clearTimeout(timer);
  }, [freshEdges]);

  // Geometry, measured every frame while something moves so the links follow.
  useLayoutEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;

    const measure = () => {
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
      const companionElement = companion ? nodeRefs.current.get(companion.id) : undefined;
      const companionBottom = companionElement
        ? rectOf(companionElement).y + rectOf(companionElement).h
        : 0;

      const nextEdges: Edge[] = [];
      const addEdge = (edge: Edge) => {
        nextEdges.push(edge);
      };

      const walk = (node: DisplayNode, depth: number) => {
        const parentElement = nodeRefs.current.get(node.agent.id);
        for (const child of node.kids) {
          const childElement = nodeRefs.current.get(child.agent.id);
          if (!parentElement || !childElement) continue;
          const parent = rectOf(parentElement);
          const kid = rectOf(childElement);
          const muted = child.agent.status === "queued" || child.agent.status === "stopped";
          const enter = enterDelays[child.agent.id] ?? 0;
          const edge: Edge = {
            id: `${node.agent.id}>${child.agent.id}`,
            d: "",
            dot: [0, 0],
            muted,
            leaving: child.leaving,
            enter,
          };
          if (wide && depth === 0) {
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
      walk(shownTree, 0);

      const rootElement = nodeRefs.current.get(root.id);
      if (rootElement && companionElement && companion) {
        const from = rectOf(rootElement);
        const to = rectOf(companionElement);
        const muted = companion.status === "queued" || companion.status === "stopped";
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
      if (signature !== edgeSignature.current) {
        edgeSignature.current = signature;
        setEdges(nextEdges);

        const born = nextEdges.filter(
          (edge) => edge.leaving === undefined && !knownEdges.current.has(edge.id),
        );
        for (const edge of born) knownEdges.current.add(edge.id);
        if (born.length > 0 && !prefersReduced()) {
          const ids = born.map((edge) => edge.id);
          setFreshEdges((current) => [...current.filter((id) => !ids.includes(id)), ...ids]);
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
      if (dotSignature !== edgeSignature.current + "|dots") {
        setDots(nextDots);
      }

      const extents = [...nodeRefs.current.values()].map(rectOf);
      const w = Math.ceil(Math.max(tree.clientWidth, ...extents.map((rect) => rect.x + rect.w)));
      const h = Math.ceil(Math.max(tree.clientHeight, ...extents.map((rect) => rect.y + rect.h)));
      const nextSize = `${w}:${h}`;
      if (nextSize !== sizeSignature.current) {
        sizeSignature.current = nextSize;
        setSize({ w, h });
      }
    };

    measureRef.current = measure;
    measure();
    kick(900 + Math.min(flattenDisplay(shownTree).length, 12) * STAGGER_MS);
    return () => {
      if (frame.current) {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
      }
    };
  }, [layoutKey, wide, root, companion, freshEdges.length, enterDelays]);

  // Cards that move glide from their old box; links are redrawn meanwhile by `kick`.
  useLayoutEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;
    const reduced = prefersReduced();
    const previous = flipState.current;
    const next = new Map<string, { x: number; y: number }>();
    let moved = false;
    for (const [id, element] of nodeRefs.current) {
      const position = offsetTo(element, tree);
      const before = previous.get(id);
      const distance = before
        ? Math.max(Math.abs(before.x - position.x), Math.abs(before.y - position.y))
        : 0;
      if (
        before &&
        distance > 0.5 &&
        !(performance.now() < heightUntil.current && distance < 40) &&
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
    flipState.current = next;
    if (moved) kick(460);
  });

  // `extra` grows or shrinks with a height transition (layout properties stay out of WAAPI).
  useLayoutEffect(() => {
    if (prefersReduced()) return;
    for (const element of extraRefs.current) {
      const parent = element.parentElement;
      if (!parent) continue;
      const height = element.offsetHeight;
      const previous = extraHeights.current.get(element);
      extraHeights.current.set(element, height);
      if (previous === undefined || Math.abs(previous - height) < 0.5) continue;
      heightUntil.current = performance.now() + 460;
      parent.style.transition = "none";
      parent.style.height = `${previous}px`;
      parent.style.overflow = "hidden";
      void parent.getBoundingClientRect();
      parent.style.transition = `height ${MOVE_MS}ms ${EASE}`;
      parent.style.height = `${height}px`;
      kick(460);
    }
  });

  useEffect(() => {
    const tree = treeRef.current;
    if (!tree) return;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(tree);
      setMetrics({
        w: tree.offsetWidth,
        card: Number.parseFloat(style.getPropertyValue("--ui-agtc-card-w")) || 216,
        indent: Number.parseFloat(style.getPropertyValue("--ui-agtc-indent")) || 32,
      });
      measureRef.current();
    });
    observer.observe(tree);
    return () => observer.disconnect();
  }, []);

  const renderCard = (node: DisplayNode, depth: number, companionCard = false) => {
    const agent = node.agent;
    const children = companionCard ? [] : (agent.children ?? []);
    const isFolded = folded.includes(agent.id);
    const isLeaving = node.leaving !== undefined;
    const branch = children.length > 0 ? branchCost(agent) : (agent.cost ?? 0);
    const until =
      agent.ended ??
      (agent.status === "running" || agent.status === "waiting" ? undefined : agent.started);
    const descendants = isFolded ? descendantsOf(agent).length - 1 : 0;
    const delay = isLeaving ? node.leaving : (enterDelays[agent.id] ?? 0);
    const tools = agent.tools ?? [];
    const shownTools = tools.length > 4 ? tools.slice(0, 3) : tools;
    const clickable = Boolean(onSelect) && !isLeaving;

    return (
      <div
        ref={(element) => setNode(agent.id, element)}
        className="ui-agtc__node"
        data-status={agent.status}
        data-depth={depth}
        data-leaving={isLeaving ? "" : undefined}
        aria-hidden={isLeaving ? true : undefined}
        data-clickable={onSelect ? "" : undefined}
        data-kept={retained?.has(agent.id) ? "" : undefined}
        aria-current={selected === agent.id ? "true" : undefined}
        tabIndex={clickable ? 0 : undefined}
        onClick={clickable ? () => pickCard(agent) : undefined}
        onKeyDown={clickable ? cardKey(agent) : undefined}
        style={{ animationDelay: `${delay}ms` }}
      >
        <div className="ui-agtc__top">
          <span className="ui-agtc__avatar" data-logo={agent.avatar ? "" : undefined}>
            {agent.avatar ?? initialsOf(agent.name)}
          </span>
          <span className="ui-agtc__who">
            <span className="ui-agtc__name" dir="auto" title={agent.name}>
              {agent.name}
            </span>
            {agent.model && (
              <span className="ui-agtc__model" title={agent.model}>
                {agent.model}
              </span>
            )}
          </span>
          <span className="ui-agtc__status" data-status={agent.status}>
            <StatusGlyph status={agent.status} />
            {STATUS_LABEL[agent.status]}
          </span>
        </div>
        {agent.task || tools.length > 0 ? (
          <p className="ui-agtc__task" dir="auto" title={agent.task}>
            {tools.length > 0 && (
              <span className="ui-agtc__tools" aria-hidden="true">
                {shownTools.map((tool, index) => (
                  // Tool marks are supplied nodes; the row shows at most three plus a counter.
                  // eslint-disable-next-line react/no-array-index-key
                  <span className="ui-agtc__tool" key={index}>
                    {tool}
                  </span>
                ))}
                {tools.length > 4 && (
                  <span className="ui-agtc__tool ui-agtc__tool--more">+{tools.length - 3}</span>
                )}
              </span>
            )}
            {agent.task}
          </p>
        ) : null}
        {agent.extra && (
          <div
            className="ui-agtc__extra"
            onTransitionEnd={(event) => {
              if (event.propertyName !== "height" || event.target !== event.currentTarget) return;
              const element = event.currentTarget;
              element.style.height = "";
              element.style.transition = "";
              element.style.overflow = "";
            }}
          >
            <div className="ui-agtc__extra-in" ref={setExtra}>
              {agent.extra}
            </div>
          </div>
        )}
        <div className="ui-agtc__meta">
          <span
            className="ui-agtc__cost"
            title={children.length > 0 ? "This branch, with its sub-agents" : undefined}
          >
            <span className="ui-agtc__amount" data-live={hasRunning(agent) ? "" : undefined}>
              {renderCost(branch)}
            </span>
            {agent.started ? (
              <span className="ui-agtc__time">
                {" · "}
                <Elapsed since={agent.started} until={until} now={now} />
              </span>
            ) : null}
          </span>
          {children.length > 0 && (
            <Button
              unstyled
              type="button"
              className="ui-agtc__fold"
              aria-expanded={!isFolded}
              aria-label={
                isFolded
                  ? `Show ${descendants} sub-agents of ${agent.name}`
                  : `Fold the sub-agents of ${agent.name}`
              }
              tabIndex={isLeaving ? -1 : undefined}
              onClick={(event) => {
                event.stopPropagation();
                toggle(agent.id);
              }}
            >
              {isFolded ? `+${descendants}` : children.length}
              <ChevronIcon />
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderHang = (node: DisplayNode, depth: number): ReactNode => (
    <div
      className="ui-agtc__hang"
      role="treeitem"
      aria-expanded={node.agent.children?.length ? !folded.includes(node.agent.id) : undefined}
      aria-label={`${node.agent.name}: ${STATUS_LABEL[node.agent.status]}`}
      style={depth === 1 ? withVars({ "--ui-agtc-col": Math.max(1, maxDepth(node)) }) : undefined}
      key={node.agent.id}
    >
      {renderCard(node, depth)}
      {node.kids.length > 0 && (
        <div className="ui-agtc__below" role="group">
          {node.kids.map((child) => renderHang(child, depth + 1))}
        </div>
      )}
    </div>
  );

  const actions: TreeResolveAction[] =
    drawer === "waiting" ? ["reject", "approve"] : ["dismiss", "retry"];
  const actionLabel: Record<TreeResolveAction, string> = {
    reject: "Reject",
    approve: "Approve",
    dismiss: "Dismiss",
    retry: "Retry",
  };

  return (
    <div
      className={cn("ui-agtc", className)}
      data-wide={wide ? "" : undefined}
      data-picking={retained ? "" : undefined}
    >
      <header className="ui-agtc__bar">
        <span className="ui-agtc__spark">
          <SparkIcon />
        </span>
        <span className="ui-agtc__title" dir="auto" title={title}>
          {title}
        </span>
        <Popover
          open={drawer !== null}
          onOpenChange={(open) => {
            if (!open) setDrawer(null);
          }}
        >
          <span className="ui-agtc__sum" aria-live="polite">
            <span>
              {allAgents.length === 1 ? "1 agent" : `${formatCount(allAgents.length)} agents`}
            </span>
            {runningCount > 0 && (
              <span className="ui-agtc__sum-run">{formatCount(runningCount)} running</span>
            )}
            {waitingCount > 0 && (
              <Button
                unstyled
                type="button"
                className="ui-agtc__sum-btn"
                data-kind="waiting"
                aria-expanded={drawer === "waiting"}
                aria-haspopup="dialog"
                onClick={() => setDrawer(drawer === "waiting" ? null : "waiting")}
              >
                <span className="ui-agtc__sum-wait">{formatCount(waitingCount)} needs you</span>
                <ChevronIcon />
              </Button>
            )}
            {failedCount > 0 && (
              <Button
                unstyled
                type="button"
                className="ui-agtc__sum-btn"
                data-kind="failed"
                aria-expanded={drawer === "failed"}
                aria-haspopup="dialog"
                onClick={() => setDrawer(drawer === "failed" ? null : "failed")}
              >
                <span className="ui-agtc__sum-fail">{formatCount(failedCount)} failed</span>
                <ChevronIcon />
              </Button>
            )}
            <span className="ui-agtc__sum-cost">
              <span className="ui-agtc__amount" data-live={runningCount > 0 ? "" : undefined}>
                {renderCost(totalCost)}
              </span>
            </span>
          </span>
          {drawer && pending.length > 0 && (
            <PopoverContent
              unstyled
              inline
              className="ui-agtc__pop"
              role="dialog"
              aria-label={drawer === "waiting" ? "Agents that need you" : "Agents that failed"}
              initialFocus=".ui-agtc__btn--primary"
              render={<div />}
            >
              {pending.map((agent, _index) => (
                <div className="ui-agtc__pop-item" key={agent.id}>
                  <span className="ui-agtc__pop-head">
                    <span className="ui-agtc__status" data-status={agent.status}>
                      <StatusGlyph status={agent.status} />
                    </span>
                    <span className="ui-agtc__pop-name" dir="auto">
                      {agent.name}
                    </span>
                    <span className="ui-agtc__pop-task" dir="auto">
                      {agent.task}
                    </span>
                  </span>
                  {(drawer === "waiting" ? agent.ask : agent.error) && (
                    <span className="ui-agtc__pop-text" dir="auto">
                      {drawer === "waiting" ? agent.ask : agent.error}
                    </span>
                  )}
                  <span className="ui-agtc__pop-actions">
                    {actions.map((action, actionIndex) => (
                      <Button
                        unstyled
                        type="button"
                        className={cn("ui-agtc__btn", actionIndex === 1 && "ui-agtc__btn--primary")}
                        key={action}
                        onClick={() => resolve(agent, action)}
                      >
                        {actionLabel[action]}
                      </Button>
                    ))}
                  </span>
                </div>
              ))}
            </PopoverContent>
          )}
        </Popover>
      </header>
      {top && <div className="ui-agtc__lead">{top}</div>}
      <div
        className="ui-agtc__tree"
        ref={treeRef}
        role="tree"
        aria-label={title}
        style={withVars({ "--ui-agtc-depth": maxDepth(shownTree) })}
      >
        <svg className="ui-agtc__links" width={size.w} height={size.h} aria-hidden="true">
          {edges.map((edge) => (
            <g
              key={edge.id}
              data-dashed={edge.dashed ? "" : undefined}
              data-muted={edge.muted ? "" : undefined}
              data-fresh={freshEdges.includes(edge.id) ? "" : undefined}
              data-leaving={edge.leaving === undefined ? undefined : ""}
            >
              <path
                className="ui-agtc__link"
                d={edge.d}
                pathLength={edge.dashed ? undefined : 1}
                style={{
                  animationDelay: `${edge.leaving === undefined ? Math.max(0, edge.enter - 160) : edge.leaving}ms`,
                }}
              />
            </g>
          ))}
        </svg>
        <div
          className="ui-agtc__root"
          data-beside={companion ? "" : undefined}
          role="treeitem"
          aria-expanded={root.children?.length ? !folded.includes(root.id) : undefined}
          aria-label={`${root.name}: ${STATUS_LABEL[root.status]}`}
        >
          {renderCard(shownTree, 0)}
          {companion && (
            <div
              className="ui-agtc__beside"
              role="treeitem"
              aria-label={`${companion.name}: ${STATUS_LABEL[companion.status]}, beside ${root.name}`}
            >
              {renderCard({ agent: companion, kids: [] }, 0, true)}
            </div>
          )}
        </div>
        {shownTree.kids.length > 0 && (
          <div className="ui-agtc__level" role="group">
            {shownTree.kids.map((child) => renderHang(child, 1))}
          </div>
        )}
        <svg
          className="ui-agtc__links ui-agtc__dots"
          width={size.w}
          height={size.h}
          aria-hidden="true"
        >
          {dots.map((dot) => (
            <circle
              key={dot.key}
              className="ui-agtc__dot"
              cx={dot.x}
              cy={dot.y}
              r={3.25}
              data-muted={dot.muted ? "" : undefined}
              data-leaving={dot.leaving === undefined ? undefined : ""}
              style={dot.leaving === undefined ? undefined : { animationDelay: `${dot.leaving}ms` }}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
