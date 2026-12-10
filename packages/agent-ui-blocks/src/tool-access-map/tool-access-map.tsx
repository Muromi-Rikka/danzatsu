"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/tool-access-map/tool-access-map.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui/tabs";
import { Textarea } from "@danzatsu/agent-ui/textarea";

export type MapAgentStatus = "queued" | "running" | "waiting" | "done" | "failed";
export type ToolCallStatus = "queued" | "running" | "waiting" | "done" | "failed";

export interface AccessTool {
  id: string;
  name: string;
  icon?: ReactNode;
  description?: string;
}

export interface AgentTool {
  id: string;
  name?: string;
  icon?: ReactNode;
  description?: string;
  calls?: ToolCall[];
}

export interface MapAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  status: MapAgentStatus;
  task?: string;
  tools: AgentTool[];
}

export interface ToolCall {
  id: string;
  status: ToolCallStatus;
  input: unknown;
  output?: unknown;
  error?: string;
  at?: number;
  duration?: number;
  replay?: boolean;
}

export interface ToolAccessMapProps {
  agents: MapAgent[];
  tools?: AccessTool[];
  agent?: string;
  defaultAgent?: string;
  onAgentChange?: (id: string) => void;
  onReplay?: (call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent) => void;
  renderTime?: (ms: number) => string;
  title?: string;
  className?: string;
}

const TOOL_W = 130;
const TOOL_H = 46;
const GAP = 12;
const ROW = TOOL_H + GAP;
const PAD = 14;
const CARD_W = 200;
const ELBOW = 8;
const NARROW = 540;

const GLINT: ReadonlyArray<readonly [number, number]> = [
  [0.28, 0.25],
  [0.16, 0.5],
  [0.07, 1],
];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

const DEFAULT_FORMAT_TIME = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total >= 3600) {
    return `${Math.floor(total / 3600)}:${pad2(Math.floor((total % 3600) / 60))}:${pad2(total % 60)}`;
  }
  return `${Math.floor(total / 60)}:${pad2(total % 60)}`;
};

function formatLatency(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`;
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m ${pad2(total % 60)}s`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function finite(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word.replace(/^[^\p{L}\p{N}]+/u, ""))[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function pretty(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2) ?? "undefined";
  } catch {
    return "";
  }
}

function preview(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value)
      .map(([key, entry]) => `${key}: ${JSON.stringify(entry) ?? "undefined"}`)
      .join(", ");
  }
  return pretty(value).replace(/\s+/g, " ");
}

const STATUS_WORD: Record<MapAgentStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
};

type ToolState = "running" | "idle" | "failed" | "used" | "blocked";

function toolState(calls: ToolCall[]): ToolState {
  if (calls.some((call) => call.status === "running")) return "running";
  if (calls.length === 0) return "idle";
  if (calls[calls.length - 1]?.status === "failed") return "failed";
  return "used";
}

function normalizeCall(call: ToolCall): ToolCall {
  return { ...call, at: finite(call.at), duration: finite(call.duration) };
}

function mergeTools(agents: MapAgent[]): AccessTool[] {
  const seen = new Map<string, AccessTool>();
  for (const agent of agents) {
    for (const tool of agent.tools) {
      const existing = seen.get(tool.id);
      seen.set(tool.id, {
        id: tool.id,
        name: existing?.name ?? tool.name ?? tool.id,
        icon: existing?.icon ?? tool.icon,
        description: existing?.description ?? tool.description,
      });
    }
  }
  return [...seen.values()];
}

function columnHeight(count: number): number {
  if (count === 0) return 0;
  return count * TOOL_H + (count - 1) * GAP + PAD * 2;
}

function columnTop(count: number, mapHeight: number): number {
  return Math.max(0, (mapHeight - columnHeight(count)) / 2);
}

/** Elbow from a tool edge to the card edge, rounded by ELBOW at both bends. */
function edgePath(x1: number, y1: number, x2: number, y2: number): string {
  const vertical = y2 - y1;
  if (Math.abs(vertical) < 1) return `M${x1} ${y1}H${x2}`;
  const mx = Math.round((x1 + x2) / 2);
  const dirX = Math.sign(x2 - x1);
  const dirY = Math.sign(vertical);
  const radius = Math.min(ELBOW, Math.abs(vertical) / 2, Math.abs(mx - x1));
  return [
    `M${x1} ${y1}`,
    `H${mx - dirX * radius}`,
    `Q${mx} ${y1} ${mx} ${y1 + dirY * radius}`,
    `V${y2 - dirY * radius}`,
    `Q${mx} ${y2} ${mx + dirX * radius} ${y2}`,
    `H${x2}`,
  ].join("");
}

function ArrowIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15 6C15 6 9 10.4189 9 12C9 13.5812 15 18 15 18"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ReplayIcon() {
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

function Spinner() {
  return (
    <svg
      className="ui-tamc__spin"
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="3"
      />
    </svg>
  );
}

function DoneIcon() {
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

function FailedIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <path
        d="M12 9V13"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
      />
      <path
        d="M12 16.8V17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.6"
      />
    </svg>
  );
}

function CallIcon({ status }: { status: ToolCallStatus }) {
  return (
    <span className="ui-tamc__call-icon" data-status={status}>
      {status === "running" ? <Spinner /> : status === "failed" ? <FailedIcon /> : <DoneIcon />}
    </span>
  );
}

export function ToolAccessMap({
  agents,
  tools,
  agent,
  defaultAgent,
  onAgentChange,
  onReplay,
  renderTime = DEFAULT_FORMAT_TIME,
  title = "Tool access",
  className,
}: ToolAccessMapProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const agentsRef = useRef<HTMLDivElement | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);
  const returnFocus = useRef<string | null>(null);

  const [width, setWidth] = useState(0);
  const [more, setMore] = useState(false);
  const [localAgent, setLocalAgent] = useState<string | undefined>(defaultAgent ?? agents[0]?.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const editRef = useRef<HTMLTextAreaElement | null>(null);

  const currentId = agent ?? localAgent;
  const current = agents.find((entry) => entry.id === currentId) ?? agents[0];

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = agentsRef.current;
    if (!el) return undefined;
    const measure = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
    // The strip's overflow flag must be re-measured when tabs are added or removed.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [agents.length, width]);

  const list = useMemo<AccessTool[]>(
    () => (tools && tools.length > 0 ? tools : mergeTools(agents)),
    [tools, agents],
  );

  const granted = useMemo(
    () => new Map((current?.tools ?? []).map((tool) => [tool.id, tool])),
    [current],
  );

  const narrow = width > 0 && width < NARROW;
  const leftCount = Math.ceil(list.length / 2);
  const rightCount = list.length - leftCount;
  const mapHeight = Math.max(columnHeight(Math.max(leftCount, rightCount)), 148);
  const stageHeight = openId ? (narrow ? 460 : Math.max(mapHeight, 320)) : mapHeight;
  const mapWidth = width || 680;
  const centerX = mapWidth / 2;
  const centerY = mapHeight / 2;

  const rows = useMemo(
    () =>
      list.map((tool) => {
        const own = granted.get(tool.id);
        const calls = (own?.calls ?? []).map(normalizeCall);
        return {
          tool: {
            ...tool,
            name: own?.name ?? tool.name,
            icon: own?.icon ?? tool.icon,
            description: own?.description ?? tool.description,
          },
          calls,
          state: own ? toolState(calls) : "blocked",
        };
      }),
    [list, granted],
  );

  const openRow = openId
    ? (rows.find((row) => row.tool.id === openId && row.state !== "blocked") ?? null)
    : null;
  const openCalls = openRow?.calls ?? [];
  const active = openCalls.find((call) => call.id === selectedId) ?? openCalls.at(-1);
  const openToolId = openRow ? openId : null;
  const runningCount = rows.filter((row) => row.state === "running").length;
  const shownRunning = runningCount > 0 ? runningCount : 1;
  const editing = edit !== null;
  useEffect(() => {
    if (editing) editRef.current?.focus();
  }, [editing]);

  useEffect(() => {
    if (openToolId) {
      backRef.current?.focus();
    } else if (returnFocus.current) {
      const id = returnFocus.current;
      returnFocus.current = null;
      const nodes = stageRef.current?.querySelectorAll<HTMLElement>(".ui-tamc__tool");
      const target = nodes ? [...nodes].find((node) => node.dataset.tool === id) : undefined;
      target?.focus();
    }
  }, [openToolId]);

  const allowedCount = rows.filter((row) => row.state !== "blocked").length;
  const callCount = rows.reduce((total, row) => total + row.calls.length, 0);
  const draft = edit ?? (active ? pretty(active.input) : "");
  let valid = true;
  let parsedInput: unknown = draft;
  if (active && typeof active.input !== "string") {
    try {
      parsedInput = JSON.parse(draft);
    } catch {
      valid = false;
    }
  }

  const pickAgent = (id: string) => {
    if (id === current?.id) return;
    if (agent === undefined) setLocalAgent(id);
    onAgentChange?.(id);
    setOpenId(null);
    setEdit(null);
  };

  const close = () => {
    if (openToolId) returnFocus.current = openToolId;
    setOpenId(null);
    setEdit(null);
    setSelectedId(null);
  };

  const stepCall = (event: KeyboardEvent<HTMLOListElement>, target: number) => {
    const reversed = openCalls.toReversed();
    if (target < 0 || target >= reversed.length) return;
    event.preventDefault();
    const call = reversed[target];
    if (!call) return;
    setSelectedId(call.id);
    setEdit(null);
    const nodes = event.currentTarget.querySelectorAll<HTMLElement>(".ui-tamc__call");
    nodes[target]?.focus();
  };

  const replay = () => {
    if (!onReplay || !openRow || !active || !current || !valid) return;
    if (active.status === "running") return;
    const payload =
      edit === null ? active.input : typeof active.input === "string" ? draft : parsedInput;
    onReplay(active, payload, openRow.tool, current);
    setEdit(null);
    setSelectedId(null);
  };

  const spotOf = (index: number) => {
    const left = index < leftCount;
    const column = left ? index : index - leftCount;
    const count = left ? leftCount : rightCount;
    return {
      left,
      column,
      x: left ? 0 : mapWidth - TOOL_W,
      y: columnTop(count, mapHeight) + column * ROW,
    };
  };

  return (
    <Tabs
      unstyled
      className={cn("ui-tamc", className)}
      data-narrow={narrow ? "" : undefined}
      value={current?.id ?? null}
      onValueChange={(next) => {
        if (next !== null) pickAgent(next);
      }}
    >
      <header className="ui-tamc__head">
        <span className="ui-tamc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M5.6 8H2.8M10.4 8h2.8M8 5.6V3M8 10.4V13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.45"
            />
            <rect x="5.2" y="5.2" width="5.6" height="5.6" rx="1.6" fill="currentColor" />
            <circle cx="2.2" cy="8" r="1.4" fill="currentColor" />
            <circle cx="13.8" cy="8" r="1.4" fill="currentColor" />
          </svg>
        </span>
        <span className="ui-tamc__title" dir="auto">
          {title}
        </span>
        <span
          className="ui-tamc__live"
          data-on={runningCount > 0 ? "" : undefined}
          aria-hidden={runningCount > 0 ? undefined : true}
        >
          <Spinner />
          {shownRunning}
          <span className="ui-tamc__live-word"> running</span>
        </span>
        <span className="ui-tamc__sum" aria-live="polite">
          <span className="ui-tamc__sum-tools">
            {allowedCount}/{plural(rows.length, "tool")}
          </span>
          <span className="ui-tamc__sum-calls">
            <span className="ui-tamc__sum-dot">· </span>
            {plural(callCount, "call")}
          </span>
        </span>
      </header>

      {agents.length > 1 ? (
        <TabsList
          unstyled
          className="ui-tamc__agents"
          aria-label="Agents"
          ref={agentsRef}
          data-more={more ? "" : undefined}
          onScroll={() => {
            const el = agentsRef.current;
            if (el) setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
          }}
        >
          {agents.map((entry) => (
            <TabsTrigger unstyled key={entry.id} value={entry.id} className="ui-tamc__agent-tab">
              <span className="ui-tamc__tab-avatar" data-logo={entry.avatar ? "" : undefined}>
                {entry.avatar ?? initials(entry.name)}
              </span>
              <span className="ui-tamc__tab-name" dir="auto" title={entry.name}>
                {entry.name}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      ) : null}

      <TabsContent
        unstyled
        value={current?.id ?? ""}
        ref={stageRef}
        className="ui-tamc__stage"
        aria-label={current ? `Tools of ${current.name}` : undefined}
        style={withVars({ "--ui-tamc-map-h": `${stageHeight}px` })}
      >
        {current ? (
          <div
            className="ui-tamc__map"
            inert={openToolId ? true : undefined}
            aria-hidden={openToolId ? true : undefined}
          >
            {!narrow && width > 0 ? (
              <svg
                className="ui-tamc__lines"
                width={mapWidth}
                height={mapHeight}
                aria-hidden="true"
              >
                <g>
                  {rows.map((row, index) => {
                    const spot = spotOf(index);
                    return (
                      <path
                        key={row.tool.id}
                        className="ui-tamc__base"
                        d={edgePath(
                          spot.left ? TOOL_W : spot.x,
                          spot.y + TOOL_H / 2,
                          spot.left ? centerX - CARD_W / 2 : centerX + CARD_W / 2,
                          centerY,
                        )}
                        pathLength={1}
                      />
                    );
                  })}
                </g>
                <g>
                  {rows
                    .filter((row) => row.state !== "blocked")
                    .map((row) => {
                      const index = rows.indexOf(row);
                      const spot = spotOf(index);
                      return (
                        <path
                          key={row.tool.id}
                          className="ui-tamc__line"
                          d={edgePath(
                            spot.left ? TOOL_W : spot.x,
                            spot.y + TOOL_H / 2,
                            spot.left ? centerX - CARD_W / 2 : centerX + CARD_W / 2,
                            centerY,
                          )}
                          pathLength={1}
                          style={withVars({ "--ui-tamc-k": spot.column })}
                        />
                      );
                    })}
                </g>
                {rows
                  .filter((row) => row.state === "running")
                  .map((row) => {
                    const index = rows.indexOf(row);
                    const spot = spotOf(index);
                    const path = edgePath(
                      spot.left ? TOOL_W : spot.x,
                      spot.y + TOOL_H / 2,
                      spot.left ? centerX - CARD_W / 2 : centerX + CARD_W / 2,
                      centerY,
                    );
                    return (
                      <g
                        key={row.tool.id}
                        data-state={row.state}
                        style={withVars({ "--ui-tamc-k": spot.column })}
                      >
                        <path
                          className="ui-tamc__line ui-tamc__line--top"
                          d={path}
                          pathLength={1}
                        />
                        {GLINT.map(([at, opacity]) => (
                          <path
                            key={at}
                            className="ui-tamc__glint"
                            d={path}
                            pathLength={1}
                            style={withVars({ "--ui-tamc-l": at, opacity })}
                          />
                        ))}
                      </g>
                    );
                  })}
                {leftCount > 0 ? (
                  <circle
                    className="ui-tamc__joint"
                    data-on={
                      rows.some((row, index) => index < leftCount && row.state !== "blocked")
                        ? ""
                        : undefined
                    }
                    cx={centerX - CARD_W / 2}
                    cy={centerY}
                    r="3"
                  />
                ) : null}
                {rightCount > 0 ? (
                  <circle
                    className="ui-tamc__joint"
                    data-on={
                      rows.some((row, index) => index >= leftCount && row.state !== "blocked")
                        ? ""
                        : undefined
                    }
                    cx={centerX + CARD_W / 2}
                    cy={centerY}
                    r="3"
                  />
                ) : null}
              </svg>
            ) : null}

            <div
              className="ui-tamc__card"
              data-status={current.status}
              key={current.id}
              style={narrow ? undefined : { left: centerX - CARD_W / 2, top: centerY }}
            >
              <div className="ui-tamc__card-body">
                <div className="ui-tamc__card-top">
                  <span className="ui-tamc__avatar" data-logo={current.avatar ? "" : undefined}>
                    {current.avatar ?? initials(current.name)}
                  </span>
                  <span className="ui-tamc__who">
                    <span className="ui-tamc__name" dir="auto" title={current.name}>
                      {current.name}
                    </span>
                    {current.model ? (
                      <span className="ui-tamc__model" title={current.model}>
                        {current.model}
                      </span>
                    ) : null}
                  </span>
                  <span className="ui-tamc__status" data-status={current.status}>
                    {current.status === "running" ? <Spinner /> : null}
                    {STATUS_WORD[current.status]}
                  </span>
                </div>
                {current.task ? (
                  <p className="ui-tamc__task" dir="auto" title={current.task}>
                    {current.task}
                  </p>
                ) : null}
              </div>
            </div>

            {rows.length === 0 ? <p className="ui-tamc__none">No tools</p> : null}

            <div className="ui-tamc__tools">
              {rows.map((row, index) => {
                const spot = spotOf(index);
                const blocked = row.state === "blocked";
                const last = row.calls.at(-1);
                const stateWord =
                  row.state === "idle" ? "not used yet" : row.state === "used" ? "used" : row.state;
                const ariaLabel = blocked
                  ? `${row.tool.name}, no access`
                  : `${row.tool.name}, ${stateWord}, ${plural(row.calls.length, "call")} – open its calls`;
                const position = narrow
                  ? withVars({
                      "--ui-tamc-k": index,
                      "--ui-tamc-from": spot.left ? "-14px 0" : "14px 0",
                    })
                  : withVars({
                      "--ui-tamc-k": spot.column,
                      "--ui-tamc-from": spot.left ? "-14px 0" : "14px 0",
                      left: `${spot.x}px`,
                      top: `${spot.y}px`,
                    });
                return (
                  <Button
                    unstyled
                    key={row.tool.id}
                    type="button"
                    className="ui-tamc__tool"
                    data-tool={row.tool.id}
                    data-state={row.state}
                    aria-disabled={blocked ? true : undefined}
                    tabIndex={blocked ? -1 : undefined}
                    aria-label={ariaLabel}
                    onClick={() => {
                      if (blocked) return;
                      setOpenId(row.tool.id);
                      setSelectedId(null);
                      setEdit(null);
                    }}
                    style={position}
                  >
                    <span className="ui-tamc__tool-top">
                      <span className="ui-tamc__tile">
                        {row.tool.icon ?? initials(row.tool.name).slice(0, 1)}
                      </span>
                      <span className="ui-tamc__tool-name" dir="auto" title={row.tool.name}>
                        {row.tool.name}
                      </span>
                      {row.calls.length > 0 ? (
                        <span className="ui-tamc__count">{row.calls.length}×</span>
                      ) : null}
                    </span>
                    <span className="ui-tamc__tool-meta">
                      {row.state === "running" ? (
                        <span className="ui-tamc__badge" data-kind="running">
                          Running
                        </span>
                      ) : row.state === "failed" ? (
                        <span className="ui-tamc__badge" data-kind="failed">
                          Failed
                        </span>
                      ) : row.state === "used" ? (
                        `Last call ${last?.duration === undefined ? "done" : formatLatency(last.duration)}`
                      ) : blocked ? (
                        "No access"
                      ) : (
                        "Not used yet"
                      )}
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>
        ) : null}

        {openRow && current ? (
          <section
            className="ui-tamc__panel"
            aria-label={`Calls to ${openRow.tool.name}`}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                close();
              }
            }}
          >
            <div className="ui-tamc__panel-head">
              <Button
                unstyled
                ref={backRef}
                type="button"
                className="ui-tamc__back"
                onClick={close}
                aria-label="Back to the map"
              >
                <ArrowIcon />
              </Button>
              <span className="ui-tamc__tile">
                {openRow.tool.icon ?? initials(openRow.tool.name).slice(0, 1)}
              </span>
              <span className="ui-tamc__panel-name" dir="auto">
                {openRow.tool.name}
              </span>
              {openRow.tool.description ? (
                <span className="ui-tamc__panel-desc" dir="auto" title={openRow.tool.description}>
                  {openRow.tool.description}
                </span>
              ) : null}
              <span className="ui-tamc__panel-sum">{plural(openCalls.length, "call")}</span>
            </div>
            {openCalls.length === 0 ? (
              <p className="ui-tamc__empty">{current.name} hasn't called it yet</p>
            ) : (
              <div className="ui-tamc__panel-body">
                <ol
                  className="ui-tamc__calls"
                  aria-label="Calls"
                  onKeyDown={(event) => {
                    const reversed = openCalls.toReversed();
                    const at = Math.max(
                      0,
                      reversed.findIndex((call) => call.id === active?.id),
                    );
                    if (event.key === "ArrowDown") stepCall(event, at + 1);
                    else if (event.key === "ArrowUp") stepCall(event, at - 1);
                    else if (event.key === "Home") stepCall(event, 0);
                    else if (event.key === "End") stepCall(event, reversed.length - 1);
                  }}
                >
                  {openCalls.toReversed().map((call) => (
                    <li key={call.id}>
                      <Button
                        unstyled
                        type="button"
                        className="ui-tamc__call"
                        aria-pressed={call === active}
                        tabIndex={call === active ? 0 : -1}
                        onClick={() => {
                          setSelectedId(call.id);
                          setEdit(null);
                        }}
                      >
                        <CallIcon status={call.status} />
                        <span className="ui-tamc__call-text" title={preview(call.input)}>
                          {preview(call.input)}
                        </span>
                        {call.replay ? <span className="ui-tamc__chip">Replay</span> : null}
                        <span className="ui-tamc__call-time">
                          {call.status === "running"
                            ? "…"
                            : call.duration === undefined
                              ? call.at === undefined
                                ? ""
                                : renderTime(call.at)
                              : formatLatency(call.duration)}
                        </span>
                      </Button>
                    </li>
                  ))}
                </ol>

                {active ? (
                  <div className="ui-tamc__detail">
                    <div className="ui-tamc__label">
                      Input
                      {active.at !== undefined ? (
                        <span className="ui-tamc__label-meta">{renderTime(active.at)}</span>
                      ) : null}
                    </div>
                    {edit === null ? (
                      <pre className="ui-tamc__code">{pretty(active.input)}</pre>
                    ) : (
                      <Textarea
                        unstyled
                        ref={editRef}
                        className="ui-tamc__code ui-tamc__edit"
                        value={edit}
                        spellCheck={false}
                        aria-label="Input to replay with"
                        aria-invalid={valid ? undefined : true}
                        onChange={(event) => setEdit(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault();
                            replay();
                          }
                          if (event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            setEdit(null);
                          }
                        }}
                      />
                    )}
                    <div className="ui-tamc__label">
                      {active.status === "failed" ? "Error" : "Output"}
                      {active.duration !== undefined ? (
                        <span className="ui-tamc__label-meta">
                          {formatLatency(active.duration)}
                        </span>
                      ) : null}
                    </div>
                    {active.status === "running" ? (
                      <p className="ui-tamc__code ui-tamc__waiting">Waiting for the result</p>
                    ) : (
                      <pre
                        className="ui-tamc__code"
                        data-error={active.status === "failed" ? "" : undefined}
                      >
                        {active.status === "failed"
                          ? (active.error ?? pretty(active.output)) || "Failed"
                          : pretty(active.output) || "No output"}
                      </pre>
                    )}
                    {onReplay ? (
                      <div className="ui-tamc__actions">
                        {edit !== null && !valid ? (
                          <span className="ui-tamc__invalid">Not valid JSON</span>
                        ) : null}
                        {edit === null ? (
                          <Button
                            unstyled
                            type="button"
                            className="ui-tamc__btn"
                            onClick={() => setEdit(pretty(active.input))}
                            disabled={active.status === "running"}
                          >
                            Edit input
                          </Button>
                        ) : (
                          <Button
                            unstyled
                            type="button"
                            className="ui-tamc__btn"
                            onClick={() => setEdit(null)}
                          >
                            Cancel
                          </Button>
                        )}
                        <Button
                          unstyled
                          type="button"
                          className="ui-tamc__btn ui-tamc__btn--primary"
                          onClick={replay}
                          disabled={!valid || active.status === "running"}
                        >
                          <ReplayIcon />
                          {edit === null ? "Replay" : "Run"}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </section>
        ) : null}
      </TabsContent>
      {current ? null : (
        <div className="ui-tamc__stage" role="tabpanel" aria-label="Tools">
          <p className="ui-tamc__empty">No agents yet</p>
        </div>
      )}
    </Tabs>
  );
}
