/* oxlint-disable */

import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-lanes/agent-lanes.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui-vue/popover";

export type LaneTaskStatus = "done" | "running" | "waiting" | "failed";
export type LaneTime = number | Date;

export interface LaneAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: VNode | string | number | null;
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
  tools?: (VNode | string | number | null)[];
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

type NodeStore = Map<string, Set<HTMLElement>>;

function track(store: NodeStore, id: string): (node: unknown) => void {
  return (node) => {
    if (node === null || node === undefined) return;
    const nodes = store.get(id) ?? new Set<HTMLElement>();
    nodes.add(node as HTMLElement);
    store.set(id, nodes);
  };
}

export const AgentLanes = defineComponent({
  name: "AgentLanes",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<LaneAgent[]>, required: true },
    tasks: { type: Array as PropType<LaneTask[]>, required: true },
    span: { type: Number, default: DEFAULT_SPAN },
    now: { type: Number, default: undefined },
    onApprove: { type: Function as PropType<(task: LaneTask) => void>, default: undefined },
    onReject: { type: Function as PropType<(task: LaneTask) => void>, default: undefined },
    onOpen: { type: Function as PropType<(task: LaneTask) => void>, default: undefined },
    title: { type: String, default: "Agents" },
    highlight: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;
    const uid = useId();
    const clock = useNow(
      () => props.now === undefined,
      () => props.now,
      250,
    );
    // The layer is anchored where the component mounted, so blocks ride left instead of
    // being re-cast every frame; `pos` is the layout height `H`.
    const origin = clock();
    const rootRef = shallowRef<HTMLDivElement | null>(null);
    const bodyRef = shallowRef<HTMLDivElement | null>(null);
    const agentNodes: NodeStore = new Map();
    const laneNodes: NodeStore = new Map();
    let measured: { height: number; rows: Map<string, number> } | null = null;
    let heightDone: (() => void) | null = null;
    const overrides = shallowRef<Record<string, LaneOverride>>({});
    const opened = shallowRef<string | null>(null);

    const effective = () =>
      props.tasks.map((task) => {
        const override = overrides.value[task.id];
        return override === undefined ? task : { ...task, ...override };
      });

    const from = (): number => origin - props.span;
    const pos = (value: number) => ((value - origin) / props.span) * 100 + 100;

    const visible = () => effective().filter((task) => msOf(task.end ?? clock()) > from());

    const step = (): number =>
      (TICK_MINUTES.find((minutes) => props.span / (minutes * MINUTE) <= 6) ??
        Math.ceil(props.span / (24 * 360 * MINUTE)) * 1440) * MINUTE;

    const running = () => effective().filter((task) => task.status === "running").length;
    const waiting = () => effective().filter((task) => task.status === "waiting").length;

    function currentOf(agentId: string) {
      return effective().find(
        (task) =>
          task.agentId === agentId && (task.status === "running" || task.status === "waiting"),
      );
    }

    const scheme = computed(() => props.agents.map((agent) => agent.id).join("\n"));

    function endHeights(): void {
      heightDone?.();
    }
    function settle(): void {
      const body = bodyRef.value;
      if (body === null) return;
      for (const [id, nodes] of agentNodes) {
        for (const node of nodes) if (!node.isConnected) nodes.delete(node);
        if (nodes.size === 0) agentNodes.delete(id);
      }
      for (const [id, nodes] of laneNodes) {
        for (const node of nodes) if (!node.isConnected) nodes.delete(node);
        if (nodes.size === 0) laneNodes.delete(id);
      }

      const rows = new Map(props.agents.map((agent, index) => [agent.id, index * ROW]));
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
      endHeights();
      body.style.transition = "none";
      body.style.height = `${previous.height}px`;
      body.style.overflow = "hidden";
      void body.offsetHeight;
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
      heightDone = () => {
        window.clearTimeout(timer);
        body.removeEventListener("transitionend", onEnd);
        finish();
      };
    }

    watch(scheme, () => settle(), { flush: "post" });
    onMounted(() => settle());
    onScopeDispose(() => heightDone?.());

    function decide(task: LaneTask, approve: boolean): void {
      opened.value = null;
      const handler = approve ? props.onApprove : props.onReject;
      if (handler !== undefined) {
        handler(task);
        return;
      }
      overrides.value = {
        ...overrides.value,
        [task.id]: approve ? { status: "running" } : { status: "failed", end: clock() },
      };
    }

    return () => {
      const tasksNow = effective();
      const agentsNow = props.agents;
      const clockNow = clock();
      const shift = ((clockNow - origin) / props.span) * 100;
      const ago: number[] = [];
      for (let mark = props.span - step(); mark > 0; mark -= step()) ago.push(mark);

      const curves = visible().flatMap((task) => {
        const target =
          task.relayTo === undefined
            ? undefined
            : tasksNow.find((item) => item.id === task.relayTo);
        if (target === undefined) return [];
        const fromLane = agentsNow.findIndex((agent) => agent.id === task.agentId);
        const toLane = agentsNow.findIndex((agent) => agent.id === target.agentId);
        if (fromLane < 0 || toLane < 0) return [];
        const startX = pos(msOf(task.end ?? clockNow)) * 10;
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

      const openTask =
        opened.value === null ? undefined : visible().find((task) => task.id === opened.value);
      const laneIndex =
        openTask === undefined ? -1 : agentsNow.findIndex((agent) => agent.id === openTask.agentId);
      const up = laneIndex >= agentsNow.length / 2;
      const openAgent = laneIndex < 0 ? undefined : agentsNow[laneIndex];

      const contentChildren = (
        task: LaneTask,
        agent: LaneAgent,
        isWaiting: boolean,
      ): VNodeChild[] => {
        if (isWaiting) {
          return [
            h("span", { class: "ui-alc__ask-title", dir: "auto" }, task.title),
            task.ask !== undefined
              ? h("span", { class: "ui-alc__ask-text", dir: "auto" }, task.ask)
              : null,
            h("span", { class: "ui-alc__ask-actions" }, [
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  class: "ui-alc__btn",
                  onClick: () => decide(task, false),
                },
                { default: () => "Reject" },
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  class: "ui-alc__btn ui-alc__btn--primary",
                  onClick: () => decide(task, true),
                },
                { default: () => "Approve" },
              ),
            ]),
          ];
        }
        return [
          h("span", { class: "ui-alc__tip-head" }, [
            h("span", { class: "ui-alc__tip-name", dir: "auto" }, agent.name),
            h(
              "span",
              {},
              `· ${WORD[task.status]} · ${timeText(msOf(task.end ?? clockNow) - msOf(task.start))}`,
            ),
          ]),
          task.summary !== undefined && task.summary.length > 0
            ? h(
                "ul",
                { class: "ui-alc__tip-list" },
                task.summary.map((point) => h("li", { key: point, dir: "auto" }, point)),
              )
            : h("span", { class: "ui-alc__tip-title", dir: "auto" }, task.title),
          props.onOpen !== undefined
            ? h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  class: "ui-alc__tip-open",
                  onClick: () => props.onOpen?.(task),
                },
                { default: () => "Open" },
              )
            : null,
        ];
      };

      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-alc", props.className, attrClass as string | undefined),
        },
        [
          h(
            Popover,
            {
              open: opened.value !== null,
              onOpenChange: (next: boolean) => {
                if (!next) opened.value = null;
              },
            },
            {
              default: () =>
                h("div", { class: "ui-alc__card" }, [
                  h("header", { class: "ui-alc__bar" }, [
                    h("span", { class: "ui-alc__spark" }, [
                      h("svg", {
                        width: "14",
                        height: "14",
                        viewBox: "0 0 14 14",
                        "aria-hidden": "true",
                        innerHTML:
                          '<path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" fill="currentColor"></path><circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>',
                      }),
                    ]),
                    h("span", { class: "ui-alc__title", title: props.title }, props.title),
                    h("span", { class: "ui-alc__summary" }, [
                      h("span", { "data-kind": "running" }, `${running()} running`),
                      waiting() > 0
                        ? h(
                            "span",
                            { "data-kind": "needs" },
                            `${waiting()} ${waiting() === 1 ? "needs" : "need"} you`,
                          )
                        : null,
                    ]),
                    h("span", { class: "ui-alc__window" }, `Last ${timeText(props.span)}`),
                  ]),

                  h(
                    "div",
                    {
                      class: "ui-alc__body",
                      ref: bodyRef,
                      style: { "--rows": agentsNow.length },
                    },
                    [
                      h(
                        "ul",
                        { class: "ui-alc__agents" },
                        agentsNow.map((agent) => {
                          const current = currentOf(agent.id);
                          const state = current?.status ?? "idle";
                          return h(
                            "li",
                            {
                              key: agent.id,
                              ref: track(agentNodes, agent.id),
                              class: "ui-alc__agent",
                              "data-faded":
                                props.highlight && props.highlight !== agent.id ? "" : undefined,
                            },
                            [
                              h(
                                "span",
                                {
                                  class: "ui-alc__avatar",
                                  "data-logo": agent.avatar ? "" : undefined,
                                },
                                [agent.avatar ?? initials(agent.name)],
                              ),
                              h("span", { class: "ui-alc__who", "data-state": state }, [
                                h("span", { class: "ui-alc__name-line" }, [
                                  h(
                                    "span",
                                    { class: "ui-alc__name", dir: "auto", title: agent.name },
                                    agent.name,
                                  ),
                                  h(
                                    "span",
                                    {
                                      class: "ui-alc__state",
                                      "data-show": state === "running" ? undefined : "",
                                      "aria-hidden": state === "running",
                                    },
                                    [h("span", {}, state === "waiting" ? "Needs you" : "Idle")],
                                  ),
                                ]),
                                h("span", { class: "ui-alc__model" }, [
                                  agent.model !== undefined
                                    ? h(
                                        "span",
                                        { class: "ui-alc__model-name", title: agent.model },
                                        agent.model,
                                      )
                                    : null,
                                ]),
                              ]),
                            ],
                          );
                        }),
                      ),

                      h("div", { class: "ui-alc__track" }, [
                        h(
                          "div",
                          { class: "ui-alc__grid", "aria-hidden": "true" },
                          ago.map((mark) =>
                            h(
                              "span",
                              {
                                key: mark,
                                class: "ui-alc__tick",
                                style: { left: `${100 - (mark / props.span) * 100}%` },
                              },
                              [h("span", {}, `−${timeText(mark)}`)],
                            ),
                          ),
                        ),

                        h("div", { class: "ui-alc__clip" }, [
                          h(
                            "div",
                            {
                              class: "ui-alc__layer",
                              style: { transform: `translateX(${-shift}%)` },
                            },
                            [
                              h(
                                "svg",
                                {
                                  class: "ui-alc__curves",
                                  viewBox: `0 0 1000 ${agentsNow.length * ROW}`,
                                  preserveAspectRatio: "none",
                                  "aria-hidden": "true",
                                },
                                curves.map((curve) =>
                                  h("path", {
                                    key: curve.key,
                                    d: curve.d,
                                    "data-live": curve.live ? "" : undefined,
                                    "vector-effect": "non-scaling-stroke",
                                  }),
                                ),
                              ),

                              agentsNow.map((agent, index) =>
                                h(
                                  "ul",
                                  {
                                    key: agent.id,
                                    ref: track(laneNodes, agent.id),
                                    class: "ui-alc__lane",
                                    "aria-label": `${agent.name}'s tasks`,
                                    "data-faded":
                                      props.highlight && props.highlight !== agent.id
                                        ? ""
                                        : undefined,
                                    style: { top: `${index * ROW}px` },
                                  },
                                  visible()
                                    .filter((task) => task.agentId === agent.id)
                                    .map((task) => {
                                      const start = msOf(task.start);
                                      const end =
                                        task.end === undefined ? clockNow : msOf(task.end);
                                      const width = ((end - start) / props.span) * 100;
                                      const duration = timeText(end - start);
                                      const openId = opened.value === task.id;
                                      const clipped =
                                        task.end === undefined && start < from() && end > from()
                                          ? (from() - start) / (end - start)
                                          : 0;
                                      const label = `${agent.name}: ${task.title} – ${WORD[task.status]}${
                                        task.status === "done"
                                          ? `, took ${duration}`
                                          : `, ${duration}`
                                      }`;

                                      return h(
                                        "li",
                                        {
                                          key: task.id,
                                          class: "ui-alc__slot",
                                          "data-status": task.status,
                                          style: { left: `${pos(start)}%`, width: `${width}%` },
                                        },
                                        [
                                          h(
                                            PopoverTrigger,
                                            { unstyled: true },
                                            {
                                              render: ({
                                                props: triggerProps,
                                              }: {
                                                props: Record<string, unknown>;
                                              }) =>
                                                h(
                                                  Button,
                                                  {
                                                    ...triggerProps,
                                                    unstyled: true,
                                                    type: "button",
                                                    "data-task": task.id,
                                                    class: "ui-alc__block",
                                                    "data-status": task.status,
                                                    title: task.title,
                                                    style:
                                                      clipped > 0
                                                        ? {
                                                            paddingLeft: `calc(${clipped * 100}% + 40px)`,
                                                          }
                                                        : undefined,
                                                    "data-open": openId ? "" : undefined,
                                                    "aria-expanded": openId,
                                                    "aria-controls": `${uid}-${task.id}`,
                                                    "aria-label": label,
                                                    onClick: (event: MouseEvent) => {
                                                      opened.value = openId ? null : task.id;
                                                      (
                                                        triggerProps.onClick as
                                                          | ((event: MouseEvent) => void)
                                                          | undefined
                                                      )?.(event);
                                                    },
                                                  },
                                                  {
                                                    default: () => [
                                                      task.tools && task.tools.length > 0
                                                        ? h(
                                                            "span",
                                                            {
                                                              class: "ui-alc__tools",
                                                              "aria-hidden": "true",
                                                            },
                                                            task.tools
                                                              .slice(0, 3)
                                                              .map((tool, toolIndex) =>
                                                                h(
                                                                  "span",
                                                                  {
                                                                    key: toolIndex,
                                                                    class: "ui-alc__tool",
                                                                  },
                                                                  [tool],
                                                                ),
                                                              ),
                                                          )
                                                        : null,
                                                      h(
                                                        "span",
                                                        { class: "ui-alc__label", dir: "auto" },
                                                        task.title,
                                                      ),
                                                    ],
                                                  },
                                                ),
                                            },
                                          ),
                                          task.status === "waiting"
                                            ? h(
                                                "span",
                                                { class: "ui-alc__flag", "aria-hidden": "true" },
                                                [
                                                  h(
                                                    "svg",
                                                    {
                                                      width: "12",
                                                      height: "12",
                                                      viewBox: "0 0 12 12",
                                                      "aria-hidden": "true",
                                                    },
                                                    [
                                                      h("path", {
                                                        d: "M6 1.8 10.8 10H1.2L6 1.8Z",
                                                        fill: "currentColor",
                                                      }),
                                                    ],
                                                  ),
                                                  "Needs you",
                                                ],
                                              )
                                            : null,
                                        ],
                                      );
                                    }),
                                ),
                              ),
                            ],
                          ),
                        ]),

                        openTask !== undefined &&
                        openAgent !== undefined &&
                        openTask.status === "waiting"
                          ? h(
                              PopoverContent,
                              {
                                unstyled: true,
                                inline: true,
                                initialFocus: ".ui-alc__btn--primary" as never,
                                class: "ui-alc__pop ui-alc__ask",
                                id: `${uid}-${openTask.id}`,
                                role: "dialog",
                                "aria-label": `Decide: ${openTask.title}`,
                                "data-up": up ? "" : undefined,
                                style: {
                                  top: `${up ? laneIndex * ROW + 6 : laneIndex * ROW + ROW - 6}px`,
                                  right: `${100 - pos(msOf(openTask.end ?? clockNow))}%`,
                                },
                              },
                              {
                                render: ({
                                  props: drawerProps,
                                  children,
                                }: {
                                  props: Record<string, unknown>;
                                  children?: unknown;
                                }) =>
                                  h(
                                    "div",
                                    {
                                      ...drawerProps,
                                      class: cn(
                                        "ui-alc__pop ui-alc__ask",
                                        drawerProps.class as string | undefined,
                                      ),
                                      role: "dialog",
                                      "aria-label": `Decide: ${openTask.title}`,
                                      id: `${uid}-${openTask.id}`,
                                      "data-up": up ? "" : undefined,
                                      style: {
                                        top: `${
                                          up ? laneIndex * ROW + 6 : laneIndex * ROW + ROW - 6
                                        }px`,
                                        right: `${100 - pos(msOf(openTask.end ?? clockNow))}%`,
                                      },
                                    },
                                    [
                                      ...contentChildren(openTask, openAgent, true),
                                      children as never,
                                    ],
                                  ),
                              },
                            )
                          : null,

                        openTask !== undefined &&
                        openAgent !== undefined &&
                        openTask.status !== "waiting"
                          ? h(
                              PopoverContent,
                              {
                                unstyled: true,
                                inline: true,
                                class: "ui-alc__pop ui-alc__tip",
                                id: `${uid}-${openTask.id}`,
                                "data-up": up ? "" : undefined,
                                style: {
                                  top: `${up ? laneIndex * ROW + 6 : laneIndex * ROW + ROW - 6}px`,
                                  left: `${Math.max(
                                    14,

                                    Math.min(
                                      86,
                                      (Math.max(0, pos(msOf(openTask.start))) +
                                        pos(msOf(openTask.end ?? clockNow))) /
                                        2,
                                    ),
                                  )}%`,
                                },
                              },
                              {
                                render: ({
                                  props: drawerProps,
                                  children,
                                }: {
                                  props: Record<string, unknown>;
                                  children?: unknown;
                                }) =>
                                  h(
                                    "div",
                                    {
                                      ...drawerProps,
                                      class: cn(
                                        "ui-alc__pop ui-alc__tip",
                                        drawerProps.class as string | undefined,
                                      ),
                                      role: "tooltip",
                                      id: `${uid}-${openTask.id}`,
                                      "data-up": up ? "" : undefined,
                                      style: {
                                        top: `${
                                          up ? laneIndex * ROW + 6 : laneIndex * ROW + ROW - 6
                                        }px`,
                                        left: `${Math.max(
                                          14,
                                          Math.min(
                                            86,
                                            (Math.max(0, pos(msOf(openTask.start))) +
                                              pos(msOf(openTask.end ?? clockNow))) /
                                              2,
                                          ),
                                        )}%`,
                                      },
                                    },
                                    [
                                      ...contentChildren(openTask, openAgent, false),
                                      children as never,
                                    ],
                                  ),
                              },
                            )
                          : null,

                        h("span", { class: "ui-alc__now", "aria-hidden": "true" }, [
                          h("span", {}, "now"),
                        ]),
                      ]),
                    ],
                  ),
                ]),
            },
          ),
          h("span", { class: "ui-alc__sr", "aria-live": "polite" }, [
            waiting() > 0
              ? `${waiting()} task${waiting() === 1 ? "" : "s"} need you`
              : `${running()} running`,
          ]),
        ],
      );
    };
  },
});
