import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-handoff/agent-handoff.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type RelayTaskStatus = "todo" | "working" | "done" | "warning";
export type RelayItemKind = "file" | "source" | "fact" | "decision" | "note";

export interface RelayAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: VNodeChild;
  description?: string;
  cost?: number;
  status?: "idle" | "working";
  tools?: RelayTool[];
}

export interface RelayTool {
  name: string;
  detail?: string;
  logo?: VNodeChild;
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
  logo?: VNodeChild;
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

function kindIcon(kind: RelayItemKind | undefined): VNodeChild {
  switch (kind) {
    case "source":
      return h("path", {
        d: "M5 7a1.8 1.8 0 0 0 2.6 0l1.4-1.4a1.8 1.8 0 0 0-2.6-2.6l-.4.4M7 5a1.8 1.8 0 0 0-2.6 0L3 6.4A1.8 1.8 0 0 0 5.6 9l.4-.4",
      });
    case "file":
      return h("path", {
        d: "M7 1.5H3.5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V4Zm0 0V4h2.5",
      });
    case "decision":
      return h("path", { d: "m3 6.2 2 2L9.2 4" });
    case "fact":
      return h("path", { d: "M2.5 9.5v-3M5 9.5v-6M7.5 9.5v-3M10 9.5v-4.5" });
    default:
      return h("path", { d: "M2.5 4h7M2.5 6.5h7M2.5 9h4" });
  }
}

function lostIcon(): VNodeChild {
  return [h("circle", { cx: 6, cy: 6, r: 4 }), h("path", { d: "m3.2 8.8 5.6-5.6" })];
}

function statusIcon(status: RelayTaskStatus): VNodeChild {
  switch (status) {
    case "done":
      return h("circle", { cx: 6, cy: 6, r: 3.4, fill: "currentColor" });
    case "working":
      return [
        h("circle", { cx: 6, cy: 6, r: 4, opacity: "0.28" }),
        h("path", { d: "M6 2a4 4 0 0 1 4 4" }),
      ];
    case "warning":
      return [h("path", { d: "M6 1.8 11 10.2H1Z" }), h("path", { d: "M6 4.8v2.4M6 8.8v.1" })];
    default:
      return h("circle", { cx: 6, cy: 6, r: 4 });
  }
}

function arrowIcon(): VNodeChild {
  return h("path", { d: "M2 6h7M7 3.5 9.5 6 7 8.5" });
}

function closeIcon(): VNodeChild {
  return h("path", { d: "m3 3 6 6M9 3 3 9" });
}

const Swap = defineComponent({
  name: "Swap",
  props: {
    value: { type: String, required: true },
    className: { type: String, default: undefined },
    render: { type: Function as PropType<(status: string) => VNodeChild>, required: true },
  },
  setup(props) {
    const leaving = shallowRef<string | null>(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    watch(
      () => props.value,
      (_next, previous) => {
        if (previous === undefined) return;
        leaving.value = previous;
        clearTimeout(timer);
        timer = setTimeout(() => {
          leaving.value = null;
        }, 380);
      },
      { flush: "post" },
    );
    onUnmounted(() => {
      clearTimeout(timer);
    });
    return () =>
      h("span", { className: cn("ui-ahc__swap", props.className) }, [
        leaving.value
          ? h("span", { className: "ui-ahc__swap-layer", "data-leaving": "" }, [
              props.render(leaving.value),
            ])
          : null,
        h(
          "span",
          {
            className: "ui-ahc__swap-layer",
            "data-coming": leaving.value ? "" : undefined,
          },
          [props.render(props.value)],
        ),
      ]);
  },
});

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export const AgentHandoff = defineComponent({
  name: "AgentHandoff",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<RelayAgent[]>, required: true },
    relays: { type: Array as PropType<Relay[]>, required: true },
    items: { type: Array as PropType<RelayItem[]>, required: true },
    tasks: { type: Array as PropType<RelayTask[]>, required: true },
    onAssign: {
      type: Function as PropType<(task: RelayTask, agent: RelayAgent) => void>,
      default: undefined,
    },
    onRestore: {
      type: Function as PropType<(relay: Relay, item: RelayItem) => void>,
      default: undefined,
    },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const rootRef = ref<HTMLDivElement | null>(null);
    const flowRef = ref<HTMLDivElement | null>(null);
    const agentRefs: Array<HTMLDivElement | null> = [];
    const colRefs: Array<HTMLElement | null> = [];

    const segments = shallowRef<Segment[]>([]);
    const openCard = shallowRef<string | null>(null);
    const openWhy = shallowRef<string | null>(null);
    const peek = shallowRef<string | null>(null);
    const picked = shallowRef<Picked | null>(null);
    const drag = shallowRef<DragState | null>(null);

    const press: { current: { relay: Relay; x: number; y: number } | null } = { current: null };
    const suppressClick = { current: false };

    const agentIndex = (id: string) => props.agents.findIndex((agent) => agent.id === id);

    const measure = () => {
      const root = rootRef.value;
      const flow = flowRef.value;
      if (!root || !flow || props.agents.length < 2) {
        segments.value = [];
        return;
      }
      const rootRect = root.getBoundingClientRect();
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
      for (let i = 0; i < props.agents.length - 1; i += 1) {
        const fromAgent = agentRefs[i];
        const toAgent = agentRefs[i + 1];
        const column = colRefs[i];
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
      segments.value = next;
    };

    let observer: ResizeObserver | undefined;
    onMounted(() => {
      measure();
      const root = rootRef.value;
      if (!root || typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver(() => measure());
      observer.observe(root);
    });
    onUnmounted(() => observer?.disconnect());
    watch(
      () => props.agents.length,
      () => measure(),
      { flush: "post" },
    );

    onMounted(() => {
      let alive = true;
      void document.fonts?.ready.then(
        () => {
          if (alive) measure();
          return undefined;
        },
        () => undefined,
      );
      onUnmounted(() => {
        alive = false;
      });
    });

    const lastAgentIndex = computed(() => props.agents.length - 1);

    const passCount = computed(() => {
      const gaps = new Set<number>();
      for (const relay of props.relays) {
        const from = agentIndex(relay.from);
        const to = agentIndex(relay.to);
        if (from >= 0 && to > from) gaps.add(from);
      }
      return gaps;
    });

    const handedFrom = computed(() => {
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

    const taskOf = (relay: Relay) => props.tasks.find((task) => task.title === relay.task);
    const itemOf = (id: string) => props.items.find((item) => item.id === id);

    const assign = (relay: Relay, toIndex: number) => {
      const task = props.tasks.find((entry) => entry.title === relay.task);
      const agent = props.agents[toIndex];
      if (task && agent) {
        props.onAssign?.(task, agent);
      }
      picked.value = null;
    };

    const handleAgentKey = (event: KeyboardEvent, index: number) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      if (picked.value && index > picked.value.fromIndex) {
        assign(picked.value.relay, index);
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
      peek.value = peek.value === agent.id ? null : agent.id;
    };

    const handleCardPointerDown = (event: PointerEvent, relay: Relay) => {
      if (event.button !== 0) return;
      press.current = { relay, x: event.clientX, y: event.clientY };
      (event.currentTarget as HTMLButtonElement).setPointerCapture?.(event.pointerId);
    };

    const handleCardPointerMove = (event: PointerEvent) => {
      const start = press.current;
      if (!start) return;
      if (!drag.value && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
      const root = rootRef.value;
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
      drag.value = {
        relay: start.relay,
        x: event.clientX - rootRect.left,
        y: event.clientY - rootRect.top,
        over: Number.isNaN(over) ? null : over,
      };
    };

    const handleCardPointerUp = () => {
      const start = press.current;
      const current = drag.value;
      press.current = null;
      if (!start) return;
      drag.value = null;
      if (!current) return;
      const from = agentIndex(start.relay.from);
      if (from >= 0 && current.over !== null && current.over > from) {
        assign(start.relay, current.over);
      }
    };

    const holding = computed(() => picked.value !== null || drag.value !== null);
    const carrying = computed(() => drag.value !== null);

    const gapState = (index: number): "over" | "blocked" | null => {
      const from = drag.value
        ? agentIndex(drag.value.relay.from)
        : picked.value
          ? picked.value.fromIndex
          : -1;
      if (from < 0) return null;
      if (index <= from) return "blocked";
      if (drag.value && drag.value.over === index) return "over";
      return null;
    };

    const availableSegments = computed(() =>
      segments.value.map((segment) =>
        Object.assign({}, segment, { passed: passCount.value.has(segment.index) }),
      ),
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-ahc", props.className, attrClass as string | undefined);

      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          className: classValue,
          style: withVars({ "--n": props.agents.length }),
          "data-holding": holding.value ? "" : undefined,
          "data-carrying": carrying.value ? "" : undefined,
        },
        [
          props.agents.length > 0
            ? [
                h(
                  "svg",
                  { class: "ui-ahc__lines", "aria-hidden": "true" },
                  availableSegments.value.map((segment) =>
                    h("g", { key: segment.index, "data-passed": segment.passed ? "" : undefined }, [
                      h("path", { class: "ui-ahc__line", d: segment.a }),
                      h("path", { class: "ui-ahc__line", d: segment.b }),
                      segment.passed
                        ? h("g", { class: "ui-ahc__light" }, [
                            ...STREAKS_OUT.map(({ key, opacity, shift }) =>
                              h("path", {
                                key,
                                class: "ui-ahc__streak",
                                d: segment.a,
                                style: withVars({
                                  "--len": `${round(segment.lengthA)}px`,
                                  "--shift": `${shift}px`,
                                  "--o": opacity,
                                }),
                              }),
                            ),
                            ...STREAKS_IN.map(({ key, opacity, shift }) =>
                              h("path", {
                                key,
                                class: "ui-ahc__streak",
                                "data-on": "",
                                d: segment.b,
                                style: withVars({
                                  "--len": `${round(segment.lengthB)}px`,
                                  "--shift": `${shift}px`,
                                  "--o": opacity,
                                }),
                              }),
                            ),
                          ])
                        : null,
                    ]),
                  ),
                ),
                h("div", { className: "ui-ahc__flow", ref: flowRef }, [
                  ...props.agents.map((agent, index) => {
                    const working = props.tasks.find(
                      (task) => task.status === "working" && task.agent === agent.id,
                    );
                    const current =
                      working ??
                      (index === 0
                        ? props.tasks.find((task) => task.status === "todo")
                        : undefined);
                    const todos =
                      index === 0 ? props.tasks.filter((task) => task.status === "todo") : [];
                    const more =
                      current?.status === "todo" && todos.length > 1 ? todos.length - 1 : 0;
                    const status = working ? "working" : "idle";
                    const peekOpen = peek.value === agent.id && Boolean(current);
                    const gap = gapState(index);
                    const cost = renderCost(agent.cost);
                    return h(
                      "div",
                      {
                        key: agent.id,
                        ref: ((node: HTMLDivElement | null) => {
                          agentRefs[index] = node;
                        }) as never,
                        className: "ui-ahc__agent",
                        "data-status": status,
                        "data-i": index,
                        role: "button",
                        tabindex: 0,
                        "aria-label": picked.value
                          ? `Give the task to ${agent.name}`
                          : current
                            ? `${agent.name} – ${current.title}`
                            : agent.name,
                        "aria-expanded": picked.value ? undefined : peekOpen,
                        "data-peek": peekOpen ? "" : undefined,
                        "data-over": gap === "over" ? "" : undefined,
                        "data-blocked": gap === "blocked" ? "" : undefined,
                        style: withVars({ "--c": index * 2 + 1 }),
                        onClick: () => {
                          if (picked.value) {
                            if (index > picked.value.fromIndex) assign(picked.value.relay, index);
                            return;
                          }
                          if (!current) return;
                          peek.value = peek.value === agent.id ? null : agent.id;
                        },
                        onKeydown: (event: KeyboardEvent) => handleAgentKey(event, index),
                      },
                      [
                        h("span", { className: "ui-ahc__top" }, [
                          h("span", { className: "ui-ahc__face", "aria-hidden": "true" }, [
                            agent.avatar ?? initials(agent.name),
                          ]),
                          h("span", { className: "ui-ahc__who" }, [
                            h(
                              "span",
                              {
                                className: "ui-ahc__name",
                                dir: "auto",
                                title: agent.name,
                              },
                              agent.name,
                            ),
                            agent.model
                              ? h(
                                  "span",
                                  {
                                    className: "ui-ahc__model",
                                    dir: "auto",
                                    title: agent.model,
                                  },
                                  agent.model,
                                )
                              : null,
                          ]),
                          cost
                            ? h(
                                "span",
                                {
                                  className: "ui-ahc__cost",
                                  "data-live": status === "working" ? "" : undefined,
                                  title: `Cost so far: ${cost}`,
                                },
                                cost,
                              )
                            : null,
                          h("span", { className: "ui-ahc__status", "data-status": status }, [
                            h(Swap, {
                              value: status,
                              className: "ui-ahc__status-word",
                              render: (value: string) =>
                                value === "working"
                                  ? [
                                      h(
                                        "svg",
                                        {
                                          class: "ui-ahc__spin",
                                          viewBox: "0 0 12 12",
                                          fill: "none",
                                          stroke: "currentColor",
                                          "stroke-width": "1.5",
                                          "stroke-linecap": "round",
                                          "aria-hidden": "true",
                                        },
                                        [h("path", { d: "M6 1.5a4.5 4.5 0 0 1 4.5 4.5" })],
                                      ),
                                      h("span", {}, "Working"),
                                    ]
                                  : "Idle",
                            }),
                          ]),
                        ]),
                        h(
                          "span",
                          {
                            className: "ui-ahc__desc",
                            dir: "auto",
                            title: agent.description,
                          },
                          agent.description,
                        ),
                        h("span", { className: "ui-ahc__now" }, [
                          h("span", { className: "ui-ahc__swap" }, [
                            h("span", { className: "ui-ahc__swap-layer" }, [
                              current
                                ? current.status === "working"
                                  ? [
                                      current.logo
                                        ? h("span", { className: "ui-ahc__logo" }, current.logo)
                                        : null,
                                      h(
                                        "span",
                                        {
                                          className: "ui-ahc__now-task",
                                          dir: "auto",
                                          title: current.title,
                                        },
                                        current.title,
                                      ),
                                      current.note
                                        ? h(
                                            "span",
                                            {
                                              className: "ui-ahc__now-note ui-ahc__shine",
                                            },
                                            current.note,
                                          )
                                        : null,
                                    ]
                                  : [
                                      h("span", { className: "ui-ahc__now-idle" }, "Up next"),
                                      current.logo
                                        ? h("span", { className: "ui-ahc__logo" }, current.logo)
                                        : null,
                                      h(
                                        "span",
                                        {
                                          className: "ui-ahc__now-task",
                                          dir: "auto",
                                          title: current.title,
                                        },
                                        current.title,
                                      ),
                                      more > 0
                                        ? h(
                                            "span",
                                            {
                                              className: "ui-ahc__now-more",
                                              title: `${more} more`,
                                            },
                                            `+${more}`,
                                          )
                                        : null,
                                    ]
                                : h("span", { className: "ui-ahc__now-idle" }, "Ready for a task"),
                            ]),
                          ]),
                        ]),
                        peekOpen && current
                          ? h(
                              "div",
                              {
                                className: "ui-ahc__peek",
                                role: "dialog",
                                "aria-label": current.title,
                                onClick: (event: Event) => event.stopPropagation(),
                                onKeydown: (event: Event) => event.stopPropagation(),
                              },
                              [
                                h("div", { className: "ui-ahc__peek-head" }, [
                                  current.logo
                                    ? h("span", { className: "ui-ahc__logo" }, current.logo)
                                    : null,
                                  h(
                                    "span",
                                    {
                                      className: "ui-ahc__peek-title",
                                      dir: "auto",
                                      title: current.title,
                                    },
                                    current.title,
                                  ),
                                  h(
                                    Button,
                                    {
                                      unstyled: true,
                                      type: "button",
                                      className: "ui-ahc__peek-x",
                                      "aria-label": "Close",
                                      onClick: () => {
                                        peek.value = null;
                                      },
                                    },
                                    {
                                      default: () =>
                                        h(
                                          "svg",
                                          {
                                            viewBox: "0 0 12 12",
                                            fill: "none",
                                            stroke: "currentColor",
                                            "stroke-width": "1.2",
                                            "stroke-linecap": "round",
                                            "aria-hidden": "true",
                                          },
                                          [closeIcon()],
                                        ),
                                    },
                                  ),
                                ]),
                                h("div", { className: "ui-ahc__peek-state" }, [
                                  current.status === "working"
                                    ? h(
                                        "span",
                                        { className: "ui-ahc__shine" },
                                        current.note ?? "Working",
                                      )
                                    : "Up next",
                                ]),
                                h("div", { className: "ui-ahc__peek-body" }, [
                                  h("p", { className: "ui-ahc__peek-desc" }, agent.description),
                                  agent.tools?.length
                                    ? [
                                        h("span", { className: "ui-ahc__peek-label" }, "Tools"),
                                        h(
                                          "ul",
                                          { className: "ui-ahc__tools" },
                                          agent.tools.map((tool) =>
                                            h("li", { key: tool.name, className: "ui-ahc__tool" }, [
                                              h("span", { className: "ui-ahc__logo" }, [
                                                tool.logo ??
                                                  h(
                                                    "svg",
                                                    {
                                                      viewBox: "0 0 12 12",
                                                      fill: "none",
                                                      stroke: "currentColor",
                                                      "stroke-width": "1.2",
                                                      "stroke-linecap": "round",
                                                      "stroke-linejoin": "round",
                                                      "aria-hidden": "true",
                                                    },
                                                    [kindIcon("file")],
                                                  ),
                                              ]),
                                              h(
                                                "span",
                                                {
                                                  className: "ui-ahc__tool-name",
                                                  dir: "auto",
                                                  title: tool.name,
                                                },
                                                tool.name,
                                              ),
                                              tool.detail
                                                ? h(
                                                    "span",
                                                    {
                                                      className: "ui-ahc__tool-detail",
                                                      title: tool.detail,
                                                    },
                                                    tool.detail,
                                                  )
                                                : null,
                                            ]),
                                          ),
                                        ),
                                      ]
                                    : null,
                                ]),
                              ],
                            )
                          : null,
                      ],
                    );
                  }),
                  ...props.agents.slice(0, lastAgentIndex.value).map((from, index) => {
                    const to = props.agents[index + 1];
                    if (!to) return null;
                    const cards = handedFrom.value.get(from.id) ?? [];
                    return h(
                      "section",
                      {
                        key: `${from.id}-${to.id}`,
                        ref: ((node: HTMLElement | null) => {
                          colRefs[index] = node;
                        }) as never,
                        className: "ui-ahc__col",
                        "aria-label": `Handed from ${from.name} to ${to.name}`,
                        style: withVars({ "--c": index * 2 + 2 }),
                      },
                      [
                        h("span", { className: "ui-ahc__col-head" }, [
                          h("span", { className: "ui-ahc__col-who" }, [
                            h("span", { className: "ui-ahc__col-face", "aria-hidden": "true" }, [
                              from.avatar ?? initials(from.name),
                            ]),
                            h("span", { className: "ui-ahc__col-name", dir: "auto" }, from.name),
                            h("span", { className: "ui-ahc__col-arrow", "aria-hidden": "true" }, [
                              h(
                                "svg",
                                {
                                  viewBox: "0 0 12 12",
                                  fill: "none",
                                  stroke: "currentColor",
                                  "stroke-width": "1.3",
                                  "stroke-linecap": "round",
                                  "stroke-linejoin": "round",
                                  "aria-hidden": "true",
                                },
                                [arrowIcon()],
                              ),
                            ]),
                            h("span", { className: "ui-ahc__col-face", "aria-hidden": "true" }, [
                              to.avatar ?? initials(to.name),
                            ]),
                            h("span", { className: "ui-ahc__col-name", dir: "auto" }, to.name),
                          ]),
                          h(
                            "span",
                            {
                              className: "ui-ahc__lane-n",
                              title: cards.length > 999 ? "999+" : undefined,
                            },
                            cards.length > 999 ? "999+" : cards.length,
                          ),
                        ]),
                        cards.length === 0
                          ? h("div", { className: "ui-ahc__lane-empty" }, "Nothing handed over yet")
                          : h(
                              "ul",
                              { className: "ui-ahc__cards" },
                              cards.map((relay) => {
                                const task = taskOf(relay);
                                const status = task?.status ?? "done";
                                const cardItems = relay.items
                                  .map((id) => itemOf(id))
                                  .filter((entry): entry is RelayItem => Boolean(entry));
                                const lost = cardItems.some((item) => item.lost);
                                const visible = cardItems.filter((item) => !item.lost);
                                const dropped = cardItems.filter((item) => item.lost);
                                const isOpen = openCard.value === relay.id;
                                const fromIndex = agentIndex(relay.from);
                                const held = picked.value?.relay.id === relay.id;
                                const word = held
                                  ? "Now tap an agent"
                                  : status === "working"
                                    ? task?.agent
                                      ? `With ${
                                          props.agents.find((agent) => agent.id === task.agent)
                                            ?.name ?? "an agent"
                                        }`
                                      : "Handing on"
                                    : status === "todo"
                                      ? STATUS_WORD.todo
                                      : (task?.note ?? STATUS_WORD[status]);
                                return h(
                                  "li",
                                  {
                                    key: relay.id,
                                    className: "ui-ahc__card",
                                    "data-status": status,
                                    "data-lost": lost ? "" : undefined,
                                    "data-open": isOpen ? "" : undefined,
                                  },
                                  [
                                    h(
                                      Button,
                                      {
                                        unstyled: true,
                                        type: "button",
                                        className: "ui-ahc__card-main",
                                        "data-movable": task ? "" : undefined,
                                        "data-carried":
                                          drag.value?.relay.id === relay.id ? "" : undefined,
                                        "aria-expanded": isOpen,
                                        "aria-pressed": task ? held : undefined,
                                        onClick: () => {
                                          if (suppressClick.current) {
                                            suppressClick.current = false;
                                            return;
                                          }
                                          openCard.value =
                                            openCard.value === relay.id ? null : relay.id;
                                        },
                                        onDblclick: () => {
                                          if (!task) return;
                                          picked.value = { relay, fromIndex };
                                        },
                                        onPointerdown: (event: PointerEvent) =>
                                          handleCardPointerDown(event, relay),
                                        onPointermove: handleCardPointerMove,
                                        onPointerup: handleCardPointerUp,
                                        onPointercancel: handleCardPointerUp,
                                      },
                                      {
                                        default: () => [
                                          h("span", { className: "ui-ahc__card-top" }, [
                                            h("span", { className: "ui-ahc__card-mark" }, [
                                              task?.logo ??
                                                h(
                                                  "svg",
                                                  {
                                                    viewBox: "0 0 12 12",
                                                    fill: "none",
                                                    stroke: "currentColor",
                                                    "stroke-width": "1.2",
                                                    "stroke-linecap": "round",
                                                    "stroke-linejoin": "round",
                                                    "aria-hidden": "true",
                                                  },
                                                  [kindIcon("file")],
                                                ),
                                            ]),
                                            h(
                                              "span",
                                              { className: "ui-ahc__card-title" },
                                              relay.task,
                                            ),
                                          ]),
                                          h(
                                            "span",
                                            {
                                              className: "ui-ahc__card-desc",
                                              dir: "auto",
                                              title: visible.length
                                                ? visible.map((item) => item.label).join(", ")
                                                : undefined,
                                            },
                                            visible.length
                                              ? visible.map((item) => item.label).join(", ")
                                              : "All lost",
                                          ),
                                          h("span", { className: "ui-ahc__card-foot" }, [
                                            h(Swap, {
                                              value: word,
                                              className: "ui-ahc__card-state",
                                              render: () => [
                                                h(
                                                  "span",
                                                  {
                                                    className: "ui-ahc__state-icon",
                                                    "data-status": status,
                                                    "aria-hidden": "true",
                                                  },
                                                  [
                                                    h(
                                                      "svg",
                                                      {
                                                        viewBox: "0 0 12 12",
                                                        fill: "none",
                                                        stroke: "currentColor",
                                                        "stroke-width": "1.2",
                                                        "stroke-linecap": "round",
                                                        "stroke-linejoin": "round",
                                                      },
                                                      [statusIcon(status)],
                                                    ),
                                                  ],
                                                ),
                                                h(
                                                  "span",
                                                  { className: "ui-ahc__card-word", dir: "auto" },
                                                  word,
                                                ),
                                              ],
                                            }),
                                          ]),
                                        ],
                                      },
                                    ),
                                    h(
                                      "div",
                                      {
                                        className: "ui-ahc__fold",
                                        inert: !isOpen ? "" : undefined,
                                        "data-open": isOpen ? "" : undefined,
                                      },
                                      [
                                        h("div", { className: "ui-ahc__clip" }, [
                                          h(
                                            "ul",
                                            { className: "ui-ahc__items" },
                                            [...visible, ...dropped].map((item, at) => {
                                              const whyOpen = openWhy.value === `${relay.id}-${at}`;
                                              return h(
                                                "li",
                                                {
                                                  key: item.id,
                                                  className: "ui-ahc__item-wrap",
                                                },
                                                [
                                                  h(
                                                    Button,
                                                    {
                                                      unstyled: true,
                                                      type: "button",
                                                      className: "ui-ahc__item",
                                                      "data-lost": item.lost ? "" : undefined,
                                                      "aria-expanded": item.lost
                                                        ? whyOpen
                                                        : undefined,
                                                      onClick: () => {
                                                        if (!item.lost) return;
                                                        openWhy.value =
                                                          openWhy.value === `${relay.id}-${at}`
                                                            ? null
                                                            : `${relay.id}-${at}`;
                                                      },
                                                    },
                                                    {
                                                      default: () => [
                                                        h("span", { className: "ui-ahc__kind" }, [
                                                          h(
                                                            "svg",
                                                            {
                                                              viewBox: "0 0 12 12",
                                                              fill: "none",
                                                              stroke: "currentColor",
                                                              "stroke-width": "1.2",
                                                              "stroke-linecap": "round",
                                                              "stroke-linejoin": "round",
                                                              "aria-hidden": "true",
                                                            },
                                                            [
                                                              item.lost
                                                                ? lostIcon()
                                                                : kindIcon(item.kind),
                                                            ],
                                                          ),
                                                        ]),
                                                        h(
                                                          "span",
                                                          {
                                                            className: "ui-ahc__label",
                                                            dir: "auto",
                                                            title: item.label,
                                                          },
                                                          item.label,
                                                        ),
                                                      ],
                                                    },
                                                  ),
                                                  item.lost && whyOpen
                                                    ? h("div", { className: "ui-ahc__why" }, [
                                                        h(
                                                          "span",
                                                          {},
                                                          item.why ??
                                                            "It didn't make it to the next agent.",
                                                        ),
                                                        props.onRestore
                                                          ? h(
                                                              Button,
                                                              {
                                                                unstyled: true,
                                                                type: "button",
                                                                className: "ui-ahc__restore",
                                                                onClick: () => {
                                                                  props.onRestore!(relay, item);
                                                                  openWhy.value = null;
                                                                },
                                                              },
                                                              { default: () => "Add back" },
                                                            )
                                                          : null,
                                                      ])
                                                    : null,
                                                ],
                                              );
                                            }),
                                          ),
                                        ]),
                                      ],
                                    ),
                                  ],
                                );
                              }),
                            ),
                      ],
                    );
                  }),
                ]),
                h(
                  "svg",
                  { class: "ui-ahc__lines ui-ahc__top-layer", "aria-hidden": "true" },
                  availableSegments.value.map((segment) =>
                    h("g", { key: segment.index }, [
                      h("circle", {
                        cx: round(segment.ax),
                        cy: round(segment.bottom),
                        r: 3.25,
                        class: "ui-ahc__dot",
                        "data-passed": segment.passed ? "" : undefined,
                      }),
                      h("circle", {
                        cx: round(segment.bx),
                        cy: round(segment.bottom),
                        r: 3.25,
                        class: "ui-ahc__dot",
                        "data-passed": segment.passed ? "" : undefined,
                      }),
                      h("circle", {
                        cx: round(segment.leftX),
                        cy: round(segment.colTop),
                        r: 3.25,
                        class: "ui-ahc__dot",
                        "data-passed": segment.passed ? "" : undefined,
                      }),
                      h("circle", {
                        cx: round(segment.rightX),
                        cy: round(segment.colTop),
                        r: 3.25,
                        class: "ui-ahc__dot",
                        "data-passed": segment.passed ? "" : undefined,
                      }),
                    ]),
                  ),
                ),
              ]
            : h("div", { className: "ui-ahc__flow" }, [
                h("p", { className: "ui-ahc__none" }, "No agents yet"),
              ]),
          drag.value
            ? h(
                "div",
                {
                  className: "ui-ahc__ghost",
                  style: { left: drag.value.x + 12, top: drag.value.y + 12 },
                },
                [
                  h("span", { className: "ui-ahc__card-mark" }, [
                    taskOf(drag.value.relay)?.logo ??
                      h(
                        "svg",
                        {
                          viewBox: "0 0 12 12",
                          fill: "none",
                          stroke: "currentColor",
                          "stroke-width": "1.2",
                          "stroke-linecap": "round",
                          "stroke-linejoin": "round",
                          "aria-hidden": "true",
                        },
                        [kindIcon("file")],
                      ),
                  ]),
                  h("span", { className: "ui-ahc__card-title" }, drag.value.relay.task),
                ],
              )
            : null,
        ],
      );
    };
  },
});
