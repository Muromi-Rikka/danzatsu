import { For, Show, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/tool-access-map/tool-access-map.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-solid/tabs";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

export type MapAgentStatus = "queued" | "running" | "waiting" | "done" | "failed";
export type ToolCallStatus = "queued" | "running" | "waiting" | "done" | "failed";

export interface AccessTool {
  id: string;
  name: string;
  icon?: JSX.Element;
  description?: string;
}

export interface AgentTool {
  id: string;
  name?: string;
  icon?: JSX.Element;
  description?: string;
  calls?: ToolCall[];
}

export interface MapAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: JSX.Element;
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
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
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

function Spinner() {
  return (
    <svg
      class="ui-tamc__spin"
      width="10"
      height="10"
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
        stroke-width="3"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="3"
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
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2.4"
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
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2"
      />
      <path
        d="M12 9V13"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2.2"
      />
      <path
        d="M12 16.8V17"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2.6"
      />
    </svg>
  );
}

function CallIcon(props: { status: ToolCallStatus }) {
  return (
    <span class="ui-tamc__call-icon" data-status={props.status}>
      {props.status === "running" ? (
        <Spinner />
      ) : props.status === "failed" ? (
        <FailedIcon />
      ) : (
        <DoneIcon />
      )}
    </span>
  );
}

interface Row {
  tool: AccessTool;
  calls: ToolCall[];
  state: ToolState;
}

interface Spot {
  left: boolean;
  column: number;
  x: number;
  y: number;
}

export function ToolAccessMap(props: ToolAccessMapProps) {
  let stageEl: HTMLDivElement | undefined;
  let agentsEl: HTMLDivElement | undefined;
  let backEl: HTMLButtonElement | undefined;
  let editEl: HTMLTextAreaElement | undefined;
  let returnFocus: string | null = null;

  const [width, setWidth] = createSignal(0);
  const [more, setMore] = createSignal(false);
  const [localAgent, setLocalAgent] = createSignal<string | undefined>(
    untrack(() => props.defaultAgent ?? props.agents[0]?.id),
  );
  const [openId, setOpenId] = createSignal<string | null>(null);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [edit, setEdit] = createSignal<string | null>(null);

  const currentId = (): string | undefined => props.agent ?? localAgent();
  const current = createMemo(
    () => props.agents.find((entry) => entry.id === currentId()) ?? props.agents[0],
  );

  const measureMore = () => {
    const el = agentsEl;
    if (!el) return;
    setMore(() => el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  };

  onSettled(() => {
    const el = stageEl;
    if (!el) return undefined;
    const measure = () => setWidth(() => el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  });

  onSettled(() => {
    measureMore();
    const el = agentsEl;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measureMore);
    observer.observe(el);
    return () => observer.disconnect();
  });

  createEffect(
    () => [props.agents.length, width()] as const,
    () => measureMore(),
  );

  const list = createMemo<AccessTool[]>(() =>
    props.tools && props.tools.length > 0 ? props.tools : mergeTools(props.agents),
  );

  const granted = createMemo(
    () => new Map((current()?.tools ?? []).map((tool) => [tool.id, tool])),
  );

  const narrow = (): boolean => width() > 0 && width() < NARROW;

  const metrics = createMemo(() => {
    const listNow = list();
    const leftCount = Math.ceil(listNow.length / 2);
    const rightCount = listNow.length - leftCount;
    const mapHeight = Math.max(columnHeight(Math.max(leftCount, rightCount)), 148);
    const stageHeight = openId() ? (narrow() ? 460 : Math.max(mapHeight, 320)) : mapHeight;
    const mapWidth = width() || 680;
    return {
      leftCount,
      rightCount,
      mapHeight,
      stageHeight,
      mapWidth,
      centerX: mapWidth / 2,
      centerY: mapHeight / 2,
    };
  });

  const rows = createMemo<Row[]>(() =>
    list().map((tool) => {
      const own = granted().get(tool.id);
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
  );

  const openRow = (): Row | null => {
    const id = openId();
    if (!id) return null;
    return rows().find((row) => row.tool.id === id && row.state !== "blocked") ?? null;
  };
  const openCalls = (): ToolCall[] => openRow()?.calls ?? [];
  const active = (): ToolCall | undefined => {
    const calls = openCalls();
    return calls.find((call) => call.id === selectedId()) ?? calls.at(-1);
  };
  const openToolId = (): string | null => (openRow() ? openId() : null);

  const runningCount = createMemo(() => rows().filter((row) => row.state === "running").length);
  const shownRunning = (): number => (runningCount() > 0 ? runningCount() : 1);

  createEffect(
    () => edit() !== null,
    (isEditing) => {
      if (isEditing) editEl?.focus();
    },
  );

  createEffect(
    () => openToolId(),
    (id) => {
      if (id) {
        backEl?.focus();
      } else if (returnFocus) {
        const focused = returnFocus;
        returnFocus = null;
        const nodes = stageEl?.querySelectorAll<HTMLElement>(".ui-tamc__tool");
        const target = nodes ? [...nodes].find((node) => node.dataset.tool === focused) : undefined;
        target?.focus();
      }
    },
  );

  const allowedCount = createMemo(() => rows().filter((row) => row.state !== "blocked").length);
  const callCount = createMemo(() => rows().reduce((total, row) => total + row.calls.length, 0));

  const draft = (): string => edit() ?? (active() ? pretty(active()!.input) : "");
  const parsed = createMemo(() => {
    const activeCall = active();
    const draftText = draft();
    if (activeCall && typeof activeCall.input !== "string") {
      try {
        return { valid: true, input: JSON.parse(draftText) as unknown };
      } catch {
        return { valid: false, input: draftText };
      }
    }
    return { valid: true, input: draftText };
  });

  const pickAgent = (id: string) => {
    if (id === current()?.id) return;
    if (props.agent === undefined) setLocalAgent(() => id);
    props.onAgentChange?.(id);
    setOpenId(() => null);
    setEdit(() => null);
  };

  const close = () => {
    const id = openToolId();
    if (id) returnFocus = id;
    setOpenId(() => null);
    setEdit(() => null);
    setSelectedId(() => null);
  };

  const stepCall = (event: KeyboardEvent & { currentTarget: HTMLOListElement }, target: number) => {
    const reversed = openCalls().toReversed();
    if (target < 0 || target >= reversed.length) return;
    event.preventDefault();
    const call = reversed[target];
    if (!call) return;
    setSelectedId(() => call.id);
    setEdit(() => null);
    const nodes = event.currentTarget.querySelectorAll<HTMLElement>(".ui-tamc__call");
    nodes[target]?.focus();
  };

  const replay = () => {
    const row = openRow();
    const activeCall = active();
    const agentNow = current();
    if (!props.onReplay || !row || !activeCall || !agentNow || !parsed().valid) return;
    if (activeCall.status === "running") return;
    const payload =
      edit() === null
        ? activeCall.input
        : typeof activeCall.input === "string"
          ? draft()
          : parsed().input;
    props.onReplay(activeCall, payload, row.tool, agentNow);
    setEdit(() => null);
    setSelectedId(() => null);
  };

  const spotOf = (index: number): Spot => {
    const metricsNow = metrics();
    const left = index < metricsNow.leftCount;
    const column = left ? index : index - metricsNow.leftCount;
    const count = left ? metricsNow.leftCount : metricsNow.rightCount;
    return {
      left,
      column,
      x: left ? 0 : metricsNow.mapWidth - TOOL_W,
      y: columnTop(count, metricsNow.mapHeight) + column * ROW,
    };
  };

  /** One geometry per tool id, so a tick that rebuilds rows keeps every path and button in place. */
  const rowSpots = createMemo(() => {
    const layout = new Map<string, Spot>();
    rows().forEach((row, index) => layout.set(row.tool.id, spotOf(index)));
    return layout;
  });

  const spotOfRow = (row: Row): Spot => rowSpots().get(row.tool.id)!;

  const toolPath = (left: boolean, x: number, y: number): string => {
    const metricsNow = metrics();
    return edgePath(
      left ? TOOL_W : x,
      y + TOOL_H / 2,
      left ? metricsNow.centerX - CARD_W / 2 : metricsNow.centerX + CARD_W / 2,
      metricsNow.centerY,
    );
  };

  const renderTime = (ms: number): string =>
    props.renderTime ? props.renderTime(ms) : DEFAULT_FORMAT_TIME(ms);

  return (
    <Tabs
      unstyled
      class={cn("ui-tamc", props.className)}
      data-narrow={narrow() ? "" : undefined}
      value={current()?.id ?? null}
      onValueChange={(next) => {
        if (next !== null) pickAgent(next);
      }}
    >
      <header class="ui-tamc__head">
        <span class="ui-tamc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M5.6 8H2.8M10.4 8h2.8M8 5.6V3M8 10.4V13"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              opacity="0.45"
            />
            <rect x="5.2" y="5.2" width="5.6" height="5.6" rx="1.6" fill="currentColor" />
            <circle cx="2.2" cy="8" r="1.4" fill="currentColor" />
            <circle cx="13.8" cy="8" r="1.4" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-tamc__title" dir="auto">
          {props.title ?? "Tool access"}
        </span>
        <span
          class="ui-tamc__live"
          data-on={runningCount() > 0 ? "" : undefined}
          aria-hidden={runningCount() > 0 ? undefined : "true"}
        >
          <Spinner />
          {shownRunning()}
          <span class="ui-tamc__live-word"> running</span>
        </span>
        <span class="ui-tamc__sum" aria-live="polite">
          <span class="ui-tamc__sum-tools">
            {allowedCount()}/{plural(rows().length, "tool")}
          </span>
          <span class="ui-tamc__sum-calls">
            <span class="ui-tamc__sum-dot">· </span>
            {plural(callCount(), "call")}
          </span>
        </span>
      </header>

      <Show when={props.agents.length > 1}>
        <TabsList
          unstyled
          class="ui-tamc__agents"
          aria-label="Agents"
          ref={(element) => {
            agentsEl = element;
          }}
          data-more={more() ? "" : undefined}
          onScroll={() => {
            const el = agentsEl;
            if (el) setMore(() => el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
          }}
        >
          <For each={props.agents} keyed={(entry) => entry.id}>
            {(entry) => (
              <TabsTrigger unstyled value={entry().id} class="ui-tamc__agent-tab">
                <span class="ui-tamc__tab-avatar" data-logo={entry().avatar ? "" : undefined}>
                  {entry().avatar ?? initials(entry().name)}
                </span>
                <span class="ui-tamc__tab-name" dir="auto" title={entry().name}>
                  {entry().name}
                </span>
              </TabsTrigger>
            )}
          </For>
        </TabsList>
      </Show>

      <TabsContent
        unstyled
        value={current()?.id ?? ""}
        ref={(element) => {
          stageEl = element;
        }}
        class="ui-tamc__stage"
        aria-label={current() ? `Tools of ${current()!.name}` : undefined}
        style={withVars({ "--ui-tamc-map-h": `${metrics().stageHeight}px` })}
      >
        <Show when={current()}>
          {(agent) => (
            <div
              class="ui-tamc__map"
              inert={openToolId() ? true : undefined}
              aria-hidden={openToolId() ? "true" : undefined}
            >
              <Show when={!narrow() && width() > 0}>
                <svg
                  class="ui-tamc__lines"
                  width={metrics().mapWidth}
                  height={metrics().mapHeight}
                  aria-hidden="true"
                >
                  <g>
                    <For each={rows()} keyed={(row) => row.tool.id}>
                      {(row) => {
                        const spot = () => spotOfRow(row());
                        return (
                          <path
                            class="ui-tamc__base"
                            d={toolPath(spot().left, spot().x, spot().y)}
                            pathLength={1}
                          />
                        );
                      }}
                    </For>
                  </g>
                  <g>
                    <For
                      each={rows().filter((row) => row.state !== "blocked")}
                      keyed={(row) => row.tool.id}
                    >
                      {(row) => {
                        const spot = () => spotOfRow(row());
                        return (
                          <path
                            class="ui-tamc__line"
                            d={toolPath(spot().left, spot().x, spot().y)}
                            pathLength={1}
                            style={withVars({ "--ui-tamc-k": spot().column })}
                          />
                        );
                      }}
                    </For>
                  </g>
                  <For
                    each={rows().filter((row) => row.state === "running")}
                    keyed={(row) => row.tool.id}
                  >
                    {(row) => {
                      const spot = () => spotOfRow(row());
                      const path = () => toolPath(spot().left, spot().x, spot().y);
                      return (
                        <g
                          data-state={row().state}
                          style={withVars({ "--ui-tamc-k": spot().column })}
                        >
                          <path
                            class="ui-tamc__line ui-tamc__line--top"
                            d={path()}
                            pathLength={1}
                          />
                          {GLINT.map(([at, opacity]) => (
                            <path
                              class="ui-tamc__glint"
                              d={path()}
                              pathLength={1}
                              style={withVars({ "--ui-tamc-l": at, opacity })}
                            />
                          ))}
                        </g>
                      );
                    }}
                  </For>
                  <Show when={metrics().leftCount > 0}>
                    <circle
                      class="ui-tamc__joint"
                      data-on={
                        rows().some(
                          (row, index) => index < metrics().leftCount && row.state !== "blocked",
                        )
                          ? ""
                          : undefined
                      }
                      cx={metrics().centerX - CARD_W / 2}
                      cy={metrics().centerY}
                      r="3"
                    />
                  </Show>
                  <Show when={metrics().rightCount > 0}>
                    <circle
                      class="ui-tamc__joint"
                      data-on={
                        rows().some(
                          (row, index) => index >= metrics().leftCount && row.state !== "blocked",
                        )
                          ? ""
                          : undefined
                      }
                      cx={metrics().centerX + CARD_W / 2}
                      cy={metrics().centerY}
                      r="3"
                    />
                  </Show>
                </svg>
              </Show>

              <div
                class="ui-tamc__card"
                data-status={agent().status}
                style={
                  narrow()
                    ? undefined
                    : {
                        left: `${metrics().centerX - CARD_W / 2}px`,
                        top: `${metrics().centerY}px`,
                      }
                }
              >
                <div class="ui-tamc__card-body">
                  <div class="ui-tamc__card-top">
                    <span class="ui-tamc__avatar" data-logo={agent().avatar ? "" : undefined}>
                      {agent().avatar ?? initials(agent().name)}
                    </span>
                    <span class="ui-tamc__who">
                      <span class="ui-tamc__name" dir="auto" title={agent().name}>
                        {agent().name}
                      </span>
                      <Show when={agent().model}>
                        <span class="ui-tamc__model" title={agent().model}>
                          {agent().model}
                        </span>
                      </Show>
                    </span>
                    <span class="ui-tamc__status" data-status={agent().status}>
                      {agent().status === "running" ? <Spinner /> : null}
                      {STATUS_WORD[agent().status]}
                    </span>
                  </div>
                  <Show when={agent().task}>
                    <p class="ui-tamc__task" dir="auto" title={agent().task}>
                      {agent().task}
                    </p>
                  </Show>
                </div>
              </div>

              <Show when={rows().length === 0}>
                <p class="ui-tamc__none">No tools</p>
              </Show>

              <div class="ui-tamc__tools">
                <For each={rows()} keyed={(row) => row.tool.id}>
                  {(row, index) => {
                    const spot = () => spotOfRow(row());
                    const blocked = () => row().state === "blocked";
                    const stateWord = (): string => {
                      const state = row().state;
                      return state === "idle" ? "not used yet" : state === "used" ? "used" : state;
                    };
                    const lastWord = (): string => {
                      const last = row().calls.at(-1);
                      return `Last call ${last?.duration === undefined ? "done" : formatLatency(last.duration)}`;
                    };
                    const ariaLabel = () =>
                      blocked()
                        ? `${row().tool.name}, no access`
                        : `${row().tool.name}, ${stateWord()}, ${plural(row().calls.length, "call")} – open its calls`;
                    const position = () =>
                      narrow()
                        ? withVars({
                            "--ui-tamc-k": index(),
                            "--ui-tamc-from": spot().left ? "-14px 0" : "14px 0",
                          })
                        : withVars({
                            "--ui-tamc-k": spot().column,
                            "--ui-tamc-from": spot().left ? "-14px 0" : "14px 0",
                            left: `${spot().x}px`,
                            top: `${spot().y}px`,
                          });
                    return (
                      <Button
                        unstyled
                        type="button"
                        class="ui-tamc__tool"
                        data-tool={row().tool.id}
                        data-state={row().state}
                        aria-disabled={blocked() ? "true" : undefined}
                        tabindex={blocked() ? -1 : undefined}
                        aria-label={ariaLabel()}
                        onClick={() => {
                          if (blocked()) return;
                          setOpenId(() => row().tool.id);
                          setSelectedId(() => null);
                          setEdit(() => null);
                        }}
                        style={position()}
                      >
                        <span class="ui-tamc__tool-top">
                          <span class="ui-tamc__tile">
                            {row().tool.icon ?? initials(row().tool.name).slice(0, 1)}
                          </span>
                          <span class="ui-tamc__tool-name" dir="auto" title={row().tool.name}>
                            {row().tool.name}
                          </span>
                          <Show when={row().calls.length > 0}>
                            <span class="ui-tamc__count">{row().calls.length}×</span>
                          </Show>
                        </span>
                        <span class="ui-tamc__tool-meta">
                          <Show when={row().state === "running"}>
                            <span class="ui-tamc__badge" data-kind="running">
                              Running
                            </span>
                          </Show>
                          <Show when={row().state === "failed"}>
                            <span class="ui-tamc__badge" data-kind="failed">
                              Failed
                            </span>
                          </Show>
                          <Show when={row().state === "used"}>{lastWord()}</Show>
                          <Show when={blocked()}>{`No access`}</Show>
                          <Show when={!blocked() && row().state === "idle"}>{`Not used yet`}</Show>
                        </span>
                      </Button>
                    );
                  }}
                </For>
              </div>
            </div>
          )}
        </Show>

        <Show when={openRow()}>
          {(row) => (
            <section
              class="ui-tamc__panel"
              aria-label={`Calls to ${row().tool.name}`}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  close();
                }
              }}
            >
              <div class="ui-tamc__panel-head">
                <Button
                  unstyled
                  ref={(element) => {
                    backEl = element;
                  }}
                  type="button"
                  class="ui-tamc__back"
                  onClick={close}
                  aria-label="Back to the map"
                >
                  <ArrowIcon />
                </Button>
                <span class="ui-tamc__tile">
                  {row().tool.icon ?? initials(row().tool.name).slice(0, 1)}
                </span>
                <span class="ui-tamc__panel-name" dir="auto">
                  {row().tool.name}
                </span>
                <Show when={row().tool.description}>
                  <span class="ui-tamc__panel-desc" dir="auto" title={row().tool.description}>
                    {row().tool.description}
                  </span>
                </Show>
                <span class="ui-tamc__panel-sum">{plural(openCalls().length, "call")}</span>
              </div>
              <Show
                when={openCalls().length > 0}
                fallback={<p class="ui-tamc__empty">{current()!.name} hasn't called it yet</p>}
              >
                <div class="ui-tamc__panel-body">
                  <ol
                    class="ui-tamc__calls"
                    aria-label="Calls"
                    onKeyDown={(event) => {
                      const reversed = openCalls().toReversed();
                      const at = Math.max(
                        0,
                        reversed.findIndex((call) => call.id === active()?.id),
                      );
                      if (event.key === "ArrowDown") stepCall(event, at + 1);
                      else if (event.key === "ArrowUp") stepCall(event, at - 1);
                      else if (event.key === "Home") stepCall(event, 0);
                      else if (event.key === "End") stepCall(event, reversed.length - 1);
                    }}
                  >
                    <For each={openCalls().toReversed()} keyed={(call) => call.id}>
                      {(call) => (
                        <li>
                          <Button
                            unstyled
                            type="button"
                            class="ui-tamc__call"
                            aria-pressed={call() === active() ? "true" : "false"}
                            tabindex={call() === active() ? 0 : -1}
                            onClick={() => {
                              setSelectedId(() => call().id);
                              setEdit(() => null);
                            }}
                          >
                            <CallIcon status={call().status} />
                            <span class="ui-tamc__call-text" title={preview(call().input)}>
                              {preview(call().input)}
                            </span>
                            <Show when={call().replay}>
                              <span class="ui-tamc__chip">Replay</span>
                            </Show>
                            <span class="ui-tamc__call-time">
                              {call().status === "running"
                                ? "…"
                                : call().duration === undefined
                                  ? call().at === undefined
                                    ? ""
                                    : renderTime(call().at!)
                                  : formatLatency(call().duration!)}
                            </span>
                          </Button>
                        </li>
                      )}
                    </For>
                  </ol>

                  <Show when={active()}>
                    {(call) => (
                      <div class="ui-tamc__detail">
                        <div class="ui-tamc__label">
                          Input
                          <Show when={call().at !== undefined}>
                            <span class="ui-tamc__label-meta">{renderTime(call().at!)}</span>
                          </Show>
                        </div>
                        <Show
                          when={edit() === null}
                          fallback={
                            <Textarea
                              unstyled
                              ref={(element) => {
                                editEl = element;
                              }}
                              class="ui-tamc__code ui-tamc__edit"
                              value={edit()!}
                              spellcheck={false}
                              aria-label="Input to replay with"
                              aria-invalid={parsed().valid ? undefined : "true"}
                              onInput={(event) => setEdit(() => event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                                  event.preventDefault();
                                  replay();
                                }
                                if (event.key === "Escape") {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  setEdit(() => null);
                                }
                              }}
                            />
                          }
                        >
                          <pre class="ui-tamc__code">{pretty(call().input)}</pre>
                        </Show>
                        <div class="ui-tamc__label">
                          {call().status === "failed" ? "Error" : "Output"}
                          <Show when={call().duration !== undefined}>
                            <span class="ui-tamc__label-meta">
                              {formatLatency(call().duration!)}
                            </span>
                          </Show>
                        </div>
                        <Show
                          when={call().status !== "running"}
                          fallback={
                            <p class="ui-tamc__code ui-tamc__waiting">Waiting for the result</p>
                          }
                        >
                          <pre
                            class="ui-tamc__code"
                            data-error={call().status === "failed" ? "" : undefined}
                          >
                            {call().status === "failed"
                              ? (call().error ?? pretty(call().output)) || "Failed"
                              : pretty(call().output) || "No output"}
                          </pre>
                        </Show>
                        <Show when={props.onReplay}>
                          <div class="ui-tamc__actions">
                            <Show when={edit() !== null && !parsed().valid}>
                              <span class="ui-tamc__invalid">Not valid JSON</span>
                            </Show>
                            <Show
                              when={edit() === null}
                              fallback={
                                <Button
                                  unstyled
                                  type="button"
                                  class="ui-tamc__btn"
                                  onClick={() => setEdit(() => null)}
                                >
                                  Cancel
                                </Button>
                              }
                            >
                              <Button
                                unstyled
                                type="button"
                                class="ui-tamc__btn"
                                onClick={() => setEdit(() => pretty(call().input))}
                                disabled={call().status === "running"}
                              >
                                Edit input
                              </Button>
                            </Show>
                            <Button
                              unstyled
                              type="button"
                              class="ui-tamc__btn ui-tamc__btn--primary"
                              onClick={replay}
                              disabled={!parsed().valid || call().status === "running"}
                            >
                              <ReplayIcon />
                              {edit() === null ? "Replay" : "Run"}
                            </Button>
                          </div>
                        </Show>
                      </div>
                    )}
                  </Show>
                </div>
              </Show>
            </section>
          )}
        </Show>
      </TabsContent>
      <Show when={!current()}>
        <div class="ui-tamc__stage" role="tabpanel" aria-label="Tools">
          <p class="ui-tamc__empty">No agents yet</p>
        </div>
      </Show>
    </Tabs>
  );
}
