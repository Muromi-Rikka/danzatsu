"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import { renderCostDefault } from "@danzatsu/agent-ui-core/lib/format";
import { DbcMark, SparkMark } from "./delegate-board-icons";
import "@danzatsu/agent-ui-core/css/delegate-board/delegate-board.css";
import { Button } from "@danzatsu/agent-ui/button";

export type DelegateMode = "auto" | "manual";

export interface DelegateAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  current?: number;
  rate?: number;
}

export interface DelegateTask {
  id: string;
  title: string;
  estimate: number;
  tools?: string[];
  agentId?: string;
}

export interface DelegateSuggestion {
  taskId: string;
  agentId: string;
}

type Assign = (taskId: string, agentId: string | null) => void;

export interface DelegateBoardProps {
  agents: DelegateAgent[];
  tasks: DelegateTask[];
  onAssign?: (taskId: string, agentId: string | null) => void;
  mode?: DelegateMode;
  defaultMode?: DelegateMode;
  onModeChange?: (mode: DelegateMode) => void;
  suggestion?: DelegateSuggestion | null;
  now?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const NO_SUGGESTION: DelegateSuggestion | null = null;
const MINUTE = 60_000;
const LONG_TASKS = 12;
const SHOWN_CHIPS = 3;
const MOVE_MS = 480;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

/** The live chunk skips every FLIP glide when the viewer asks for less motion. */
function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function dayStart(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** "22:32", "Tue 22:32" or "Jan 12" — the chunk's day-aware clock. */
function clockLabel(at: number, now: number): string {
  const days = Math.round((dayStart(at) - dayStart(now)) / 86_400_000);
  if (days <= 0) return clockWords(at);
  if (days < 7) {
    return `${new Date(at).toLocaleDateString("en-US", { weekday: "short" })} ${clockWords(at)}`;
  }
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function shortMinutes(minutes: number): string {
  const total = Math.round(minutes);
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  return hours < 24
    ? `${hours}h ${String(total % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function agentUnder(clientX: number, clientY: number): string | null {
  return (
    document
      .elementFromPoint?.(clientX, clientY)
      ?.closest("[data-agent]")
      ?.getAttribute("data-agent") ?? null
  );
}

function overPile(clientX: number, clientY: number): boolean {
  return document.elementFromPoint?.(clientX, clientY)?.closest(".ui-dbc__pile") != null;
}

function clockWords(at: number): string {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function Grip() {
  return (
    <span className="ui-dbc__grip">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <circle cx="4.3" cy="3" r="0.95" fill="currentColor"></circle>
        <circle cx="7.7" cy="3" r="0.95" fill="currentColor"></circle>
        <circle cx="4.3" cy="6" r="0.95" fill="currentColor"></circle>
        <circle cx="7.7" cy="6" r="0.95" fill="currentColor"></circle>
        <circle cx="4.3" cy="9" r="0.95" fill="currentColor"></circle>
        <circle cx="7.7" cy="9" r="0.95" fill="currentColor"></circle>
      </svg>
    </span>
  );
}

function Spin() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="ui-dbc__spin">
      <circle
        cx="6"
        cy="6"
        r="4.6"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1.6"
      ></circle>
      <path
        d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      ></path>
    </svg>
  );
}

interface ToolProps {
  tools: readonly string[];
}

function ToolMarks({ tools }: ToolProps) {
  if (tools.length === 0) return null;
  return (
    <span className="ui-dbc__tools" aria-hidden="true">
      {tools.map((tool) => {
        const mark = DbcMark({ name: tool });
        if (!mark) return null;
        return (
          <span className="ui-dbc__tool" key={tool}>
            {mark}
          </span>
        );
      })}
    </span>
  );
}

interface TaskPartsProps {
  task: DelegateTask;
}

function TaskParts({ task }: TaskPartsProps) {
  const tools = task.tools ?? [];
  return (
    <>
      <Grip />
      <span className="ui-dbc__task-main">
        <span className="ui-dbc__task-title" dir="auto" title={task.title}>
          {task.title}
        </span>
        <span className="ui-dbc__task-meta">
          <ToolMarks tools={tools} />~{task.estimate} min
        </span>
      </span>
    </>
  );
}

interface DragState {
  taskId: string;
  from: "pile" | "queue";
  left: number;
  top: number;
  width: number;
}

export function DelegateBoard({
  agents,
  tasks,
  onAssign,
  mode,
  defaultMode = "manual",
  onModeChange,
  suggestion = NO_SUGGESTION,
  now,
  renderCost = renderCostDefault,
  title = "Delegate",
  className,
}: DelegateBoardProps) {
  const [current, setMode] = useChange(mode, defaultMode, onModeChange);
  const clock = useNow(now === undefined, now);
  const [moved, setMoved] = useState<Record<string, string | null>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [target, setTarget] = useState(0);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [log, setLog] = useState("");

  const root = useRef<HTMLDivElement>(null);
  const grip = useRef<{
    taskId: string;
    from: "pile" | "queue";
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    moved: boolean;
  } | null>(null);
  const tracks = useRef(new Map<string, HTMLElement>());
  const positions = useRef(new Map<string, DOMRect>());
  const dropRect = useRef<{ id: string; rect: DOMRect } | null>(null);

  const pileId = `${useId()}-pile`;
  const agentsId = `${useId()}-agents`;
  const howId = `${useId()}-how`;

  const ownerOf = (task: DelegateTask): string | null =>
    task.id in moved ? (moved[task.id] ?? null) : (task.agentId ?? null);

  /** The chunk sorts queues by hand-off order: the latest assignment lands last. */
  const orderOf = (taskId: string): number => order.indexOf(taskId);

  const queueOf = (agentId: string): DelegateTask[] =>
    tasks
      .filter((task) => ownerOf(task) === agentId)
      .toSorted((left, right) => orderOf(left.id) - orderOf(right.id));

  const unassigned = tasks.filter((task) => ownerOf(task) === null);
  const byId = (taskId: string | null | undefined): DelegateTask | undefined => {
    const task = taskId ? tasks.find((candidate) => candidate.id === taskId) : undefined;
    if (!task) return undefined;
    if (!(task.id in moved)) return task;
    return { ...task, agentId: moved[task.id] ?? undefined };
  };

  const signature = JSON.stringify(tasks.map((task) => [task.id, ownerOf(task)]));
  const lastSignature = useRef(signature);

  const trackTask = (taskId: string, element: HTMLElement | null) => {
    if (element) {
      tracks.current.set(taskId, element);
      return;
    }
    // A move can mount the new node before React detaches the old ref; keep the live one.
    const tracked = tracks.current.get(taskId);
    if (!tracked || !tracked.isConnected) tracks.current.delete(taskId);
  };

  /** Busy until: the running task's remaining minutes (or the first estimate) plus every queued one. */
  const finishOf = (agent: DelegateAgent, extra?: DelegateTask): number => {
    const queue = queueOf(agent.id);
    const lead = agent.current ?? queue[0]?.estimate ?? 0;
    const rest = queue.slice(1).reduce((sum, task) => sum + task.estimate, 0);
    return clock + (lead + rest + (extra?.estimate ?? 0)) * MINUTE;
  };

  const spendOf = (agent: DelegateAgent): number => {
    const minutes = queueOf(agent.id).reduce((sum, task) => sum + task.estimate, 0);
    return (agent.rate ?? 0) * minutes;
  };

  const totalSpend = agents.reduce((sum, agent) => sum + spendOf(agent), 0);

  const assign = (taskId: string, agentId: string | null) => {
    const task = byId(taskId);
    const agent = agents.find((candidate) => candidate.id === agentId);
    setPicked(null);
    setDrag(null);
    setOver(null);
    if (!task) return;
    if ((task.id in moved ? moved[task.id] : (task.agentId ?? null)) === agentId) {
      dropRect.current = null;
      return;
    }
    setOrder((previous) => [...previous.filter((id) => id !== taskId), taskId]);
    // Controlled boards own the move through onAssign; the chunk keeps no local copy then.
    if (!onAssign) setMoved((previous) => ({ ...previous, [taskId]: agentId }));
    const words = agent ? `${task.title} → ${agent.name}` : `${task.title} back to Unassigned`;
    setLog(words);
    announce(words);
    onAssign?.(taskId, agentId);
  };

  useLayoutEffect(() => {
    const rootElement = root.current;
    if (!rootElement) return;
    const measured = new Map(
      [...tracks.current].map(([id, element]) => [id, element.getBoundingClientRect()]),
    );
    const changed = lastSignature.current !== signature;
    lastSignature.current = signature;
    const origin = dropRect.current;
    dropRect.current = null;
    if (!changed) {
      positions.current = measured;
      return;
    }
    if (reducedMotion() || rootElement.closest('[data-motion="off"]')) {
      positions.current = measured;
      return;
    }
    const scale = rootElement.offsetWidth
      ? rootElement.getBoundingClientRect().width / rootElement.offsetWidth
      : 1;
    for (const [id, element] of tracks.current) {
      const from = origin?.id === id ? origin.rect : positions.current.get(id);
      const to = measured.get(id);
      if (!from || !to || typeof element.animate !== "function") continue;
      const dx = (from.left - to.left) / scale;
      const dy = (from.top - to.top) / scale;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const resized = Math.abs(from.width - to.width) > 8 || Math.abs(from.height - to.height) > 4;
      element.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, opacity: resized ? 0.4 : 1, zIndex: 3 },
          { transform: "none", opacity: 1, zIndex: 3 },
        ],
        { duration: MOVE_MS, easing: EASE },
      );
    }
    positions.current = measured;
  });

  const lifted = drag ? byId(drag.taskId) : picked ? byId(picked) : byId(suggestion?.taskId);
  const highlighted = drag
    ? over
    : picked
      ? (agents[target]?.id ?? null)
      : (suggestion?.agentId ?? null);

  const autoTaskId = unassigned[0]?.id;
  const autoAgentId = agents.toSorted((left, right) => {
    const leftLoad = queueOf(left.id).length > 0 ? finishOf(left) : clock;
    const rightLoad = queueOf(right.id).length > 0 ? finishOf(right) : clock;
    return leftLoad - rightLoad;
  })[0]?.id;
  const assignRef = useRef<Assign>(assign);
  useEffect(() => {
    assignRef.current = assign;
  });

  useEffect(() => {
    if (current !== "auto" || !autoTaskId || !autoAgentId || drag) return undefined;
    const timer = window.setTimeout(
      () => assignRef.current(autoTaskId, autoAgentId),
      reducedMotion() ? 0 : 900,
    );
    return () => window.clearTimeout(timer);
  }, [current, autoTaskId, autoAgentId, drag, assignRef]);

  const step = (delta: number) => {
    if (agents.length === 0) return;
    setTarget((previous) => (previous + delta + agents.length) % agents.length);
  };

  const keys = (event: KeyboardEvent<HTMLElement>, task: DelegateTask) => {
    if (event.key === "Escape") {
      if (picked === null) return;
      setPicked(null);
      announce("Put back. Nothing was moved.");
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (picked === task.id) {
        const agent = agents[target];
        if (agent) assign(task.id, agent.id);
      } else {
        setPicked(task.id);
        setTarget(0);
        announce(`Picked up ${task.title}. Choose an agent and press Enter.`);
      }
      return;
    }
    if (picked) {
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
        return;
      }
    }
    const digit = Number(event.key);
    if (Number.isInteger(digit) && digit >= 1 && digit <= agents.length) {
      const agent = agents[digit - 1];
      if (agent) {
        event.preventDefault();
        assign(task.id, agent.id);
      }
    }
  };

  const beginDrag = (
    event: ReactPointerEvent<HTMLElement>,
    task: DelegateTask,
    from: "pile" | "queue",
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const element = event.currentTarget;
    const box = element.getBoundingClientRect();
    grip.current = {
      taskId: task.id,
      from,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - box.left,
      offsetY: event.clientY - box.top,
      width: box.width,
      moved: false,
    };

    const move = (moving: PointerEvent) => {
      const held = grip.current;
      if (!held) return;
      if (!held.moved) {
        if (Math.hypot(moving.clientX - held.startX, moving.clientY - held.startY) < 4) return;
        held.moved = true;
      }
      const frame = root.current?.getBoundingClientRect();
      if (!frame) return;
      setDrag({
        taskId: held.taskId,
        from: held.from,
        left: moving.clientX - frame.left - held.offsetX,
        top: moving.clientY - frame.top - held.offsetY,
        width: held.width,
      });
      const agentId = agentUnder(moving.clientX, moving.clientY);
      setOver(agentId ?? (overPile(moving.clientX, moving.clientY) ? "pile" : null));
    };

    const end = (done: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      const held = grip.current;
      grip.current = null;
      if (!held?.moved) return;
      // The ghost is the hand-off's origin, so the arriving chip starts there.
      const ghost = root.current?.querySelector(".ui-dbc__ghost");
      if (ghost) dropRect.current = { id: held.taskId, rect: ghost.getBoundingClientRect() };
      const agentId = agentUnder(done.clientX, done.clientY);
      const onPile = overPile(done.clientX, done.clientY);
      setDrag(null);
      setOver(null);
      if (agentId ?? onPile) assign(held.taskId, agentId);
      else dropRect.current = null;
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const card = (task: DelegateTask) => (
    <li className="ui-dbc__task-slot" key={task.id} ref={(element) => trackTask(task.id, element)}>
      <Button
        unstyled
        type="button"
        className="ui-dbc__task"
        data-task-id={task.id}
        data-dragging={drag?.taskId === task.id ? "" : undefined}
        data-picked={picked === task.id || suggestion?.taskId === task.id ? "" : undefined}
        aria-describedby={howId}
        onPointerDown={(event) => beginDrag(event, task, "pile")}
        onKeyDown={(event) => keys(event, task)}
      >
        <TaskParts task={task} />
      </Button>
    </li>
  );

  const chip = (task: DelegateTask, running: boolean) => (
    <li className="ui-dbc__chip-slot" key={task.id} ref={(element) => trackTask(task.id, element)}>
      <Button
        unstyled
        type="button"
        className="ui-dbc__chip"
        data-chip-id={task.id}
        data-dragging={drag?.taskId === task.id ? "" : undefined}
        data-running={running ? "" : undefined}
        title={`${task.title} · ~${task.estimate} min`}
        onPointerDown={(event) => beginDrag(event, task, "queue")}
        onKeyDown={(event) => keys(event, task)}
      >
        {running ? <Spin /> : <ToolMarks tools={task.tools ?? []} />}
        <span className="ui-dbc__chip-title" dir="auto">
          {task.title}
        </span>
      </Button>
    </li>
  );

  return (
    <div className={cn("ui-dbc", className)} data-dragging={drag ? "" : undefined} ref={root}>
      <div className="ui-dbc__card">
        <header className="ui-dbc__bar">
          <span className="ui-dbc__spark">
            <SparkMark />
          </span>
          <span className="ui-dbc__title" dir="auto" title={title}>
            {title}
          </span>
          <span className="ui-dbc__hint">
            {current === "auto"
              ? "New tasks go to whoever is free first"
              : "Drag a task onto an agent"}
          </span>
          <Button
            unstyled
            type="button"
            role="switch"
            aria-checked={current === "auto"}
            className="ui-dbc__auto"
            onClick={() => {
              const next: DelegateMode = current === "auto" ? "manual" : "auto";
              setMode(next);
              announce(
                next === "auto" ? "Auto on. New tasks go to whoever is free first." : "Auto off.",
              );
            }}
          >
            <span className="ui-dbc__auto-label">Auto</span>
            <span className="ui-dbc__switch" aria-hidden="true">
              <span></span>
            </span>
          </Button>
        </header>
        <div className="ui-dbc__body">
          <section
            className="ui-dbc__pile"
            data-pile=""
            aria-labelledby={pileId}
            data-over={over === "pile" && drag?.from === "queue" ? "" : undefined}
          >
            <h4 className="ui-dbc__head" id={pileId}>
              Unassigned <span className="ui-dbc__count">{unassigned.length}</span>
            </h4>
            <ul
              className="ui-dbc__tasks"
              data-long={unassigned.length > LONG_TASKS ? "" : undefined}
            >
              {unassigned.map(card)}
              {unassigned.length === 0 ? (
                <li className="ui-dbc__empty">Everything is handed out</li>
              ) : null}
            </ul>
          </section>
          <section className="ui-dbc__agents" aria-labelledby={agentsId}>
            <h4 className="ui-dbc__head" id={agentsId}>
              Agents
              {totalSpend > 0 ? (
                <span className="ui-dbc__spend" key={Math.round(totalSpend * 100)}>
                  {renderCost(totalSpend)} in queues
                </span>
              ) : null}
            </h4>
            <ul className="ui-dbc__roster">
              {agents.map((agent, position) => {
                const tasksOf = queueOf(agent.id);
                const shown = tasksOf.slice(0, SHOWN_CHIPS);
                const rest = tasksOf.slice(shown.length);
                const until = tasksOf.length > 0 ? finishOf(agent) : null;
                const isTarget = highlighted === agent.id;
                const preview =
                  isTarget && lifted && lifted.agentId !== agent.id ? lifted : undefined;
                const previewUntil = preview ? finishOf(agent, preview) : null;
                const price =
                  preview && agent.rate !== undefined ? agent.rate * preview.estimate : null;
                const kind = preview ? "preview" : until !== null ? "busy" : "free";
                return (
                  <li
                    className="ui-dbc__agent"
                    data-agent={agent.id}
                    data-target={isTarget ? "" : undefined}
                    key={agent.id}
                  >
                    <span className="ui-dbc__avatar" data-logo={agent.avatar ? "" : undefined}>
                      {agent.avatar ?? agent.name.slice(0, 1)}
                    </span>
                    <span className="ui-dbc__who">
                      <span className="ui-dbc__name-line">
                        <span className="ui-dbc__name" dir="auto" title={agent.name}>
                          {agent.name}
                        </span>
                        <span className="ui-dbc__key" aria-hidden="true">
                          {position + 1}
                        </span>
                      </span>
                      <span className="ui-dbc__model">
                        {agent.model ? (
                          <span className="ui-dbc__model-text" dir="auto" title={agent.model}>
                            {agent.model}
                          </span>
                        ) : null}
                        {agent.rate === undefined ? null : (
                          <span className="ui-dbc__rate">{renderCost(agent.rate)}/min</span>
                        )}
                      </span>
                    </span>
                    <span className="ui-dbc__load">
                      {price !== null ? (
                        <span className="ui-dbc__price">+{renderCost(price)}</span>
                      ) : null}
                      {preview && previewUntil !== null ? (
                        <span className="ui-dbc__tag" data-kind={kind}>
                          +{shortMinutes(preview.estimate)} until {clockLabel(previewUntil, clock)}
                        </span>
                      ) : (
                        <span className="ui-dbc__tag" data-kind={kind}>
                          {until !== null ? `Busy until ${clockLabel(until, clock)}` : "Free"}
                        </span>
                      )}
                    </span>
                    <ul className="ui-dbc__queue" aria-label={`${agent.name}'s queue`}>
                      {shown.map((task, index) => chip(task, index === 0))}
                      {rest.length > 0 ? (
                        <li className="ui-dbc__chip-slot ui-dbc__more">
                          <Button
                            unstyled
                            type="button"
                            className="ui-dbc__chip ui-dbc__chip--more"
                            title={`${rest.length} more`}
                          >
                            +{rest.length}
                          </Button>
                          <span className="ui-dbc__tip" role="tooltip">
                            <ul className="ui-dbc__tip-list">
                              {rest.map((task) => (
                                <li key={task.id}>
                                  <span className="ui-dbc__tip-title">{task.title}</span>
                                  <span className="ui-dbc__tip-min">~{task.estimate} min</span>
                                </li>
                              ))}
                            </ul>
                          </span>
                        </li>
                      ) : null}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
      <span className="ui-dbc__sr" id={howId}>
        Drag onto an agent, or press Enter, choose with the arrow keys and press Enter again. Number
        keys hand it over at once.
      </span>
      <span className="ui-dbc__sr" aria-live="polite">
        {log}
      </span>
      {drag
        ? (() => {
            const ghostTask = byId(drag.taskId);
            if (!ghostTask) return null;
            const style: CSSProperties = {
              left: `${drag.left}px`,
              top: `${drag.top}px`,
              width: `${drag.width}px`,
            };
            return (
              <div className="ui-dbc__ghost" style={style} aria-hidden="true">
                <TaskParts task={ghostTask} />
              </div>
            );
          })()
        : null}
    </div>
  );
}
