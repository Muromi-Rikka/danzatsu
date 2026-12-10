"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-lanes/agent-lanes.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui/popover";

export type LaneTaskStatus = "done" | "running" | "waiting" | "failed";
export type LaneTime = number | Date;

export interface LaneAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
}

export interface LaneTask {
  id: string;
  agentId: string;
  title: string;
  status: LaneTaskStatus;
  start: LaneTime;
  end?: LaneTime;
  relayTo?: string;
  ask?: string;
  summary?: string[];
  tools?: ReactNode[];
}

export interface AgentLanesProps {
  agents: LaneAgent[];
  tasks: LaneTask[];
  span?: number;
  now?: number;
  onApprove?: (task: LaneTask) => void;
  onReject?: (task: LaneTask) => void;
  onOpen?: (task: LaneTask) => void;
  title?: string;
  highlight?: string;
  className?: string;
}

const DEFAULT_SPAN = 30 * 60 * 1000;
/** One lane: the height the stylesheet reads as `--ui-alc-row`, and the spacing of the grid. */
const ROW = 48;
const MINUTE = 60 * 1000;
/** Tick steps in minutes; the first one that leaves at most six marks is the document's grid. */
const TICK_MINUTES = [1, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440];
const SLIDE_MS = 420;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

type RowVars = CSSProperties & { "--rows": number };

const WORD: Record<LaneTaskStatus, string> = {
  done: "Done",
  running: "Running",
  waiting: "Needs you",
  failed: "Failed",
};

function msOf(value: LaneTime): number {
  return typeof value === "number" ? value : value.getTime();
}

/** Duration text: minutes below an hour, then hours, then days. */
function timeText(value: number): string {
  const minutes = Math.max(0, Math.round(value / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 === 0 ? `${hours}h` : `${hours}h ${minutes % 60}m`;
  return hours % 24 === 0
    ? `${Math.floor(hours / 24)}d`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** The first letter or digit of every word, at most two characters. */
function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .map((word) => Array.from(word).find((character) => /[\p{L}\p{N}]/u.test(character)))
    .filter((character): character is string => character !== undefined);
  return letters.join("").slice(0, 2).toUpperCase();
}

/** A settled decision: approve restarts the task, reject closes it at the current clock. */
interface LaneOverride {
  status: LaneTaskStatus;
  end?: number;
}

type NodeStore = { current: Map<string, Set<HTMLElement>> };

function track(store: NodeStore, id: string) {
  return (node: HTMLElement | null) => {
    if (node === null) return;
    const nodes = store.current.get(id) ?? new Set<HTMLElement>();
    nodes.add(node);
    store.current.set(id, nodes);
  };
}

export function AgentLanes({
  agents,
  tasks,
  span = DEFAULT_SPAN,
  now,
  onApprove,
  onReject,
  onOpen,
  title = "Agents",
  highlight,
  className,
}: AgentLanesProps) {
  const uid = useId();
  const clock = useNow(now === undefined, now, 250);
  // The layer is anchored where the component mounted, so blocks ride left instead of
  // being re-cast every frame; `pos` is the layout height `H`.
  const [origin] = useState(() => clock);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const agentNodes = useRef<Map<string, Set<HTMLElement>>>(new Map());
  const laneNodes = useRef<Map<string, Set<HTMLElement>>>(new Map());
  const measured = useRef<{ height: number; rows: Map<string, number> } | null>(null);
  const heightDone = useRef<(() => void) | null>(null);
  const [overrides, setOverrides] = useState<Record<string, LaneOverride>>({});
  const [opened, setOpened] = useState<string | null>(null);

  const effective = tasks.map((task) => {
    const override = overrides[task.id];
    return override === undefined ? task : { ...task, ...override };
  });

  const from = origin - span;
  const shift = ((clock - origin) / span) * 100;
  const pos = (value: number) => ((value - origin) / span) * 100 + 100;

  const visible = effective.filter((task) => msOf(task.end ?? clock) > from);

  const step =
    (TICK_MINUTES.find((minutes) => span / (minutes * MINUTE) <= 6) ??
      Math.ceil(span / (24 * 360 * MINUTE)) * 1440) * MINUTE;
  const ago: number[] = [];
  for (let mark = span - step; mark > 0; mark -= step) ago.push(mark);

  const running = effective.filter((task) => task.status === "running").length;
  const waiting = effective.filter((task) => task.status === "waiting").length;

  function currentOf(agentId: string) {
    return effective.find(
      (task) =>
        task.agentId === agentId && (task.status === "running" || task.status === "waiting"),
    );
  }

  const curves = visible.flatMap((task) => {
    const target =
      task.relayTo === undefined ? undefined : effective.find((item) => item.id === task.relayTo);
    if (target === undefined) return [];
    const fromLane = agents.findIndex((agent) => agent.id === task.agentId);
    const toLane = agents.findIndex((agent) => agent.id === target.agentId);
    if (fromLane < 0 || toLane < 0) return [];
    const startX = pos(msOf(task.end ?? clock)) * 10;
    const endX = pos(msOf(target.start)) * 10;
    const startY = fromLane * ROW + ROW / 2;
    const endY = toLane * ROW + ROW / 2;
    const control = Math.max(24, Math.abs(endX - startX) / 2);
    return [
      {
        key: `${task.id}>${target.id}`,
        d: `M ${startX} ${startY} C ${startX + control} ${startY}, ${endX - control} ${endY}, ${endX} ${endY}`,
        live: target.status === "running",
      },
    ];
  });

  const scheme = agents.map((agent) => agent.id).join("\n");

  // Lanes and agent rows settle into a new order with FLIP; the body eases to its new
  // height with a CSS transition (react-doctor bans height keyframes).
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const nothing = () => {};
    if (body === null) return nothing;
    for (const [id, nodes] of agentNodes.current) {
      for (const node of nodes) if (!node.isConnected) nodes.delete(node);
      if (nodes.size === 0) agentNodes.current.delete(id);
    }
    for (const [id, nodes] of laneNodes.current) {
      for (const node of nodes) if (!node.isConnected) nodes.delete(node);
      if (nodes.size === 0) laneNodes.current.delete(id);
    }

    // oxlint-disable-next-line react/exhaustive-effect-dependencies
    const rows = new Map(agents.map((agent, index) => [agent.id, index * ROW]));
    const height = body.offsetHeight;
    const previous = measured.current;
    measured.current = { height, rows };
    if (previous === null) return nothing;
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return nothing;
    }

    for (const [id, top] of rows) {
      const before = previous.rows.get(id);
      const nodes = [...(agentNodes.current.get(id) ?? []), ...(laneNodes.current.get(id) ?? [])];
      for (const node of nodes) {
        if (typeof node.animate !== "function") continue;
        if (before === undefined) {
          node.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: SLIDE_MS,
            easing: EASE,
            delay: SLIDE_MS / 3,
          });
        } else if (before !== top) {
          node.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], {
            duration: SLIDE_MS,
            easing: EASE,
          });
        }
      }
    }

    if (previous.height === height || !Number.isFinite(previous.height)) return nothing;
    heightDone.current?.();
    body.style.transition = "none";
    body.style.height = `${previous.height}px`;
    body.style.overflow = "hidden";
    void body.getBoundingClientRect();
    body.style.transition = `height ${SLIDE_MS}ms ${EASE}`;
    body.style.height = `${height}px`;
    let timer = 0;
    const finish = () => {
      window.clearTimeout(timer);
      body.style.transition = "";
      body.style.height = "";
      body.style.overflow = "";
      heightDone.current = null;
    };
    const onEnd = (event: TransitionEvent) => {
      if (event.target === body && event.propertyName === "height") finish();
    };
    body.addEventListener("transitionend", onEnd);
    timer = window.setTimeout(finish, SLIDE_MS + 120);
    heightDone.current = finish;
    return () => {
      window.clearTimeout(timer);
      body.removeEventListener("transitionend", onEnd);
      finish();
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, [scheme]);

  function decide(task: LaneTask, approve: boolean) {
    setOpened(null);
    const handler = approve ? onApprove : onReject;
    if (handler !== undefined) {
      handler(task);
      return;
    }
    setOverrides((current) => ({
      ...current,
      [task.id]: approve ? { status: "running" } : { status: "failed", end: clock },
    }));
  }

  const openTask = opened === null ? undefined : visible.find((task) => task.id === opened);
  const laneIndex =
    openTask === undefined ? -1 : agents.findIndex((agent) => agent.id === openTask.agentId);
  const up = laneIndex >= agents.length / 2;
  const openAgent = laneIndex < 0 ? undefined : agents[laneIndex];

  return (
    <div className={cn("ui-alc", className)} ref={rootRef}>
      <Popover open={opened !== null} onOpenChange={(next) => !next && setOpened(null)}>
        <div className="ui-alc__card">
          <header className="ui-alc__bar">
            <span className="ui-alc__spark">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path
                  d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                  fill="currentColor"
                ></path>
                <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
              </svg>
            </span>
            <span className="ui-alc__title" title={title}>
              {title}
            </span>
            <span className="ui-alc__summary">
              <span data-kind="running">{`${running} running`}</span>
              {waiting > 0 && (
                <span data-kind="needs">{`${waiting} ${waiting === 1 ? "needs" : "need"} you`}</span>
              )}
            </span>
            <span className="ui-alc__window">{`Last ${timeText(span)}`}</span>
          </header>

          <div
            className="ui-alc__body"
            ref={bodyRef}
            style={{ "--rows": agents.length } as RowVars}
          >
            <ul className="ui-alc__agents">
              {agents.map((agent) => {
                const current = currentOf(agent.id);
                const state = current?.status ?? "idle";
                return (
                  <li
                    key={agent.id}
                    ref={track(agentNodes, agent.id)}
                    className="ui-alc__agent"
                    data-faded={highlight && highlight !== agent.id ? "" : undefined}
                  >
                    <span className="ui-alc__avatar" data-logo={agent.avatar ? "" : undefined}>
                      {agent.avatar ?? initials(agent.name)}
                    </span>
                    <span className="ui-alc__who" data-state={state}>
                      <span className="ui-alc__name-line">
                        <span className="ui-alc__name" dir="auto" title={agent.name}>
                          {agent.name}
                        </span>
                        <span
                          className="ui-alc__state"
                          data-show={state === "running" ? undefined : ""}
                          aria-hidden={state === "running"}
                        >
                          <span>{state === "waiting" ? "Needs you" : "Idle"}</span>
                        </span>
                      </span>
                      <span className="ui-alc__model">
                        {agent.model !== undefined && (
                          <span className="ui-alc__model-name" title={agent.model}>
                            {agent.model}
                          </span>
                        )}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="ui-alc__track">
              <div className="ui-alc__grid" aria-hidden="true">
                {ago.map((mark) => (
                  <span
                    key={mark}
                    className="ui-alc__tick"
                    style={{ left: `${100 - (mark / span) * 100}%` }}
                  >
                    <span>{`−${timeText(mark)}`}</span>
                  </span>
                ))}
              </div>

              <div className="ui-alc__clip">
                <div className="ui-alc__layer" style={{ transform: `translateX(${-shift}%)` }}>
                  <svg
                    className="ui-alc__curves"
                    viewBox={`0 0 1000 ${agents.length * ROW}`}
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    {curves.map((curve) => (
                      <path
                        key={curve.key}
                        d={curve.d}
                        data-live={curve.live ? "" : undefined}
                        vectorEffect="non-scaling-stroke"
                      ></path>
                    ))}
                  </svg>

                  {agents.map((agent, index) => (
                    <ul
                      key={agent.id}
                      ref={track(laneNodes, agent.id)}
                      className="ui-alc__lane"
                      aria-label={`${agent.name}'s tasks`}
                      data-faded={highlight && highlight !== agent.id ? "" : undefined}
                      style={{ top: `${index * ROW}px` }}
                    >
                      {visible
                        .filter((task) => task.agentId === agent.id)
                        .map((task) => {
                          const start = msOf(task.start);
                          const end = task.end === undefined ? clock : msOf(task.end);
                          const width = ((end - start) / span) * 100;
                          const duration = timeText(end - start);
                          const openId = opened === task.id;
                          const clipped =
                            task.end === undefined && start < from && end > from
                              ? (from - start) / (end - start)
                              : 0;

                          return (
                            <li
                              key={task.id}
                              className="ui-alc__slot"
                              data-status={task.status}
                              style={{ left: `${pos(start)}%`, width: `${width}%` }}
                            >
                              <PopoverTrigger asChild unstyled>
                                <Button
                                  unstyled
                                  type="button"
                                  data-task={task.id}
                                  className="ui-alc__block"
                                  data-status={task.status}
                                  title={task.title}
                                  style={
                                    clipped > 0
                                      ? { paddingLeft: `calc(${clipped * 100}% + 40px)` }
                                      : undefined
                                  }
                                  data-open={openId ? "" : undefined}
                                  aria-expanded={openId}
                                  aria-controls={`${uid}-${task.id}`}
                                  aria-label={`${agent.name}: ${task.title} – ${WORD[task.status]}${
                                    task.status === "done" ? `, took ${duration}` : `, ${duration}`
                                  }`}
                                  onClick={() => setOpened(openId ? null : task.id)}
                                >
                                  {task.tools && task.tools.length > 0 && (
                                    <span className="ui-alc__tools" aria-hidden="true">
                                      {task.tools.slice(0, 3).map((tool, toolIndex) => (
                                        // Tool marks are supplied ReactNode badges; the slice is capped at three.
                                        // eslint-disable-next-line react/no-array-index-key
                                        <span key={toolIndex} className="ui-alc__tool">
                                          {tool}
                                        </span>
                                      ))}
                                    </span>
                                  )}
                                  <span className="ui-alc__label" dir="auto">
                                    {task.title}
                                  </span>
                                </Button>
                              </PopoverTrigger>
                              {task.status === "waiting" && (
                                <span className="ui-alc__flag" aria-hidden="true">
                                  <svg
                                    width="12"
                                    height="12"
                                    viewBox="0 0 12 12"
                                    aria-hidden="true"
                                  >
                                    <path d="M6 1.8 10.8 10H1.2L6 1.8Z" fill="currentColor"></path>
                                  </svg>
                                  Needs you
                                </span>
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  ))}
                </div>
              </div>

              {openTask !== undefined &&
                openAgent !== undefined &&
                openTask.status === "waiting" && (
                  <PopoverContent
                    unstyled
                    inline
                    render={<div />}
                    initialFocus=".ui-alc__btn--primary"
                    className="ui-alc__pop ui-alc__ask"
                    id={`${uid}-${openTask.id}`}
                    role="dialog"
                    aria-label={`Decide: ${openTask.title}`}
                    data-up={up ? "" : undefined}
                    style={{
                      top: `${up ? laneIndex * ROW + 6 : laneIndex * ROW + ROW - 6}px`,
                      right: `${100 - pos(msOf(openTask.end ?? clock))}%`,
                    }}
                  >
                    <span className="ui-alc__ask-title" dir="auto">
                      {openTask.title}
                    </span>
                    {openTask.ask !== undefined && (
                      <span className="ui-alc__ask-text" dir="auto">
                        {openTask.ask}
                      </span>
                    )}
                    <span className="ui-alc__ask-actions">
                      <Button
                        unstyled
                        type="button"
                        className="ui-alc__btn"
                        onClick={() => decide(openTask, false)}
                      >
                        Reject
                      </Button>
                      <Button
                        unstyled
                        type="button"
                        className="ui-alc__btn ui-alc__btn--primary"
                        onClick={() => decide(openTask, true)}
                      >
                        Approve
                      </Button>
                    </span>
                  </PopoverContent>
                )}

              {openTask !== undefined &&
                openAgent !== undefined &&
                openTask.status !== "waiting" && (
                  <PopoverContent
                    unstyled
                    inline
                    render={(props) => <div {...props} role="tooltip" />}
                    className="ui-alc__pop ui-alc__tip"
                    id={`${uid}-${openTask.id}`}
                    data-up={up ? "" : undefined}
                    style={{
                      top: `${up ? laneIndex * ROW + 6 : laneIndex * ROW + ROW - 6}px`,
                      left: `${Math.max(
                        14,
                        Math.min(
                          86,
                          (Math.max(0, pos(msOf(openTask.start))) +
                            pos(msOf(openTask.end ?? clock))) /
                            2,
                        ),
                      )}%`,
                    }}
                  >
                    <span className="ui-alc__tip-head">
                      <span className="ui-alc__tip-name" dir="auto">
                        {openAgent.name}
                      </span>
                      <span>{`· ${WORD[openTask.status]} · ${timeText(
                        msOf(openTask.end ?? clock) - msOf(openTask.start),
                      )}`}</span>
                    </span>
                    {openTask.summary !== undefined && openTask.summary.length > 0 ? (
                      <ul className="ui-alc__tip-list">
                        {openTask.summary.map((point) => (
                          <li key={point} dir="auto">
                            {point}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="ui-alc__tip-title" dir="auto">
                        {openTask.title}
                      </span>
                    )}
                    {onOpen !== undefined && (
                      <Button
                        unstyled
                        type="button"
                        className="ui-alc__tip-open"
                        onClick={() => onOpen(openTask)}
                      >
                        Open
                      </Button>
                    )}
                  </PopoverContent>
                )}

              <span className="ui-alc__now" aria-hidden="true">
                <span>now</span>
              </span>
            </div>
          </div>
        </div>
      </Popover>
      <span className="ui-alc__sr" aria-live="polite">
        {waiting > 0 ? `${waiting} task${waiting === 1 ? "" : "s"} need you` : `${running} running`}
      </span>
    </div>
  );
}
