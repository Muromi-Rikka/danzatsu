"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-checkpoints/agent-checkpoints.css";
import { Button } from "@danzatsu/agent-ui/button";

export type CheckpointStatus = "running" | "done" | "failed" | "stopped";

export interface Checkpoint {
  id: string;
  title: string;
  icon?: ReactNode;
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

type AckVars = CSSProperties & Record<`--ui-ackc-${string}`, string | number>;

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
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M5 8c0 2 1.6 2.6 3.2 2.6H9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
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
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M2.2 1.6v2.4h2.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AgentCheckpoints({
  checkpoints,
  head,
  onRewind,
  task,
  renderTime = defaultRenderTime,
  renderCost = defaultRenderCost,
  title = "Checkpoints",
  className,
}: AgentCheckpointsProps) {
  const normalized: Checkpoint[] = checkpoints.map((checkpoint) => ({
    id: checkpoint.id,
    title: checkpoint.title,
    icon: checkpoint.icon,
    parent: checkpoint.parent,
    status: checkpoint.status,
    at: finite(checkpoint.at),
    files: finite(checkpoint.files),
    cost: finite(checkpoint.cost),
  }));
  const nodes = nodesOf(normalized);
  const byId = new Map(nodes.map((node) => [node.cp.id, node]));
  const headNode = (head === undefined ? undefined : byId.get(head)) ?? nodes.at(-1);

  const pathRows = new Set<number>();
  let cursor = headNode;
  while (cursor) {
    pathRows.add(cursor.row);
    cursor = cursor.from === undefined ? undefined : nodes[cursor.from];
  }

  const lanes = Math.max(1, ...nodes.map((node) => node.lane + 1));
  const attempts = 1 + nodes.filter((node) => node.attempt !== undefined).length;
  const hasCost = normalized.some((checkpoint) => checkpoint.cost !== undefined);
  const totalCost = normalized.reduce((sum, checkpoint) => sum + (checkpoint.cost ?? 0), 0);

  const id = useId();
  const prefix = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const glintId = `ui-ackc-${prefix}-glint`;
  const listRef = useRef<HTMLOListElement>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const activeId = focusId !== null && byId.has(focusId) ? focusId : headNode?.cp.id;

  const gutter = dotX(lanes - 1) + GUTTER_GAP;
  const railWidth = DOT_X + lanes * LANE_STEP;
  const railHeight = nodes.length * ROW_HEIGHT;
  const contentHeight = nodes.length * ROW_HEIGHT + LIST_PAD;

  const [maxHeight, setMaxHeight] = useState(Number.POSITIVE_INFINITY);
  const rowCount = nodes.length;
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || rowCount === 0) return;
    // The list's own max-height decides whether the rail scrolls; jsdom has no CSS, so fall back to a fixed clamp.
    // eslint-disable-next-line react/set-state-in-effect
    setMaxHeight(parseFloat(getComputedStyle(list).maxHeight) || MAX_HEIGHT);
  }, [rowCount]);
  const scrolls = contentHeight > maxHeight;
  const headRow = headNode?.row;

  useEffect(() => {
    const list = listRef.current;
    if (!list || headRow === undefined || !scrolls || typeof list.scrollTo !== "function") return;
    const viewport = Math.min(contentHeight, maxHeight);
    const top = headRow * ROW_HEIGHT;
    if (top < list.scrollTop) {
      list.scrollTo({ top, behavior: "smooth" });
    } else if (top + ROW_HEIGHT > list.scrollTop + viewport - LIST_PAD) {
      list.scrollTo({ top: top + ROW_HEIGHT - viewport + LIST_PAD, behavior: "smooth" });
    }
  }, [headRow, scrolls, contentHeight, maxHeight]);

  const summary = [plural(nodes.length, "checkpoint")];
  if (attempts > 1) summary.push(plural(attempts, "attempt"));
  if (hasCost) summary.push(renderCost(totalCost));

  function move(event: KeyboardEvent<HTMLOListElement>) {
    const at = nodes.findIndex((node) => node.cp.id === activeId);
    let next = -1;
    if (event.key === "ArrowDown") next = at + 1;
    else if (event.key === "ArrowUp") next = at - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = nodes.length - 1;
    if (
      next < 0 ||
      next >= nodes.length ||
      (event.key !== "Home" && event.key !== "End" && at < 0)
    ) {
      return;
    }
    event.preventDefault();
    setFocusId(nodes[next]?.cp.id ?? null);
    listRef.current?.querySelectorAll<HTMLElement>(".ui-ackc__row")[next]?.focus();
  }

  function rewind(node: LayoutNode) {
    if (!onRewind || node === headNode) return;
    onRewind(node.cp);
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

  return (
    <div
      className={cn("ui-ackc", className)}
      style={{ "--ui-ackc-gutter": `${gutter}px` } as AckVars}
    >
      <header className="ui-ackc__head">
        <span className="ui-ackc__mark">
          <MarkIcon />
        </span>
        <span className="ui-ackc__title" id={id} dir="auto" title={title}>
          {title}
        </span>
        {task ? (
          <span className="ui-ackc__task" dir="auto" title={task}>
            {task}
          </span>
        ) : null}
        <span className="ui-ackc__sum" aria-live="polite">
          {summary.join(" · ")}
        </span>
      </header>
      {nodes.length === 0 ? (
        <p className="ui-ackc__empty">No checkpoints yet</p>
      ) : (
        <ol
          ref={listRef}
          className="ui-ackc__list"
          aria-labelledby={id}
          style={{ "--ui-ackc-rows": nodes.length } as AckVars}
          data-scrolls={scrolls ? "" : undefined}
          onKeyDown={move}
        >
          <svg className="ui-ackc__rail" width={railWidth} height={railHeight} aria-hidden="true">
            <defs>
              <linearGradient id={glintId} x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#fff" stopOpacity="0" />
                <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
            </defs>
            {nodes.map((node) => {
              const d = linePath(node);
              if (!d) return null;
              return (
                <path
                  key={`${node.cp.id}:line`}
                  className="ui-ackc__line"
                  d={d}
                  pathLength={1}
                  data-live={pathRows.has(node.row) ? "" : undefined}
                  data-fork={node.lane === node.fromLane ? undefined : ""}
                />
              );
            })}
            {nodes.map((node) => {
              const current = node === headNode;
              const clipId = `ui-ackc-${prefix}-${node.row}`;
              return (
                <g
                  key={`${node.cp.id}:dot`}
                  className="ui-ackc__dot"
                  data-live={pathRows.has(node.row) ? "" : undefined}
                  data-head={current ? "" : undefined}
                  data-status={node.cp.status ?? "done"}
                >
                  <circle
                    cx={dotX(node.lane)}
                    cy={dotY(node.row)}
                    r={current ? DOT_RADIUS : TAIL_RADIUS}
                  />
                  {current ? (
                    <>
                      <clipPath id={clipId}>
                        <circle cx={dotX(node.lane)} cy={dotY(node.row)} r={DOT_RADIUS} />
                      </clipPath>
                      <g clipPath={`url(#${clipId})`}>
                        <rect
                          className="ui-ackc__glint"
                          x={dotX(node.lane) - 4}
                          y={dotY(node.row) - 8}
                          width="8"
                          height="16"
                          fill={`url(#${glintId})`}
                        />
                      </g>
                    </>
                  ) : null}
                </g>
              );
            })}
          </svg>
          {nodes.map((node) => {
            const status = node.cp.status ?? "done";
            const current = node === headNode;
            const on = pathRows.has(node.row);
            const rewindable = !!onRewind && !current;
            const label = `${node.cp.title}${node.attempt ? `, attempt ${node.attempt}` : ""}${
              status === "done" ? "" : `, ${status}`
            }${current ? ", current" : on ? "" : ", left behind"}${
              rewindable ? " – press Enter to rewind here" : ""
            }`;
            return (
              <li
                key={node.cp.id}
                className="ui-ackc__row"
                tabIndex={activeId === node.cp.id ? 0 : -1}
                data-live={on ? "" : undefined}
                data-head={current ? "" : undefined}
                data-status={status}
                aria-current={current ? "step" : undefined}
                aria-label={label}
                onFocus={() => setFocusId(node.cp.id)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  if (event.target !== event.currentTarget) return;
                  event.preventDefault();
                  rewind(node);
                }}
              >
                {node.cp.icon ? <span className="ui-ackc__icon">{node.cp.icon}</span> : null}
                <span className="ui-ackc__name" dir="auto" title={node.cp.title}>
                  {node.cp.title}
                </span>
                {node.attempt ? (
                  <span className="ui-ackc__attempt">Attempt {node.attempt}</span>
                ) : null}
                {status === "failed" ? <span className="ui-ackc__badge">Failed</span> : null}
                <span className="ui-ackc__meta" aria-hidden="true">
                  {status === "stopped" ? <span className="ui-ackc__stopped">Stopped</span> : null}
                  {node.cp.files !== undefined && node.cp.files > 0 ? (
                    <span className="ui-ackc__files">
                      <FilesIcon />
                      {plural(node.cp.files, "file")}
                    </span>
                  ) : null}
                  {node.cp.at !== undefined ? (
                    <span className="ui-ackc__time">{renderTime(node.cp.at)}</span>
                  ) : null}
                </span>
                {rewindable ? (
                  <Button
                    unstyled
                    type="button"
                    className="ui-ackc__rewind"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={() => rewind(node)}
                  >
                    <RewindIcon />
                    Rewind
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
