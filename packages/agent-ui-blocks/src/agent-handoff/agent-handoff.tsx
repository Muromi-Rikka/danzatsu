"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-handoff/agent-handoff.css";
import { Button } from "@danzatsu/agent-ui/button";

export type RelayTaskStatus = "todo" | "working" | "done" | "warning";
export type RelayItemKind = "file" | "source" | "fact" | "decision" | "note";

export interface RelayAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  description?: string;
  cost?: number;
  status?: "idle" | "working";
  tools?: RelayTool[];
}

export interface RelayTool {
  name: string;
  detail?: string;
  logo?: ReactNode;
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
  logo?: ReactNode;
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

function kindIcon(kind: RelayItemKind | undefined): ReactNode {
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

function lostIcon(): ReactNode {
  return (
    <>
      <circle cx="6" cy="6" r="4" />
      <path d="m3.2 8.8 5.6-5.6" />
    </>
  );
}

function statusIcon(status: RelayTaskStatus): ReactNode {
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

function arrowIcon(): ReactNode {
  return <path d="M2 6h7M7 3.5 9.5 6 7 8.5" />;
}

function closeIcon(): ReactNode {
  return <path d="m3 3 6 6M9 3 3 9" />;
}

function Swap<T extends string>({
  value,
  className,
  render,
}: {
  value: T;
  className?: string;
  render: (status: T) => ReactNode;
}) {
  const [leaving, setLeaving] = useState<T | null>(null);
  const last = useRef(value);

  useEffect(() => {
    if (last.current === value) return undefined;
    const previous = last.current;
    last.current = value;
    setLeaving(previous);
    const timer = window.setTimeout(() => setLeaving(null), 380);
    return () => window.clearTimeout(timer);
  }, [value]);

  return (
    <span className={cn("ui-ahc__swap", className)}>
      {leaving ? (
        <span className="ui-ahc__swap-layer" data-leaving="">
          {render(leaving)}
        </span>
      ) : null}
      <span className="ui-ahc__swap-layer" data-coming={leaving ? "" : undefined}>
        {render(value)}
      </span>
    </span>
  );
}

export function AgentHandoff({
  agents,
  relays,
  items,
  tasks,
  onAssign,
  onRestore,
  className,
}: AgentHandoffProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const flowRef = useRef<HTMLDivElement | null>(null);
  const agentRefs = useRef<Array<HTMLDivElement | null>>([]);
  const colRefs = useRef<Array<HTMLElement | null>>([]);

  const [segments, setSegments] = useState<Segment[]>([]);
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [openWhy, setOpenWhy] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const press = useRef<{ relay: Relay; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const agentIndex = useCallback(
    (id: string) => agents.findIndex((agent) => agent.id === id),
    [agents],
  );

  const measure = useCallback(() => {
    const root = rootRef.current;
    const flow = flowRef.current;
    if (!root || !flow || agents.length < 2) {
      setSegments([]);
      return;
    }
    const rootRect = root.getBoundingClientRect();
    // The demos are laid out at a fixed width and then scaled down by a CSS
    // transform (gallery panes, library cards). `getBoundingClientRect` reports
    // the transformed box, so divide by the scale to measure the layout the SVG
    // is drawn in; otherwise every connector lands at the scaled position.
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
      const fromAgent = agentRefs.current[i];
      const toAgent = agentRefs.current[i + 1];
      const column = colRefs.current[i];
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
    setSegments(next);
  }, [agents.length]);

  useLayoutEffect(() => {
    measure();
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measure());
    observer.observe(root);
    return () => observer.disconnect();
  }, [measure]);

  useEffect(() => {
    let alive = true;
    void document.fonts?.ready.then(
      () => {
        if (alive) measure();
        return undefined;
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [measure]);

  const lastAgentIndex = agents.length - 1;

  const passCount = useMemo(() => {
    const gaps = new Set<number>();
    for (const relay of relays) {
      const from = agentIndex(relay.from);
      const to = agentIndex(relay.to);
      if (from >= 0 && to > from) gaps.add(from);
    }
    return gaps;
  }, [agentIndex, relays]);

  const handedFrom = useMemo(() => {
    const map = new Map<string, Relay[]>();
    for (const relay of relays) {
      const from = agentIndex(relay.from);
      const to = agentIndex(relay.to);
      if (from < 0 || to <= from) continue;
      const list = map.get(relay.from) ?? [];
      list.push(relay);
      map.set(relay.from, list);
    }
    for (const list of map.values()) list.reverse();
    return map;
  }, [agentIndex, relays]);

  const taskOf = useCallback(
    (relay: Relay) => tasks.find((task) => task.title === relay.task),
    [tasks],
  );

  const itemOf = useCallback((id: string) => items.find((item) => item.id === id), [items]);

  const assign = useCallback(
    (relay: Relay, toIndex: number) => {
      const task = tasks.find((entry) => entry.title === relay.task);
      const agent = agents[toIndex];
      if (task && agent) {
        onAssign?.(task, agent);
      }
      setPicked(null);
    },
    [agents, onAssign, tasks],
  );

  const handleAgentKey = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, index: number) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      if (picked && index > picked.fromIndex) {
        assign(picked.relay, index);
        return;
      }
      const agent = agents[index];
      if (!agent) return;
      const working = tasks.find((task) => task.status === "working" && task.agent === agent.id);
      const shown =
        working ?? (index === 0 ? tasks.find((task) => task.status === "todo") : undefined);
      if (!shown) return;
      setPeek((current) => (current === agent.id ? null : agent.id));
    },
    [agents, assign, picked, tasks],
  );

  const handleCardPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, relay: Relay) => {
      if (event.button !== 0) return;
      press.current = { relay, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    [],
  );

  const handleCardPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const start = press.current;
      if (!start) return;
      if (!drag && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
      const root = rootRef.current;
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
      suppressClick.current = true;
      setDrag({
        relay: start.relay,
        x: event.clientX - rootRect.left,
        y: event.clientY - rootRect.top,
        over: Number.isNaN(over) ? null : over,
      });
    },
    [drag],
  );

  const handleCardPointerUp = useCallback(() => {
    const start = press.current;
    const current = drag;
    press.current = null;
    if (!start) return;
    setDrag(null);
    if (!current) return;
    const from = agentIndex(start.relay.from);
    if (from >= 0 && current.over !== null && current.over > from) {
      assign(start.relay, current.over);
    }
  }, [agentIndex, assign, drag]);

  const holding = picked !== null || drag !== null;
  const carrying = drag !== null;

  const gapState = (index: number): "over" | "blocked" | null => {
    const from = drag ? agentIndex(drag.relay.from) : picked ? picked.fromIndex : -1;
    if (from < 0) return null;
    if (index <= from) return "blocked";
    if (drag && drag.over === index) return "over";
    return null;
  };

  const availableSegments = segments.map((segment) =>
    Object.assign({}, segment, { passed: passCount.has(segment.index) }),
  );

  return (
    <div
      ref={rootRef}
      className={cn("ui-ahc", className)}
      style={withVars({ "--n": agents.length })}
      data-holding={holding ? "" : undefined}
      data-carrying={carrying ? "" : undefined}
    >
      {agents.length > 0 ? (
        <>
          <svg className="ui-ahc__lines" aria-hidden="true">
            {availableSegments.map((segment) => (
              <g key={segment.index} data-passed={segment.passed ? "" : undefined}>
                <path className="ui-ahc__line" d={segment.a} />
                <path className="ui-ahc__line" d={segment.b} />
                {segment.passed ? (
                  <g className="ui-ahc__light">
                    {STREAKS_OUT.map(({ key, opacity, shift }) => (
                      <path
                        key={key}
                        className="ui-ahc__streak"
                        d={segment.a}
                        style={withVars({
                          "--len": `${round(segment.lengthA)}px`,
                          "--shift": `${shift}px`,
                          "--o": opacity,
                        })}
                      />
                    ))}
                    {STREAKS_IN.map(({ key, opacity, shift }) => (
                      <path
                        key={key}
                        className="ui-ahc__streak"
                        data-on=""
                        d={segment.b}
                        style={withVars({
                          "--len": `${round(segment.lengthB)}px`,
                          "--shift": `${shift}px`,
                          "--o": opacity,
                        })}
                      />
                    ))}
                  </g>
                ) : null}
              </g>
            ))}
          </svg>
          <div className="ui-ahc__flow" ref={flowRef}>
            {agents.map((agent, index) => {
              const working = tasks.find(
                (task) => task.status === "working" && task.agent === agent.id,
              );
              const current =
                working ?? (index === 0 ? tasks.find((task) => task.status === "todo") : undefined);
              const todos = index === 0 ? tasks.filter((task) => task.status === "todo") : [];
              const more = current?.status === "todo" && todos.length > 1 ? todos.length - 1 : 0;
              const status = working ? "working" : "idle";
              const peekOpen = peek === agent.id && Boolean(current);
              const gap = gapState(index);
              const cost = renderCost(agent.cost);
              return (
                <div
                  key={agent.id}
                  ref={(node) => {
                    agentRefs.current[index] = node;
                  }}
                  className="ui-ahc__agent"
                  data-status={status}
                  data-i={index}
                  role="button"
                  tabIndex={0}
                  aria-label={
                    picked
                      ? `Give the task to ${agent.name}`
                      : current
                        ? `${agent.name} – ${current.title}`
                        : agent.name
                  }
                  aria-expanded={picked ? undefined : peekOpen}
                  data-peek={peekOpen ? "" : undefined}
                  data-over={gap === "over" ? "" : undefined}
                  data-blocked={gap === "blocked" ? "" : undefined}
                  style={withVars({ "--c": index * 2 + 1 })}
                  onClick={() => {
                    if (picked) {
                      if (index > picked.fromIndex) assign(picked.relay, index);
                      return;
                    }
                    if (!current) return;
                    setPeek((value) => (value === agent.id ? null : agent.id));
                  }}
                  onKeyDown={(event) => handleAgentKey(event, index)}
                >
                  <span className="ui-ahc__top">
                    <span className="ui-ahc__face" aria-hidden="true">
                      {agent.avatar ?? initials(agent.name)}
                    </span>
                    <span className="ui-ahc__who">
                      <span className="ui-ahc__name" dir="auto" title={agent.name}>
                        {agent.name}
                      </span>
                      {agent.model ? (
                        <span className="ui-ahc__model" dir="auto" title={agent.model}>
                          {agent.model}
                        </span>
                      ) : null}
                    </span>
                    {cost ? (
                      <span
                        className="ui-ahc__cost"
                        data-live={status === "working" ? "" : undefined}
                        title={`Cost so far: ${cost}`}
                      >
                        {cost}
                      </span>
                    ) : null}
                    <span className="ui-ahc__status" data-status={status}>
                      <Swap
                        value={status}
                        className="ui-ahc__status-word"
                        render={(value) =>
                          value === "working" ? (
                            <>
                              <svg
                                className="ui-ahc__spin"
                                viewBox="0 0 12 12"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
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
                  <span className="ui-ahc__desc" dir="auto" title={agent.description}>
                    {agent.description}
                  </span>
                  <span className="ui-ahc__now">
                    <span className="ui-ahc__swap">
                      <span className="ui-ahc__swap-layer">
                        {current ? (
                          current.status === "working" ? (
                            <>
                              {current.logo ? (
                                <span className="ui-ahc__logo">{current.logo}</span>
                              ) : null}
                              <span className="ui-ahc__now-task" dir="auto" title={current.title}>
                                {current.title}
                              </span>
                              {current.note ? (
                                <span className="ui-ahc__now-note ui-ahc__shine">
                                  {current.note}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <>
                              <span className="ui-ahc__now-idle">Up next</span>
                              {current.logo ? (
                                <span className="ui-ahc__logo">{current.logo}</span>
                              ) : null}
                              <span className="ui-ahc__now-task" dir="auto" title={current.title}>
                                {current.title}
                              </span>
                              {more > 0 ? (
                                <span className="ui-ahc__now-more" title={`${more} more`}>
                                  +{more}
                                </span>
                              ) : null}
                            </>
                          )
                        ) : (
                          <span className="ui-ahc__now-idle">Ready for a task</span>
                        )}
                      </span>
                    </span>
                  </span>
                  {peekOpen && current ? (
                    <div
                      className="ui-ahc__peek"
                      role="dialog"
                      aria-label={current.title}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <div className="ui-ahc__peek-head">
                        {current.logo ? <span className="ui-ahc__logo">{current.logo}</span> : null}
                        <span className="ui-ahc__peek-title" dir="auto" title={current.title}>
                          {current.title}
                        </span>
                        <Button
                          unstyled
                          type="button"
                          className="ui-ahc__peek-x"
                          aria-label="Close"
                          onClick={() => setPeek(null)}
                        >
                          <svg
                            viewBox="0 0 12 12"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                            aria-hidden="true"
                          >
                            {closeIcon()}
                          </svg>
                        </Button>
                      </div>
                      <div className="ui-ahc__peek-state">
                        {current.status === "working" ? (
                          <span className="ui-ahc__shine">{current.note ?? "Working"}</span>
                        ) : (
                          "Up next"
                        )}
                      </div>
                      <div className="ui-ahc__peek-body">
                        <p className="ui-ahc__peek-desc">{agent.description}</p>
                        {agent.tools?.length ? (
                          <>
                            <span className="ui-ahc__peek-label">Tools</span>
                            <ul className="ui-ahc__tools">
                              {agent.tools.map((tool) => (
                                <li key={tool.name} className="ui-ahc__tool">
                                  <span className="ui-ahc__logo">
                                    {tool.logo ?? (
                                      <svg
                                        viewBox="0 0 12 12"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                      >
                                        {kindIcon("file")}
                                      </svg>
                                    )}
                                  </span>
                                  <span className="ui-ahc__tool-name" dir="auto" title={tool.name}>
                                    {tool.name}
                                  </span>
                                  {tool.detail ? (
                                    <span className="ui-ahc__tool-detail" title={tool.detail}>
                                      {tool.detail}
                                    </span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          </>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
            {agents.slice(0, lastAgentIndex).map((from, index) => {
              const to = agents[index + 1];
              if (!to) return null;
              const cards = handedFrom.get(from.id) ?? [];
              return (
                <section
                  key={`${from.id}-${to.id}`}
                  ref={(node) => {
                    colRefs.current[index] = node;
                  }}
                  className="ui-ahc__col"
                  aria-label={`Handed from ${from.name} to ${to.name}`}
                  style={withVars({ "--c": index * 2 + 2 })}
                >
                  <span className="ui-ahc__col-head">
                    <span className="ui-ahc__col-who">
                      <span className="ui-ahc__col-face" aria-hidden="true">
                        {from.avatar ?? initials(from.name)}
                      </span>
                      <span className="ui-ahc__col-name" dir="auto">
                        {from.name}
                      </span>
                      <span className="ui-ahc__col-arrow" aria-hidden="true">
                        <svg
                          viewBox="0 0 12 12"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          {arrowIcon()}
                        </svg>
                      </span>
                      <span className="ui-ahc__col-face" aria-hidden="true">
                        {to.avatar ?? initials(to.name)}
                      </span>
                      <span className="ui-ahc__col-name" dir="auto">
                        {to.name}
                      </span>
                    </span>
                    <span
                      className="ui-ahc__lane-n"
                      title={cards.length > 999 ? "999+" : undefined}
                    >
                      {cards.length > 999 ? "999+" : cards.length}
                    </span>
                  </span>
                  {cards.length === 0 ? (
                    <div className="ui-ahc__lane-empty">Nothing handed over yet</div>
                  ) : (
                    <ul className="ui-ahc__cards">
                      {cards.map((relay) => {
                        const task = taskOf(relay);
                        const status = task?.status ?? "done";
                        const cardItems = relay.items
                          .map((id) => itemOf(id))
                          .filter((entry): entry is RelayItem => Boolean(entry));
                        const lost = cardItems.some((item) => item.lost);
                        const visible = cardItems.filter((item) => !item.lost);
                        const dropped = cardItems.filter((item) => item.lost);
                        const isOpen = openCard === relay.id;
                        const fromIndex = agentIndex(relay.from);
                        const held = picked?.relay.id === relay.id;
                        const word = held
                          ? "Now tap an agent"
                          : status === "working"
                            ? task?.agent
                              ? `With ${agents.find((agent) => agent.id === task.agent)?.name ?? "an agent"}`
                              : "Handing on"
                            : status === "todo"
                              ? STATUS_WORD.todo
                              : (task?.note ?? STATUS_WORD[status]);
                        return (
                          <li
                            key={relay.id}
                            className="ui-ahc__card"
                            data-status={status}
                            data-lost={lost ? "" : undefined}
                            data-open={isOpen ? "" : undefined}
                          >
                            <Button
                              unstyled
                              type="button"
                              className="ui-ahc__card-main"
                              data-movable={task ? "" : undefined}
                              data-carried={drag?.relay.id === relay.id ? "" : undefined}
                              aria-expanded={isOpen}
                              aria-pressed={task ? held : undefined}
                              onClick={() => {
                                if (suppressClick.current) {
                                  suppressClick.current = false;
                                  return;
                                }
                                setOpenCard((value) => (value === relay.id ? null : relay.id));
                              }}
                              onDoubleClick={() => {
                                if (!task) return;
                                setPicked({ relay, fromIndex });
                              }}
                              onPointerDown={(event) => handleCardPointerDown(event, relay)}
                              onPointerMove={handleCardPointerMove}
                              onPointerUp={handleCardPointerUp}
                              onPointerCancel={handleCardPointerUp}
                            >
                              <span className="ui-ahc__card-top">
                                <span className="ui-ahc__card-mark">
                                  {task?.logo ?? (
                                    <svg
                                      viewBox="0 0 12 12"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      {kindIcon("file")}
                                    </svg>
                                  )}
                                </span>
                                <span className="ui-ahc__card-title">{relay.task}</span>
                              </span>
                              <span
                                className="ui-ahc__card-desc"
                                dir="auto"
                                title={
                                  visible.length
                                    ? visible.map((item) => item.label).join(", ")
                                    : undefined
                                }
                              >
                                {visible.length
                                  ? visible.map((item) => item.label).join(", ")
                                  : "All lost"}
                              </span>
                              <span className="ui-ahc__card-foot">
                                <Swap
                                  value={word}
                                  className="ui-ahc__card-state"
                                  render={() => (
                                    <>
                                      <span
                                        className="ui-ahc__state-icon"
                                        data-status={status}
                                        aria-hidden="true"
                                      >
                                        <svg
                                          viewBox="0 0 12 12"
                                          fill="none"
                                          stroke="currentColor"
                                          strokeWidth="1.2"
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                        >
                                          {statusIcon(status)}
                                        </svg>
                                      </span>
                                      <span className="ui-ahc__card-word" dir="auto">
                                        {word}
                                      </span>
                                    </>
                                  )}
                                />
                              </span>
                            </Button>
                            <div
                              className="ui-ahc__fold"
                              inert={!isOpen}
                              data-open={isOpen ? "" : undefined}
                            >
                              <div className="ui-ahc__clip">
                                <ul className="ui-ahc__items">
                                  {[...visible, ...dropped].map((item, at) => {
                                    const whyOpen = openWhy === `${relay.id}-${at}`;
                                    return (
                                      <li key={item.id} className="ui-ahc__item-wrap">
                                        <Button
                                          unstyled
                                          type="button"
                                          className="ui-ahc__item"
                                          data-lost={item.lost ? "" : undefined}
                                          aria-expanded={item.lost ? whyOpen : undefined}
                                          onClick={() => {
                                            if (!item.lost) return;
                                            setOpenWhy((value) =>
                                              value === `${relay.id}-${at}`
                                                ? null
                                                : `${relay.id}-${at}`,
                                            );
                                          }}
                                        >
                                          <span className="ui-ahc__kind">
                                            <svg
                                              viewBox="0 0 12 12"
                                              fill="none"
                                              stroke="currentColor"
                                              strokeWidth="1.2"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                              aria-hidden="true"
                                            >
                                              {item.lost ? lostIcon() : kindIcon(item.kind)}
                                            </svg>
                                          </span>
                                          <span
                                            className="ui-ahc__label"
                                            dir="auto"
                                            title={item.label}
                                          >
                                            {item.label}
                                          </span>
                                        </Button>
                                        {item.lost && whyOpen ? (
                                          <div className="ui-ahc__why">
                                            <span>
                                              {item.why ?? "It didn't make it to the next agent."}
                                            </span>
                                            {onRestore ? (
                                              <Button
                                                unstyled
                                                type="button"
                                                className="ui-ahc__restore"
                                                onClick={() => {
                                                  onRestore(relay, item);
                                                  setOpenWhy(null);
                                                }}
                                              >
                                                Add back
                                              </Button>
                                            ) : null}
                                          </div>
                                        ) : null}
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          <svg className="ui-ahc__lines ui-ahc__top-layer" aria-hidden="true">
            {availableSegments.map((segment) => (
              <g key={segment.index}>
                <circle
                  cx={round(segment.ax)}
                  cy={round(segment.bottom)}
                  r="3.25"
                  className="ui-ahc__dot"
                  data-passed={segment.passed ? "" : undefined}
                />
                <circle
                  cx={round(segment.bx)}
                  cy={round(segment.bottom)}
                  r="3.25"
                  className="ui-ahc__dot"
                  data-passed={segment.passed ? "" : undefined}
                />
                <circle
                  cx={round(segment.leftX)}
                  cy={round(segment.colTop)}
                  r="3.25"
                  className="ui-ahc__dot"
                  data-passed={segment.passed ? "" : undefined}
                />
                <circle
                  cx={round(segment.rightX)}
                  cy={round(segment.colTop)}
                  r="3.25"
                  className="ui-ahc__dot"
                  data-passed={segment.passed ? "" : undefined}
                />
              </g>
            ))}
          </svg>
        </>
      ) : (
        <div className="ui-ahc__flow">
          <p className="ui-ahc__none">No agents yet</p>
        </div>
      )}
      {drag ? (
        <div className="ui-ahc__ghost" style={{ left: drag.x + 12, top: drag.y + 12 }}>
          <span className="ui-ahc__card-mark">
            {taskOf(drag.relay)?.logo ?? (
              <svg
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {kindIcon("file")}
              </svg>
            )}
          </span>
          <span className="ui-ahc__card-title">{drag.relay.task}</span>
        </div>
      ) : null}
    </div>
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
