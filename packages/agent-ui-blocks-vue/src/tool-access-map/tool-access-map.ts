import {
  computed,
  defineComponent,
  h,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/tool-access-map/tool-access-map.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-vue/tabs";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export type MapAgentStatus = "queued" | "running" | "waiting" | "done" | "failed";
export type ToolCallStatus = "queued" | "running" | "waiting" | "done" | "failed";

export interface AccessTool {
  id: string;
  name: string;
  icon?: VNode | string | number | null;
  description?: string;
}

export interface AgentTool {
  id: string;
  name?: string;
  icon?: VNode | string | number | null;
  description?: string;
  calls?: ToolCall[];
}

export interface MapAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: VNode | string | number | null;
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

const GLINT: ReadonlyArray<readonly [string, number]> = [
  ["0.28", 0.25],
  ["0.16", 0.5],
  ["0.07", 1],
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

function ArrowIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M15 6C15 6 9 10.4189 9 12C9 13.5812 15 18 15 18",
        stroke: "currentColor",
        "stroke-width": "1.8",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

function ReplayIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M2.6 3.6A4 4 0 1 1 2 6.4",
        stroke: "currentColor",
        "stroke-width": "1.4",
        "stroke-linecap": "round",
      }),
      h("path", {
        d: "M2.2 1.6v2.4h2.4",
        stroke: "currentColor",
        "stroke-width": "1.4",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

function Spinner(): VNode {
  return h(
    "svg",
    {
      class: "ui-tamc__spin",
      width: "10",
      height: "10",
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("circle", {
        cx: "12",
        cy: "12",
        r: "8.5",
        stroke: "currentColor",
        "stroke-opacity": "0.25",
        "stroke-width": "3",
      }),
      h("path", {
        d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-width": "3",
      }),
    ],
  );
}

function DoneIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 14L8.5 17.5L19 6.5",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.4",
      }),
    ],
  );
}

function FailedIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2",
      }),
      h("path", {
        d: "M12 9V13",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.2",
      }),
      h("path", {
        d: "M12 16.8V17",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "2.6",
      }),
    ],
  );
}

function CallIcon({ status }: { status: ToolCallStatus }): VNode {
  return h("span", { class: "ui-tamc__call-icon", "data-status": status }, [
    status === "running" ? Spinner() : status === "failed" ? FailedIcon() : DoneIcon(),
  ]);
}

const elementOf = (node: unknown): HTMLElement | null => {
  const instance = node as { $el?: HTMLElement } | null;
  return instance?.$el ?? (node as HTMLElement | null);
};

export const ToolAccessMap = defineComponent({
  name: "ToolAccessMap",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<MapAgent[]>, required: true },
    tools: { type: Array as PropType<AccessTool[]>, default: undefined },
    agent: { type: String, default: undefined },
    defaultAgent: { type: String, default: undefined },
    onAgentChange: {
      type: Function as PropType<(id: string) => void>,
      default: undefined,
    },
    onReplay: {
      type: Function as PropType<
        (call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent) => void
      >,
      default: undefined,
    },
    renderTime: {
      type: Function as PropType<(ms: number) => string>,
      default: () => DEFAULT_FORMAT_TIME,
    },
    title: { type: String, default: "Tool access" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const stageRef = shallowRef<HTMLElement | null>(null);
    const agentsRef = shallowRef<HTMLElement | null>(null);
    const backRef = shallowRef<HTMLElement | null>(null);
    const returnFocus = shallowRef<string | null>(null);

    const width = shallowRef(0);
    const more = shallowRef(false);
    const localAgent = shallowRef<string | undefined>(props.defaultAgent ?? props.agents[0]?.id);
    const openId = shallowRef<string | null>(null);
    const selectedId = shallowRef<string | null>(null);
    const edit = shallowRef<string | null>(null);
    const editRef = shallowRef<HTMLElement | null>(null);

    const currentId = computed(() => props.agent ?? localAgent.value);
    const current = computed(
      () => props.agents.find((entry) => entry.id === currentId.value) ?? props.agents[0],
    );

    onMounted(() => {
      const el = stageRef.value;
      if (!el) return;
      const measure = () => {
        width.value = el.clientWidth;
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      onScopeDispose(() => observer.disconnect());
    });

    watch(
      [() => props.agents.length, width],
      () => {
        const el = agentsRef.value;
        if (!el) return;
        more.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      },
      { flush: "post" },
    );

    const list = computed<AccessTool[]>(() =>
      props.tools && props.tools.length > 0 ? props.tools : mergeTools(props.agents),
    );

    const granted = computed(
      () => new Map((current.value?.tools ?? []).map((tool) => [tool.id, tool])),
    );

    const narrow = computed(() => width.value > 0 && width.value < NARROW);
    const leftCount = computed(() => Math.ceil(list.value.length / 2));
    const rightCount = computed(() => list.value.length - leftCount.value);
    const mapHeight = computed(() =>
      Math.max(columnHeight(Math.max(leftCount.value, rightCount.value)), 148),
    );
    const stageHeight = computed(() =>
      openId.value ? (narrow.value ? 460 : Math.max(mapHeight.value, 320)) : mapHeight.value,
    );
    const mapWidth = computed(() => width.value || 680);
    const centerX = computed(() => mapWidth.value / 2);
    const centerY = computed(() => mapHeight.value / 2);

    const rows = computed(() =>
      list.value.map((tool) => {
        const own = granted.value.get(tool.id);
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

    const openRow = computed(() =>
      openId.value
        ? (rows.value.find((row) => row.tool.id === openId.value && row.state !== "blocked") ??
          null)
        : null,
    );
    const openCalls = computed(() => openRow.value?.calls ?? []);
    const active = computed(
      () => openCalls.value.find((call) => call.id === selectedId.value) ?? openCalls.value.at(-1),
    );
    const openToolId = computed(() => (openRow.value ? openId.value : null));
    const runningCount = computed(() => rows.value.filter((row) => row.state === "running").length);
    const shownRunning = computed(() => (runningCount.value > 0 ? runningCount.value : 1));
    const editing = computed(() => edit.value !== null);

    const allowedCount = computed(() => rows.value.filter((row) => row.state !== "blocked").length);
    const callCount = computed(() =>
      rows.value.reduce((total, row) => total + row.calls.length, 0),
    );
    const draft = computed(() => edit.value ?? (active.value ? pretty(active.value.input) : ""));

    const parsed = computed(() => {
      if (!active.value || typeof active.value.input === "string") {
        return { valid: true, input: draft.value as unknown };
      }
      try {
        return { valid: true, input: JSON.parse(draft.value) as unknown };
      } catch {
        return { valid: false, input: undefined as unknown };
      }
    });

    watch(
      editing,
      (value) => {
        if (!value) return;
        void nextTick(() => editRef.value?.focus());
      },
      { flush: "post" },
    );

    watch(
      openToolId,
      (value) => {
        void nextTick(() => {
          if (value) {
            backRef.value?.focus();
            return;
          }
          const id = returnFocus.value;
          if (!id) return;
          returnFocus.value = null;
          const nodes = stageRef.value?.querySelectorAll<HTMLElement>(".ui-tamc__tool");
          const target = nodes ? [...nodes].find((node) => node.dataset.tool === id) : undefined;
          target?.focus();
        });
      },
      { flush: "post" },
    );

    const pickAgent = (id: string) => {
      if (id === current.value?.id) return;
      if (props.agent === undefined) localAgent.value = id;
      props.onAgentChange?.(id);
      openId.value = null;
      edit.value = null;
    };

    const close = () => {
      if (openToolId.value) returnFocus.value = openToolId.value;
      openId.value = null;
      edit.value = null;
      selectedId.value = null;
    };

    const stepCall = (event: KeyboardEvent, target: number) => {
      const reversed = openCalls.value.toReversed();
      if (target < 0 || target >= reversed.length) return;
      event.preventDefault();
      const call = reversed[target];
      if (!call) return;
      selectedId.value = call.id;
      edit.value = null;
      const nodes = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
        ".ui-tamc__call",
      );
      nodes[target]?.focus();
    };

    const replay = () => {
      const row = openRow.value;
      const call = active.value;
      const who = current.value;
      if (!props.onReplay || !row || !call || !who || !parsed.value.valid) return;
      if (call.status === "running") return;
      const payload =
        edit.value === null
          ? call.input
          : typeof call.input === "string"
            ? draft.value
            : parsed.value.input;
      props.onReplay(call, payload, row.tool, who);
      edit.value = null;
      selectedId.value = null;
    };

    const spotOf = (index: number) => {
      const left = index < leftCount.value;
      const column = left ? index : index - leftCount.value;
      const count = left ? leftCount.value : rightCount.value;
      return {
        left,
        column,
        x: left ? 0 : mapWidth.value - TOOL_W,
        y: columnTop(count, mapHeight.value) + column * ROW,
      };
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const who = current.value;
      const currentRows = rows.value;
      const runCount = runningCount.value;
      const open = openRow.value;
      const calls = openCalls.value;
      const activeCall = active.value;
      const isNarrow = narrow.value;

      const head = h("header", { class: "ui-tamc__head" }, [
        h("span", { class: "ui-tamc__mark" }, [
          h(
            "svg",
            {
              width: "16",
              height: "16",
              viewBox: "0 0 16 16",
              fill: "none",
              "aria-hidden": "true",
            },
            [
              h("path", {
                d: "M5.6 8H2.8M10.4 8h2.8M8 5.6V3M8 10.4V13",
                stroke: "currentColor",
                "stroke-width": "1.5",
                "stroke-linecap": "round",
                opacity: "0.45",
              }),
              h("rect", {
                x: "5.2",
                y: "5.2",
                width: "5.6",
                height: "5.6",
                rx: "1.6",
                fill: "currentColor",
              }),
              h("circle", { cx: "2.2", cy: "8", r: "1.4", fill: "currentColor" }),
              h("circle", { cx: "13.8", cy: "8", r: "1.4", fill: "currentColor" }),
            ],
          ),
        ]),
        h("span", { class: "ui-tamc__title", dir: "auto" }, [props.title]),
        h(
          "span",
          {
            class: "ui-tamc__live",
            "data-on": runCount > 0 ? "" : undefined,
            "aria-hidden": runCount > 0 ? undefined : true,
          },
          [
            Spinner(),
            String(shownRunning.value),
            h("span", { class: "ui-tamc__live-word" }, [" running"]),
          ],
        ),
        h("span", { class: "ui-tamc__sum", "aria-live": "polite" }, [
          h("span", { class: "ui-tamc__sum-tools" }, [
            `${allowedCount.value}/${plural(currentRows.length, "tool")}`,
          ]),
          h("span", { class: "ui-tamc__sum-calls" }, [
            h("span", { class: "ui-tamc__sum-dot" }, ["· "]),
            plural(callCount.value, "call"),
          ]),
        ]),
      ]);

      const tabsList =
        props.agents.length > 1
          ? h(
              TabsList,
              {
                unstyled: true,
                className: "ui-tamc__agents",
                "aria-label": "Agents",
                ref: (node: unknown) => {
                  agentsRef.value = elementOf(node);
                },
                "data-more": more.value ? "" : undefined,
                onScroll: () => {
                  const el = agentsRef.value;
                  if (el) more.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
                },
              },
              {
                default: () =>
                  props.agents.map((entry) =>
                    h(
                      TabsTrigger,
                      {
                        unstyled: true,
                        key: entry.id,
                        value: entry.id,
                        className: "ui-tamc__agent-tab",
                      },
                      {
                        default: () => [
                          h(
                            "span",
                            {
                              class: "ui-tamc__tab-avatar",
                              "data-logo": entry.avatar ? "" : undefined,
                            },
                            [entry.avatar ?? initials(entry.name)],
                          ),
                          h(
                            "span",
                            { class: "ui-tamc__tab-name", dir: "auto", title: entry.name },
                            [entry.name],
                          ),
                        ],
                      },
                    ),
                  ),
              },
            )
          : null;

      const map =
        who === undefined
          ? null
          : h(
              "div",
              {
                class: "ui-tamc__map",
                inert: openToolId.value ? true : undefined,
                "aria-hidden": openToolId.value ? true : undefined,
              },
              [
                !isNarrow && width.value > 0
                  ? h(
                      "svg",
                      {
                        class: "ui-tamc__lines",
                        width: mapWidth.value,
                        height: mapHeight.value,
                        "aria-hidden": "true",
                      },
                      [
                        h(
                          "g",
                          undefined,
                          currentRows.map((row, index) => {
                            const spot = spotOf(index);
                            return h("path", {
                              key: row.tool.id,
                              class: "ui-tamc__base",
                              d: edgePath(
                                spot.left ? TOOL_W : spot.x,
                                spot.y + TOOL_H / 2,
                                spot.left ? centerX.value - CARD_W / 2 : centerX.value + CARD_W / 2,
                                centerY.value,
                              ),
                              pathLength: 1,
                            });
                          }),
                        ),
                        h(
                          "g",
                          undefined,
                          currentRows
                            .filter((row) => row.state !== "blocked")
                            .map((row) => {
                              const index = currentRows.indexOf(row);
                              const spot = spotOf(index);
                              return h("path", {
                                key: row.tool.id,
                                class: "ui-tamc__line",
                                d: edgePath(
                                  spot.left ? TOOL_W : spot.x,
                                  spot.y + TOOL_H / 2,
                                  spot.left
                                    ? centerX.value - CARD_W / 2
                                    : centerX.value + CARD_W / 2,
                                  centerY.value,
                                ),
                                pathLength: 1,
                                style: withVars({ "--ui-tamc-k": spot.column }),
                              });
                            }),
                        ),
                        currentRows
                          .filter((row) => row.state === "running")
                          .map((row) => {
                            const index = currentRows.indexOf(row);
                            const spot = spotOf(index);
                            const path = edgePath(
                              spot.left ? TOOL_W : spot.x,
                              spot.y + TOOL_H / 2,
                              spot.left ? centerX.value - CARD_W / 2 : centerX.value + CARD_W / 2,
                              centerY.value,
                            );
                            return h(
                              "g",
                              {
                                key: row.tool.id,
                                "data-state": row.state,
                                style: withVars({ "--ui-tamc-k": spot.column }),
                              },
                              [
                                h("path", {
                                  class: "ui-tamc__line ui-tamc__line--top",
                                  d: path,
                                  pathLength: 1,
                                }),
                                ...GLINT.map(([at, opacity]) =>
                                  h("path", {
                                    key: at,
                                    class: "ui-tamc__glint",
                                    d: path,
                                    pathLength: 1,
                                    style: withVars({ "--ui-tamc-l": at, opacity }),
                                  }),
                                ),
                              ],
                            );
                          }),
                        leftCount.value > 0
                          ? h("circle", {
                              class: "ui-tamc__joint",
                              "data-on": currentRows.some(
                                (row, index) => index < leftCount.value && row.state !== "blocked",
                              )
                                ? ""
                                : undefined,
                              cx: centerX.value - CARD_W / 2,
                              cy: centerY.value,
                              r: "3",
                            })
                          : null,
                        rightCount.value > 0
                          ? h("circle", {
                              class: "ui-tamc__joint",
                              "data-on": currentRows.some(
                                (row, index) => index >= leftCount.value && row.state !== "blocked",
                              )
                                ? ""
                                : undefined,
                              cx: centerX.value + CARD_W / 2,
                              cy: centerY.value,
                              r: "3",
                            })
                          : null,
                      ],
                    )
                  : null,
                h(
                  "div",
                  {
                    class: "ui-tamc__card",
                    "data-status": who.status,
                    key: who.id,
                    style: isNarrow
                      ? undefined
                      : { left: `${centerX.value - CARD_W / 2}px`, top: `${centerY.value}px` },
                  },
                  [
                    h("div", { class: "ui-tamc__card-body" }, [
                      h("div", { class: "ui-tamc__card-top" }, [
                        h(
                          "span",
                          { class: "ui-tamc__avatar", "data-logo": who.avatar ? "" : undefined },
                          [who.avatar ?? initials(who.name)],
                        ),
                        h("span", { class: "ui-tamc__who" }, [
                          h("span", { class: "ui-tamc__name", dir: "auto", title: who.name }, [
                            who.name,
                          ]),
                          who.model
                            ? h("span", { class: "ui-tamc__model", title: who.model }, [who.model])
                            : null,
                        ]),
                        h("span", { class: "ui-tamc__status", "data-status": who.status }, [
                          who.status === "running" ? Spinner() : null,
                          STATUS_WORD[who.status],
                        ]),
                      ]),
                      who.task
                        ? h("p", { class: "ui-tamc__task", dir: "auto", title: who.task }, [
                            who.task,
                          ])
                        : null,
                    ]),
                  ],
                ),
                currentRows.length === 0 ? h("p", { class: "ui-tamc__none" }, ["No tools"]) : null,
                h(
                  "div",
                  { class: "ui-tamc__tools" },
                  currentRows.map((row, index) => {
                    const spot = spotOf(index);
                    const blocked = row.state === "blocked";
                    const last = row.calls.at(-1);
                    const stateWord =
                      row.state === "idle"
                        ? "not used yet"
                        : row.state === "used"
                          ? "used"
                          : row.state;
                    const ariaLabel = blocked
                      ? `${row.tool.name}, no access`
                      : `${row.tool.name}, ${stateWord}, ${plural(row.calls.length, "call")} – open its calls`;
                    const position = isNarrow
                      ? withVars({
                          "--ui-tamc-k": index,
                          "--ui-tamc-from": spot.left ? "-14px 0" : "14px 0",
                        })
                      : withVars({
                          "--ui-tamc-k": spot.column,
                          "--ui-tamc-from": spot.left ? "-14px 0" : "14px 0",
                          left: `${spot.x}px`,
                          top: `${spot.y}px`,
                        });
                    return h(
                      Button,
                      {
                        key: row.tool.id,
                        unstyled: true,
                        type: "button",
                        className: "ui-tamc__tool",
                        "data-tool": row.tool.id,
                        "data-state": row.state,
                        "aria-disabled": blocked ? true : undefined,
                        tabindex: blocked ? -1 : undefined,
                        "aria-label": ariaLabel,
                        onClick: () => {
                          if (blocked) return;
                          openId.value = row.tool.id;
                          selectedId.value = null;
                          edit.value = null;
                        },
                        style: position,
                      },
                      {
                        default: () => [
                          h("span", { class: "ui-tamc__tool-top" }, [
                            h("span", { class: "ui-tamc__tile" }, [
                              row.tool.icon ?? initials(row.tool.name).slice(0, 1),
                            ]),
                            h(
                              "span",
                              { class: "ui-tamc__tool-name", dir: "auto", title: row.tool.name },
                              [row.tool.name],
                            ),
                            row.calls.length > 0
                              ? h("span", { class: "ui-tamc__count" }, [`${row.calls.length}×`])
                              : null,
                          ]),
                          h("span", { class: "ui-tamc__tool-meta" }, [
                            row.state === "running"
                              ? h("span", { class: "ui-tamc__badge", "data-kind": "running" }, [
                                  "Running",
                                ])
                              : row.state === "failed"
                                ? h("span", { class: "ui-tamc__badge", "data-kind": "failed" }, [
                                    "Failed",
                                  ])
                                : row.state === "used"
                                  ? `Last call ${last?.duration === undefined ? "done" : formatLatency(last.duration)}`
                                  : blocked
                                    ? "No access"
                                    : "Not used yet",
                          ]),
                        ],
                      },
                    );
                  }),
                ),
              ],
            );

      const panel =
        open && who
          ? h(
              "section",
              {
                class: "ui-tamc__panel",
                "aria-label": `Calls to ${open.tool.name}`,
                onKeydown: (event: KeyboardEvent) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    close();
                  }
                },
              },
              [
                h("div", { class: "ui-tamc__panel-head" }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-tamc__back",
                      ref: (node: unknown) => {
                        backRef.value = elementOf(node);
                      },
                      onClick: close,
                      "aria-label": "Back to the map",
                    },
                    { default: () => [ArrowIcon()] },
                  ),
                  h("span", { class: "ui-tamc__tile" }, [
                    open.tool.icon ?? initials(open.tool.name).slice(0, 1),
                  ]),
                  h("span", { class: "ui-tamc__panel-name", dir: "auto" }, [open.tool.name]),
                  open.tool.description
                    ? h(
                        "span",
                        {
                          class: "ui-tamc__panel-desc",
                          dir: "auto",
                          title: open.tool.description,
                        },
                        [open.tool.description],
                      )
                    : null,
                  h("span", { class: "ui-tamc__panel-sum" }, [plural(calls.length, "call")]),
                ]),
                calls.length === 0
                  ? h("p", { class: "ui-tamc__empty" }, [`${who.name} hasn't called it yet`])
                  : h("div", { class: "ui-tamc__panel-body" }, [
                      h(
                        "ol",
                        {
                          class: "ui-tamc__calls",
                          "aria-label": "Calls",
                          onKeydown: (event: KeyboardEvent) => {
                            const reversed = calls.toReversed();
                            const at = Math.max(
                              0,
                              reversed.findIndex((call) => call.id === activeCall?.id),
                            );
                            if (event.key === "ArrowDown") stepCall(event, at + 1);
                            else if (event.key === "ArrowUp") stepCall(event, at - 1);
                            else if (event.key === "Home") stepCall(event, 0);
                            else if (event.key === "End") stepCall(event, reversed.length - 1);
                          },
                        },
                        calls.toReversed().map((call) =>
                          h("li", { key: call.id }, [
                            h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-tamc__call",
                                "aria-pressed": call === activeCall,
                                tabindex: call === activeCall ? 0 : -1,
                                onClick: () => {
                                  selectedId.value = call.id;
                                  edit.value = null;
                                },
                              },
                              {
                                default: () => [
                                  CallIcon({ status: call.status }),
                                  h(
                                    "span",
                                    { class: "ui-tamc__call-text", title: preview(call.input) },
                                    [preview(call.input)],
                                  ),
                                  call.replay
                                    ? h("span", { class: "ui-tamc__chip" }, ["Replay"])
                                    : null,
                                  h("span", { class: "ui-tamc__call-time" }, [
                                    call.status === "running"
                                      ? "…"
                                      : call.duration === undefined
                                        ? call.at === undefined
                                          ? ""
                                          : props.renderTime(call.at)
                                        : formatLatency(call.duration),
                                  ]),
                                ],
                              },
                            ),
                          ]),
                        ),
                      ),
                      activeCall
                        ? h("div", { class: "ui-tamc__detail" }, [
                            h("div", { class: "ui-tamc__label" }, [
                              "Input",
                              activeCall.at !== undefined
                                ? h("span", { class: "ui-tamc__label-meta" }, [
                                    props.renderTime(activeCall.at),
                                  ])
                                : null,
                            ]),
                            edit.value === null
                              ? h("pre", { class: "ui-tamc__code" }, [pretty(activeCall.input)])
                              : h(Textarea, {
                                  unstyled: true,
                                  ref: (node: unknown) => {
                                    editRef.value = elementOf(node);
                                  },
                                  className: "ui-tamc__code ui-tamc__edit",
                                  value: edit.value,
                                  spellcheck: false,
                                  "aria-label": "Input to replay with",
                                  "aria-invalid": parsed.value.valid ? undefined : true,
                                  onInput: (event: Event) => {
                                    edit.value = (event.target as HTMLTextAreaElement).value;
                                  },
                                  onChange: (event: Event) => {
                                    edit.value = (event.target as HTMLTextAreaElement).value;
                                  },
                                  onKeydown: (event: KeyboardEvent) => {
                                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                                      event.preventDefault();
                                      replay();
                                    }
                                    if (event.key === "Escape") {
                                      event.preventDefault();
                                      event.stopPropagation();
                                      edit.value = null;
                                    }
                                  },
                                }),
                            h("div", { class: "ui-tamc__label" }, [
                              activeCall.status === "failed" ? "Error" : "Output",
                              activeCall.duration !== undefined
                                ? h("span", { class: "ui-tamc__label-meta" }, [
                                    formatLatency(activeCall.duration),
                                  ])
                                : null,
                            ]),
                            activeCall.status === "running"
                              ? h("p", { class: "ui-tamc__code ui-tamc__waiting" }, [
                                  "Waiting for the result",
                                ])
                              : h(
                                  "pre",
                                  {
                                    class: "ui-tamc__code",
                                    "data-error": activeCall.status === "failed" ? "" : undefined,
                                  },
                                  [
                                    activeCall.status === "failed"
                                      ? (activeCall.error ?? pretty(activeCall.output)) || "Failed"
                                      : pretty(activeCall.output) || "No output",
                                  ],
                                ),
                            props.onReplay
                              ? h("div", { class: "ui-tamc__actions" }, [
                                  edit.value !== null && !parsed.value.valid
                                    ? h("span", { class: "ui-tamc__invalid" }, ["Not valid JSON"])
                                    : null,
                                  edit.value === null
                                    ? h(
                                        Button,
                                        {
                                          unstyled: true,
                                          type: "button",
                                          className: "ui-tamc__btn",
                                          onClick: () => {
                                            edit.value = pretty(activeCall.input);
                                          },
                                          disabled: activeCall.status === "running",
                                        },
                                        { default: () => ["Edit input"] },
                                      )
                                    : h(
                                        Button,
                                        {
                                          unstyled: true,
                                          type: "button",
                                          className: "ui-tamc__btn",
                                          onClick: () => {
                                            edit.value = null;
                                          },
                                        },
                                        { default: () => ["Cancel"] },
                                      ),
                                  h(
                                    Button,
                                    {
                                      unstyled: true,
                                      type: "button",
                                      className: "ui-tamc__btn ui-tamc__btn--primary",
                                      onClick: replay,
                                      disabled:
                                        !parsed.value.valid || activeCall.status === "running",
                                    },
                                    {
                                      default: () => [
                                        ReplayIcon(),
                                        edit.value === null ? "Replay" : "Run",
                                      ],
                                    },
                                  ),
                                ])
                              : null,
                          ])
                        : null,
                    ]),
              ],
            )
          : null;

      const stage = h(
        TabsContent,
        {
          unstyled: true,
          value: who?.id ?? "",
          ref: (node: unknown) => {
            stageRef.value = elementOf(node);
          },
          className: "ui-tamc__stage",
          "aria-label": who ? `Tools of ${who.name}` : undefined,
          style: withVars({ "--ui-tamc-map-h": `${stageHeight.value}px` }),
        },
        { default: () => [map, panel] },
      );

      return h(
        Tabs,
        {
          ...rest,
          unstyled: true,
          className: cn("ui-tamc", props.className, attrClass as string | undefined),
          "data-narrow": isNarrow ? "" : undefined,
          value: who?.id ?? null,
          onValueChange: (next: string | null) => {
            if (next !== null) pickAgent(next);
          },
        },
        {
          default: () => [
            head,
            tabsList,
            stage,
            who
              ? null
              : h("div", { class: "ui-tamc__stage", role: "tabpanel", "aria-label": "Tools" }, [
                  h("p", { class: "ui-tamc__empty" }, ["No agents yet"]),
                ]),
          ],
        },
      );
    };
  },
});
