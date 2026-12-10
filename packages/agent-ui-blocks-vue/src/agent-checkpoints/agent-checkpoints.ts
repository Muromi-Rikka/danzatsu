import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-checkpoints/agent-checkpoints.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type CheckpointStatus = "running" | "done" | "failed" | "stopped";

export interface Checkpoint {
  id: string;
  title: string;
  icon?: VNode | string | number | null;
  parent?: string;
  status?: CheckpointStatus;
  at?: number;
  files?: number;
  cost?: number;
}

export interface AgentCheckpointsProps {
  checkpoints: Checkpoint[];
  head?: string;
  onRewind?: (checkpoint: Checkpoint) => void;
  task?: string;
  renderTime?: (ms: number) => string;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

export interface LaneMap {
  lanes: Map<string, number>;
  laneCount: number;
}

interface LayoutNode {
  cp: Checkpoint;
  row: number;
  lane: number;
  from?: number;
  fromLane?: number;
  attempt?: number;
}

const finite = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** Lanes come from parent links alone: the first child keeps its parent's lane, every later child opens a new attempt. */
function nodesOf(checkpoints: Checkpoint[]): LayoutNode[] {
  const firstIndex = new Map<string, number>();
  checkpoints.forEach((checkpoint, index) => {
    if (!firstIndex.has(checkpoint.id)) firstIndex.set(checkpoint.id, index);
  });

  const lastRowOfLane: number[] = [];
  const closed = new Set<string>();
  const nodes: LayoutNode[] = [];
  let branches = 1;

  const freeLaneAfter = (row: number) => {
    let lane = 0;
    while ((lastRowOfLane[lane] ?? -1) >= row) lane += 1;
    return lane;
  };

  checkpoints.forEach((cp, row) => {
    const parentIndex = cp.parent === undefined ? undefined : firstIndex.get(cp.parent);
    const parent = parentIndex !== undefined && parentIndex < row ? nodes[parentIndex] : undefined;
    let lane: number;
    let branch: number | undefined;
    if (parent && !closed.has(parent.cp.id) && lastRowOfLane[parent.lane] === parent.row) {
      lane = parent.lane;
    } else {
      lane = freeLaneAfter(parent ? parent.row : row);
      if (row > 0) branch = branches += 1;
    }
    if (parent) closed.add(parent.cp.id);
    lastRowOfLane[lane] = row;
    nodes.push({ cp, row, lane, from: parent?.row, fromLane: parent?.lane, attempt: branch });
  });

  return nodes;
}

export function lanesOf(checkpoints: Checkpoint[]): LaneMap {
  const nodes = nodesOf(checkpoints);
  const lanes = new Map<string, number>();
  for (const node of nodes) lanes.set(node.cp.id, node.lane);
  return { lanes, laneCount: Math.max(1, ...nodes.map((node) => node.lane + 1)) };
}

export function pathTo(headId: string | undefined, checkpoints: Checkpoint[]): string[] {
  const nodes = nodesOf(checkpoints);
  let cursor =
    (headId === undefined ? undefined : nodes.find((node) => node.cp.id === headId)) ??
    nodes.at(-1);
  const out: string[] = [];
  const guard = new Set<number>();
  while (cursor && !guard.has(cursor.row)) {
    guard.add(cursor.row);
    out.push(cursor.cp.id);
    cursor = cursor.from === undefined ? undefined : nodes[cursor.from];
  }
  return out;
}

/** Row height, the x of the first lane's dot and the step between lanes come from the rail's own drawing. */
const ROW_HEIGHT = 30;
const LANE_STEP = 14;
const DOT_X = 22;
const DOT_RADIUS = 4.5;
const TAIL_RADIUS = 3.5;
const LIST_PAD = 10;
const GUTTER_GAP = 16;
const MAX_HEIGHT = 420;

const dotX = (lane: number) => DOT_X + lane * LANE_STEP;
const dotY = (row: number) => row * ROW_HEIGHT + ROW_HEIGHT / 2;

type AckVars = CSSProperties & Record<`--ui-ackc-${string}`, string | number>;

const pad2 = (value: number) => String(value).padStart(2, "0");

const clockFormat = (totalSeconds: number) => {
  const total = Math.max(0, Math.round(totalSeconds));
  return total >= 3600
    ? `${Math.floor(total / 3600)}:${pad2(Math.floor((total % 3600) / 60))}:${pad2(total % 60)}`
    : `${Math.floor(total / 60)}:${pad2(total % 60)}`;
};

const defaultRenderTime = (ms: number) => clockFormat(ms / 1000);

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const defaultRenderCost = (amount: number) =>
  amount !== 0 && Math.abs(amount) < 0.005
    ? `${amount < 0 ? "-" : ""}<$0.01`
    : currency.format(amount);

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function MarkIcon(): VNode {
  return h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5 2.5v11",
        stroke: "currentColor",
        "stroke-width": "1.5",
        "stroke-linecap": "round",
        opacity: "0.45",
      }),
      h("path", {
        d: "M5 8c0 2 1.6 2.6 3.2 2.6H9",
        stroke: "currentColor",
        "stroke-width": "1.5",
        "stroke-linecap": "round",
        opacity: "0.45",
      }),
      h("circle", { cx: "5", cy: "5", r: "2.25", fill: "currentColor" }),
      h("circle", { cx: "11.25", cy: "10.6", r: "2.25", fill: "currentColor" }),
    ],
  );
}

function FilesIcon(): VNode {
  return h(
    "svg",
    { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z",
        fill: "currentColor",
      }),
      h("path", {
        d: "M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z",
        fill: "currentColor",
        opacity: "0.45",
      }),
    ],
  );
}

function RewindIcon(): VNode {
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

export const AgentCheckpoints = defineComponent({
  name: "AgentCheckpoints",
  inheritAttrs: false,
  props: {
    checkpoints: { type: Array as PropType<Checkpoint[]>, required: true },
    head: { type: String, default: undefined },
    onRewind: {
      type: Function as PropType<(checkpoint: Checkpoint) => void>,
      default: undefined,
    },
    task: { type: String, default: undefined },
    renderTime: { type: Function as PropType<(ms: number) => string>, default: undefined },
    renderCost: { type: Function as PropType<(amount: number) => string>, default: undefined },
    title: { type: String, default: "Checkpoints" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const normalized = computed<Checkpoint[]>(() =>
      props.checkpoints.map((checkpoint) => ({
        id: checkpoint.id,
        title: checkpoint.title,
        icon: checkpoint.icon,
        parent: checkpoint.parent,
        status: checkpoint.status,
        at: finite(checkpoint.at),
        files: finite(checkpoint.files),
        cost: finite(checkpoint.cost),
      })),
    );
    const nodes = computed(() => nodesOf(normalized.value));
    const byId = computed(() => new Map(nodes.value.map((node) => [node.cp.id, node])));
    const headNode = computed(
      () =>
        (props.head === undefined ? undefined : byId.value.get(props.head)) ?? nodes.value.at(-1),
    );
    const pathRows = computed(() => {
      const rows = new Set<number>();
      let cursor = headNode.value;
      while (cursor) {
        rows.add(cursor.row);
        cursor = cursor.from === undefined ? undefined : nodes.value[cursor.from];
      }
      return rows;
    });
    const lanes = computed(() => Math.max(1, ...nodes.value.map((node) => node.lane + 1)));
    const attempts = computed(
      () => 1 + nodes.value.filter((node) => node.attempt !== undefined).length,
    );
    const id = useId();
    const prefix = id.replace(/[^a-zA-Z0-9_-]/g, "");
    const glintId = `ui-ackc-${prefix}-glint`;
    const listRef = shallowRef<HTMLOListElement | null>(null);
    const focusId = shallowRef<string | null>(null);
    const activeId = computed(() =>
      focusId.value !== null && byId.value.has(focusId.value)
        ? focusId.value
        : headNode.value?.cp.id,
    );

    const gutter = computed(() => dotX(lanes.value - 1) + GUTTER_GAP);
    const railWidth = computed(() => DOT_X + lanes.value * LANE_STEP);
    const railHeight = computed(() => nodes.value.length * ROW_HEIGHT);
    const contentHeight = computed(() => nodes.value.length * ROW_HEIGHT + LIST_PAD);
    const maxHeight = shallowRef(Number.POSITIVE_INFINITY);
    const rowCount = computed(() => nodes.value.length);
    const scrolls = computed(() => contentHeight.value > maxHeight.value);
    const headRow = computed(() => headNode.value?.row);

    onMounted(() => {
      const list = listRef.value;
      if (!list || rowCount.value === 0) return;
      maxHeight.value = parseFloat(getComputedStyle(list).maxHeight) || MAX_HEIGHT;
    });
    watch(rowCount, (count) => {
      if (!count) return;
      const list = listRef.value;
      if (!list) return;
      maxHeight.value = parseFloat(getComputedStyle(list).maxHeight) || MAX_HEIGHT;
    });

    watch(
      [headRow, scrolls, contentHeight, maxHeight],
      () => {
        const list = listRef.value;
        if (!list || headRow.value === undefined || !scrolls.value) return;
        if (typeof list.scrollTo !== "function") return;
        const viewport = Math.min(contentHeight.value, maxHeight.value);
        const top = headRow.value * ROW_HEIGHT;
        if (top < list.scrollTop) {
          list.scrollTo({ top, behavior: "smooth" });
        } else if (top + ROW_HEIGHT > list.scrollTop + viewport - LIST_PAD) {
          list.scrollTo({ top: top + ROW_HEIGHT - viewport + LIST_PAD, behavior: "smooth" });
        }
      },
      { flush: "post" },
    );

    const summary = computed(() => {
      const renderCost = props.renderCost ?? defaultRenderCost;
      const values = [plural(nodes.value.length, "checkpoint")];
      if (attempts.value > 1) values.push(plural(attempts.value, "attempt"));
      if (normalized.value.some((checkpoint) => checkpoint.cost !== undefined)) {
        const total = normalized.value.reduce((sum, checkpoint) => sum + (checkpoint.cost ?? 0), 0);
        values.push(renderCost(total));
      }
      return values.join(" · ");
    });

    const move = (event: KeyboardEvent) => {
      const at = nodes.value.findIndex((node) => node.cp.id === activeId.value);
      let next = -1;
      if (event.key === "ArrowDown") next = at + 1;
      else if (event.key === "ArrowUp") next = at - 1;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = nodes.value.length - 1;
      if (
        next < 0 ||
        next >= nodes.value.length ||
        (event.key !== "Home" && event.key !== "End" && at < 0)
      ) {
        return;
      }
      event.preventDefault();
      focusId.value = nodes.value[next]?.cp.id ?? null;
      listRef.value?.querySelectorAll<HTMLElement>(".ui-ackc__row")[next]?.focus();
    };

    const rewind = (node: LayoutNode) => {
      if (!props.onRewind || node === headNode.value) return;
      props.onRewind(node.cp);
    };

    const linePath = (node: LayoutNode) => {
      if (node.from === undefined || node.fromLane === undefined) return undefined;
      const fromX = dotX(node.fromLane);
      const fromY = dotY(node.from);
      const toX = dotX(node.lane);
      if (fromX === toX) return `M${fromX} ${fromY}V${dotY(node.row)}`;
      const bend = fromY + ROW_HEIGHT * 0.85;
      return `M${fromX} ${fromY}C${fromX} ${fromY + ROW_HEIGHT * 0.5} ${toX} ${bend - ROW_HEIGHT * 0.45} ${toX} ${bend}V${dotY(node.row)}`;
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const renderTime = props.renderTime ?? defaultRenderTime;
      const head = headNode.value;
      const rows = pathRows.value;

      const rail = nodes.value.length
        ? h(
            "svg",
            {
              class: "ui-ackc__rail",
              width: railWidth.value,
              height: railHeight.value,
              "aria-hidden": "true",
            },
            [
              h("defs", {}, [
                h("linearGradient", { id: glintId, x1: "0", x2: "1", y1: "0", y2: "0" }, [
                  h("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": "0" }),
                  h("stop", { offset: "0.5", "stop-color": "#fff", "stop-opacity": "0.55" }),
                  h("stop", { offset: "1", "stop-color": "#fff", "stop-opacity": "0" }),
                ]),
              ]),
              nodes.value.map((node) => {
                const d = linePath(node);
                if (!d) return null;
                return h("path", {
                  key: `${node.cp.id}:line`,
                  class: "ui-ackc__line",
                  d,
                  pathLength: 1,
                  "data-live": rows.has(node.row) ? "" : undefined,
                  "data-fork": node.lane === node.fromLane ? undefined : "",
                });
              }),
              nodes.value.map((node) => {
                const current = node === head;
                const clipId = `ui-ackc-${prefix}-${node.row}`;
                return h(
                  "g",
                  {
                    key: `${node.cp.id}:dot`,
                    class: "ui-ackc__dot",
                    "data-live": rows.has(node.row) ? "" : undefined,
                    "data-head": current ? "" : undefined,
                    "data-status": node.cp.status ?? "done",
                  },
                  [
                    h("circle", {
                      cx: dotX(node.lane),
                      cy: dotY(node.row),
                      r: current ? DOT_RADIUS : TAIL_RADIUS,
                    }),
                    current
                      ? [
                          h("clipPath", { id: clipId }, [
                            h("circle", { cx: dotX(node.lane), cy: dotY(node.row), r: DOT_RADIUS }),
                          ]),
                          h("g", { "clip-path": `url(#${clipId})` }, [
                            h("rect", {
                              class: "ui-ackc__glint",
                              x: dotX(node.lane) - 4,
                              y: dotY(node.row) - 8,
                              width: "8",
                              height: "16",
                              fill: `url(#${glintId})`,
                            }),
                          ]),
                        ]
                      : null,
                  ],
                );
              }),
            ],
          )
        : null;

      return h(
        "div",
        {
          class: cn("ui-ackc", props.className, attrClass as string | undefined),
          style: { "--ui-ackc-gutter": `${gutter.value}px` } as AckVars,
          ...rest,
        },
        [
          h("header", { class: "ui-ackc__head" }, [
            h("span", { class: "ui-ackc__mark" }, [MarkIcon()]),
            h(
              "span",
              { class: "ui-ackc__title", id, dir: "auto", title: props.title },
              props.title,
            ),
            props.task
              ? h("span", { class: "ui-ackc__task", dir: "auto", title: props.task }, props.task)
              : null,
            h("span", { class: "ui-ackc__sum", "aria-live": "polite" }, summary.value),
          ]),
          nodes.value.length === 0
            ? h("p", { class: "ui-ackc__empty" }, "No checkpoints yet")
            : h(
                "ol",
                {
                  ref: listRef,
                  class: "ui-ackc__list",
                  "aria-labelledby": id,
                  style: { "--ui-ackc-rows": nodes.value.length } as AckVars,
                  "data-scrolls": scrolls.value ? "" : undefined,
                  onKeydown: move,
                },
                [
                  rail,
                  ...nodes.value.map((node) => {
                    const status = node.cp.status ?? "done";
                    const current = node === head;
                    const on = rows.has(node.row);
                    const rewindable = !!props.onRewind && !current;
                    const label = `${node.cp.title}${node.attempt ? `, attempt ${node.attempt}` : ""}${
                      status === "done" ? "" : `, ${status}`
                    }${current ? ", current" : on ? "" : ", left behind"}${
                      rewindable ? " – press Enter to rewind here" : ""
                    }`;
                    return h(
                      "li",
                      {
                        key: node.cp.id,
                        class: "ui-ackc__row",
                        tabindex: activeId.value === node.cp.id ? 0 : -1,
                        "data-live": on ? "" : undefined,
                        "data-head": current ? "" : undefined,
                        "data-status": status,
                        "aria-current": current ? "step" : undefined,
                        "aria-label": label,
                        onFocus: () => {
                          focusId.value = node.cp.id;
                        },
                        onKeydown: (event: KeyboardEvent) => {
                          if (event.key !== "Enter" && event.key !== " ") return;
                          if (event.target !== event.currentTarget) return;
                          event.preventDefault();
                          rewind(node);
                        },
                      },
                      [
                        node.cp.icon ? h("span", { class: "ui-ackc__icon" }, [node.cp.icon]) : null,
                        h(
                          "span",
                          { class: "ui-ackc__name", dir: "auto", title: node.cp.title },
                          node.cp.title,
                        ),
                        node.attempt
                          ? h("span", { class: "ui-ackc__attempt" }, `Attempt ${node.attempt}`)
                          : null,
                        status === "failed"
                          ? h("span", { class: "ui-ackc__badge" }, "Failed")
                          : null,
                        h("span", { class: "ui-ackc__meta", "aria-hidden": "true" }, [
                          status === "stopped"
                            ? h("span", { class: "ui-ackc__stopped" }, "Stopped")
                            : null,
                          node.cp.files !== undefined && node.cp.files > 0
                            ? h("span", { class: "ui-ackc__files" }, [
                                FilesIcon(),
                                plural(node.cp.files, "file"),
                              ])
                            : null,
                          node.cp.at !== undefined
                            ? h("span", { class: "ui-ackc__time" }, renderTime(node.cp.at))
                            : null,
                        ]),
                        rewindable
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-ackc__rewind",
                                tabindex: -1,
                                "aria-hidden": "true",
                                onClick: () => rewind(node),
                              },
                              () => [RewindIcon(), "Rewind"],
                            )
                          : null,
                      ],
                    );
                  }),
                ],
              ),
        ],
      );
    };
  },
});
