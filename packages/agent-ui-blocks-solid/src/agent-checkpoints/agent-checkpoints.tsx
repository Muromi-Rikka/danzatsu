import {
  For,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-checkpoints/agent-checkpoints.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type CheckpointStatus = "running" | "done" | "failed" | "stopped";

export interface Checkpoint {
  id: string;
  title: string;
  icon?: JSX.Element;
  parent?: string;
  status?: CheckpointStatus;
  at?: number;
  files?: number;
  cost?: number;
}

export interface AgentCheckpointsProps {
  checkpoints: Checkpoint[];
  head?: string;
  onRewind?: (checkpoint: Checkpoint) => void;
  task?: string;
  renderTime?: (ms: number) => string;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

export interface LaneMap {
  lanes: Map<string, number>;
  laneCount: number;
}

interface LayoutNode {
  cp: Checkpoint;
  row: number;
  lane: number;
  from?: number;
  fromLane?: number;
  attempt?: number;
}

const finite = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** Lanes come from parent links alone: the first child keeps its parent's lane, every later child opens a new attempt. */
function nodesOf(checkpoints: Checkpoint[]): LayoutNode[] {
  const firstIndex = new Map<string, number>();
  checkpoints.forEach((checkpoint, index) => {
    if (!firstIndex.has(checkpoint.id)) firstIndex.set(checkpoint.id, index);
  });

  const lastRowOfLane: number[] = [];
  const closed = new Set<string>();
  const nodes: LayoutNode[] = [];
  let branches = 1;

  const freeLaneAfter = (row: number) => {
    let lane = 0;
    while ((lastRowOfLane[lane] ?? -1) >= row) lane += 1;
    return lane;
  };

  checkpoints.forEach((cp, row) => {
    const parentIndex = cp.parent === undefined ? undefined : firstIndex.get(cp.parent);
    const parent = parentIndex !== undefined && parentIndex < row ? nodes[parentIndex] : undefined;
    let lane: number;
    let branch: number | undefined;
    if (parent && !closed.has(parent.cp.id) && lastRowOfLane[parent.lane] === parent.row) {
      lane = parent.lane;
    } else {
      lane = freeLaneAfter(parent ? parent.row : row);
      if (row > 0) branch = branches += 1;
    }
    if (parent) closed.add(parent.cp.id);
    lastRowOfLane[lane] = row;
    nodes.push({ cp, row, lane, from: parent?.row, fromLane: parent?.lane, attempt: branch });
  });

  return nodes;
}

export function lanesOf(checkpoints: Checkpoint[]): LaneMap {
  const nodes = nodesOf(checkpoints);
  const lanes = new Map<string, number>();
  for (const node of nodes) lanes.set(node.cp.id, node.lane);
  return { lanes, laneCount: Math.max(1, ...nodes.map((node) => node.lane + 1)) };
}

export function pathTo(headId: string | undefined, checkpoints: Checkpoint[]): string[] {
  const nodes = nodesOf(checkpoints);
  let cursor =
    (headId === undefined ? undefined : nodes.find((node) => node.cp.id === headId)) ??
    nodes.at(-1);
  const out: string[] = [];
  const guard = new Set<number>();
  while (cursor && !guard.has(cursor.row)) {
    guard.add(cursor.row);
    out.push(cursor.cp.id);
    cursor = cursor.from === undefined ? undefined : nodes[cursor.from];
  }
  return out;
}

/** Row height, the x of the first lane's dot and the step between lanes come from the rail's own drawing. */
const ROW_HEIGHT = 30;
const LANE_STEP = 14;
const DOT_X = 22;
const DOT_RADIUS = 4.5;
const TAIL_RADIUS = 3.5;
const LIST_PAD = 10;
const GUTTER_GAP = 16;
const MAX_HEIGHT = 420;

const dotX = (lane: number) => DOT_X + lane * LANE_STEP;
const dotY = (row: number) => row * ROW_HEIGHT + ROW_HEIGHT / 2;

const pad2 = (value: number) => String(value).padStart(2, "0");

const clockFormat = (totalSeconds: number) => {
  const total = Math.max(0, Math.round(totalSeconds));
  return total >= 3600
    ? `${Math.floor(total / 3600)}:${pad2(Math.floor((total % 3600) / 60))}:${pad2(total % 60)}`
    : `${Math.floor(total / 60)}:${pad2(total % 60)}`;
};

const defaultRenderTime = (ms: number) => clockFormat(ms / 1000);

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const defaultRenderCost = (amount: number) =>
  amount !== 0 && Math.abs(amount) < 0.005
    ? `${amount < 0 ? "-" : ""}<$0.01`
    : currency.format(amount);

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function MarkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5 2.5v11"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        opacity="0.45"
      />
      <path
        d="M5 8c0 2 1.6 2.6 3.2 2.6H9"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        opacity="0.45"
      />
      <circle cx="5" cy="5" r="2.25" fill="currentColor" />
      <circle cx="11.25" cy="10.6" r="2.25" fill="currentColor" />
    </svg>
  );
}

function FilesIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z"
        fill="currentColor"
      />
      <path
        d="M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z"
        fill="currentColor"
        opacity="0.45"
      />
    </svg>
  );
}

function RewindIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.6 3.6A4 4 0 1 1 2 6.4"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
      />
      <path
        d="M2.2 1.6v2.4h2.4"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

export function AgentCheckpoints(props: AgentCheckpointsProps) {
  const normalized = createMemo<Checkpoint[]>(() =>
    props.checkpoints.map((checkpoint) => ({
      id: checkpoint.id,
      title: checkpoint.title,
      icon: checkpoint.icon,
      parent: checkpoint.parent,
      status: checkpoint.status,
      at: finite(checkpoint.at),
      files: finite(checkpoint.files),
      cost: finite(checkpoint.cost),
    })),
  );
  const nodes = createMemo<LayoutNode[]>(() => nodesOf(normalized()));
  const byId = createMemo(() => new Map(nodes().map((node) => [node.cp.id, node])));
  const headNode = createMemo<LayoutNode | undefined>(
    () => (props.head === undefined ? undefined : byId().get(props.head)) ?? nodes().at(-1),
  );
  const pathRows = createMemo(() => {
    const rows = new Set<number>();
    let cursor = headNode();
    while (cursor) {
      rows.add(cursor.row);
      cursor = cursor.from === undefined ? undefined : nodes()[cursor.from];
    }
    return rows;
  });
  const lanes = createMemo(() => Math.max(1, ...nodes().map((node) => node.lane + 1)));
  const attempts = createMemo(
    () => 1 + nodes().filter((node) => node.attempt !== undefined).length,
  );
  const hasCost = createMemo(() =>
    normalized().some((checkpoint) => checkpoint.cost !== undefined),
  );
  const totalCost = createMemo(() =>
    normalized().reduce((sum, checkpoint) => sum + (checkpoint.cost ?? 0), 0),
  );

  const id = createUniqueId();
  const prefix = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const glintId = `ui-ackc-${prefix}-glint`;
  let listEl: HTMLOListElement | undefined;
  const [focusId, setFocusId] = createSignal<string | null>(null);
  const activeId = createMemo<string | undefined>(() => {
    const focused = focusId();
    return focused !== null && byId().has(focused) ? focused : headNode()?.cp.id;
  });

  const gutter = createMemo(() => dotX(lanes() - 1) + GUTTER_GAP);
  const railWidth = createMemo(() => DOT_X + lanes() * LANE_STEP);
  const railHeight = createMemo(() => nodes().length * ROW_HEIGHT);
  const contentHeight = createMemo(() => nodes().length * ROW_HEIGHT + LIST_PAD);

  const [maxHeight, setMaxHeight] = createSignal(Number.POSITIVE_INFINITY);
  createEffect(
    () => nodes().length,
    (rowCount) => {
      const list = listEl;
      if (!list || rowCount === 0) return;
      // The list's own max-height decides whether the rail scrolls; jsdom has no CSS, so fall back to a fixed clamp.
      setMaxHeight(() => parseFloat(getComputedStyle(list).maxHeight) || MAX_HEIGHT);
    },
  );
  const scrolls = createMemo(() => contentHeight() > maxHeight());

  createEffect(
    () => [headNode()?.row, scrolls(), contentHeight(), maxHeight()] as const,
    ([headRow, scrolling, height, limit]) => {
      const list = listEl;
      if (!list || headRow === undefined || !scrolling || typeof list.scrollTo !== "function")
        return;
      const viewport = Math.min(height, limit);
      const top = headRow * ROW_HEIGHT;
      if (top < list.scrollTop) {
        list.scrollTo({ top, behavior: "smooth" });
      } else if (top + ROW_HEIGHT > list.scrollTop + viewport - LIST_PAD) {
        list.scrollTo({ top: top + ROW_HEIGHT - viewport + LIST_PAD, behavior: "smooth" });
      }
    },
  );

  const summary = createMemo(() => {
    const out = [plural(nodes().length, "checkpoint")];
    if (attempts() > 1) out.push(plural(attempts(), "attempt"));
    if (hasCost()) out.push((props.renderCost ?? defaultRenderCost)(totalCost()));
    return out.join(" · ");
  });

  const renderTime = (ms: number): string => (props.renderTime ?? defaultRenderTime)(ms);
  const title = (): string => (props.title === undefined ? "Checkpoints" : props.title);

  function move(event: KeyboardEvent & { currentTarget: HTMLOListElement }) {
    const at = nodes().findIndex((node) => node.cp.id === activeId());
    let next = -1;
    if (event.key === "ArrowDown") next = at + 1;
    else if (event.key === "ArrowUp") next = at - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = nodes().length - 1;
    if (
      next < 0 ||
      next >= nodes().length ||
      (event.key !== "Home" && event.key !== "End" && at < 0)
    ) {
      return;
    }
    event.preventDefault();
    setFocusId(nodes()[next]?.cp.id ?? null);
    listEl?.querySelectorAll<HTMLElement>(".ui-ackc__row")[next]?.focus();
  }

  function rewind(node: LayoutNode) {
    if (!props.onRewind || node === headNode()) return;
    props.onRewind(node.cp);
  }

  const linePath = (node: LayoutNode) => {
    if (node.from === undefined || node.fromLane === undefined) return undefined;
    const fromX = dotX(node.fromLane);
    const fromY = dotY(node.from);
    const toX = dotX(node.lane);
    if (fromX === toX) return `M${fromX} ${fromY}V${dotY(node.row)}`;
    const bend = fromY + ROW_HEIGHT * 0.85;
    return `M${fromX} ${fromY}C${fromX} ${fromY + ROW_HEIGHT * 0.5} ${toX} ${bend - ROW_HEIGHT * 0.45} ${toX} ${bend}V${dotY(node.row)}`;
  };

  const statusOf = (node: Accessor<LayoutNode>): CheckpointStatus =>
    node().cp.status === undefined ? "done" : node().cp.status!;

  return (
    <div
      class={cn("ui-ackc", props.className)}
      style={withVars({ "--ui-ackc-gutter": `${gutter()}px` })}
    >
      <header class="ui-ackc__head">
        <span class="ui-ackc__mark">
          <MarkIcon />
        </span>
        <span class="ui-ackc__title" id={id} dir="auto" title={title()}>
          {title()}
        </span>
        {props.task ? (
          <span class="ui-ackc__task" dir="auto" title={props.task}>
            {props.task}
          </span>
        ) : null}
        <span class="ui-ackc__sum" aria-live="polite">
          {summary()}
        </span>
      </header>
      {nodes().length === 0 ? (
        <p class="ui-ackc__empty">No checkpoints yet</p>
      ) : (
        <ol
          ref={(element) => {
            listEl = element;
          }}
          class="ui-ackc__list"
          aria-labelledby={id}
          style={withVars({ "--ui-ackc-rows": nodes().length })}
          data-scrolls={scrolls() ? "" : undefined}
          onKeyDown={move}
        >
          <svg class="ui-ackc__rail" width={railWidth()} height={railHeight()} aria-hidden="true">
            <defs>
              <linearGradient id={glintId} x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stop-color="#fff" stop-opacity="0" />
                <stop offset="0.5" stop-color="#fff" stop-opacity="0.55" />
                <stop offset="1" stop-color="#fff" stop-opacity="0" />
              </linearGradient>
            </defs>
            <For each={nodes()} keyed={(node) => node.cp.id}>
              {(node) => {
                const d = linePath(node());
                if (!d) return null;
                return (
                  <path
                    class="ui-ackc__line"
                    d={d}
                    pathLength={1}
                    data-live={pathRows().has(node().row) ? "" : undefined}
                    data-fork={node().lane === node().fromLane ? undefined : ""}
                  />
                );
              }}
            </For>
            <For each={nodes()} keyed={(node) => node.cp.id}>
              {(node) => {
                const current = () => node() === headNode();
                const clipId = () => `ui-ackc-${prefix}-${node().row}`;
                return (
                  <g
                    class="ui-ackc__dot"
                    data-live={pathRows().has(node().row) ? "" : undefined}
                    data-head={current() ? "" : undefined}
                    data-status={node().cp.status ?? "done"}
                  >
                    <circle
                      cx={dotX(node().lane)}
                      cy={dotY(node().row)}
                      r={current() ? DOT_RADIUS : TAIL_RADIUS}
                    />
                    {current() ? (
                      <>
                        <clipPath id={clipId()}>
                          <circle cx={dotX(node().lane)} cy={dotY(node().row)} r={DOT_RADIUS} />
                        </clipPath>
                        <g clip-path={`url(#${clipId()})`}>
                          <rect
                            class="ui-ackc__glint"
                            x={dotX(node().lane) - 4}
                            y={dotY(node().row) - 8}
                            width="8"
                            height="16"
                            fill={`url(#${glintId})`}
                          />
                        </g>
                      </>
                    ) : null}
                  </g>
                );
              }}
            </For>
          </svg>
          <For each={nodes()} keyed={(node) => node.cp.id}>
            {(node) => {
              const status = () => statusOf(node);
              const current = () => node() === headNode();
              const on = () => pathRows().has(node().row);
              const rewindable = () => !!props.onRewind && !current();
              const label = () =>
                `${node().cp.title}${node().attempt ? `, attempt ${node().attempt}` : ""}${
                  status() === "done" ? "" : `, ${status()}`
                }${current() ? ", current" : on() ? "" : ", left behind"}${
                  rewindable() ? " – press Enter to rewind here" : ""
                }`;
              return (
                <li
                  class="ui-ackc__row"
                  tabindex={activeId() === node().cp.id ? 0 : -1}
                  data-live={on() ? "" : undefined}
                  data-head={current() ? "" : undefined}
                  data-status={status()}
                  aria-current={current() ? "step" : undefined}
                  aria-label={label()}
                  onFocusIn={() => setFocusId(node().cp.id)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    if (event.target !== event.currentTarget) return;
                    event.preventDefault();
                    rewind(node());
                  }}
                >
                  {node().cp.icon ? <span class="ui-ackc__icon">{node().cp.icon}</span> : null}
                  <span class="ui-ackc__name" dir="auto" title={node().cp.title}>
                    {node().cp.title}
                  </span>
                  {node().attempt ? (
                    <span class="ui-ackc__attempt">Attempt {node().attempt}</span>
                  ) : null}
                  {status() === "failed" ? <span class="ui-ackc__badge">Failed</span> : null}
                  <span class="ui-ackc__meta" aria-hidden="true">
                    {status() === "stopped" ? <span class="ui-ackc__stopped">Stopped</span> : null}
                    {node().cp.files !== undefined && node().cp.files! > 0 ? (
                      <span class="ui-ackc__files">
                        <FilesIcon />
                        {plural(node().cp.files!, "file")}
                      </span>
                    ) : null}
                    {node().cp.at !== undefined ? (
                      <span class="ui-ackc__time">{renderTime(node().cp.at!)}</span>
                    ) : null}
                  </span>
                  {rewindable() ? (
                    <Button
                      unstyled
                      type="button"
                      class="ui-ackc__rewind"
                      tabindex={-1}
                      aria-hidden="true"
                      onClick={() => rewind(node())}
                    >
                      <RewindIcon />
                      Rewind
                    </Button>
                  ) : null}
                </li>
              );
            }}
          </For>
        </ol>
      )}
    </div>
  );
}
