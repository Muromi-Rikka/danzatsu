import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-tree/agent-tree.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";

export type TreeAgentStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

export interface TreeAgent {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: JSX.Element;
  tools?: JSX.Element[];
  status: TreeAgentStatus;
  ask?: string;
  error?: string;
  cost?: number;
  started?: number;
  ended?: number;
  extra?: JSX.Element;
  children?: TreeAgent[];
}

export type TreeResolveAction = "approve" | "reject" | "retry" | "dismiss";

export interface AgentTreeProps {
  root: TreeAgent;
  companion?: TreeAgent;
  top?: JSX.Element;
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

const WAITING_ACTIONS: TreeResolveAction[] = ["reject", "approve"];
const FAILED_ACTIONS: TreeResolveAction[] = ["dismiss", "retry"];

const ACTION_LABEL: Record<TreeResolveAction, string> = {
  reject: "Reject",
  approve: "Approve",
  dismiss: "Dismiss",
  retry: "Retry",
};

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

function SparkIcon(): JSX.Element {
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

function ChevronIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function StatusGlyph(props: { status: TreeAgentStatus }): JSX.Element {
  return (
    <Switch>
      <Match when={props.status === "running"}>
        <svg
          class="ui-agtc__spin"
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
            stroke-opacity="0.25"
            stroke-width="2.5"
          />
          <path
            d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="2.5"
          />
        </svg>
      </Match>
      <Match when={props.status === "done"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 14L8.5 17.5L19 6.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2.4"
          />
        </svg>
      </Match>
      <Match when={props.status === "failed"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
          />
          <path d="M12 9V13" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" />
          <path d="M12 16.8V17" stroke="currentColor" stroke-linecap="round" stroke-width="2.6" />
        </svg>
      </Match>
      <Match when={props.status === "waiting"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
            stroke="currentColor"
            stroke-width="2"
          />
          <path
            d="M12 7.5V12L14.5 14.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
          />
        </svg>
      </Match>
      <Match when={props.status === "stopped"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="6"
            y="6"
            width="12"
            height="12"
            rx="2.5"
            stroke="currentColor"
            stroke-width="2.2"
          />
        </svg>
      </Match>
      <Match when={true}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        </svg>
      </Match>
    </Switch>
  );
}

function Elapsed(props: { since: number; until?: number; now?: number }): JSX.Element {
  const tick = useNow(
    () => props.until === undefined && props.now === undefined,
    () => props.now,
  );
  return <>{formatDuration((props.until ?? props.now ?? tick()) - props.since)}</>;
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

export function AgentTree(props: AgentTreeProps): JSX.Element {
  const title = (): string => (props.title === undefined ? "Agents" : props.title);
  const renderCost = (amount: number): string =>
    props.renderCost === undefined ? costText(amount) : props.renderCost(amount);

  const [folded, setFolded] = useChange<string[]>(
    () => props.collapsed,
    untrack(() => (props.defaultCollapsed === undefined ? NO_COLLAPSED : props.defaultCollapsed)),
    (next) => props.onCollapsedChange?.(next),
  );
  const [drawer, setDrawer] = createSignal<DrawerKind | null>(null);
  const [metrics, setMetrics] = createSignal<{ w: number; card: number; indent: number } | null>(
    null,
  );
  const [edges, setEdges] = createSignal<Edge[]>([]);
  const [dots, setDots] = createSignal<Dot[]>([]);
  const [size, setSize] = createSignal({ w: 0, h: 0 });
  const [leaving, setLeaving] = createSignal<LeavingEntry[]>([]);
  const [freshEdges, setFreshEdges] = createSignal<string[]>([]);
  const [enterDelays, setEnterDelays] = createSignal<Record<string, number>>(
    untrack(() => {
      const record: Record<string, number> = {};
      let index = 0;
      const tree = buildDisplay(props.root, folded());
      for (const node of flattenDisplay(tree)) {
        record[node.agent.id] =
          node.agent.id === props.root.id ? 0 : 200 + Math.min(index, 12) * STAGGER_MS;
        index += 1;
      }
      return record;
    }),
  );

  let tree: HTMLDivElement | undefined;
  const nodeRefs = new Map<string, HTMLElement>();
  const extraRefs = new Set<HTMLElement>();
  const flipState = new Map<string, { x: number; y: number }>();
  let previousDisplay: DisplayNode | null = null;
  let enterCounter = 0;
  let firstRender = true;
  let heightUntil = 0;
  let settleUntil = 0;
  let frame = 0;
  let measureRef: () => void = () => {};
  let edgeSignature = "";
  let sizeSignature = "";
  const knownEdges = new Set<string>();
  const extraHeights = new WeakMap<HTMLElement, number>();

  const displayTree = createMemo(() => buildDisplay(props.root, folded()));
  const shownTree = createMemo(() => insertLeaving(displayTree(), leaving()));
  const shownNodes = createMemo(() => flattenDisplay(shownTree()));
  const allAgents = createMemo(() => {
    const out = collectAgents(props.root);
    if (props.companion) collectAgents(props.companion, out);
    return out;
  });
  const totalCost = createMemo(() => branchCost(props.root));
  const counts = createMemo(() => {
    const items = allAgents();
    return {
      running: items.filter((agent) => agent.status === "running").length,
      waiting: items.filter((agent) => agent.status === "waiting").length,
      failed: items.filter((agent) => agent.status === "failed").length,
    };
  });
  const pickedAgent = createMemo(() => {
    const selected = props.selected;
    return selected && selected !== props.root.id
      ? allAgents().find((agent) => agent.id === selected)
      : undefined;
  });
  const retained = createMemo(() => {
    const agent = pickedAgent();
    return agent ? new Set(descendantsOf(agent).map((entry) => entry.id)) : null;
  });
  const pending = createMemo(() => {
    const kind = drawer();
    return kind ? allAgents().filter((agent) => agent.status === kind) : [];
  });
  const wide = createMemo(() => {
    const m = metrics();
    if (!m) return true;
    return (
      m.w >=
      Math.max(
        560,
        shownTree().kids.reduce(
          (sum, child) => sum + m.card + m.indent * Math.max(1, maxDepth(child)),
          0,
        ) +
          Math.max(0, shownTree().kids.length - 1) * 8,
      )
    );
  });
  const companionNode = createMemo<DisplayNode | undefined>(() => {
    const agent = props.companion;
    return agent ? { agent, kids: [] } : undefined;
  });
  const layoutKey = createMemo(() =>
    JSON.stringify([
      wide(),
      folded(),
      shownNodes().map((node) => [
        node.agent.id,
        node.agent.status,
        node.leaving,
        node.kids.map((child) => child.agent.id),
      ]),
      props.companion ? [props.companion.id, props.companion.status] : null,
    ]),
  );

  function kick(duration: number): void {
    settleUntil = Math.max(settleUntil, performance.now() + duration);
    if (frame || typeof requestAnimationFrame !== "function") return;
    const loop = () => {
      measureRef();
      frame = performance.now() < settleUntil ? requestAnimationFrame(loop) : 0;
    };
    frame = requestAnimationFrame(loop);
  }

  function toggle(id: string): void {
    const current = folded();
    setFolded(current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function resolve(agent: TreeAgent, action: TreeResolveAction): void {
    props.onResolve?.(agent, action);
    if (pending().length <= 1) setDrawer(() => null);
  }

  function pickCard(agent: TreeAgent): void {
    props.onSelect?.(agent);
  }

  onSettled(() => () => {
    if (frame) cancelAnimationFrame(frame);
  });

  // Enter delays are assigned before the next paint so the rise animation keeps its beat.
  createEffect(
    () => [layoutKey(), shownNodes(), enterDelays(), props.root] as const,
    ([, nodes, current, rootAgent]) => {
      const ids = nodes.map((node) => node.agent.id);
      const next: Record<string, number> = {};
      let changed = false;
      for (const id of ids) {
        const known = current[id];
        if (known !== undefined) {
          next[id] = known;
        } else {
          next[id] =
            id === rootAgent.id
              ? 0
              : (firstRender ? 200 : 160) + Math.min(enterCounter++, 12) * STAGGER_MS;
          changed = true;
        }
      }
      for (const id of Object.keys(current)) {
        if (!ids.includes(id)) changed = true;
      }
      firstRender = false;
      if (changed) setEnterDelays(() => next);
    },
  );

  // Folding a branch leaves its cards behind for one staggered fade.
  createEffect(
    () => [layoutKey(), displayTree(), props.root, props.companion] as const,
    ([, treeNode, rootAgent]) => {
      const previous = previousDisplay;
      previousDisplay = treeNode;
      if (!previous || prefersReduced()) return;
      const visible = new Set(flattenDisplay(treeNode).map((node) => node.agent.id));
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
        .filter((entry) => visible.has(entry.parent) || entry.parent === rootAgent.id)
        .map((entry) => ({
          shown: shift(entry.shown, delays),
          parent: entry.parent,
          index: entry.index,
        }));
      if (stamped.length === 0) return;
      const ids = new Set(stamped.map((entry) => entry.shown.agent.id));
      setLeaving((current) => [
        ...current.filter((entry) => !ids.has(entry.shown.agent.id)),
        ...stamped,
      ]);
      const span = LEAVE_MS + (faded.length - 1) * STAGGER_MS;
      kick(span + MOVE_MS + 60);
    },
  );

  createEffect(
    () => [leaving()] as const,
    ([entries]) => {
      if (entries.length === 0) return undefined;
      const span = LEAVE_MS + Math.max(...entries.map((entry) => entry.shown.leaving ?? 0));
      const timer = window.setTimeout(() => setLeaving(() => []), span + 30);
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => [freshEdges()] as const,
    ([fresh]) => {
      if (fresh.length === 0) return undefined;
      const timer = window.setTimeout(() => setFreshEdges(() => []), 1800);
      return () => window.clearTimeout(timer);
    },
  );

  // Geometry, measured every frame while something moves so the links follow.
  createEffect(
    () =>
      [
        layoutKey(),
        wide(),
        props.root,
        props.companion,
        freshEdges().length,
        enterDelays(),
        shownTree(),
        shownNodes(),
      ] as const,
    ([, isWide, rootAgent, companionAgent, , delays, shown, shownList]) => {
      if (!tree) return;
      const container = tree;
      const measure = () => {
        const box = container.getBoundingClientRect();
        const scale = container.offsetWidth ? box.width / container.offsetWidth : 1;
        const rectOf = (element: HTMLElement) => {
          const rect = element.getBoundingClientRect();
          return {
            x: (rect.left - box.left) / scale,
            y: (rect.top - box.top) / scale,
            w: rect.width / scale,
            h: rect.height / scale,
          };
        };
        const level = container.querySelector(":scope > .ui-agtc__level");
        const levelTop = level instanceof HTMLElement ? rectOf(level).y : null;
        const companionElement = companionAgent ? nodeRefs.get(companionAgent.id) : undefined;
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
            const enter = delays[child.agent.id] ?? 0;
            const edge: Edge = {
              id: `${node.agent.id}>${child.agent.id}`,
              d: "",
              dot: [0, 0],
              muted,
              leaving: child.leaving,
              enter,
            };
            if (isWide && depth === 0) {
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
        walk(shown, 0);

        const rootElement = nodeRefs.get(rootAgent.id);
        if (rootElement && companionElement && companionAgent) {
          const from = rectOf(rootElement);
          const to = rectOf(companionElement);
          const muted = companionAgent.status === "queued" || companionAgent.status === "stopped";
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
        if (signature !== edgeSignature) {
          edgeSignature = signature;
          setEdges(nextEdges);

          const born = nextEdges.filter(
            (edge) => edge.leaving === undefined && !knownEdges.has(edge.id),
          );
          for (const edge of born) knownEdges.add(edge.id);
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
        if (dotSignature !== `${edgeSignature}|dots`) {
          setDots(nextDots);
        }

        const extents = [...nodeRefs.values()].map(rectOf);
        const w = Math.ceil(
          Math.max(container.clientWidth, ...extents.map((rect) => rect.x + rect.w)),
        );
        const h = Math.ceil(
          Math.max(container.clientHeight, ...extents.map((rect) => rect.y + rect.h)),
        );
        const nextSize = `${w}:${h}`;
        if (nextSize !== sizeSignature) {
          sizeSignature = nextSize;
          setSize({ w, h });
        }
      };

      measureRef = measure;
      measure();
      kick(900 + Math.min(shownList.length, 12) * STAGGER_MS);
      return () => {
        if (frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      };
    },
  );

  // Cards that move glide from their old box; links are redrawn meanwhile by `kick`.
  createEffect(
    () => [layoutKey(), shownNodes()] as const,
    () => {
      if (!tree) return;
      const container = tree;
      const reduced = prefersReduced();
      const previous = flipState;
      const next = new Map<string, { x: number; y: number }>();
      let moved = false;
      for (const [id, element] of nodeRefs) {
        const position = offsetTo(element, container);
        const before = previous.get(id);
        const distance = before
          ? Math.max(Math.abs(before.x - position.x), Math.abs(before.y - position.y))
          : 0;
        if (
          before &&
          distance > 0.5 &&
          !(performance.now() < heightUntil && distance < 40) &&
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
    },
  );

  // `extra` grows or shrinks with a height transition (layout properties stay out of WAAPI).
  createEffect(
    () => [layoutKey()] as const,
    () => {
      if (prefersReduced()) return;
      for (const element of extraRefs) {
        const parent = element.parentElement;
        if (!parent) continue;
        const height = element.offsetHeight;
        const previous = extraHeights.get(element);
        extraHeights.set(element, height);
        if (previous === undefined || Math.abs(previous - height) < 0.5) continue;
        heightUntil = performance.now() + 460;
        parent.style.transition = "none";
        parent.style.height = `${previous}px`;
        parent.style.overflow = "hidden";
        void parent.getBoundingClientRect();
        parent.style.transition = `height ${MOVE_MS}ms ${EASE}`;
        parent.style.height = `${height}px`;
        kick(460);
      }
    },
  );

  onSettled(() => {
    if (!tree) return undefined;
    const container = tree;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(container);
      setMetrics({
        w: container.offsetWidth,
        card: Number.parseFloat(style.getPropertyValue("--ui-agtc-card-w")) || 216,
        indent: Number.parseFloat(style.getPropertyValue("--ui-agtc-indent")) || 32,
      });
      measureRef();
    });
    observer.observe(container);
    return () => observer.disconnect();
  });

  function Card(card: {
    node: Accessor<DisplayNode>;
    depth: number;
    companionCard?: boolean;
  }): JSX.Element {
    const agent = (): TreeAgent => card.node().agent;
    const children = (): TreeAgent[] => (card.companionCard ? [] : (agent().children ?? []));
    const isFolded = (): boolean => folded().includes(agent().id);
    const isLeaving = (): boolean => card.node().leaving !== undefined;
    const branch = (): number =>
      children().length > 0 ? branchCost(agent()) : (agent().cost ?? 0);
    const until = (): number | undefined =>
      agent().ended ??
      (agent().status === "running" || agent().status === "waiting" ? undefined : agent().started);
    const descendants = (): number => (isFolded() ? descendantsOf(agent()).length - 1 : 0);
    const delay = (): number =>
      isLeaving() ? (card.node().leaving ?? 0) : (enterDelays()[agent().id] ?? 0);
    const tools = (): JSX.Element[] => agent().tools ?? [];
    const shownTools = (): JSX.Element[] => (tools().length > 4 ? tools().slice(0, 3) : tools());
    const clickable = (): boolean => Boolean(props.onSelect) && !isLeaving();
    let nodeId = "";
    const registerNode = (element: HTMLElement) => {
      nodeId = agent().id;
      nodeRefs.set(nodeId, element);
    };
    onSettled(() => () => {
      if (nodeId) nodeRefs.delete(nodeId);
    });
    const keyboardPick = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
      if (!clickable() || event.target !== event.currentTarget) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      pickCard(agent());
    };

    return (
      <div
        ref={registerNode}
        class="ui-agtc__node"
        data-status={agent().status}
        data-depth={card.depth}
        data-leaving={isLeaving() ? "" : undefined}
        aria-hidden={isLeaving() ? "true" : undefined}
        data-clickable={props.onSelect ? "" : undefined}
        data-kept={retained()?.has(agent().id) ? "" : undefined}
        aria-current={props.selected === agent().id ? "true" : undefined}
        tabindex={clickable() ? 0 : undefined}
        onClick={() => {
          if (clickable()) pickCard(agent());
        }}
        onKeyDown={keyboardPick}
        style={{ "animation-delay": `${delay()}ms` }}
      >
        <div class="ui-agtc__top">
          <span class="ui-agtc__avatar" data-logo={agent().avatar ? "" : undefined}>
            {agent().avatar ?? initialsOf(agent().name)}
          </span>
          <span class="ui-agtc__who">
            <span class="ui-agtc__name" dir="auto" title={agent().name}>
              {agent().name}
            </span>
            {agent().model && (
              <span class="ui-agtc__model" title={agent().model}>
                {agent().model}
              </span>
            )}
          </span>
          <span class="ui-agtc__status" data-status={agent().status}>
            <StatusGlyph status={agent().status} />
            {STATUS_LABEL[agent().status]}
          </span>
        </div>
        {agent().task || tools().length > 0 ? (
          <p class="ui-agtc__task" dir="auto" title={agent().task}>
            {tools().length > 0 && (
              <span class="ui-agtc__tools" aria-hidden="true">
                <For each={shownTools()}>{(tool) => <span class="ui-agtc__tool">{tool}</span>}</For>
                {tools().length > 4 && (
                  <span class="ui-agtc__tool ui-agtc__tool--more">+{tools().length - 3}</span>
                )}
              </span>
            )}
            {agent().task}
          </p>
        ) : null}
        {agent().extra && (
          <div
            class="ui-agtc__extra"
            onTransitionEnd={(event: TransitionEvent & { currentTarget: HTMLDivElement }) => {
              if (event.propertyName !== "height" || event.target !== event.currentTarget) return;
              const element = event.currentTarget;
              element.style.height = "";
              element.style.transition = "";
              element.style.overflow = "";
            }}
          >
            <div
              class="ui-agtc__extra-in"
              ref={(element) => {
                extraRefs.add(element);
              }}
            >
              {agent().extra}
            </div>
          </div>
        )}
        <div class="ui-agtc__meta">
          <span
            class="ui-agtc__cost"
            title={children().length > 0 ? "This branch, with its sub-agents" : undefined}
          >
            <span class="ui-agtc__amount" data-live={hasRunning(agent()) ? "" : undefined}>
              {renderCost(branch())}
            </span>
            {agent().started ? (
              <span class="ui-agtc__time">
                {" · "}
                <Elapsed since={agent().started!} until={until()} now={props.now} />
              </span>
            ) : null}
          </span>
          {children().length > 0 && (
            <Button
              unstyled
              type="button"
              class="ui-agtc__fold"
              aria-expanded={!isFolded() ? "true" : "false"}
              aria-label={
                isFolded()
                  ? `Show ${descendants()} sub-agents of ${agent().name}`
                  : `Fold the sub-agents of ${agent().name}`
              }
              tabindex={isLeaving() ? -1 : undefined}
              onClick={(event) => {
                event.stopPropagation();
                toggle(agent().id);
              }}
            >
              {isFolded() ? `+${descendants()}` : children().length}
              <ChevronIcon />
            </Button>
          )}
        </div>
      </div>
    );
  }

  function Hang(hang: { node: Accessor<DisplayNode>; depth: number }): JSX.Element {
    return (
      <div
        class="ui-agtc__hang"
        role="treeitem"
        aria-expanded={
          hang.node().agent.children?.length
            ? folded().includes(hang.node().agent.id)
              ? "false"
              : "true"
            : undefined
        }
        aria-label={`${hang.node().agent.name}: ${STATUS_LABEL[hang.node().agent.status]}`}
        style={
          hang.depth === 1
            ? withVars({ "--ui-agtc-col": Math.max(1, maxDepth(hang.node())) })
            : undefined
        }
      >
        <Card node={hang.node} depth={hang.depth} />
        {hang.node().kids.length > 0 && (
          <div class="ui-agtc__below" role="group">
            <For each={hang.node().kids} keyed={(child) => child.agent.id}>
              {(child) => <Hang node={child} depth={hang.depth + 1} />}
            </For>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      class={cn("ui-agtc", props.className)}
      data-wide={wide() ? "" : undefined}
      data-picking={retained() ? "" : undefined}
    >
      <header class="ui-agtc__bar">
        <span class="ui-agtc__spark">
          <SparkIcon />
        </span>
        <span class="ui-agtc__title" dir="auto" title={title()}>
          {title()}
        </span>
        <span class="ui-agtc__sum" aria-live="polite">
          <span>
            {allAgents().length === 1 ? "1 agent" : `${formatCount(allAgents().length)} agents`}
          </span>
          {counts().running > 0 && (
            <span class="ui-agtc__sum-run">{formatCount(counts().running)} running</span>
          )}
          {counts().waiting > 0 && (
            <Button
              unstyled
              type="button"
              class="ui-agtc__sum-btn"
              data-kind="waiting"
              aria-expanded={drawer() === "waiting" ? "true" : "false"}
              aria-haspopup="dialog"
              onClick={() => setDrawer(drawer() === "waiting" ? null : "waiting")}
            >
              <span class="ui-agtc__sum-wait">{formatCount(counts().waiting)} needs you</span>
              <ChevronIcon />
            </Button>
          )}
          {counts().failed > 0 && (
            <Button
              unstyled
              type="button"
              class="ui-agtc__sum-btn"
              data-kind="failed"
              aria-expanded={drawer() === "failed" ? "true" : "false"}
              aria-haspopup="dialog"
              onClick={() => setDrawer(drawer() === "failed" ? null : "failed")}
            >
              <span class="ui-agtc__sum-fail">{formatCount(counts().failed)} failed</span>
              <ChevronIcon />
            </Button>
          )}
          <span class="ui-agtc__sum-cost">
            <span class="ui-agtc__amount" data-live={counts().running > 0 ? "" : undefined}>
              {renderCost(totalCost())}
            </span>
          </span>
        </span>
        <Popover
          open={drawer() !== null}
          onOpenChange={(open) => {
            if (!open) setDrawer(() => null);
          }}
        >
          {drawer() && pending().length > 0 && (
            <PopoverContent
              unstyled
              inline
              class="ui-agtc__pop"
              role="dialog"
              aria-label={drawer() === "waiting" ? "Agents that need you" : "Agents that failed"}
              initialFocus=".ui-agtc__btn--primary"
              render={(partProps) => <div {...partProps} />}
            >
              <For each={pending()} keyed={(agent) => agent.id}>
                {(_agent) => (
                  <div class="ui-agtc__pop-item">
                    <span class="ui-agtc__pop-head">
                      <span class="ui-agtc__status" data-status={_agent().status}>
                        <StatusGlyph status={_agent().status} />
                      </span>
                      <span class="ui-agtc__pop-name" dir="auto">
                        {_agent().name}
                      </span>
                      <span class="ui-agtc__pop-task" dir="auto">
                        {_agent().task}
                      </span>
                    </span>
                    {(drawer() === "waiting" ? _agent().ask : _agent().error) && (
                      <span class="ui-agtc__pop-text" dir="auto">
                        {drawer() === "waiting" ? _agent().ask : _agent().error}
                      </span>
                    )}
                    <span class="ui-agtc__pop-actions">
                      <For each={drawer() === "waiting" ? WAITING_ACTIONS : FAILED_ACTIONS}>
                        {(action, actionIndex) => (
                          <Button
                            unstyled
                            type="button"
                            class={cn(
                              "ui-agtc__btn",
                              actionIndex() === 1 && "ui-agtc__btn--primary",
                            )}
                            onClick={() => resolve(_agent(), action)}
                          >
                            {ACTION_LABEL[action]}
                          </Button>
                        )}
                      </For>
                    </span>
                  </div>
                )}
              </For>
            </PopoverContent>
          )}
        </Popover>
      </header>
      {props.top && <div class="ui-agtc__lead">{props.top}</div>}
      <div
        class="ui-agtc__tree"
        ref={(element) => {
          tree = element;
        }}
        role="tree"
        aria-label={title()}
        style={withVars({ "--ui-agtc-depth": maxDepth(shownTree()) })}
      >
        <svg class="ui-agtc__links" width={size().w} height={size().h} aria-hidden="true">
          <For each={edges()} keyed={(edge) => edge.id}>
            {(edge) => (
              <g
                data-dashed={edge().dashed ? "" : undefined}
                data-muted={edge().muted ? "" : undefined}
                data-fresh={freshEdges().includes(edge().id) ? "" : undefined}
                data-leaving={edge().leaving === undefined ? undefined : ""}
              >
                <path
                  class="ui-agtc__link"
                  d={edge().d}
                  pathLength={edge().dashed ? undefined : 1}
                  style={{
                    "animation-delay": `${
                      edge().leaving === undefined
                        ? Math.max(0, edge().enter - 160)
                        : edge().leaving
                    }ms`,
                  }}
                />
              </g>
            )}
          </For>
        </svg>
        <div
          class="ui-agtc__root"
          data-beside={props.companion ? "" : undefined}
          role="treeitem"
          aria-expanded={
            props.root.children?.length
              ? folded().includes(props.root.id)
                ? "false"
                : "true"
              : undefined
          }
          aria-label={`${props.root.name}: ${STATUS_LABEL[props.root.status]}`}
        >
          <Card node={shownTree} depth={0} />
          <Show when={props.companion}>
            <div
              class="ui-agtc__beside"
              role="treeitem"
              aria-label={`${props.companion!.name}: ${STATUS_LABEL[props.companion!.status]}, beside ${props.root.name}`}
            >
              <Card
                node={() => companionNode() ?? { agent: props.companion!, kids: [] }}
                depth={0}
                companionCard
              />
            </div>
          </Show>
        </div>
        {shownTree().kids.length > 0 && (
          <div class="ui-agtc__level" role="group">
            <For each={shownTree().kids} keyed={(child) => child.agent.id}>
              {(child) => <Hang node={child} depth={1} />}
            </For>
          </div>
        )}
        <svg
          class="ui-agtc__links ui-agtc__dots"
          width={size().w}
          height={size().h}
          aria-hidden="true"
        >
          <For each={dots()} keyed={(dot) => dot.key}>
            {(dot) => (
              <circle
                class="ui-agtc__dot"
                cx={dot().x}
                cy={dot().y}
                r={3.25}
                data-muted={dot().muted ? "" : undefined}
                data-leaving={dot().leaving === undefined ? undefined : ""}
                style={
                  dot().leaving === undefined
                    ? undefined
                    : { "animation-delay": `${dot().leaving}ms` }
                }
              />
            )}
          </For>
        </svg>
      </div>
    </div>
  );
}
