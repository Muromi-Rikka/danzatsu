import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { Accessor } from "solid-js";
import type { JSX } from "@solidjs/web";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import { renderCostDefault } from "@danzatsu/agent-ui-core/lib/format";
import { DbcMark, SparkMark } from "./delegate-board-icons";
import "@danzatsu/agent-ui-core/css/delegate-board/delegate-board.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type DelegateMode = "auto" | "manual";

export interface DelegateAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: JSX.Element;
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
    <span class="ui-dbc__grip">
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
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" class="ui-dbc__spin">
      <circle
        cx="6"
        cy="6"
        r="4.6"
        fill="none"
        stroke="currentColor"
        stroke-opacity="0.25"
        stroke-width="1.6"
      ></circle>
      <path
        d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      ></path>
    </svg>
  );
}

interface ToolProps {
  tools: readonly string[];
}

function ToolMarks(props: ToolProps) {
  return (
    <Show when={props.tools.length > 0}>
      <span class="ui-dbc__tools" aria-hidden="true">
        {props.tools.map((tool) => {
          const mark = DbcMark({ name: tool });
          if (!mark) return null;
          return <span class="ui-dbc__tool">{mark}</span>;
        })}
      </span>
    </Show>
  );
}

interface TaskPartsProps {
  task: DelegateTask;
}

function TaskParts(props: TaskPartsProps) {
  const tools = () => props.task.tools ?? [];
  return (
    <>
      <Grip />
      <span class="ui-dbc__task-main">
        <span class="ui-dbc__task-title" dir="auto" title={props.task.title}>
          {props.task.title}
        </span>
        <span class="ui-dbc__task-meta">
          <ToolMarks tools={tools()} />~{props.task.estimate} min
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

export function DelegateBoard(props: DelegateBoardProps) {
  const [current, setMode] = useChange(
    () => props.mode,
    props.defaultMode === undefined ? "manual" : props.defaultMode,
    props.onModeChange,
  );
  const clock = useNow(
    () => props.now === undefined,
    () => props.now,
  );
  const [moved, setMoved] = createSignal<Record<string, string | null>>({});
  const [order, setOrder] = createSignal<string[]>([]);
  const [picked, setPicked] = createSignal<string | null>(null);
  const [target, setTarget] = createSignal(0);
  const [drag, setDrag] = createSignal<DragState | null>(null);
  const [over, setOver] = createSignal<string | null>(null);
  const [log, setLog] = createSignal("");

  let root: HTMLDivElement | undefined;
  let grip: {
    taskId: string;
    from: "pile" | "queue";
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    moved: boolean;
  } | null = null;
  const tracks = new Map<string, HTMLElement>();
  let positions = new Map<string, DOMRect>();
  let dropRect: { id: string; rect: DOMRect } | null = null;

  const pileId = `${createUniqueId()}-pile`;
  const agentsId = `${createUniqueId()}-agents`;
  const howId = `${createUniqueId()}-how`;

  const agents = (): DelegateAgent[] => props.agents;
  const tasks = (): DelegateTask[] => props.tasks;
  const suggestion = (): DelegateSuggestion | null => props.suggestion ?? NO_SUGGESTION;
  const renderCost = (amount: number): string => (props.renderCost ?? renderCostDefault)(amount);
  const boardTitle = (): string => props.title ?? "Delegate";

  const ownerOf = (task: DelegateTask): string | null =>
    task.id in moved() ? (moved()[task.id] ?? null) : (task.agentId ?? null);

  /** The chunk sorts queues by hand-off order: the latest assignment lands last. */
  const orderOf = (taskId: string): number => order().indexOf(taskId);

  const queueOf = (agentId: string): DelegateTask[] =>
    tasks()
      .filter((task) => ownerOf(task) === agentId)
      .toSorted((left, right) => orderOf(left.id) - orderOf(right.id));

  const unassigned = (): DelegateTask[] => tasks().filter((task) => ownerOf(task) === null);
  const byId = (taskId: string | null | undefined): DelegateTask | undefined => {
    const task = taskId ? tasks().find((candidate) => candidate.id === taskId) : undefined;
    if (!task) return undefined;
    if (!(task.id in moved())) return task;
    return { ...task, agentId: moved()[task.id] ?? undefined };
  };

  const signature = createMemo(() =>
    JSON.stringify(tasks().map((task) => [task.id, ownerOf(task)])),
  );
  let lastSignature = untrack(signature);

  const trackTask = (taskId: string, element: HTMLElement | null) => {
    if (element) {
      tracks.set(taskId, element);
      return;
    }
    // A move can mount the new node before Solid detaches the old ref; keep the live one.
    const tracked = tracks.get(taskId);
    if (!tracked || !tracked.isConnected) tracks.delete(taskId);
  };

  /** Busy until: the running task's remaining minutes (or the first estimate) plus every queued one. */
  const finishOf = (agent: DelegateAgent, extra?: DelegateTask): number => {
    const queue = queueOf(agent.id);
    const lead = agent.current ?? queue[0]?.estimate ?? 0;
    const rest = queue.slice(1).reduce((sum, task) => sum + task.estimate, 0);
    return clock() + (lead + rest + (extra?.estimate ?? 0)) * MINUTE;
  };

  const spendOf = (agent: DelegateAgent): number => {
    const minutes = queueOf(agent.id).reduce((sum, task) => sum + task.estimate, 0);
    return (agent.rate ?? 0) * minutes;
  };

  const totalSpend = createMemo(() => agents().reduce((sum, agent) => sum + spendOf(agent), 0));

  const assign = (taskId: string, agentId: string | null) => {
    const task = byId(taskId);
    const agent = agents().find((candidate) => candidate.id === agentId);
    setPicked(() => null);
    setDrag(() => null);
    setOver(() => null);
    if (!task) return;
    if ((task.id in moved() ? moved()[task.id] : (task.agentId ?? null)) === agentId) {
      dropRect = null;
      return;
    }
    setOrder((previous) => [...previous.filter((id) => id !== taskId), taskId]);
    // Controlled boards own the move through onAssign; the chunk keeps no local copy then.
    if (!props.onAssign) setMoved((previous) => ({ ...previous, [taskId]: agentId }));
    const words = agent ? `${task.title} → ${agent.name}` : `${task.title} back to Unassigned`;
    setLog(() => words);
    announce(words);
    props.onAssign?.(taskId, agentId);
  };

  createEffect(
    () => [signature(), tasks(), drag(), picked(), props.suggestion] as const,
    ([sig]) => {
      const rootElement = root;
      if (!rootElement) return undefined;
      const measured = new Map(
        [...tracks].map(([id, element]) => [id, element.getBoundingClientRect()]),
      );
      const changed = lastSignature !== sig;
      lastSignature = sig;
      const origin = dropRect;
      dropRect = null;
      if (!changed) {
        positions = measured;
        return undefined;
      }
      if (reducedMotion() || rootElement.closest('[data-motion="off"]')) {
        positions = measured;
        return undefined;
      }
      const scale = rootElement.offsetWidth
        ? rootElement.getBoundingClientRect().width / rootElement.offsetWidth
        : 1;
      for (const [id, element] of tracks) {
        const from = origin?.id === id ? origin.rect : positions.get(id);
        const to = measured.get(id);
        if (!from || !to || typeof element.animate !== "function") continue;
        const dx = (from.left - to.left) / scale;
        const dy = (from.top - to.top) / scale;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        const resized =
          Math.abs(from.width - to.width) > 8 || Math.abs(from.height - to.height) > 4;
        element.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)`, opacity: resized ? 0.4 : 1, zIndex: 3 },
            { transform: "none", opacity: 1, zIndex: 3 },
          ],
          { duration: MOVE_MS, easing: EASE },
        );
      }
      positions = measured;
      return undefined;
    },
  );

  const lifted = (): DelegateTask | undefined =>
    drag() ? byId(drag()?.taskId) : picked() ? byId(picked()) : byId(suggestion()?.taskId);

  const highlighted = (): string | null => {
    const held = drag();
    if (held) return over();
    if (picked()) return agents()[target()]?.id ?? null;
    return suggestion()?.agentId ?? null;
  };

  const autoTaskId = (): string | undefined => unassigned()[0]?.id;
  const autoAgentId = (): string | undefined =>
    agents().toSorted((left, right) => {
      const leftLoad = queueOf(left.id).length > 0 ? finishOf(left) : clock();
      const rightLoad = queueOf(right.id).length > 0 ? finishOf(right) : clock();
      return leftLoad - rightLoad;
    })[0]?.id;

  createEffect(
    () => [current(), autoTaskId(), autoAgentId(), drag() !== null] as const,
    ([mode, taskId, agentId, dragging]) => {
      if (mode !== "auto" || !taskId || !agentId || dragging) return undefined;
      const timer = window.setTimeout(() => assign(taskId, agentId), reducedMotion() ? 0 : 900);
      return () => window.clearTimeout(timer);
    },
  );

  const step = (delta: number) => {
    if (agents().length === 0) return;
    setTarget((previous) => (previous + delta + agents().length) % agents().length);
  };

  const keys = (event: KeyboardEvent & { currentTarget: HTMLElement }, task: DelegateTask) => {
    if (event.key === "Escape") {
      if (picked() === null) return;
      setPicked(() => null);
      announce("Put back. Nothing was moved.");
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (picked() === task.id) {
        const agent = agents()[target()];
        if (agent) assign(task.id, agent.id);
      } else {
        setPicked(() => task.id);
        setTarget(() => 0);
        announce(`Picked up ${task.title}. Choose an agent and press Enter.`);
      }
      return;
    }
    if (picked()) {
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
    if (Number.isInteger(digit) && digit >= 1 && digit <= agents().length) {
      const agent = agents()[digit - 1];
      if (agent) {
        event.preventDefault();
        assign(task.id, agent.id);
      }
    }
  };

  const beginDrag = (
    event: PointerEvent & { currentTarget: HTMLElement },
    task: DelegateTask,
    from: "pile" | "queue",
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const element = event.currentTarget;
    const box = element.getBoundingClientRect();
    grip = {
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
      const held = grip;
      if (!held) return;
      if (!held.moved) {
        if (Math.hypot(moving.clientX - held.startX, moving.clientY - held.startY) < 4) return;
        held.moved = true;
      }
      const frame = root?.getBoundingClientRect();
      if (!frame) return;
      setDrag(() => ({
        taskId: held.taskId,
        from: held.from,
        left: moving.clientX - frame.left - held.offsetX,
        top: moving.clientY - frame.top - held.offsetY,
        width: held.width,
      }));
      const agentId = agentUnder(moving.clientX, moving.clientY);
      setOver(() => agentId ?? (overPile(moving.clientX, moving.clientY) ? "pile" : null));
    };

    const end = (done: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      const held = grip;
      grip = null;
      if (!held?.moved) return;
      // The ghost is the hand-off's origin, so the arriving chip starts there.
      const ghost = root?.querySelector(".ui-dbc__ghost");
      if (ghost) dropRect = { id: held.taskId, rect: ghost.getBoundingClientRect() };
      const agentId = agentUnder(done.clientX, done.clientY);
      const onPile = overPile(done.clientX, done.clientY);
      setDrag(() => null);
      setOver(() => null);
      if (agentId ?? onPile) assign(held.taskId, agentId);
      else dropRect = null;
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const card = (task: Accessor<DelegateTask>) => (
    <li
      class="ui-dbc__task-slot"
      ref={(element) => {
        trackTask(task().id, element);
      }}
    >
      <Button
        unstyled
        type="button"
        class="ui-dbc__task"
        data-task-id={task().id}
        data-dragging={drag()?.taskId === task().id ? "" : undefined}
        data-picked={picked() === task().id || suggestion()?.taskId === task().id ? "" : undefined}
        aria-describedby={howId}
        onPointerDown={(event) => beginDrag(event, task(), "pile")}
        onKeyDown={(event) => keys(event, task())}
      >
        <TaskParts task={task()} />
      </Button>
    </li>
  );

  const chip = (task: Accessor<DelegateTask>, running: boolean) => (
    <li
      class="ui-dbc__chip-slot"
      ref={(element) => {
        trackTask(task().id, element);
      }}
    >
      <Button
        unstyled
        type="button"
        class="ui-dbc__chip"
        data-chip-id={task().id}
        data-dragging={drag()?.taskId === task().id ? "" : undefined}
        data-running={running ? "" : undefined}
        title={`${task().title} · ~${task().estimate} min`}
        onPointerDown={(event) => beginDrag(event, task(), "queue")}
        onKeyDown={(event) => keys(event, task())}
      >
        {running ? <Spin /> : <ToolMarks tools={task().tools ?? []} />}
        <span class="ui-dbc__chip-title" dir="auto">
          {task().title}
        </span>
      </Button>
    </li>
  );

  const ghost = createMemo(() => {
    const state = drag();
    if (!state) return null;
    const task = byId(state.taskId);
    if (!task) return null;
    return { state, task };
  });

  return (
    <div
      class={cn("ui-dbc", props.className)}
      data-dragging={drag() ? "" : undefined}
      ref={(element) => {
        root = element;
      }}
    >
      <div class="ui-dbc__card">
        <header class="ui-dbc__bar">
          <span class="ui-dbc__spark">
            <SparkMark />
          </span>
          <span class="ui-dbc__title" dir="auto" title={boardTitle()}>
            {boardTitle()}
          </span>
          <span class="ui-dbc__hint">
            {current() === "auto"
              ? "New tasks go to whoever is free first"
              : "Drag a task onto an agent"}
          </span>
          <Button
            unstyled
            type="button"
            role="switch"
            aria-checked={current() === "auto" ? "true" : "false"}
            class="ui-dbc__auto"
            onClick={() => {
              const next: DelegateMode = current() === "auto" ? "manual" : "auto";
              setMode(next);
              announce(
                next === "auto" ? "Auto on. New tasks go to whoever is free first." : "Auto off.",
              );
            }}
          >
            <span class="ui-dbc__auto-label">Auto</span>
            <span class="ui-dbc__switch" aria-hidden="true">
              <span></span>
            </span>
          </Button>
        </header>
        <div class="ui-dbc__body">
          <section
            class="ui-dbc__pile"
            data-pile=""
            aria-labelledby={pileId}
            data-over={over() === "pile" && drag()?.from === "queue" ? "" : undefined}
          >
            <h4 class="ui-dbc__head" id={pileId}>
              Unassigned <span class="ui-dbc__count">{unassigned().length}</span>
            </h4>
            <ul class="ui-dbc__tasks" data-long={unassigned().length > LONG_TASKS ? "" : undefined}>
              <For each={unassigned()} keyed={(task) => task.id}>
                {(task) => {
                  onSettled(() => () => trackTask(task().id, null));
                  return card(task);
                }}
              </For>
              <Show when={unassigned().length === 0}>
                <li class="ui-dbc__empty">Everything is handed out</li>
              </Show>
            </ul>
          </section>
          <section class="ui-dbc__agents" aria-labelledby={agentsId}>
            <h4 class="ui-dbc__head" id={agentsId}>
              Agents
              {/* +1 keeps the key truthy when spend rounds below a cent; still 1:1 with React's key. */}
              <Show when={totalSpend() > 0 ? Math.round(totalSpend() * 100) + 1 : undefined} keyed>
                {(_cents) => (
                  <span class="ui-dbc__spend">{renderCost(totalSpend())} in queues</span>
                )}
              </Show>
            </h4>
            <ul class="ui-dbc__roster">
              <For each={agents()} keyed={(agent) => agent.id}>
                {(agent) => {
                  const tasksOf = () => queueOf(agent().id);
                  const shown = () => tasksOf().slice(0, SHOWN_CHIPS);
                  const rest = () => tasksOf().slice(shown().length);
                  const until = () => (tasksOf().length > 0 ? finishOf(agent()) : null);
                  const isTarget = () => highlighted() === agent().id;
                  const preview = (): DelegateTask | undefined => {
                    const lift = lifted();
                    return isTarget() && lift && lift.agentId !== agent().id ? lift : undefined;
                  };
                  const previewUntil = () => {
                    const previewed = preview();
                    return previewed ? finishOf(agent(), previewed) : null;
                  };
                  const price = () => {
                    const previewed = preview();
                    const rate = agent().rate;
                    return previewed && rate !== undefined ? rate * previewed.estimate : null;
                  };
                  const kind = () => (preview() ? "preview" : until() !== null ? "busy" : "free");
                  return (
                    <li
                      class="ui-dbc__agent"
                      data-agent={agent().id}
                      data-target={isTarget() ? "" : undefined}
                    >
                      <span class="ui-dbc__avatar" data-logo={agent().avatar ? "" : undefined}>
                        {agent().avatar ?? agent().name.slice(0, 1)}
                      </span>
                      <span class="ui-dbc__who">
                        <span class="ui-dbc__name-line">
                          <span class="ui-dbc__name" dir="auto" title={agent().name}>
                            {agent().name}
                          </span>
                          <span class="ui-dbc__key" aria-hidden="true">
                            {agents().indexOf(agent()) + 1}
                          </span>
                        </span>
                        <span class="ui-dbc__model">
                          <Show when={agent().model}>
                            {(model) => (
                              <span class="ui-dbc__model-text" dir="auto" title={model()}>
                                {model()}
                              </span>
                            )}
                          </Show>
                          <Show when={agent().rate !== undefined}>
                            <span class="ui-dbc__rate">{renderCost(agent().rate ?? 0)}/min</span>
                          </Show>
                        </span>
                      </span>
                      <span class="ui-dbc__load">
                        <Show when={price() !== null}>
                          <span class="ui-dbc__price">+{renderCost(price() ?? 0)}</span>
                        </Show>
                        <Show
                          when={preview() && previewUntil() !== null}
                          fallback={
                            <span class="ui-dbc__tag" data-kind={kind()}>
                              {until() !== null
                                ? `Busy until ${clockLabel(until() ?? 0, clock())}`
                                : "Free"}
                            </span>
                          }
                        >
                          <span class="ui-dbc__tag" data-kind={kind()}>
                            +{shortMinutes(preview()?.estimate ?? 0)} until{" "}
                            {clockLabel(previewUntil() ?? 0, clock())}
                          </span>
                        </Show>
                      </span>
                      <ul class="ui-dbc__queue" aria-label={`${agent().name}'s queue`}>
                        <For each={shown()} keyed={(task) => task.id}>
                          {(task) => {
                            onSettled(() => () => trackTask(task().id, null));
                            return chip(task, shown()[0]?.id === task().id);
                          }}
                        </For>
                        <Show when={rest().length > 0}>
                          <li class="ui-dbc__chip-slot ui-dbc__more">
                            <Button
                              unstyled
                              type="button"
                              class="ui-dbc__chip ui-dbc__chip--more"
                              title={`${rest().length} more`}
                            >
                              +{rest().length}
                            </Button>
                            <span class="ui-dbc__tip" role="tooltip">
                              <ul class="ui-dbc__tip-list">
                                <For each={rest()} keyed={(task) => task.id}>
                                  {(task) => (
                                    <li>
                                      <span class="ui-dbc__tip-title">{task().title}</span>
                                      <span class="ui-dbc__tip-min">~{task().estimate} min</span>
                                    </li>
                                  )}
                                </For>
                              </ul>
                            </span>
                          </li>
                        </Show>
                      </ul>
                    </li>
                  );
                }}
              </For>
            </ul>
          </section>
        </div>
      </div>
      <span class="ui-dbc__sr" id={howId}>
        Drag onto an agent, or press Enter, choose with the arrow keys and press Enter again. Number
        keys hand it over at once.
      </span>
      <span class="ui-dbc__sr" aria-live="polite">
        {log()}
      </span>
      <Show when={ghost()}>
        {(entry) => (
          <div
            class="ui-dbc__ghost"
            style={{
              left: `${entry().state.left}px`,
              top: `${entry().state.top}px`,
              width: `${entry().state.width}px`,
            }}
            aria-hidden="true"
          >
            <TaskParts task={entry().task} />
          </div>
        )}
      </Show>
    </div>
  );
}
