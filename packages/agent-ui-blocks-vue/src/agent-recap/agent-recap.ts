import {
  computed,
  defineComponent,
  h,
  shallowRef,
  useId,
  watch,
  type ComponentPublicInstance,
  type PropType,
  type VNode,
} from "vue";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-recap/agent-recap.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type RecapKind = "needs" | "failed" | "done";

export interface RecapEvent {
  id: string;
  at: Date | string | number;
  kind: RecapKind;
  title: string;
  detail?: string;
  logo?: VNode | string | number | null;
  count?: number;
  action?: string;
  doneLabel?: string;
}

export type RecapAction = "primary" | "review";

export interface AgentRecapProps {
  events: RecapEvent[];
  since?: Date | string | number;
  until?: Date | string | number;
  onAction?: (event: RecapEvent, action: RecapAction) => void | Promise<void>;
  onUndo?: (event: RecapEvent) => void;
  onRedo?: (event: RecapEvent) => void;
  limit?: number;
  replay?: number;
  title?: string;
  locale?: string;
  className?: string;
}

const LANES: RecapKind[] = ["needs", "failed", "done"];

const LANE_NAME: Record<RecapKind, string> = {
  needs: "Needs you",
  failed: "Failed",
  done: "Done",
};

const LANE_WORD: Record<RecapKind, string> = {
  needs: "need you",
  failed: "failed",
  done: "done",
};

const LANE_EMPTY: Record<RecapKind, string> = {
  needs: "Nothing needs you.",
  failed: "Nothing failed.",
  done: "Nothing finished.",
};

const SAMPLES = 120;
const CHART_FLOOR = 95.68;

function toMs(value: Date | string | number | undefined): number | null {
  if (value === undefined) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function prefersStill(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.dataset.motion === "off") return true;
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function spanLabel(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

function KindIcon(kind: RecapKind): VNode {
  const common = {
    class: "ui-rcp__kind",
    "data-kind": kind,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.4",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  };
  if (kind === "done") {
    return h("svg", common, [
      h("circle", { cx: "8", cy: "8", r: "5.75" }),
      h("path", { d: "m5.6 8.2 1.6 1.6 3.2-3.4" }),
    ]);
  }
  if (kind === "failed") {
    return h("svg", common, [
      h("path", {
        d: "M7.13 2.75a1 1 0 0 1 1.74 0l5.2 9.25a1 1 0 0 1-.87 1.5H2.8a1 1 0 0 1-.87-1.5z",
      }),
      h("path", { d: "M8 6.5v2.75M8 11.25v.01" }),
    ]);
  }
  return h("svg", common, [
    h("circle", { cx: "8", cy: "5.25", r: "2.5" }),
    h("path", { d: "M3.25 13.25c.6-2.35 2.45-3.75 4.75-3.75s4.15 1.4 4.75 3.75" }),
  ]);
}

interface Placed {
  event: RecapEvent;
  at: number;
  x: number;
  weight: number;
}

interface Peak extends Placed {
  y: number;
  sigma: number;
}

interface Chart {
  line: string;
  area: string;
  dots: Array<{ id: string; kind: RecapKind; x: number; y: number }>;
  grid: { horizontal: number[]; vertical: number[] };
}

function doneLabel(event: RecapEvent): string {
  return event.doneLabel ?? (event.kind === "failed" ? "Retried" : "Done");
}

type FocusTarget = "undo" | "primary" | "redo";

export const AgentRecap = defineComponent({
  name: "AgentRecap",
  inheritAttrs: false,
  props: {
    events: { type: Array as PropType<RecapEvent[]>, required: true },
    since: { type: [Date, String, Number] as PropType<Date | string | number>, default: undefined },
    until: { type: [Date, String, Number] as PropType<Date | string | number>, default: undefined },
    onAction: {
      type: Function as PropType<(event: RecapEvent, action: RecapAction) => void | Promise<void>>,
      default: undefined,
    },
    onUndo: { type: Function as PropType<(event: RecapEvent) => void>, default: undefined },
    onRedo: { type: Function as PropType<(event: RecapEvent) => void>, default: undefined },
    limit: { type: Number, default: 3 },
    replay: { type: Number, default: 1800 },
    title: { type: String, default: "While you were away" },
    locale: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const gradientId = useId();
    const acting = shallowRef<Record<string, boolean>>({});
    const acted = shallowRef<Record<string, string>>({});
    const reverted = shallowRef<string[]>([]);
    const live = shallowRef("");
    const hover = shallowRef<{ fraction: number; id: string | null } | null>(null);
    const hotCard = shallowRef<string | null>(null);
    let pending: { id: string; target: FocusTarget } | null = null;

    const clock = Date.now();
    const start = computed(() => toMs(props.since) ?? clock - 12 * 3_600_000);
    const end = computed(() => toMs(props.until) ?? clock);
    const span = computed(() => Math.max(1, end.value - start.value));

    const renderTime = computed(
      () => new Intl.DateTimeFormat(props.locale, { hour: "numeric", minute: "2-digit" }),
    );
    const time = (ms: number): string => renderTime.value.format(ms);

    const placed = computed<Placed[]>(() => {
      return props.events
        .map((event) => {
          const at = toMs(event.at);
          if (at === null) return null;
          const fraction = Math.min(1, Math.max(0, (at - start.value) / span.value));
          return { event, at, x: fraction * 1000, weight: Math.max(1, event.count ?? 1) };
        })
        .filter((entry): entry is Placed => entry !== null)
        .toSorted((left, right) => left.at - right.at);
    });

    const chart = computed<Chart>(() => {
      const maxWeight = placed.value.reduce((best, entry) => Math.max(best, entry.weight), 1);
      const peaks: Peak[] = placed.value.map((entry) => {
        let gap = Number.POSITIVE_INFINITY;
        for (const other of placed.value) {
          if (other !== entry) gap = Math.min(gap, Math.abs(other.x - entry.x));
        }
        const sigma = Math.max(14, Math.min(40, (Number.isFinite(gap) ? gap : 120) * 0.4));
        const y = 34.8 - 21.3 * Math.pow(entry.weight / maxWeight, 0.62);
        return { ...entry, y, sigma };
      });
      const sampleY = (x: number) => {
        let y = CHART_FLOOR;
        for (const peak of peaks) {
          const next =
            CHART_FLOOR - (CHART_FLOOR - peak.y) * Math.exp(-(((x - peak.x) / peak.sigma) ** 2));
          if (next < y) y = next;
        }
        return Math.min(100, Math.max(0, y));
      };
      const points = Array.from({ length: SAMPLES + 1 }, (_, index) => {
        const x = (index * 1000) / SAMPLES;
        return { x, y: sampleY(x) };
      });
      const round = (value: number) => Number(value.toFixed(2));
      const point = (index: number) =>
        points[Math.min(points.length - 1, Math.max(0, index))] ?? { x: 0, y: CHART_FLOOR };
      const first = point(0);
      let line = `M ${round(first.x)} ${round(first.y)}`;
      for (let index = 1; index < points.length; index += 1) {
        const p0 = point(index - 2);
        const p1 = point(index - 1);
        const p2 = point(index);
        const p3 = point(index + 1);
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = p2.y - (p3.y - p1.y) / 6;
        line += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(p2.x)} ${round(p2.y)}`;
      }
      const vertical: number[] = [];
      const step = span.value > 36 * 3_600_000 ? 6 * 3_600_000 : 3_600_000;
      for (let tick = Math.ceil(start.value / step) * step; tick < end.value; tick += step) {
        vertical.push(((tick - start.value) / span.value) * 1000);
      }
      return {
        line,
        area: `${line} L 1000 100 L 0 100 Z`,
        dots: peaks.map((peak) => ({
          id: peak.event.id,
          kind: peak.event.kind,
          x: peak.x,
          y: sampleY(peak.x),
        })),
        grid: { horizontal: [25, 50, 75], vertical },
      };
    });

    const progress = shallowRef(prefersStill() || props.replay <= 0 ? 1 : 0);
    watch(
      () => props.replay,
      (duration) => {
        if (progress.value >= 1) return undefined;
        let frame = 0;
        const begin = performance.now();
        const step = (now: number) => {
          if (prefersStill()) {
            progress.value = 1;
            return;
          }
          const value = Math.min(1, Math.max(0, (now - begin) / duration));
          progress.value = value;
          if (value < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
      },
      { immediate: true, flush: "post" },
    );

    const reveal = computed(() => progress.value * 1000);

    const focusWhen =
      (id: string, target: FocusTarget) => (node: Element | ComponentPublicInstance | null) => {
        if (!node) return;
        const el =
          "focus" in node
            ? (node as HTMLElement)
            : ((node as ComponentPublicInstance).$el as HTMLElement);
        const wanted = pending;
        if (wanted && wanted.id === id && wanted.target === target) {
          pending = null;
          el.focus();
        }
      };

    const run = async (event: RecapEvent, action: RecapAction): Promise<void> => {
      if (!props.onAction) return;
      acting.value = { ...acting.value, [event.id]: true };
      try {
        await props.onAction(event, action);
        const label = action === "review" ? "Reviewed" : doneLabel(event);
        acted.value = { ...acted.value, [event.id]: label };
        reverted.value = reverted.value.filter((id) => id !== event.id);
        pending = { id: event.id, target: "undo" };
        live.value = `${label}: ${event.title}`;
        announce(`${label}: ${event.title}`);
      } catch {
        live.value = `${event.title} did not go through.`;
        announce(`${event.title} did not go through.`);
      } finally {
        const next = { ...acting.value };
        delete next[event.id];
        acting.value = next;
      }
    };

    const undo = (event: RecapEvent): void => {
      const next = { ...acted.value };
      delete next[event.id];
      acted.value = next;
      reverted.value = [...reverted.value, event.id];
      pending = { id: event.id, target: event.kind === "done" ? "redo" : "primary" };
      live.value = `Undone: ${event.title}`;
      announce(`Undone: ${event.title}`);
      props.onUndo?.(event);
    };

    const redo = (event: RecapEvent): void => {
      const label = doneLabel(event);
      acted.value = { ...acted.value, [event.id]: label };
      reverted.value = reverted.value.filter((id) => id !== event.id);
      live.value = `${label}: ${event.title}`;
      announce(`${label}: ${event.title}`);
      props.onRedo?.(event);
    };

    const onChartMove = (event: PointerEvent): void => {
      const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
      if (!box.width) return;
      const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      const at = fraction * 1000;
      let nearest: Placed | null = null;
      let distance = Number.POSITIVE_INFINITY;
      for (const entry of placed.value) {
        const delta = Math.abs(entry.x - at);
        if (delta < distance) {
          distance = delta;
          nearest = entry;
        }
      }
      const snap = (24 / box.width) * 1000;
      hover.value = { fraction, id: nearest && distance <= snap ? nearest.event.id : null };
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const tip = hover.value?.id
        ? chart.value.dots.find((dot) => dot.id === hover.value?.id)
        : undefined;
      const visibleDots = chart.value.dots.filter((dot) => dot.x <= reveal.value + 1e-6);

      const counts: Record<RecapKind, number> = { needs: 0, failed: 0, done: 0 };
      for (const dot of visibleDots) counts[dot.kind] += 1;

      const laneEvents = (kind: RecapKind): Placed[] =>
        placed.value.filter((entry) => entry.event.kind === kind);

      const cardNodes = (kind: RecapKind): VNode[] => {
        const all = laneEvents(kind);
        const shown = all.slice(0, Math.max(0, props.limit));
        const nodes: VNode[] = [];
        if (shown.length === 0) {
          nodes.push(h("li", { class: "ui-rcp__empty" }, LANE_EMPTY[kind]));
        }
        for (const { event } of shown) {
          const label = acted.value[event.id];
          const isReverted = reverted.value.includes(event.id);
          const busy = Boolean(acting.value[event.id]);
          const state = isReverted ? "undone" : label ? "resolved" : "open";
          const hot = hotCard.value === event.id || hover.value?.id === event.id;

          const foot: VNode[] = [
            h("span", { class: "ui-rcp__status" }, [
              isReverted
                ? h("span", { class: "ui-rcp__state", "data-off": "true" }, "Undone")
                : label
                  ? h("span", { class: "ui-rcp__state" }, label)
                  : event.kind === "done"
                    ? h("span", { class: "ui-rcp__state" }, "Done")
                    : null,
            ]),
          ];

          if (isReverted) {
            if (props.onRedo) {
              foot.push(
                h(
                  Button,
                  {
                    ref: focusWhen(event.id, "redo"),
                    unstyled: true,
                    type: "button",
                    className: "ui-rcp__btn",
                    "data-focus": "redo",
                    "aria-label": `Redo: ${event.title}`,
                    onClick: () => redo(event),
                  },
                  { default: () => "Redo" },
                ),
              );
            }
          } else if (label || event.kind === "done") {
            if (props.onUndo) {
              foot.push(
                h(
                  Button,
                  {
                    ref: focusWhen(event.id, "undo"),
                    unstyled: true,
                    type: "button",
                    className: "ui-rcp__btn",
                    "data-focus": "undo",
                    "aria-label": `Undo: ${event.title}`,
                    onClick: () => undo(event),
                  },
                  { default: () => "Undo" },
                ),
              );
            }
          } else {
            if (event.kind === "needs" && props.onAction) {
              foot.push(
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-rcp__btn",
                    "aria-label": `Review: ${event.title}`,
                    onClick: () => {
                      void run(event, "review");
                    },
                  },
                  { default: () => "Review" },
                ),
              );
            }
            if ((event.action !== undefined || event.kind === "failed") && props.onAction) {
              foot.push(
                h(
                  Button,
                  {
                    ref: focusWhen(event.id, "primary"),
                    unstyled: true,
                    type: "button",
                    className: "ui-rcp__btn ui-rcp__btn--main",
                    "data-focus": "main",
                    "aria-label": `${event.action ?? "Retry"}: ${event.title}`,
                    "aria-busy": busy || undefined,
                    disabled: busy || undefined,
                    onClick: () => {
                      void run(event, "primary");
                    },
                  },
                  {
                    default: () => [
                      busy ? h("span", { class: "ui-rcp__spin", "aria-hidden": "true" }) : null,
                      h("span", { class: "ui-rcp__btn-label" }, event.action ?? "Retry"),
                    ],
                  },
                ),
              );
            }
          }

          nodes.push(
            h(
              "li",
              {
                class: "ui-rcp__card",
                key: event.id,
                "data-card-id": event.id,
                "data-kind": event.kind,
                "data-state": state,
                "data-seen": progress.value > 0 ? "true" : undefined,
                "data-hot": hot ? "true" : undefined,
                onPointerenter: () => {
                  hotCard.value = event.id;
                },
                onPointerleave: () => {
                  if (hotCard.value === event.id) hotCard.value = null;
                },
                onFocusin: () => {
                  hotCard.value = event.id;
                },
                onFocusout: (focus: FocusEvent) => {
                  const current = focus.currentTarget as HTMLElement;
                  if (!current.contains(focus.relatedTarget as Node | null)) {
                    if (hotCard.value === event.id) hotCard.value = null;
                  }
                },
              },
              [
                h("span", { class: "ui-rcp__card-top" }, [
                  event.logo
                    ? h("span", { class: "ui-rcp__mark", "aria-hidden": "true" }, [event.logo])
                    : null,
                  h("span", { class: "ui-rcp__card-title", title: event.title }, event.title),
                ]),
                h("span", { class: "ui-rcp__card-meta" }, [
                  h("span", { class: "ui-rcp__detail", title: event.detail }, event.detail ?? ""),
                  event.count !== undefined
                    ? h("span", { class: "ui-rcp__tag" }, event.count)
                    : null,
                  h(
                    "time",
                    {
                      class: "ui-rcp__time",
                      datetime: new Date(toMs(event.at) ?? start.value).toISOString(),
                    },
                    time(toMs(event.at) ?? start.value),
                  ),
                ]),
                h("span", { class: "ui-rcp__card-foot" }, foot),
              ],
            ),
          );
        }
        return nodes;
      };

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-rcp", props.className, attrClass as string | undefined),
          "aria-label": props.title,
          style: withVars({ "--ui-rcp-limit": props.limit }),
        },
        [
          h("p", { class: "ui-rcp__sr", "aria-live": "polite" }, live.value),
          h("header", { class: "ui-rcp__head" }, [
            h("div", null, [
              h("h2", { class: "ui-rcp__title" }, props.title),
              h("p", { class: "ui-rcp__since" }, [
                `Since ${time(start.value)}`,
                h("span", { class: "ui-rcp__pill" }, spanLabel(end.value - start.value)),
              ]),
            ]),
            h(
              "ul",
              { class: "ui-rcp__counts", "aria-label": "Summary" },
              (["done", "needs", "failed"] as RecapKind[]).map((kind) =>
                h("li", { key: kind, "data-kind": kind }, [
                  KindIcon(kind),
                  h("b", null, counts[kind]),
                  LANE_WORD[kind],
                ]),
              ),
            ),
          ]),
          h(
            "div",
            {
              class: "ui-rcp__chart",
              "aria-hidden": "true",
              onPointermove: onChartMove,
              onPointerleave: () => {
                hover.value = null;
              },
            },
            [
              h("svg", { viewBox: "0 0 1000 100", preserveAspectRatio: "none" }, [
                h("defs", null, [
                  h(
                    "linearGradient",
                    { id: `${gradientId}-fade`, x1: "0", y1: "0", x2: "0", y2: "1" },
                    [
                      h("stop", {
                        offset: "0",
                        "stop-color": "var(--ui-rcp-area)",
                        "stop-opacity": "1",
                      }),
                      h("stop", {
                        offset: "1",
                        "stop-color": "var(--ui-rcp-area)",
                        "stop-opacity": "0",
                      }),
                    ],
                  ),
                  h("clipPath", { id: `${gradientId}-clip` }, [
                    h("rect", { x: "0", y: "0", width: reveal.value, height: "100" }),
                  ]),
                ]),
                h("g", { class: "ui-rcp__grid" }, [
                  ...chart.value.grid.horizontal.map((y) =>
                    h("line", {
                      key: `h-${y}`,
                      x1: "0",
                      x2: "1000",
                      y1: y,
                      y2: y,
                      "vector-effect": "non-scaling-stroke",
                    }),
                  ),
                  ...chart.value.grid.vertical.map((x) =>
                    h("line", {
                      key: `v-${x}`,
                      x1: x,
                      x2: x,
                      y1: "0",
                      y2: "100",
                      "vector-effect": "non-scaling-stroke",
                    }),
                  ),
                ]),
                h("g", { "clip-path": `url(#${gradientId}-clip)` }, [
                  h("path", {
                    class: "ui-rcp__area",
                    d: chart.value.area,
                    fill: `url(#${gradientId}-fade)`,
                  }),
                  h("path", { class: "ui-rcp__line", d: chart.value.line }),
                ]),
              ]),
              h("span", { class: "ui-rcp__frame" }),
              ...chart.value.dots.map((dot) =>
                h("span", {
                  class: "ui-rcp__dot",
                  key: dot.id,
                  "data-kind": dot.kind,
                  "data-on": dot.x <= reveal.value + 1e-6 ? "true" : undefined,
                  "data-hot":
                    hover.value?.id === dot.id || hotCard.value === dot.id ? "true" : undefined,
                  style: { left: `${dot.x / 10}%`, top: `${dot.y}%` },
                }),
              ),
              hover.value
                ? h("span", {
                    class: "ui-rcp__cursor",
                    style: { left: `${hover.value.fraction * 100}%` },
                  })
                : null,
              tip
                ? h(
                    "span",
                    {
                      class: "ui-rcp__tip",
                      "data-edge": tip.x < 120 ? "start" : tip.x > 880 ? "end" : undefined,
                      style: { left: `${tip.x / 10}%`, top: `${tip.y}%` },
                    },
                    placed.value.find((entry) => entry.event.id === tip.id)?.event.title,
                  )
                : null,
            ],
          ),
          h("div", { class: "ui-rcp__ends", "aria-hidden": "true" }, [
            h("span", null, time(start.value)),
            h("span", null, time(end.value)),
          ]),
          h(
            "div",
            { class: "ui-rcp__board" },
            LANES.map((kind) => {
              const all = laneEvents(kind);
              return h("div", { class: "ui-rcp__lane", key: kind, "data-kind": kind }, [
                h("h3", { class: "ui-rcp__lane-head" }, [
                  h("span", null, [KindIcon(kind), LANE_NAME[kind]]),
                  h("span", { class: "ui-rcp__lane-n" }, all.length),
                ]),
                h("ul", { class: "ui-rcp__cards" }, cardNodes(kind)),
              ]);
            }),
          ),
        ],
      );
    };
  },
});
