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
import "@danzatsu/agent-ui-core/css/plan-vs-actual/plan-vs-actual.css";

export interface PlanStep {
  id: string;
  title: string;
  plan: number;
  deps?: string[];
  start?: number;
  end?: number;
  icon?: VNode | string | number | null;
  /** Spend so far of the step, in USD – a focused row shows it and the header sums it. */
  cost?: number;
  /** Spend the step was planned at, in USD – summed into the header's planned budget. */
  planCost?: number;
}

export interface PlanVsActualProps {
  steps: PlanStep[];
  now?: number;
  task?: string;
  renderTime?: (ms: number) => string;
  renderCost?: (usd: number) => string;
  title?: string;
  className?: string;
}

type Vars = CSSProperties & Record<`--${string}`, string | number>;

type RowStatus = "running" | "waiting" | "done";
type Result = "on" | "late" | "early";

interface Placed {
  step: PlanStep;
  index: number;
  planStart: number;
  planEnd: number;
  start: number;
  end: number;
  status: RowStatus;
}

interface Link {
  key: string;
  from: number;
  to: number;
  a0: number;
  a1: number;
  b0: number;
}

const NO_DEPS: string[] = [];

/** A difference under this reads as on plan, and a row shows its drift once past it. */
const TOLERANCE = 1500;
/** Planned starts step by this many milliseconds when the axis needs a coarser grid. */
const GRID = [
  30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000, 7_200_000, 10_800_000,
  21_600_000, 43_200_000, 86_400_000, 172_800_000, 604_800_000,
];
/** Width of one character of a bar's tag, in px. */
const GLYPH = 7;
/** Milliseconds a gliding value takes to close 63% of its gap. */
const TAU = 110;

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** h:mm:ss past an hour, d h past a day, m:ss below it – the clock. */
function clock(seconds: number): string {
  if (seconds >= 86_400)
    return `${Math.floor(seconds / 86_400)}d ${Math.floor((seconds % 86_400) / 3600)}h`;
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}

const defaultRenderTime = (ms: number) => clock(Math.max(0, Math.round(ms / 1000)));

/** A signed duration: `+25s`, `−1:30`. */
function signed(ms: number): string {
  const total = Math.round(Math.abs(ms) / 1000);
  return `${ms < 0 ? "−" : "+"}${total < 60 ? `${total}s` : clock(total)}`;
}

const defaultRenderCost = (usd: number) =>
  usd !== 0 && Math.abs(usd) < 0.005 ? `${usd < 0 ? "-" : ""}<$0.01` : currency.format(usd);

/** `--s` / `--d` of a span; a negative span is pinned to zero width. */
function span(start: number, end: number): Vars {
  return { "--s": start, "--d": Math.max(0, end - start) };
}

interface Axis {
  range: number;
  ticks: number[];
}

/** A grid of round step widths, wide enough for the run plus a fifth headroom. */
function axisFor(plannedEnd: number, expectedEnd: number, now: number): Axis {
  const reach = Math.max(plannedEnd, expectedEnd, now) * 1.22;
  let grid = Math.max(plannedEnd, expectedEnd) > 240_000 ? 60_000 : 30_000;
  for (const candidate of GRID) {
    if (candidate > grid && reach / grid > 10) grid = candidate;
  }
  const range = Math.ceil(reach / grid) * grid || grid;
  const ticks: number[] = [];
  for (let index = 1; index * grid < range; index += 1) ticks.push(index * grid);
  return { range, ticks };
}

function placeSteps(steps: PlanStep[], now: number): Placed[] {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const indexOf = new Map(steps.map((step, index) => [step.id, index]));
  const placed = new Map<string, Placed>();
  const visiting = new Set<string>();

  const place = (step: PlanStep, index: number): Placed => {
    const cached = placed.get(step.id);
    if (cached) return cached;
    visiting.add(step.id);
    const deps = (step.deps ?? NO_DEPS)
      .map((id) => byId.get(id))
      .filter((dep): dep is PlanStep => dep !== undefined && !visiting.has(dep.id))
      .map((dep) => place(dep, indexOf.get(dep.id) ?? 0));
    visiting.delete(step.id);

    const plan = Math.max(0, num(step.plan) ?? 0);
    const plannedStart = Math.max(0, ...deps.map((dep) => dep.planEnd));
    const plannedFinish = plannedStart + plan;
    const from = num(step.start);
    const to = num(step.end);
    const status: RowStatus =
      to !== undefined ? "done" : from !== undefined ? "running" : "waiting";
    let start: number;
    let end: number;
    if (to !== undefined) {
      start = from ?? to - plan;
      end = to;
    } else if (from !== undefined) {
      start = from;
      end = Math.max(now, start + plan);
    } else {
      start = Math.max(now, ...deps.map((dep) => dep.end));
      end = start + plan;
    }
    const row: Placed = {
      step,
      index,
      planStart: plannedStart,
      planEnd: plannedFinish,
      start,
      end,
      status,
    };
    placed.set(step.id, row);
    return row;
  };

  return steps.map((step, index) => place(step, index));
}

type Values = Record<string, number>;

/**
 * Eases a value that jumped more than `threshold` toward its target; anything that
 * moves less than that snaps, so a live clock never lags behind itself.
 */
function useGlide(target: () => Values, threshold: () => number) {
  const shown = shallowRef<Values>(target());
  const shownRef = { value: target() };
  const targetRef = { value: target() };
  const gliding = new Set<string>();
  const frame = { value: 0 };
  const last = { value: 0 };

  watch(
    target,
    (next) => {
      targetRef.value = next;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      if (reduced) {
        gliding.clear();
      } else {
        for (const [key, goal] of Object.entries(next)) {
          const from = shownRef.value[key] ?? goal;
          if (Math.abs(goal - from) > threshold()) gliding.add(key);
        }
      }
      if (frame.value) return;
      if (gliding.size > 0) {
        last.value = performance.now();
        const tick = (time: number) => {
          const delta = Math.min(64, time - last.value);
          last.value = time;
          const current = shownRef.value;
          const values: Values = {};
          for (const [key, goal] of Object.entries(targetRef.value)) {
            if (!gliding.has(key)) {
              values[key] = goal;
              continue;
            }
            const from = current[key] ?? goal;
            const eased = from + (goal - from) * (1 - Math.exp(-delta / TAU));
            if (Math.abs(goal - eased) <= threshold() * 0.04) {
              gliding.delete(key);
              values[key] = goal;
            } else {
              values[key] = eased;
            }
          }
          shownRef.value = values;
          shown.value = values;
          frame.value = gliding.size > 0 ? requestAnimationFrame(tick) : 0;
        };
        frame.value = requestAnimationFrame(tick);
        return;
      }
      const current = shownRef.value;
      const values: Values = {};
      let changed = false;
      for (const [key, goal] of Object.entries(next)) {
        values[key] = goal;
        if (current[key] !== goal) changed = true;
      }
      if (changed) {
        shownRef.value = values;
        shown.value = values;
      }
    },
    { immediate: true, flush: "post" },
  );

  onScopeDispose(() => {
    if (frame.value) cancelAnimationFrame(frame.value);
  });

  return shown;
}

function StateIcon(props: { status: RowStatus }): VNode {
  if (props.status === "done") {
    return h(
      "svg",
      { width: "14", height: "14", viewBox: "0 0 14 14", fill: "none", "aria-hidden": "true" },
      [
        h("path", {
          d: "M3 7.4 5.7 10 11 4.2",
          stroke: "currentColor",
          "stroke-width": "1.5",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      ],
    );
  }
  if (props.status === "running") {
    return h(
      "svg",
      {
        class: "ui-pvac__spin",
        width: "14",
        height: "14",
        viewBox: "0 0 14 14",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("circle", {
          cx: "7",
          cy: "7",
          r: "5",
          stroke: "currentColor",
          "stroke-opacity": "0.22",
          "stroke-width": "1.5",
        }),
        h("path", {
          d: "M7 2a5 5 0 0 1 5 5",
          stroke: "currentColor",
          "stroke-width": "1.5",
          "stroke-linecap": "round",
        }),
      ],
    );
  }
  return h(
    "svg",
    { width: "14", height: "14", viewBox: "0 0 14 14", fill: "none", "aria-hidden": "true" },
    [
      h("circle", {
        cx: "7",
        cy: "7",
        r: "4.5",
        stroke: "currentColor",
        "stroke-width": "1.2",
        "stroke-dasharray": "2 2",
      }),
    ],
  );
}

export const PlanVsActual = defineComponent({
  name: "PlanVsActual",
  inheritAttrs: false,
  props: {
    steps: { type: Array as PropType<PlanStep[]>, required: true },
    now: { type: Number, default: 0 },
    task: { type: String, default: undefined },
    renderTime: { type: Function as PropType<(ms: number) => string>, default: undefined },
    renderCost: { type: Function as PropType<(usd: number) => string>, default: undefined },
    title: { type: String, default: "Plan vs actual" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const titleId = useId();
    const bodyRef = shallowRef<HTMLDivElement | null>(null);
    const focusId = shallowRef<string | null>(null);
    const trackWidth = shallowRef(0);

    const liveNow = computed(() => num(props.now) ?? 0);
    const placed = computed(() => placeSteps(props.steps, liveNow.value));

    const plannedEnd = computed(() => Math.max(0, ...placed.value.map((row) => row.planEnd)));
    const expectedEnd = computed(() => Math.max(0, ...placed.value.map((row) => row.end)));
    const allDone = computed(() => placed.value.every((row) => row.status === "done"));
    const axis = computed(() => axisFor(plannedEnd.value, expectedEnd.value, liveNow.value));
    const range = computed(() => axis.value.range);
    const ticks = computed(() => axis.value.ticks);
    const drift = computed(() => expectedEnd.value - plannedEnd.value);

    const glides = computed(() => {
      const values: Values = { eta: expectedEnd.value };
      for (const row of placed.value) {
        values[`${row.step.id}:s`] = row.start;
        values[`${row.step.id}:e`] = row.end;
      }
      return values;
    });
    const glide = useGlide(
      () => glides.value,
      () => range.value * 0.012,
    );
    const eta = computed(() => glide.value.eta ?? expectedEnd.value);

    const shown = computed<Placed[]>(() =>
      placed.value.map((row) =>
        row.status === "waiting"
          ? {
              ...row,
              start: glide.value[`${row.step.id}:s`] ?? row.start,
              end: glide.value[`${row.step.id}:e`] ?? row.end,
            }
          : row,
      ),
    );

    let trackObserver: ResizeObserver | undefined;

    const measureTrack = (): void => {
      trackObserver?.disconnect();
      trackObserver = undefined;
      if (props.steps.length === 0) return;
      const track = bodyRef.value?.querySelector(".ui-pvac__track");
      if (!track) return;
      const measure = () => {
        trackWidth.value = track.getBoundingClientRect().width;
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      trackObserver = new ResizeObserver(measure);
      trackObserver.observe(track);
    };

    onMounted(measureTrack);
    watch(() => props.steps.length > 0, measureTrack, { flush: "post" });
    onScopeDispose(() => trackObserver?.disconnect());

    const focused = computed(
      () => shown.value.find((row) => row.step.id === focusId.value) ?? null,
    );

    const result = computed<Result>(() =>
      Math.abs(drift.value) < TOLERANCE ? "on" : drift.value > 0 ? "late" : "early",
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const renderTime = props.renderTime ?? defaultRenderTime;
      const renderCost = props.renderCost ?? defaultRenderCost;
      const resultText =
        result.value === "on"
          ? "On plan"
          : drift.value > 0
            ? `${signed(drift.value)} ${allDone.value ? "late" : "behind"}`
            : `${signed(drift.value).slice(1)} ${allDone.value ? "early" : "ahead"}`;

      const spent = props.steps.reduce((sum, step) => sum + (num(step.cost) ?? 0), 0);
      const plannedCost = props.steps.reduce((sum, step) => sum + (num(step.planCost) ?? 0), 0);
      const hasCost = props.steps.some(
        (step) => num(step.cost) !== undefined || num(step.planCost) !== undefined,
      );

      const lit = new Set<string>();
      const links: Link[] = [];
      if (focused.value) {
        const focusedRow = focused.value;
        lit.add(focusedRow.step.id);
        const connect = (from: Placed, to: Placed) => {
          lit.add(from.step.id);
          lit.add(to.step.id);
          links.push({
            key: `${from.step.id}-${to.step.id}`,
            from: from.index,
            to: to.index,
            a0: from.start,
            a1: from.end,
            b0: Math.max(from.end, to.start),
          });
        };
        for (const id of focusedRow.step.deps ?? NO_DEPS) {
          const dep = shown.value.find((row) => row.step.id === id);
          if (dep) connect(dep, focusedRow);
        }
        for (const row of shown.value) {
          if ((row.step.deps ?? NO_DEPS).includes(focusedRow.step.id)) connect(focusedRow, row);
        }
      }

      const rowNodes = shown.value.map((row) => {
        const plan = Math.max(0, num(row.step.plan) ?? 0);
        const elapsed =
          row.status === "done"
            ? row.end - row.start
            : row.status === "running"
              ? liveNow.value - row.start
              : 0;
        const over = row.status !== "waiting" && elapsed - plan >= TOLERANCE;
        const late = row.status === "done" || over ? elapsed - plan : 0;
        const end = row.status === "running" ? liveNow.value : row.end;
        const showDiff = (row.status === "done" || over) && Math.abs(late) >= TOLERANCE;
        const isFocused = focusId.value === row.step.id;
        const cost = num(row.step.cost);
        const costText = cost !== undefined && isFocused ? renderCost(cost) : "";
        const diffText = showDiff ? signed(late) : "";
        const text =
          row.status === "waiting"
            ? renderTime(plan)
            : `${renderTime(elapsed)}${diffText}${costText}`;
        const tagWidth = text.length * GLYPH + 8 + (diffText ? 13 : 0) + (costText ? 10 : 0);
        const tagStart = Math.min(row.start, row.planStart);
        const tagEnd = Math.max(row.end, row.planEnd);
        let side: "before" | "after" = tagEnd / range.value > 0.8 ? "before" : "after";
        if (trackWidth.value > 0) {
          const after = trackWidth.value - (tagEnd / range.value) * trackWidth.value - 3;
          const before = (tagStart / range.value) * trackWidth.value - 3;
          if (side === "after" && tagWidth > after && before > after) side = "before";
          else if (side === "before" && tagWidth > before && after > before) side = "after";
        }

        const bars =
          row.status === "waiting"
            ? [
                h("span", {
                  class: "ui-pvac__bar",
                  "data-kind": "forecast",
                  style: span(row.start, row.end),
                }),
              ]
            : [
                row.status === "running" && !over
                  ? h("span", {
                      class: "ui-pvac__bar",
                      "data-kind": "forecast",
                      "data-rest": "",
                      style: span(liveNow.value, row.end),
                    })
                  : null,
                h("span", {
                  class: "ui-pvac__bar",
                  "data-kind": "actual",
                  "data-status": row.status,
                  "data-over": over ? "" : undefined,
                  style: span(row.start, end),
                }),
                over
                  ? h("span", {
                      class: "ui-pvac__bar",
                      "data-kind": "over",
                      "data-status": row.status,
                      style: span(row.start + plan, end),
                    })
                  : null,
              ];

        const tagChildren =
          row.status === "waiting"
            ? [text]
            : [
                h("span", { class: "ui-pvac__took" }, renderTime(elapsed)),
                showDiff
                  ? h(
                      "span",
                      {
                        class: "ui-pvac__diff",
                        "data-late": late > 0 ? "" : undefined,
                      },
                      diffText,
                    )
                  : null,
                costText ? h("span", { class: "ui-pvac__cost" }, costText) : null,
              ];

        return h(
          "div",
          {
            key: row.step.id,
            class: "ui-pvac__row",
            role: "listitem",
            tabindex: 0,
            "data-status": row.status,
            "data-lit": lit.has(row.step.id) ? "" : undefined,
            "data-focus": isFocused ? "" : undefined,
            "aria-label": `${row.step.title}: ${
              row.status === "done"
                ? `took ${renderTime(elapsed)}, planned ${renderTime(plan)}`
                : row.status === "running"
                  ? `running for ${renderTime(elapsed)} of ${renderTime(plan)} planned`
                  : `starts in about ${renderTime(Math.max(0, Math.round((row.start - liveNow.value) / 1000)) * 1000)}`
            }${cost === undefined ? "" : `, ${renderCost(cost)}`}`,
            onPointerenter: () => {
              focusId.value = row.step.id;
            },
            onPointerleave: () => {
              if (focusId.value === row.step.id) focusId.value = null;
            },
            onFocus: () => {
              focusId.value = row.step.id;
            },
            onBlur: () => {
              if (focusId.value === row.step.id) focusId.value = null;
            },
          },
          [
            h("span", { class: "ui-pvac__name" }, [
              h("span", { class: "ui-pvac__state", "data-status": row.status }, [
                StateIcon({ status: row.status }),
              ]),
              row.step.icon ? h("span", { class: "ui-pvac__icon" }, [row.step.icon]) : null,
              h(
                "span",
                { class: "ui-pvac__label", dir: "auto", title: row.step.title },
                row.step.title,
              ),
            ]),
            h("span", { class: "ui-pvac__track" }, [
              ...bars,
              h("span", {
                class: "ui-pvac__ghost",
                style: span(row.planStart, row.planEnd),
              }),
              h(
                "span",
                {
                  class: "ui-pvac__tag",
                  "data-side": side,
                  "data-status": row.status,
                  style: {
                    "--s": side === "after" ? tagEnd : tagStart,
                    "--tw": tagWidth,
                  } as Vars,
                },
                tagChildren,
              ),
            ]),
          ],
        );
      });

      const statNodes = [
        h(
          "div",
          {
            class: "ui-pvac__stat",
            "data-over": !allDone.value && liveNow.value > plannedEnd.value ? "" : undefined,
          },
          [
            h("dt", {}, "Time"),
            h("dd", {}, [
              h(
                "b",
                { class: "ui-pvac__live", "data-live": allDone.value ? undefined : "" },
                renderTime(allDone.value ? expectedEnd.value : liveNow.value),
              ),
              h("span", {}, ` / ${renderTime(plannedEnd.value)}`),
            ]),
          ],
        ),
        hasCost
          ? h(
              "div",
              {
                class: "ui-pvac__stat",
                "data-over": plannedCost > 0 && spent > plannedCost ? "" : undefined,
              },
              [
                h("dt", {}, "Cost"),
                h("dd", {}, [
                  h(
                    "b",
                    { class: "ui-pvac__live", "data-live": allDone.value ? undefined : "" },
                    renderCost(spent),
                  ),
                  plannedCost > 0 ? h("span", {}, ` / ${renderCost(plannedCost)}`) : null,
                ]),
              ],
            )
          : null,
      ];

      return h(
        "div",
        {
          class: cn("ui-pvac", props.className, attrClass as string | undefined),
          style: { "--ui-pvac-range": range.value, "--ui-pvac-rows": shown.value.length } as Vars,
          ...rest,
        },
        [
          h("header", { class: "ui-pvac__head" }, [
            h("span", { class: "ui-pvac__mark" }, [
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
                  h("rect", {
                    x: "1.5",
                    y: "2.5",
                    width: "7",
                    height: "3",
                    rx: "1.5",
                    fill: "currentColor",
                  }),
                  h("rect", {
                    x: "5",
                    y: "6.5",
                    width: "8",
                    height: "3",
                    rx: "1.5",
                    fill: "currentColor",
                    opacity: "0.6",
                  }),
                  h("rect", {
                    x: "8.5",
                    y: "10.5",
                    width: "6",
                    height: "3",
                    rx: "1.5",
                    fill: "currentColor",
                    opacity: "0.32",
                  }),
                ],
              ),
            ]),
            h(
              "span",
              { class: "ui-pvac__title", id: titleId, dir: "auto", title: props.title },
              props.title,
            ),
            props.task
              ? h("span", { class: "ui-pvac__task", dir: "auto", title: props.task }, props.task)
              : null,
            h("dl", { class: "ui-pvac__stats" }, statNodes),
            h("span", { class: "ui-pvac__verdict", "data-state": result.value }, resultText),
          ]),
          h(
            "div",
            {
              ref: bodyRef,
              class: "ui-pvac__body",
              role: "list",
              "aria-labelledby": titleId,
              "data-focus": focused.value ? "" : undefined,
            },
            [
              h("div", { class: "ui-pvac__layer", "aria-hidden": "true" }, [
                ticks.value.map((tick) => {
                  const label = renderTime(tick);
                  return h(
                    "span",
                    {
                      key: tick,
                      class: "ui-pvac__tick",
                      "data-flip":
                        trackWidth.value > 0 &&
                        (tick / range.value) * trackWidth.value + 6 + label.length * GLYPH >
                          trackWidth.value
                          ? ""
                          : undefined,
                      style: { "--v": tick } as Vars,
                    },
                    [h("span", {}, label)],
                  );
                }),
                Math.abs(drift.value) >= TOLERANCE
                  ? h("span", {
                      class: "ui-pvac__gap",
                      "data-state": drift.value > 0 ? "late" : "early",
                      style: span(
                        Math.min(plannedEnd.value, eta.value),
                        Math.max(plannedEnd.value, eta.value),
                      ),
                    })
                  : null,
                h(
                  "span",
                  {
                    class: "ui-pvac__finish",
                    "data-kind": "plan",
                    "data-side": drift.value < 0 ? "right" : "left",
                    style: { "--v": plannedEnd.value } as Vars,
                  },
                  [h("span", {}, `Plan ${renderTime(plannedEnd.value)}`)],
                ),
                h(
                  "span",
                  {
                    class: "ui-pvac__finish",
                    "data-kind": "eta",
                    "data-side": drift.value < 0 ? "left" : "right",
                    "data-state": result.value,
                    "data-hidden": Math.abs(drift.value) < TOLERANCE ? "" : undefined,
                    style: { "--v": eta.value } as Vars,
                  },
                  [
                    h(
                      "span",
                      {},
                      `${allDone.value ? "Done" : "ETA"} ${renderTime(expectedEnd.value)}`,
                    ),
                  ],
                ),
                !allDone.value
                  ? h("span", { class: "ui-pvac__now", style: { "--v": liveNow.value } as Vars })
                  : null,
              ]),
              h("div", { class: "ui-pvac__axis", "aria-hidden": "true" }, "Step"),
              rowNodes,
              h(
                "div",
                { class: "ui-pvac__links", "aria-hidden": "true" },
                links.map((link) =>
                  h("span", {
                    key: link.key,
                    class: "ui-pvac__link",
                    style: {
                      "--a0": link.a0,
                      "--a1": link.a1,
                      "--b0": link.b0,
                      "--from": link.from,
                      "--to": link.to,
                    } as Vars,
                  }),
                ),
              ),
              h("div", { class: "ui-pvac__foot", "aria-hidden": "true" }, [
                h("span", { class: "ui-pvac__key", "data-kind": "plan" }, "Plan"),
                h("span", { class: "ui-pvac__key", "data-kind": "actual" }, "Actual"),
                h("span", { class: "ui-pvac__key", "data-kind": "over" }, "Over plan"),
              ]),
            ],
          ),
        ],
      );
    };
  },
});
