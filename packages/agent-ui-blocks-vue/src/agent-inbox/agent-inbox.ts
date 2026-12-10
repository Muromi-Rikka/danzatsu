import {
  computed,
  defineComponent,
  h,
  onMounted,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-inbox/agent-inbox.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type AgentTaskStatus = "running" | "waiting" | "done" | "failed";
export type AgentInboxView = "board" | "list";
export type AgentInboxLane = "needs" | "running" | "done";

export interface AgentTaskStep {
  label: string;
  time?: string;
}

export interface AgentTask {
  id: string;
  title: string;
  description?: string;
  agent: string;
  status: AgentTaskStatus;
  startedAt?: number;
  elapsed?: number;
  tools?: number;
  sources?: number;
  steps?: AgentTaskStep[];
}

export interface AgentInboxProps {
  tasks: AgentTask[];
  onApprove?: (task: AgentTask) => void;
  onReject?: (task: AgentTask) => void;
  onRetry?: (task: AgentTask) => void;
  onOpen?: (task: AgentTask) => void;
  title?: string;
  view?: AgentInboxView;
  defaultView?: AgentInboxView;
  onViewChange?: (view: AgentInboxView) => void;
  lanes?: AgentInboxLane[];
  highlight?: string;
  className?: string;
}

const LANES: { id: AgentInboxLane; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "done", label: "Done" },
];

const STATUS_WORD: Record<AgentTaskStatus, string> = {
  running: "Running",
  waiting: "Waiting for you",
  done: "Done",
  failed: "Failed",
};

const SETTLE_MS = 900;
const GLIDE_MS = 560;
const ENTER_MS = 380;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";
const LAST_STEPS = 4;
const COUNT_CAP = 999;

const compactNumbers = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const fullNumbers = new Intl.NumberFormat("en");

interface Card {
  key: string;
  src: AgentTask;
  id: string;
  title: string;
  description: string;
  agent: string;
  status: AgentTaskStatus;
  startedAt?: number;
  elapsed?: number;
  tools?: number;
  sources?: number;
  steps: AgentTaskStep[];
}

interface Edit {
  status: AgentTaskStatus;
  startedAt: number;
  steps: AgentTaskStep[];
}

function laneOf(status: AgentTaskStatus): AgentInboxLane {
  if (status === "waiting" || status === "failed") return "needs";
  return status === "running" ? "running" : "done";
}

function coerceStatus(status: AgentTaskStatus): AgentTaskStatus {
  return status === "waiting" || status === "done" || status === "failed" ? status : "running";
}

function timeOf(value: unknown): number | undefined {
  const time =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : typeof value === "string"
          ? Date.parse(value)
          : Number.NaN;
  return Number.isFinite(time) ? time : undefined;
}

function amountOf(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function laneCount(count: number): string {
  return count > COUNT_CAP ? `${COUNT_CAP}+` : String(count);
}

function formatClock(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function SparkIcon(): VNode {
  return h("svg", { width: "14", height: "14", viewBox: "0 0 14 14", "aria-hidden": "true" }, [
    h("path", {
      d: "M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z",
      fill: "currentColor",
    }),
    h("circle", { cx: "11.6", cy: "11.4", r: "1.1", fill: "currentColor", opacity: "0.55" }),
  ]);
}

function BoardIcon(): VNode {
  return h("svg", { width: "13", height: "13", viewBox: "0 0 14 14", "aria-hidden": "true" }, [
    h("rect", {
      x: "1.8",
      y: "2.2",
      width: "3.2",
      height: "9.6",
      rx: "1",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    h("rect", {
      x: "8.9",
      y: "2.2",
      width: "3.2",
      height: "6.4",
      rx: "1",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function ListIcon(): VNode {
  return h("svg", { width: "13", height: "13", viewBox: "0 0 14 14", "aria-hidden": "true" }, [
    h("path", {
      d: "M2.2 3.6h9.6M2.2 7h9.6M2.2 10.4h9.6",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function StateIcon(status: AgentTaskStatus): VNode {
  if (status === "waiting") {
    return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12" }, [
      h("path", { d: "M6 1.6 11 10.2H1L6 1.6Z", fill: "currentColor" }),
    ]);
  }
  if (status === "failed") {
    return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12" }, [
      h("circle", { cx: "6", cy: "6", r: "4.8", fill: "currentColor" }),
      h("path", {
        d: "M6 3.6v2.8M6 8.3v.1",
        stroke: "#fff",
        "stroke-width": "1.5",
        "stroke-linecap": "round",
      }),
    ]);
  }
  if (status === "running") {
    return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12" }, [
      h("circle", {
        cx: "6",
        cy: "6",
        r: "4.6",
        fill: "none",
        stroke: "currentColor",
        "stroke-opacity": "0.25",
        "stroke-width": "1.6",
      }),
      h("path", {
        d: "M6 1.4a4.6 4.6 0 0 1 4.6 4.6",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
      }),
    ]);
  }
  return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12" }, [
    h("circle", { cx: "6", cy: "6", r: "3.4", fill: "currentColor" }),
  ]);
}

function SourcesIcon(): VNode {
  return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
    h("circle", {
      cx: "5.2",
      cy: "5.2",
      r: "3.3",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    h("path", {
      d: "m7.7 7.7 2.6 2.6",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function ToolsIcon(): VNode {
  return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
    h("path", {
      d: "M7.6 1.6a2.6 2.6 0 0 0-2.4 3.5L1.7 8.6a1.1 1.1 0 0 0 1.6 1.6l3.5-3.5a2.6 2.6 0 0 0 3.5-2.4l-1.5 1.1-1.5-.4-.4-1.5 1.1-1.5c-.1 0-.3-.4-.4-.4Z",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const AgentInbox = defineComponent({
  name: "AgentInbox",
  inheritAttrs: false,
  props: {
    tasks: { type: Array as PropType<AgentTask[]>, required: true },
    onApprove: { type: Function as PropType<(task: AgentTask) => void>, default: undefined },
    onReject: { type: Function as PropType<(task: AgentTask) => void>, default: undefined },
    onRetry: { type: Function as PropType<(task: AgentTask) => void>, default: undefined },
    onOpen: { type: Function as PropType<(task: AgentTask) => void>, default: undefined },
    title: { type: String, default: "Agent inbox" },
    view: { type: String as PropType<AgentInboxView>, default: undefined },
    defaultView: { type: String as PropType<AgentInboxView>, default: "board" },
    onViewChange: {
      type: Function as PropType<(view: AgentInboxView) => void>,
      default: undefined,
    },
    lanes: { type: Array as PropType<AgentInboxLane[]>, default: undefined },
    highlight: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [layout, setLayout] = useChange<AgentInboxView>(
      () => props.view,
      props.defaultView,
      (next) => props.onViewChange?.(next),
    );
    const uid = useId();
    const open = shallowRef<string | null>(null);
    const edits = shallowRef<Record<string, Edit>>({});
    const mountedAt = Date.now();

    const cards = computed<Card[]>(() => {
      const seen = new Map<string, number>();
      const list: Card[] = [];
      for (const raw of Array.isArray(props.tasks) ? props.tasks : []) {
        if (!raw || typeof raw !== "object") continue;
        const id = raw.id ?? "";
        const duplicate = seen.get(id) ?? 0;
        seen.set(id, duplicate + 1);
        const key = duplicate ? `${id}#${duplicate}` : id;
        const edit = edits.value[key];
        const merged = edit ? { ...raw, ...edit } : raw;
        const steps = (Array.isArray(merged.steps) ? merged.steps : [])
          .filter((step) => step && typeof step === "object" && (step.label ?? "").trim() !== "")
          .map((step) => ({
            label: step.label,
            time: step.time || undefined,
          }));
        list.push({
          key,
          src: raw,
          id,
          title: (merged.title ?? "").trim() || "Untitled task",
          description: typeof merged.description === "string" ? merged.description.trim() : "",
          agent: (merged.agent ?? "").trim(),
          status: coerceStatus(merged.status),
          startedAt: timeOf(merged.startedAt),
          elapsed: amountOf(merged.elapsed),
          tools: amountOf(merged.tools),
          sources: amountOf(merged.sources),
          steps,
        });
      }
      return list;
    });

    const now = useNow(
      () => cards.value.some((card) => card.status === "running" || card.status === "waiting"),
      () => undefined,
    );

    const shown = shallowRef<Record<string, AgentInboxLane>>(
      Object.fromEntries(cards.value.map((card) => [card.key, laneOf(card.status)])),
    );

    watch(
      [cards, shown],
      () => {
        if (!cards.value.some((card) => shown.value[card.key] !== laneOf(card.status)))
          return undefined;
        const id = setTimeout(
          () => {
            shown.value = Object.fromEntries(
              cards.value.map((card) => [card.key, laneOf(card.status)]),
            );
          },
          motionAllowed() ? SETTLE_MS : 0,
        );
        return () => clearTimeout(id);
      },
      { immediate: true, flush: "post" },
    );

    const laneOfCard = (card: Card): AgentInboxLane => shown.value[card.key] ?? laneOf(card.status);

    const cardRefs = new Map<string, HTMLLIElement>();
    let rects = new Map<string, DOMRect>();
    const flipKey = computed(() => `${JSON.stringify(shown.value)}|${layout()}`);
    let flipState: string | null = null;

    const capture = (): void => {
      const next = new Map<string, DOMRect>();
      cardRefs.forEach((node, key) => next.set(key, node.getBoundingClientRect()));
      flipState = flipKey.value;
      rects = next;
    };

    onMounted(capture);

    watch(
      flipKey,
      () => {
        const nodes = cardRefs;
        const next = new Map<string, DOMRect>();
        nodes.forEach((node, key) => next.set(key, node.getBoundingClientRect()));
        const previous = flipState;
        flipState = flipKey.value;
        const before = rects;
        rects = next;
        if (previous === null || previous === flipKey.value || !motionAllowed()) return;
        nodes.forEach((node, key) => {
          const previousRect = before.get(key);
          if (!previousRect) {
            node.animate(
              [
                { opacity: 0, transform: "translateY(6px)" },
                { opacity: 1, transform: "none" },
              ],
              { duration: ENTER_MS, easing: EASE },
            );
            return;
          }
          const dx = previousRect.left - next.get(key)!.left;
          const dy = previousRect.top - next.get(key)!.top;
          if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
          node.animate(
            [
              { transform: `translate(${dx}px, ${dy}px)`, zIndex: "2" },
              { transform: "none", zIndex: "2" },
            ],
            { duration: GLIDE_MS, easing: EASE },
          );
        });
      },
      { flush: "post" },
    );

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || open.value === null) return;
      event.stopPropagation();
      const card = cardRefs.get(open.value);
      card?.querySelector<HTMLElement>(".ui-aic__card-main")?.focus({ preventScroll: true });
      open.value = null;
    };

    const settle = (
      card: Card,
      next: AgentTaskStatus,
      label: string,
      handler?: (task: AgentTask) => void,
    ): void => {
      if (handler) {
        handler(card.src);
        return;
      }
      edits.value = {
        ...edits.value,
        [card.key]: {
          status: next,
          startedAt: Date.now(),
          steps: [...card.steps, { label, time: "now" }],
        },
      };
    };

    const approve = (card: Card): void =>
      settle(card, "running", "You approved – continuing", props.onApprove);
    const reject = (card: Card): void =>
      settle(card, "failed", "You rejected the request", props.onReject);
    const retry = (card: Card): void => settle(card, "running", "Retrying", props.onRetry);

    const clockOf = (card: Card): number | undefined => {
      if (card.status === "done") return card.elapsed;
      if (card.status !== "running" && card.status !== "waiting") return undefined;
      const started = card.startedAt ?? mountedAt - (card.elapsed ?? 0);
      return now() - started;
    };

    const renderCard = (task: Card): VNode => {
      const expanded = open.value === task.key;
      const clock = clockOf(task);
      const word =
        task.status === "done"
          ? clock === undefined
            ? STATUS_WORD.done
            : "Done in"
          : task.status === "failed"
            ? STATUS_WORD.failed
            : `${STATUS_WORD[task.status]} ·`;
      const foldId = `${uid}-${encodeURIComponent(task.key)}`;
      const steps = task.steps.slice(-LAST_STEPS);
      const lastStep = steps.length - 1;

      return h(
        "li",
        {
          key: task.key,
          "data-id": task.id,
          class: "ui-aic__card",
          "data-status": task.status,
          "data-open": expanded || undefined,
          "data-faded": props.highlight && props.highlight !== task.id ? "" : undefined,
          ref: (node: unknown) => {
            if (node) cardRefs.set(task.key, node as HTMLLIElement);
            else cardRefs.delete(task.key);
          },
        },
        [
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-aic__card-main",
              "aria-expanded": expanded,
              "aria-controls": foldId,
              onClick: () => {
                open.value = expanded ? null : task.key;
              },
            },
            {
              default: () => [
                h("span", { class: "ui-aic__title-row" }, [
                  h("span", { class: "ui-aic__spark" }, [SparkIcon()]),
                  h("span", { class: "ui-aic__title", dir: "auto", title: task.title }, task.title),
                ]),
                task.description
                  ? h("span", { class: "ui-aic__desc", dir: "auto" }, task.description)
                  : null,
                h("span", { class: "ui-aic__foot" }, [
                  h(
                    "span",
                    {
                      class: "ui-aic__state",
                      "data-status": task.status,
                      "data-bare": clock === undefined ? "" : undefined,
                    },
                    [
                      h(
                        "span",
                        {
                          class: "ui-aic__state-icon",
                          "data-status": task.status,
                          "aria-hidden": "true",
                        },
                        [StateIcon(task.status)],
                      ),
                      h("span", { class: "ui-aic__state-word" }, word),
                      clock !== undefined
                        ? h("span", { class: "ui-aic__time" }, formatClock(clock))
                        : null,
                    ],
                  ),
                  h("span", { class: "ui-aic__meta" }, [
                    task.sources !== undefined
                      ? h("span", { title: `Sources read: ${fullNumbers.format(task.sources)}` }, [
                          SourcesIcon(),
                          compactNumbers.format(task.sources),
                        ])
                      : null,
                    task.tools !== undefined
                      ? h("span", { title: `Tool calls: ${fullNumbers.format(task.tools)}` }, [
                          ToolsIcon(),
                          compactNumbers.format(task.tools),
                        ])
                      : null,
                  ]),
                ]),
              ],
            },
          ),
          h(
            "div",
            {
              id: foldId,
              class: "ui-aic__fold",
              "data-open": expanded || undefined,
              inert: !expanded || undefined,
            },
            [
              h("div", { class: "ui-aic__clip" }, [
                h("div", { class: "ui-aic__more" }, [
                  task.agent ? h("div", { class: "ui-aic__agent", dir: "auto" }, task.agent) : null,
                  steps.length > 0
                    ? h(
                        "ol",
                        { class: "ui-aic__steps" },
                        steps.map((step, index) => {
                          const key = `${task.key}-${index}-${step.label}`;
                          return h(
                            "li",
                            { key, "data-last": index === lastStep ? "" : undefined },
                            [
                              h("span", { dir: "auto" }, step.label),
                              step.time ? h("time", { dir: "auto" }, step.time) : null,
                            ],
                          );
                        }),
                      )
                    : null,
                  h("div", { class: "ui-aic__actions" }, [
                    task.status === "waiting"
                      ? h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-aic__btn",
                            onClick: () => reject(task),
                            key: "reject",
                          },
                          { default: () => "Reject" },
                        )
                      : null,
                    task.status === "waiting"
                      ? h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-aic__btn ui-aic__btn--primary",
                            onClick: () => approve(task),
                            key: "approve",
                          },
                          { default: () => "Approve" },
                        )
                      : null,
                    task.status === "failed"
                      ? h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-aic__btn ui-aic__btn--primary",
                            onClick: () => retry(task),
                            key: "retry",
                          },
                          { default: () => "Retry" },
                        )
                      : null,
                    (task.status === "running" || task.status === "done") && props.onOpen
                      ? h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-aic__btn",
                            onClick: () => props.onOpen?.(task.src),
                            key: "open",
                          },
                          { default: () => "Open" },
                        )
                      : null,
                  ]),
                ]),
              ]),
            ],
          ),
        ],
      );
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const visibleLanes = LANES.filter((lane) => !props.lanes || props.lanes.includes(lane.id));
      const laneCards = (lane: AgentInboxLane): Card[] =>
        cards.value.filter((task) => laneOfCard(task) === lane);
      const needs = cards.value.filter(
        (card) => card.status === "waiting" || card.status === "failed",
      ).length;
      const running = cards.value.filter((card) => card.status === "running").length;

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-aic", props.className, attrClass as string | undefined),
          "data-view": layout(),
          onKeydown: onKeyDown,
        },
        [
          h("div", { class: "ui-aic__bar" }, [
            h("span", { class: "ui-aic__heading" }, [
              h("span", { class: "ui-aic__crumb" }, "Agents"),
              h("span", { class: "ui-aic__slash", "aria-hidden": "true" }, "/"),
              h("span", { class: "ui-aic__heading-title", title: props.title }, props.title),
            ]),
            props.view === undefined || props.onViewChange
              ? h("div", { class: "ui-aic__views", role: "radiogroup", "aria-label": "Layout" }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      role: "radio",
                      "aria-checked": layout() === "board",
                      className: "ui-aic__view",
                      onClick: () => setLayout("board"),
                      key: "board",
                    },
                    { default: () => [BoardIcon(), "Board"] },
                  ),
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      role: "radio",
                      "aria-checked": layout() === "list",
                      className: "ui-aic__view",
                      onClick: () => setLayout("list"),
                      key: "list",
                    },
                    { default: () => [ListIcon(), "List"] },
                  ),
                ])
              : null,
          ]),
          h(
            "div",
            { class: "ui-aic__lanes" },
            visibleLanes.map((lane) => {
              const items = laneCards(lane.id);
              return h(
                "section",
                { key: lane.id, class: "ui-aic__lane", "aria-label": lane.label },
                [
                  h("header", { class: "ui-aic__lane-head" }, [
                    h("span", { class: "ui-aic__lane-spark", "aria-hidden": "true" }, [
                      SparkIcon(),
                    ]),
                    h("span", { class: "ui-aic__lane-name" }, lane.label),
                    h(
                      "span",
                      {
                        class: "ui-aic__count",
                        title:
                          items.length > COUNT_CAP ? fullNumbers.format(items.length) : undefined,
                      },
                      laneCount(items.length),
                    ),
                  ]),
                  h("ul", { class: "ui-aic__cards" }, [
                    ...items.map(renderCard),
                    items.length === 0 ? h("li", { class: "ui-aic__empty" }, "Nothing here") : null,
                  ]),
                ],
              );
            }),
          ),
          h("span", { class: "ui-aic__sr", "aria-live": "polite" }, [
            `${needs} ${needs === 1 ? "needs" : "need"} you, ${running} running`,
          ]),
        ],
      );
    };
  },
});
