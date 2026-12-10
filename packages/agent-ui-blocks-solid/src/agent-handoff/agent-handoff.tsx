import { For, createEffect, createMemo, createSignal, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-handoff/agent-handoff.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type RelayTaskStatus = "todo" | "working" | "done" | "warning";
export type RelayItemKind = "file" | "source" | "fact" | "decision" | "note";

export interface RelayAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: JSX.Element;
  description?: string;
  cost?: number;
  status?: "idle" | "working";
  tools?: RelayTool[];
}

export interface RelayTool {
  name: string;
  detail?: string;
  logo?: JSX.Element;
}

export interface RelayItem {
  id: string;
  label: string;
  kind?: RelayItemKind;
  lost?: boolean;
  why?: string;
}

export interface Relay {
  id: string;
  from: string;
  to: string;
  task: string;
  items: string[];
}

export interface RelayTask {
  id: string;
  title: string;
  logo?: JSX.Element;
  status: RelayTaskStatus;
  agent?: string;
  note?: string;
}

export interface AgentHandoffProps {
  agents: RelayAgent[];
  relays: Relay[];
  items: RelayItem[];
  tasks: RelayTask[];
  onAssign?: (task: RelayTask, agent: RelayAgent) => void;
  onRestore?: (relay: Relay, item: RelayItem) => void;
  className?: string;
}

const STATUS_WORD: Record<RelayTaskStatus, string> = {
  todo: "Ready",
  working: "Working",
  done: "Done",
  warning: "Needs attention",
};

const MONEY = new Intl.NumberFormat("en", { style: "currency", currency: "USD" });
const MONEY_FINE = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const MONEY_COMPACT = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

function renderCost(cost: number | undefined): string | null {
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0) return null;
  if (cost > 0 && cost < 0.001) return "<$0.001";
  if (cost < 0.01) return MONEY_FINE.format(cost);
  if (cost >= 10_000) return MONEY_COMPACT.format(cost);
  return MONEY.format(cost);
}

const STREAK_OPACITY = [
  0.06, 0.13, 0.27, 0.4, 0.53, 0.67, 0.8, 0.93, 0.93, 0.8, 0.67, 0.53, 0.4, 0.27, 0.13, 0.06,
];

const STREAK_ROWS = STREAK_OPACITY.map((opacity, index) => ({
  opacity,
  shift: index * 3,
}));

const STREAKS_OUT = STREAK_ROWS.map(({ opacity, shift }, index) => ({
  key: `out-${index}`,
  opacity,
  shift,
}));

const STREAKS_IN = STREAK_ROWS.map(({ opacity, shift }, index) => ({
  key: `in-${index}`,
  opacity,
  shift,
}));

interface Segment {
  index: number;
  a: string;
  b: string;
  lengthA: number;
  lengthB: number;
  ax: number;
  bx: number;
  bottom: number;
  leftX: number;
  rightX: number;
  colTop: number;
  passed: boolean;
}

interface DragState {
  relay: Relay;
  x: number;
  y: number;
  over: number | null;
}

interface Picked {
  relay: Relay;
  fromIndex: number;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function kindIcon(kind: RelayItemKind | undefined): JSX.Element {
  switch (kind) {
    case "source":
      return (
        <path d="M5 7a1.8 1.8 0 0 0 2.6 0l1.4-1.4a1.8 1.8 0 0 0-2.6-2.6l-.4.4M7 5a1.8 1.8 0 0 0-2.6 0L3 6.4A1.8 1.8 0 0 0 5.6 9l.4-.4" />
      );
    case "file":
      return <path d="M7 1.5H3.5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V4Zm0 0V4h2.5" />;
    case "decision":
      return <path d="m3 6.2 2 2L9.2 4" />;
    case "fact":
      return <path d="M2.5 9.5v-3M5 9.5v-6M7.5 9.5v-3M10 9.5v-4.5" />;
    default:
      return <path d="M2.5 4h7M2.5 6.5h7M2.5 9h4" />;
  }
}

function lostIcon(): JSX.Element {
  return (
    <>
      <circle cx="6" cy="6" r="4" />
      <path d="m3.2 8.8 5.6-5.6" />
    </>
  );
}

function statusIcon(status: RelayTaskStatus): JSX.Element {
  switch (status) {
    case "done":
      return <circle cx="6" cy="6" r="3.4" fill="currentColor" />;
    case "working":
      return (
        <>
          <circle cx="6" cy="6" r="4" opacity="0.28" />
          <path d="M6 2a4 4 0 0 1 4 4" />
        </>
      );
    case "warning":
      return (
        <>
          <path d="M6 1.8 11 10.2H1Z" />
          <path d="M6 4.8v2.4M6 8.8v.1" />
        </>
      );
    default:
      return <circle cx="6" cy="6" r="4" />;
  }
}

function arrowIcon(): JSX.Element {
  return <path d="M2 6h7M7 3.5 9.5 6 7 8.5" />;
}

function closeIcon(): JSX.Element {
  return <path d="m3 3 6 6M9 3 3 9" />;
}

function Swap(props: {
  value: string;
  class?: string;
  render: (value: string) => JSX.Element;
}): JSX.Element {
  const [leaving, setLeaving] = createSignal<string | null>(null);
  let last: string = untrack(() => props.value);

  createEffect(
    () => [props.value] as const,
    ([value]) => {
      if (last === value) return undefined;
      const previous = last;
      last = value;
      setLeaving(() => previous);
      const timer = window.setTimeout(() => setLeaving(() => null), 380);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <span class={cn("ui-ahc__swap", props.class)}>
      {leaving() ? (
        <span class="ui-ahc__swap-layer" data-leaving="">
          {props.render(leaving()!)}
        </span>
      ) : null}
      <span class="ui-ahc__swap-layer" data-coming={leaving() ? "" : undefined}>
        {props.render(props.value)}
      </span>
    </span>
  );
}

export function AgentHandoff(props: AgentHandoffProps): JSX.Element {
  let rootEl: HTMLDivElement | undefined;
  let flowEl: HTMLDivElement | undefined;
  const agentEls: Array<HTMLDivElement | undefined> = [];
  const colEls: Array<HTMLElement | undefined> = [];

  const [segments, setSegments] = createSignal<Segment[]>([]);
  const [openCard, setOpenCard] = createSignal<string | null>(null);
  const [openWhy, setOpenWhy] = createSignal<string | null>(null);
  const [peek, setPeek] = createSignal<string | null>(null);
  const [picked, setPicked] = createSignal<Picked | null>(null);
  const [drag, setDrag] = createSignal<DragState | null>(null);

  let press: { relay: Relay; x: number; y: number } | null = null;
  let suppressClick = false;

  const agentIndex = (id: string): number => props.agents.findIndex((agent) => agent.id === id);

  const measure = (agents: RelayAgent[]) => {
    const root = rootEl;
    const flow = flowEl;
    if (!root || !flow || agents.length < 2) {
      setSegments(() => []);
      return;
    }
    const rootRect = root.getBoundingClientRect();
    // Scaled preview panes report transformed rects; the SVG is drawn in
    // layout pixels, so divide by the transform scale. The connector elbows
    // straddle the midpoint of the row gap, which also keeps them visible when
    // the preview shrinks the gap.
    const scale = root.offsetWidth ? rootRect.width / root.offsetWidth : 1;
    const rectOf = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return {
        x: (rect.left - rootRect.left) / scale,
        y: (rect.top - rootRect.top) / scale,
        w: rect.width / scale,
        h: rect.height / scale,
      };
    };
    const next: Segment[] = [];
    for (let i = 0; i < agents.length - 1; i += 1) {
      const fromAgent = agentEls[i];
      const toAgent = agentEls[i + 1];
      const column = colEls[i];
      if (!fromAgent || !toAgent || !column) continue;
      const fromBox = rectOf(fromAgent);
      const toBox = rectOf(toAgent);
      const colBox = rectOf(column);
      const ax = fromBox.x + fromBox.w / 2;
      const bx = toBox.x + toBox.w / 2;
      const bottom = fromBox.y + fromBox.h;
      const colTop = colBox.y;
      const colCenter = colBox.x + colBox.w / 2;
      const leftX = colCenter - 14;
      const rightX = colCenter + 14;
      const mid = round(bottom + (colTop - bottom) / 2);
      const elbow = (x1: number, y1: number, x2: number, y2: number): string => {
        const dx = x2 - x1;
        if (Math.abs(dx) < 2) return `M${round(x1)} ${round(y1)}V${round(y2)}`;
        const radius = Math.max(
          0,
          Math.min(8, Math.abs(dx) / 2, Math.abs(mid - y1) - 1, Math.abs(y2 - mid) - 1),
        );
        const sx = Math.sign(dx);
        const sy = Math.sign(mid - y1);
        const ey = Math.sign(y2 - mid);
        return `M${round(x1)} ${round(y1)}V${round(mid - sy * radius)}Q${round(x1)} ${mid} ${round(x1 + sx * radius)} ${mid}H${round(x2 - sx * radius)}Q${round(x2)} ${mid} ${round(x2)} ${round(mid + ey * radius)}V${round(y2)}`;
      };
      const a = elbow(ax, bottom, leftX, colTop);
      const b = elbow(rightX, colTop, bx, bottom);
      const lengthA = Math.abs(mid - bottom) + Math.abs(leftX - ax) + Math.abs(colTop - mid);
      const lengthB = Math.abs(mid - colTop) + Math.abs(bx - rightX) + Math.abs(bottom - mid);
      next.push({
        index: i,
        a,
        b,
        lengthA,
        lengthB,
        ax,
        bx,
        bottom,
        leftX,
        rightX,
        colTop,
        passed: false,
      });
    }
    setSegments(() => next);
  };

  // Only the crew size changes the connector topology; re-observing on every
  // cost tick would rebuild the observer every 100 ms of the demo.
  createEffect(
    () => props.agents.length,
    () => {
      measure(props.agents);
      const root = rootEl;
      if (!root || typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(() => measure(props.agents));
      observer.observe(root);
      let alive = true;
      void document.fonts?.ready.then(
        () => {
          if (alive) measure(props.agents);
          return undefined;
        },
        () => undefined,
      );
      return () => {
        alive = false;
        observer.disconnect();
      };
    },
  );

  const pairs = createMemo(() =>
    props.agents.slice(0, props.agents.length - 1).map((from, index) => ({
      from,
      to: props.agents[index + 1]!,
      index,
    })),
  );

  const rows = createMemo(() =>
    props.agents.map((agent, index) => ({
      agent,
      index,
    })),
  );

  const passCount = createMemo(() => {
    const gaps = new Set<number>();
    for (const relay of props.relays) {
      const from = agentIndex(relay.from);
      const to = agentIndex(relay.to);
      if (from >= 0 && to > from) gaps.add(from);
    }
    return gaps;
  });

  const handedFrom = createMemo(() => {
    const map = new Map<string, Relay[]>();
    for (const relay of props.relays) {
      const from = agentIndex(relay.from);
      const to = agentIndex(relay.to);
      if (from < 0 || to <= from) continue;
      const list = map.get(relay.from) ?? [];
      list.push(relay);
      map.set(relay.from, list);
    }
    for (const list of map.values()) list.reverse();
    return map;
  });

  const taskOf = (relay: Relay): RelayTask | undefined =>
    props.tasks.find((task) => task.title === relay.task);

  const itemOf = (id: string): RelayItem | undefined => props.items.find((item) => item.id === id);

  const assign = (relay: Relay, toIndex: number) => {
    const task = props.tasks.find((entry) => entry.title === relay.task);
    const agent = props.agents[toIndex];
    if (task && agent) {
      props.onAssign?.(task, agent);
    }
    setPicked(() => null);
  };

  const handleAgentKey = (
    event: KeyboardEvent & { currentTarget: HTMLDivElement },
    index: number,
  ) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const chosen = picked();
    if (chosen && index > chosen.fromIndex) {
      assign(chosen.relay, index);
      return;
    }
    const agent = props.agents[index];
    if (!agent) return;
    const working = props.tasks.find(
      (task) => task.status === "working" && task.agent === agent.id,
    );
    const shown =
      working ?? (index === 0 ? props.tasks.find((task) => task.status === "todo") : undefined);
    if (!shown) return;
    setPeek((current) => (current === agent.id ? null : agent.id));
  };

  const handleCardPointerDown = (
    event: PointerEvent & { currentTarget: HTMLButtonElement },
    relay: Relay,
  ) => {
    if (event.button !== 0) return;
    press = { relay, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleCardPointerMove = (event: PointerEvent & { currentTarget: HTMLButtonElement }) => {
    const start = press;
    if (!start) return;
    if (!drag() && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
    const root = rootEl;
    if (!root) return;
    const rootRect = root.getBoundingClientRect();
    const target =
      typeof document.elementFromPoint === "function"
        ? document
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest<HTMLElement>(".ui-ahc__agent")
        : null;
    const raw = target?.getAttribute("data-i");
    const over = raw === null || raw === undefined ? null : Number(raw);
    suppressClick = true;
    setDrag(() => ({
      relay: start.relay,
      x: event.clientX - rootRect.left,
      y: event.clientY - rootRect.top,
      over: Number.isNaN(over) ? null : over,
    }));
  };

  const handleCardPointerUp = () => {
    const start = press;
    const current = drag();
    press = null;
    if (!start) return;
    setDrag(() => null);
    if (!current) return;
    const from = agentIndex(start.relay.from);
    if (from >= 0 && current.over !== null && current.over > from) {
      assign(start.relay, current.over);
    }
  };

  const holding = (): boolean => picked() !== null || drag() !== null;
  const carrying = (): boolean => drag() !== null;

  const gapState = (index: number): "over" | "blocked" | null => {
    const current = drag();
    const chosen = picked();
    const from = current ? agentIndex(current.relay.from) : chosen ? chosen.fromIndex : -1;
    if (from < 0) return null;
    if (index <= from) return "blocked";
    if (current && current.over === index) return "over";
    return null;
  };

  return (
    <div
      ref={(node) => {
        rootEl = node;
      }}
      class={cn("ui-ahc", props.className)}
      style={withVars({ "--n": props.agents.length })}
      data-holding={holding() ? "" : undefined}
      data-carrying={carrying() ? "" : undefined}
    >
      {props.agents.length > 0 ? (
        <>
          <svg class="ui-ahc__lines" aria-hidden="true">
            <For each={segments()} keyed={(segment) => segment.index}>
              {(segment) => {
                const passed = (): boolean => passCount().has(segment().index);
                return (
                  <g data-passed={passed() ? "" : undefined}>
                    <path class="ui-ahc__line" d={segment().a} />
                    <path class="ui-ahc__line" d={segment().b} />
                    {passed() ? (
                      <g class="ui-ahc__light">
                        <For each={STREAKS_OUT}>
                          {(streak) => (
                            <path
                              class="ui-ahc__streak"
                              d={segment().a}
                              style={withVars({
                                "--len": `${round(segment().lengthA)}px`,
                                "--shift": `${streak.shift}px`,
                                "--o": streak.opacity,
                              })}
                            />
                          )}
                        </For>
                        <For each={STREAKS_IN}>
                          {(streak) => (
                            <path
                              class="ui-ahc__streak"
                              data-on=""
                              d={segment().b}
                              style={withVars({
                                "--len": `${round(segment().lengthB)}px`,
                                "--shift": `${streak.shift}px`,
                                "--o": streak.opacity,
                              })}
                            />
                          )}
                        </For>
                      </g>
                    ) : null}
                  </g>
                );
              }}
            </For>
          </svg>
          <div
            class="ui-ahc__flow"
            ref={(node) => {
              flowEl = node;
            }}
          >
            <For each={rows()} keyed={(row) => row.agent.id}>
              {(row, index) => {
                const agent = () => row().agent;
                const working = (): RelayTask | undefined =>
                  props.tasks.find(
                    (task) => task.status === "working" && task.agent === agent().id,
                  );
                const current = (): RelayTask | undefined =>
                  working() ??
                  (index() === 0 ? props.tasks.find((task) => task.status === "todo") : undefined);
                const todos = (): RelayTask[] =>
                  index() === 0 ? props.tasks.filter((task) => task.status === "todo") : [];
                const more = (): number =>
                  current()?.status === "todo" && todos().length > 1 ? todos().length - 1 : 0;
                const status = (): string => (working() ? "working" : "idle");
                const peekOpen = (): boolean => peek() === agent().id && Boolean(current());
                const gap = (): "over" | "blocked" | null => gapState(index());
                const cost = () => renderCost(agent().cost);
                return (
                  <div
                    ref={(node) => {
                      agentEls[index()] = node;
                    }}
                    class="ui-ahc__agent"
                    data-status={status()}
                    data-i={index()}
                    role="button"
                    tabindex={0}
                    aria-label={
                      picked()
                        ? `Give the task to ${agent().name}`
                        : current()
                          ? `${agent().name} – ${current()!.title}`
                          : agent().name
                    }
                    aria-expanded={picked() ? undefined : peekOpen() ? "true" : "false"}
                    data-peek={peekOpen() ? "" : undefined}
                    data-over={gap() === "over" ? "" : undefined}
                    data-blocked={gap() === "blocked" ? "" : undefined}
                    style={withVars({ "--c": index() * 2 + 1 })}
                    onClick={() => {
                      const chosen = picked();
                      if (chosen) {
                        if (index() > chosen.fromIndex) assign(chosen.relay, index());
                        return;
                      }
                      if (!current()) return;
                      setPeek((value) => (value === agent().id ? null : agent().id));
                    }}
                    onKeyDown={(event) => handleAgentKey(event, index())}
                  >
                    <span class="ui-ahc__top">
                      <span class="ui-ahc__face" aria-hidden="true">
                        {agent().avatar ?? initials(agent().name)}
                      </span>
                      <span class="ui-ahc__who">
                        <span class="ui-ahc__name" dir="auto" title={agent().name}>
                          {agent().name}
                        </span>
                        {agent().model ? (
                          <span class="ui-ahc__model" dir="auto" title={agent().model}>
                            {agent().model}
                          </span>
                        ) : null}
                      </span>
                      {cost() ? (
                        <span
                          class="ui-ahc__cost"
                          data-live={status() === "working" ? "" : undefined}
                          title={`Cost so far: ${cost()}`}
                        >
                          {cost()}
                        </span>
                      ) : null}
                      <span class="ui-ahc__status" data-status={status()}>
                        <Swap
                          value={status()}
                          class="ui-ahc__status-word"
                          render={(value) =>
                            value === "working" ? (
                              <>
                                <svg
                                  class="ui-ahc__spin"
                                  viewBox="0 0 12 12"
                                  fill="none"
                                  stroke="currentColor"
                                  stroke-width="1.5"
                                  stroke-linecap="round"
                                  aria-hidden="true"
                                >
                                  <path d="M6 1.5a4.5 4.5 0 0 1 4.5 4.5" />
                                </svg>
                                <span>Working</span>
                              </>
                            ) : (
                              "Idle"
                            )
                          }
                        />
                      </span>
                    </span>
                    <span class="ui-ahc__desc" dir="auto" title={agent().description}>
                      {agent().description}
                    </span>
                    <span class="ui-ahc__now">
                      <span class="ui-ahc__swap">
                        <span class="ui-ahc__swap-layer">
                          {current() ? (
                            current()!.status === "working" ? (
                              <>
                                {current()!.logo ? (
                                  <span class="ui-ahc__logo">{current()!.logo}</span>
                                ) : null}
                                <span class="ui-ahc__now-task" dir="auto" title={current()!.title}>
                                  {current()!.title}
                                </span>
                                {current()!.note ? (
                                  <span class="ui-ahc__now-note ui-ahc__shine">
                                    {current()!.note}
                                  </span>
                                ) : null}
                              </>
                            ) : (
                              <>
                                <span class="ui-ahc__now-idle">Up next</span>
                                {current()!.logo ? (
                                  <span class="ui-ahc__logo">{current()!.logo}</span>
                                ) : null}
                                <span class="ui-ahc__now-task" dir="auto" title={current()!.title}>
                                  {current()!.title}
                                </span>
                                {more() > 0 ? (
                                  <span class="ui-ahc__now-more" title={`${more()} more`}>
                                    +{more()}
                                  </span>
                                ) : null}
                              </>
                            )
                          ) : (
                            <span class="ui-ahc__now-idle">Ready for a task</span>
                          )}
                        </span>
                      </span>
                    </span>
                    {peekOpen() && current() ? (
                      <div
                        class="ui-ahc__peek"
                        role="dialog"
                        aria-label={current()!.title}
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => event.stopPropagation()}
                      >
                        <div class="ui-ahc__peek-head">
                          {current()!.logo ? (
                            <span class="ui-ahc__logo">{current()!.logo}</span>
                          ) : null}
                          <span class="ui-ahc__peek-title" dir="auto" title={current()!.title}>
                            {current()!.title}
                          </span>
                          <Button
                            unstyled
                            type="button"
                            class="ui-ahc__peek-x"
                            aria-label="Close"
                            onClick={() => setPeek(() => null)}
                          >
                            <svg
                              viewBox="0 0 12 12"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.2"
                              stroke-linecap="round"
                              aria-hidden="true"
                            >
                              {closeIcon()}
                            </svg>
                          </Button>
                        </div>
                        <div class="ui-ahc__peek-state">
                          {current()!.status === "working" ? (
                            <span class="ui-ahc__shine">{current()!.note ?? "Working"}</span>
                          ) : (
                            "Up next"
                          )}
                        </div>
                        <div class="ui-ahc__peek-body">
                          <p class="ui-ahc__peek-desc">{agent().description}</p>
                          {agent().tools?.length ? (
                            <>
                              <span class="ui-ahc__peek-label">Tools</span>
                              <ul class="ui-ahc__tools">
                                <For each={agent().tools}>
                                  {(tool) => (
                                    <li class="ui-ahc__tool">
                                      <span class="ui-ahc__logo">
                                        {tool.logo ?? (
                                          <svg
                                            viewBox="0 0 12 12"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="1.2"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            aria-hidden="true"
                                          >
                                            {kindIcon("file")}
                                          </svg>
                                        )}
                                      </span>
                                      <span class="ui-ahc__tool-name" dir="auto" title={tool.name}>
                                        {tool.name}
                                      </span>
                                      {tool.detail ? (
                                        <span class="ui-ahc__tool-detail" title={tool.detail}>
                                          {tool.detail}
                                        </span>
                                      ) : null}
                                    </li>
                                  )}
                                </For>
                              </ul>
                            </>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              }}
            </For>
            <For each={pairs()} keyed={(pair) => pair.from.id}>
              {(pair) => {
                const cards = (): Relay[] => handedFrom().get(pair().from.id) ?? [];
                return (
                  <section
                    ref={(node) => {
                      colEls[pair().index] = node;
                    }}
                    class="ui-ahc__col"
                    aria-label={`Handed from ${pair().from.name} to ${pair().to.name}`}
                    style={withVars({ "--c": pair().index * 2 + 2 })}
                  >
                    <span class="ui-ahc__col-head">
                      <span class="ui-ahc__col-who">
                        <span class="ui-ahc__col-face" aria-hidden="true">
                          {pair().from.avatar ?? initials(pair().from.name)}
                        </span>
                        <span class="ui-ahc__col-name" dir="auto">
                          {pair().from.name}
                        </span>
                        <span class="ui-ahc__col-arrow" aria-hidden="true">
                          <svg
                            viewBox="0 0 12 12"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.3"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                          >
                            {arrowIcon()}
                          </svg>
                        </span>
                        <span class="ui-ahc__col-face" aria-hidden="true">
                          {pair().to.avatar ?? initials(pair().to.name)}
                        </span>
                        <span class="ui-ahc__col-name" dir="auto">
                          {pair().to.name}
                        </span>
                      </span>
                      <span
                        class="ui-ahc__lane-n"
                        title={cards().length > 999 ? "999+" : undefined}
                      >
                        {cards().length > 999 ? "999+" : cards().length}
                      </span>
                    </span>
                    {cards().length === 0 ? (
                      <div class="ui-ahc__lane-empty">Nothing handed over yet</div>
                    ) : (
                      <ul class="ui-ahc__cards">
                        <For each={cards()} keyed={(relay) => relay.id}>
                          {(relay) => {
                            const task = (): RelayTask | undefined => taskOf(relay());
                            const status = (): RelayTaskStatus => task()?.status ?? "done";
                            const cardItems = (): RelayItem[] =>
                              relay()
                                .items.map((id) => itemOf(id))
                                .filter((entry): entry is RelayItem => Boolean(entry));
                            const lost = (): boolean => cardItems().some((item) => item.lost);
                            const visible = (): RelayItem[] =>
                              cardItems().filter((item) => !item.lost);
                            const dropped = (): RelayItem[] =>
                              cardItems().filter((item) => item.lost);
                            const isOpen = (): boolean => openCard() === relay().id;
                            const fromIndex = (): number => agentIndex(relay().from);
                            const held = (): boolean => picked()?.relay.id === relay().id;
                            const word = (): string => {
                              if (held()) return "Now tap an agent";
                              if (status() === "working")
                                return task()?.agent
                                  ? `With ${props.agents.find((agent) => agent.id === task()!.agent)?.name ?? "an agent"}`
                                  : "Handing on";
                              if (status() === "todo") return STATUS_WORD.todo;
                              return task()?.note ?? STATUS_WORD[status()];
                            };
                            return (
                              <li
                                class="ui-ahc__card"
                                data-status={status()}
                                data-lost={lost() ? "" : undefined}
                                data-open={isOpen() ? "" : undefined}
                              >
                                <Button
                                  unstyled
                                  type="button"
                                  class="ui-ahc__card-main"
                                  data-movable={task() ? "" : undefined}
                                  data-carried={drag()?.relay.id === relay().id ? "" : undefined}
                                  aria-expanded={isOpen() ? "true" : "false"}
                                  aria-pressed={task() ? (held() ? "true" : "false") : undefined}
                                  onClick={() => {
                                    if (suppressClick) {
                                      suppressClick = false;
                                      return;
                                    }
                                    setOpenCard((value) =>
                                      value === relay().id ? null : relay().id,
                                    );
                                  }}
                                  onDblClick={() => {
                                    if (!task()) return;
                                    setPicked(() => ({ relay: relay(), fromIndex: fromIndex() }));
                                  }}
                                  onPointerDown={(event) => handleCardPointerDown(event, relay())}
                                  onPointerMove={handleCardPointerMove}
                                  onPointerUp={handleCardPointerUp}
                                  onPointerCancel={handleCardPointerUp}
                                >
                                  <span class="ui-ahc__card-top">
                                    <span class="ui-ahc__card-mark">
                                      {task()?.logo ?? (
                                        <svg
                                          viewBox="0 0 12 12"
                                          fill="none"
                                          stroke="currentColor"
                                          stroke-width="1.2"
                                          stroke-linecap="round"
                                          stroke-linejoin="round"
                                          aria-hidden="true"
                                        >
                                          {kindIcon("file")}
                                        </svg>
                                      )}
                                    </span>
                                    <span class="ui-ahc__card-title">{relay().task}</span>
                                  </span>
                                  <span
                                    class="ui-ahc__card-desc"
                                    dir="auto"
                                    title={
                                      visible().length
                                        ? visible()
                                            .map((item) => item.label)
                                            .join(", ")
                                        : undefined
                                    }
                                  >
                                    {visible().length
                                      ? visible()
                                          .map((item) => item.label)
                                          .join(", ")
                                      : "All lost"}
                                  </span>
                                  <span class="ui-ahc__card-foot">
                                    <Swap
                                      value={word()}
                                      class="ui-ahc__card-state"
                                      render={() => (
                                        <>
                                          <span
                                            class="ui-ahc__state-icon"
                                            data-status={status()}
                                            aria-hidden="true"
                                          >
                                            <svg
                                              viewBox="0 0 12 12"
                                              fill="none"
                                              stroke="currentColor"
                                              stroke-width="1.2"
                                              stroke-linecap="round"
                                              stroke-linejoin="round"
                                            >
                                              {statusIcon(status())}
                                            </svg>
                                          </span>
                                          <span class="ui-ahc__card-word" dir="auto">
                                            {word()}
                                          </span>
                                        </>
                                      )}
                                    />
                                  </span>
                                </Button>
                                <div
                                  class="ui-ahc__fold"
                                  inert={!isOpen()}
                                  data-open={isOpen() ? "" : undefined}
                                >
                                  <div class="ui-ahc__clip">
                                    <ul class="ui-ahc__items">
                                      <For each={[...visible(), ...dropped()]}>
                                        {(item, at) => {
                                          const whyOpen = (): boolean =>
                                            openWhy() === `${relay().id}-${at()}`;
                                          return (
                                            <li class="ui-ahc__item-wrap">
                                              <Button
                                                unstyled
                                                type="button"
                                                class="ui-ahc__item"
                                                data-lost={item.lost ? "" : undefined}
                                                aria-expanded={
                                                  item.lost
                                                    ? whyOpen()
                                                      ? "true"
                                                      : "false"
                                                    : undefined
                                                }
                                                onClick={() => {
                                                  if (!item.lost) return;
                                                  setOpenWhy((value) =>
                                                    value === `${relay().id}-${at()}`
                                                      ? null
                                                      : `${relay().id}-${at()}`,
                                                  );
                                                }}
                                              >
                                                <span class="ui-ahc__kind">
                                                  <svg
                                                    viewBox="0 0 12 12"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="1.2"
                                                    stroke-linecap="round"
                                                    stroke-linejoin="round"
                                                    aria-hidden="true"
                                                  >
                                                    {item.lost ? lostIcon() : kindIcon(item.kind)}
                                                  </svg>
                                                </span>
                                                <span
                                                  class="ui-ahc__label"
                                                  dir="auto"
                                                  title={item.label}
                                                >
                                                  {item.label}
                                                </span>
                                              </Button>
                                              {item.lost && whyOpen() ? (
                                                <div class="ui-ahc__why">
                                                  <span>
                                                    {item.why ??
                                                      "It didn't make it to the next agent."}
                                                  </span>
                                                  {props.onRestore ? (
                                                    <Button
                                                      unstyled
                                                      type="button"
                                                      class="ui-ahc__restore"
                                                      onClick={() => {
                                                        props.onRestore?.(relay(), item);
                                                        setOpenWhy(() => null);
                                                      }}
                                                    >
                                                      Add back
                                                    </Button>
                                                  ) : null}
                                                </div>
                                              ) : null}
                                            </li>
                                          );
                                        }}
                                      </For>
                                    </ul>
                                  </div>
                                </div>
                              </li>
                            );
                          }}
                        </For>
                      </ul>
                    )}
                  </section>
                );
              }}
            </For>
          </div>
          <svg class="ui-ahc__lines ui-ahc__top-layer" aria-hidden="true">
            <For each={segments()} keyed={(segment) => segment.index}>
              {(segment) => {
                const passed = (): boolean => passCount().has(segment().index);
                return (
                  <g>
                    <circle
                      cx={round(segment().ax)}
                      cy={round(segment().bottom)}
                      r="3.25"
                      class="ui-ahc__dot"
                      data-passed={passed() ? "" : undefined}
                    />
                    <circle
                      cx={round(segment().bx)}
                      cy={round(segment().bottom)}
                      r="3.25"
                      class="ui-ahc__dot"
                      data-passed={passed() ? "" : undefined}
                    />
                    <circle
                      cx={round(segment().leftX)}
                      cy={round(segment().colTop)}
                      r="3.25"
                      class="ui-ahc__dot"
                      data-passed={passed() ? "" : undefined}
                    />
                    <circle
                      cx={round(segment().rightX)}
                      cy={round(segment().colTop)}
                      r="3.25"
                      class="ui-ahc__dot"
                      data-passed={passed() ? "" : undefined}
                    />
                  </g>
                );
              }}
            </For>
          </svg>
        </>
      ) : (
        <div class="ui-ahc__flow">
          <p class="ui-ahc__none">No agents yet</p>
        </div>
      )}
      {drag() ? (
        <div
          class="ui-ahc__ghost"
          style={{ left: `${drag()!.x + 12}px`, top: `${drag()!.y + 12}px` }}
        >
          <span class="ui-ahc__card-mark">
            {taskOf(drag()!.relay)?.logo ?? (
              <svg
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                stroke-width="1.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                {kindIcon("file")}
              </svg>
            )}
          </span>
          <span class="ui-ahc__card-title">{drag()!.relay.task}</span>
        </div>
      ) : null}
    </div>
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
