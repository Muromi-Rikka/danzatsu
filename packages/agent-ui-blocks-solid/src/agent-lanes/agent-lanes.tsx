import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-lanes/agent-lanes.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";

export type LaneTaskStatus = "done" | "running" | "waiting" | "failed";
export type LaneTime = number | Date;

export interface LaneAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: JSX.Element;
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
  tools?: JSX.Element[];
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

export function AgentLanes(props: AgentLanesProps) {
  const uid = createUniqueId();
  const clock = useNow(
    () => props.now === undefined,
    () => props.now,
    250,
  );
  // The layer is anchored where the component mounted, so blocks ride left instead of
  // being re-cast every frame; `pos` is the layout height `H`.
  const origin = untrack(() => clock());
  let bodyEl: HTMLDivElement | undefined;
  const agentNodes = new Map<string, Set<HTMLElement>>();
  const laneNodes = new Map<string, Set<HTMLElement>>();
  let measured: { height: number; rows: Map<string, number> } | null = null;
  let heightDone: (() => void) | null = null;
  const [overrides, setOverrides] = createSignal<Record<string, LaneOverride>>({});
  const [opened, setOpened] = createSignal<string | null>(null);

  const span = (): number => (props.span === undefined ? DEFAULT_SPAN : props.span);
  const effective = createMemo<LaneTask[]>(() =>
    props.tasks.map((task) => {
      const override = overrides()[task.id];
      return override === undefined ? task : { ...task, ...override };
    }),
  );

  const from = (): number => origin - span();
  const agents = () => props.agents;
  const shift = (): number => ((clock() - origin) / span()) * 100;
  const pos = (value: number) => ((value - origin) / span()) * 100 + 100;

  const visible = createMemo(() =>
    effective().filter((task) => msOf(task.end ?? clock()) > from()),
  );

  const step = createMemo(
    () =>
      (TICK_MINUTES.find((minutes) => span() / (minutes * MINUTE) <= 6) ??
        Math.ceil(span() / (24 * 360 * MINUTE)) * 1440) * MINUTE,
  );
  const ago = createMemo<number[]>(() => {
    const marks: number[] = [];
    for (let mark = span() - step(); mark > 0; mark -= step()) marks.push(mark);
    return marks;
  });

  const running = createMemo(() => effective().filter((task) => task.status === "running").length);
  const waiting = createMemo(() => effective().filter((task) => task.status === "waiting").length);

  function currentOf(agentId: string) {
    return effective().find(
      (task) =>
        task.agentId === agentId && (task.status === "running" || task.status === "waiting"),
    );
  }

  const curves = createMemo(() => {
    const now = clock();
    const all = effective();
    return visible().flatMap((task) => {
      const target =
        task.relayTo === undefined ? undefined : all.find((item) => item.id === task.relayTo);
      if (target === undefined) return [];
      const fromLane = props.agents.findIndex((agent) => agent.id === task.agentId);
      const toLane = props.agents.findIndex((agent) => agent.id === target.agentId);
      if (fromLane < 0 || toLane < 0) return [];
      const startX = pos(msOf(task.end ?? now)) * 10;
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
  });

  const scheme = createMemo(() => props.agents.map((agent) => agent.id).join("\n"));

  // Lanes and agent rows settle into a new order with FLIP; the body eases to its new
  // height with a CSS transition (react-doctor bans height keyframes).
  createEffect(
    () => [scheme(), props.agents] as const,
    ([, agentList]) => {
      const body = bodyEl;
      if (body === undefined) return;
      for (const [id, nodes] of agentNodes) {
        for (const node of nodes) if (!node.isConnected) nodes.delete(node);
        if (nodes.size === 0) agentNodes.delete(id);
      }
      for (const [id, nodes] of laneNodes) {
        for (const node of nodes) if (!node.isConnected) nodes.delete(node);
        if (nodes.size === 0) laneNodes.delete(id);
      }

      const rows = new Map(agentList.map((agent, index) => [agent.id, index * ROW]));
      const height = body.offsetHeight;
      const previous = measured;
      measured = { height, rows };
      if (previous === null) return;
      if (
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      for (const [id, top] of rows) {
        const before = previous.rows.get(id);
        const nodes = [...(agentNodes.get(id) ?? []), ...(laneNodes.get(id) ?? [])];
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

      if (previous.height === height || !Number.isFinite(previous.height)) return;
      heightDone?.();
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
        heightDone = null;
      };
      const onEnd = (event: TransitionEvent) => {
        if (event.target === body && event.propertyName === "height") finish();
      };
      body.addEventListener("transitionend", onEnd);
      timer = window.setTimeout(finish, SLIDE_MS + 120);
      heightDone = finish;
      return () => {
        window.clearTimeout(timer);
        body.removeEventListener("transitionend", onEnd);
        finish();
      };
    },
  );

  function decide(task: LaneTask, approve: boolean) {
    setOpened(null);
    const handler = approve ? props.onApprove : props.onReject;
    if (handler !== undefined) {
      handler(task);
      return;
    }
    setOverrides((current) => ({
      ...current,
      [task.id]: approve ? { status: "running" } : { status: "failed", end: clock() },
    }));
  }

  const openTask = createMemo<LaneTask | undefined>(() => {
    const id = opened();
    const current = visible();
    return id === null ? undefined : current.find((task) => task.id === id);
  });
  const laneIndex = createMemo(() => {
    const task = openTask();
    return task === undefined ? -1 : props.agents.findIndex((agent) => agent.id === task.agentId);
  });
  const up = createMemo(() => laneIndex() >= props.agents.length / 2);
  const openAgent = createMemo<LaneAgent | undefined>(() => {
    const index = laneIndex();
    return index < 0 ? undefined : props.agents[index];
  });
  const openAsk = createMemo(() => {
    const task = openTask();
    const agent = openAgent();
    const lane = laneIndex();
    return task !== undefined && agent !== undefined && task.status === "waiting"
      ? { task, agent, lane }
      : undefined;
  });

  const openTip = createMemo(() => {
    const task = openTask();
    const agent = openAgent();
    const lane = laneIndex();
    return task !== undefined && agent !== undefined && task.status !== "waiting"
      ? { task, agent, lane }
      : undefined;
  });

  const register = (store: Map<string, Set<HTMLElement>>, id: string) => {
    return (node: HTMLElement) => {
      const nodes = store.get(id) ?? new Set<HTMLElement>();
      nodes.add(node);
      store.set(id, nodes);
    };
  };

  const faded = (id: string) => (props.highlight && props.highlight !== id ? "" : undefined);

  const openTitle = (): string => (props.title === undefined ? "Agents" : props.title);

  return (
    <div class={cn("ui-alc", props.className)}>
      <div class="ui-alc__card">
        <header class="ui-alc__bar">
          <span class="ui-alc__spark">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                fill="currentColor"
              />
              <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
            </svg>
          </span>
          <span class="ui-alc__title" title={openTitle()}>
            {openTitle()}
          </span>
          <span class="ui-alc__summary">
            <span data-kind="running">{`${running()} running`}</span>
            {waiting() > 0 && (
              <span data-kind="needs">{`${waiting()} ${waiting() === 1 ? "needs" : "need"} you`}</span>
            )}
          </span>
          <span class="ui-alc__window">{`Last ${timeText(span())}`}</span>
        </header>

        <div
          class="ui-alc__body"
          ref={(element) => (bodyEl = element)}
          style={withVars({ "--rows": props.agents.length })}
        >
          <ul class="ui-alc__agents">
            <For each={agents()} keyed={(agent) => agent.id}>
              {(agent) => {
                const state = (): LaneTaskStatus | "idle" =>
                  currentOf(agent().id)?.status ?? "idle";
                return (
                  <li
                    ref={register(agentNodes, agent().id)}
                    class="ui-alc__agent"
                    data-faded={faded(agent().id)}
                  >
                    <span class="ui-alc__avatar" data-logo={agent().avatar ? "" : undefined}>
                      {agent().avatar ?? initials(agent().name)}
                    </span>
                    <span class="ui-alc__who" data-state={state()}>
                      <span class="ui-alc__name-line">
                        <span class="ui-alc__name" dir="auto" title={agent().name}>
                          {agent().name}
                        </span>
                        <span
                          class="ui-alc__state"
                          data-show={state() === "running" ? undefined : ""}
                          aria-hidden={state() === "running" ? "true" : "false"}
                        >
                          <span>{state() === "waiting" ? "Needs you" : "Idle"}</span>
                        </span>
                      </span>
                      <span class="ui-alc__model">
                        {agent().model !== undefined && (
                          <span class="ui-alc__model-name" title={agent().model}>
                            {agent().model}
                          </span>
                        )}
                      </span>
                    </span>
                  </li>
                );
              }}
            </For>
          </ul>

          <div class="ui-alc__track">
            <div class="ui-alc__grid" aria-hidden="true">
              <For each={ago()} keyed={(mark) => mark}>
                {(mark) => (
                  <span class="ui-alc__tick" style={{ left: `${100 - (mark() / span()) * 100}%` }}>
                    <span>{`−${timeText(mark())}`}</span>
                  </span>
                )}
              </For>
            </div>

            <div class="ui-alc__clip">
              <div class="ui-alc__layer" style={{ transform: `translateX(${-shift()}%)` }}>
                <svg
                  class="ui-alc__curves"
                  viewBox={`0 0 1000 ${props.agents.length * ROW}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <For each={curves()} keyed={(curve) => curve.key}>
                    {(curve) => (
                      <path
                        d={curve().d}
                        data-live={curve().live ? "" : undefined}
                        vector-effect="non-scaling-stroke"
                      />
                    )}
                  </For>
                </svg>

                <For each={agents()} keyed={(agent) => agent.id}>
                  {(agent) => {
                    const index = (): number =>
                      props.agents.findIndex((item) => item.id === agent().id);
                    return (
                      <ul
                        ref={register(laneNodes, agent().id)}
                        class="ui-alc__lane"
                        aria-label={`${agent().name}'s tasks`}
                        data-faded={faded(agent().id)}
                        style={{ top: `${index() * ROW}px` }}
                      >
                        <For
                          each={visible().filter((task) => task.agentId === agent().id)}
                          keyed={(task) => task.id}
                        >
                          {(task) => {
                            const start = () => msOf(task().start);
                            const end = () =>
                              task().end === undefined ? clock() : msOf(task().end!);
                            const width = () => ((end() - start()) / span()) * 100;
                            const duration = () => timeText(end() - start());
                            const openId = () => opened() === task().id;
                            let pressedOpen = false;
                            const clipped = () =>
                              task().end === undefined && start() < from() && end() > from()
                                ? (from() - start()) / (end() - start())
                                : 0;
                            return (
                              <li
                                class="ui-alc__slot"
                                data-status={task().status}
                                style={{ left: `${pos(start())}%`, width: `${width()}%` }}
                              >
                                <Button
                                  unstyled
                                  type="button"
                                  data-task={task().id}
                                  class="ui-alc__block"
                                  data-status={task().status}
                                  title={task().title}
                                  style={
                                    clipped() > 0
                                      ? { "padding-left": `calc(${clipped() * 100}% + 40px)` }
                                      : undefined
                                  }
                                  data-open={openId() ? "" : undefined}
                                  aria-expanded={openId() ? "true" : "false"}
                                  aria-controls={`${uid}-${task().id}`}
                                  aria-label={`${agent().name}: ${task().title} – ${WORD[task().status]}${
                                    task().status === "done"
                                      ? `, took ${duration()}`
                                      : `, ${duration()}`
                                  }`}
                                  onClick={() => {
                                    if (pressedOpen) {
                                      pressedOpen = false;
                                      return;
                                    }
                                    setOpened(openId() ? null : task().id);
                                  }}
                                  onPointerDown={() => {
                                    pressedOpen = openId();
                                  }}
                                >
                                  {task().tools && task().tools!.length > 0 && (
                                    <span class="ui-alc__tools" aria-hidden="true">
                                      <For each={task().tools!.slice(0, 3)}>
                                        {(tool) => <span class="ui-alc__tool">{tool}</span>}
                                      </For>
                                    </span>
                                  )}
                                  <span class="ui-alc__label" dir="auto">
                                    {task().title}
                                  </span>
                                </Button>
                                {task().status === "waiting" && (
                                  <span class="ui-alc__flag" aria-hidden="true">
                                    <svg
                                      width="12"
                                      height="12"
                                      viewBox="0 0 12 12"
                                      aria-hidden="true"
                                    >
                                      <path d="M6 1.8 10.8 10H1.2L6 1.8Z" fill="currentColor" />
                                    </svg>
                                    Needs you
                                  </span>
                                )}
                              </li>
                            );
                          }}
                        </For>
                      </ul>
                    );
                  }}
                </For>
              </div>
            </div>

            <Popover
              open={opened() !== null}
              onOpenChange={(next) => {
                if (next) return;
                const id = opened();
                setOpened(null);
                if (id !== null) {
                  queueMicrotask(() =>
                    document.querySelector<HTMLElement>(`[data-task="${id}"]`)?.focus(),
                  );
                }
              }}
            >
              <Show when={openAsk()}>
                {(ask) => (
                  <PopoverContent
                    unstyled
                    inline
                    render={(contentProps) => <div {...contentProps} />}
                    initialFocus=".ui-alc__btn--primary"
                    finalFocus={`[data-task="${ask().task.id}"]`}
                    class="ui-alc__pop ui-alc__ask"
                    id={`${uid}-${ask().task.id}`}
                    role="dialog"
                    aria-label={`Decide: ${ask().task.title}`}
                    data-up={up() ? "" : undefined}
                    style={{
                      top: `${up() ? ask().lane * ROW + 6 : ask().lane * ROW + ROW - 6}px`,
                      right: `${100 - pos(msOf(ask().task.end ?? clock()))}%`,
                    }}
                  >
                    <span class="ui-alc__ask-title" dir="auto">
                      {ask().task.title}
                    </span>
                    {ask().task.ask !== undefined && (
                      <span class="ui-alc__ask-text" dir="auto">
                        {ask().task.ask}
                      </span>
                    )}
                    <span class="ui-alc__ask-actions">
                      <Button
                        unstyled
                        type="button"
                        class="ui-alc__btn"
                        onClick={() => decide(ask().task, false)}
                      >
                        Reject
                      </Button>
                      <Button
                        unstyled
                        type="button"
                        class="ui-alc__btn ui-alc__btn--primary"
                        onClick={() => decide(ask().task, true)}
                      >
                        Approve
                      </Button>
                    </span>
                  </PopoverContent>
                )}
              </Show>

              <Show when={openTip()}>
                {(tip) => (
                  <PopoverContent
                    unstyled
                    inline
                    render={(contentProps) => <div {...contentProps} role="tooltip" />}
                    finalFocus={`[data-task="${tip().task.id}"]`}
                    class="ui-alc__pop ui-alc__tip"
                    id={`${uid}-${tip().task.id}`}
                    data-up={up() ? "" : undefined}
                    style={{
                      top: `${up() ? tip().lane * ROW + 6 : tip().lane * ROW + ROW - 6}px`,
                      left: `${Math.max(
                        14,
                        Math.min(
                          86,
                          (Math.max(0, pos(msOf(tip().task.start))) +
                            pos(msOf(tip().task.end ?? clock()))) /
                            2,
                        ),
                      )}%`,
                    }}
                  >
                    <span class="ui-alc__tip-head">
                      <span class="ui-alc__tip-name" dir="auto">
                        {tip().agent.name}
                      </span>
                      <span>{`· ${WORD[tip().task.status]} · ${timeText(
                        msOf(tip().task.end ?? clock()) - msOf(tip().task.start),
                      )}`}</span>
                    </span>
                    {tip().task.summary !== undefined && tip().task.summary!.length > 0 ? (
                      <ul class="ui-alc__tip-list">
                        <For each={tip().task.summary}>
                          {(point) => <li dir="auto">{point}</li>}
                        </For>
                      </ul>
                    ) : (
                      <span class="ui-alc__tip-title" dir="auto">
                        {tip().task.title}
                      </span>
                    )}
                    {props.onOpen !== undefined && (
                      <Button
                        unstyled
                        type="button"
                        class="ui-alc__tip-open"
                        onClick={() => props.onOpen?.(tip().task)}
                      >
                        Open
                      </Button>
                    )}
                  </PopoverContent>
                )}
              </Show>
            </Popover>

            <span class="ui-alc__now" aria-hidden="true">
              <span>now</span>
            </span>
          </div>
        </div>
      </div>
      <span class="ui-alc__sr" aria-live="polite">
        {waiting() > 0
          ? `${waiting()} task${waiting() === 1 ? "" : "s"} need you`
          : `${running()} running`}
      </span>
    </div>
  );
}
