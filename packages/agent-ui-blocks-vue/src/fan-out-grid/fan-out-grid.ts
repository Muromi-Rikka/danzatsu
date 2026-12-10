import {
  computed,
  defineComponent,
  h,
  onScopeDispose,
  ref,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/fan-out-grid/fan-out-grid.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type FanoutStatus = "queued" | "running" | "retrying" | "done" | "failed";

export interface FanoutTask {
  id: string;
  label: string;
  status: FanoutStatus;
  worker?: string;
  start?: number;
  end?: number;
  cost?: number;
  attempts?: number;
  result?: string;
  error?: string;
}

export interface FanoutGridProps {
  tasks: FanoutTask[];
  job?: string;
  workers?: number;
  now?: number;
  onRetry?: (ids: string[]) => void;
  onSelect?: (task: FanoutTask | null) => void;
  renderCost?: (amount: number) => string;
  title?: string;
  icon?: VNode | string | number | null;
  className?: string;
}

const STATUS_WORD: Record<FanoutStatus, string> = {
  queued: "Queued",
  running: "Running",
  retrying: "Retrying",
  done: "Done",
  failed: "Failed",
};

const LEGEND: FanoutStatus[] = ["done", "running", "retrying", "failed"];

const CELL_CAP = 240;

function finite(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

function dollars(amount: number): string {
  if (!Number.isFinite(amount)) return "$0";
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 100) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function span(ms: number): string {
  const value = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (value < 1000) return `${Math.round(value)}ms`;
  const seconds = value / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(Math.round(seconds) / 60);
  const rest = Math.round(seconds) % 60;
  if (minutes < 60) return `${minutes}m ${String(rest).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

const count = (value: number): string => value.toLocaleString("en-US");

function FanoutMark() {
  return h(
    "svg",
    {
      width: "16",
      height: "16",
      viewBox: "0 0 16 16",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("circle", { cx: "3", cy: "8", r: "1.9", fill: "currentColor" }),
      h("rect", {
        x: "10.2",
        y: "1.6",
        width: "3.6",
        height: "3.6",
        rx: "1",
        fill: "currentColor",
        opacity: "0.9",
      }),
      h("rect", {
        x: "10.2",
        y: "6.2",
        width: "3.6",
        height: "3.6",
        rx: "1",
        fill: "currentColor",
        opacity: "0.6",
      }),
      h("rect", {
        x: "10.2",
        y: "10.8",
        width: "3.6",
        height: "3.6",
        rx: "1",
        fill: "currentColor",
        opacity: "0.3",
      }),
      h("path", {
        d: "M4.9 8H7c.6 0 .9-.3 1-.9l.4-2.4c.1-.6.4-.9 1-.9h.6M4.9 8h5.1M4.9 8H7c.6 0 .9.3 1 .9l.4 2.4c.1.6.4.9 1 .9h.6",
        stroke: "currentColor",
        "stroke-width": "1.1",
        "stroke-linecap": "round",
      }),
    ],
  );
}

function RetryIcon() {
  return h(
    "svg",
    {
      width: "14",
      height: "14",
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12",
        stroke: "currentColor",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-width": "1.8",
      }),
    ],
  );
}

export const FanoutGrid = defineComponent({
  name: "FanoutGrid",
  inheritAttrs: false,
  props: {
    tasks: { type: Array as PropType<FanoutTask[]>, required: true },
    job: { type: String, default: undefined },
    workers: { type: Number, default: undefined },
    now: { type: Number, default: 0 },
    onRetry: { type: Function as PropType<(ids: string[]) => void>, default: undefined },
    onSelect: { type: Function as PropType<(task: FanoutTask | null) => void>, default: undefined },
    renderCost: { type: Function as PropType<(amount: number) => string>, default: dollars },
    title: { type: String, default: "Fan-out" },
    icon: {
      type: [Object, String, Number] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const panelRef = ref<HTMLDivElement | null>(null);
    const tipRef = ref<HTMLDivElement | null>(null);
    const cells: Array<HTMLElement | null> = [];
    const tipId = `${useId()}-tip`;

    const hovered = ref<number | null>(null);
    const focused = ref<number | null>(null);
    const pinned = ref<string | null>(null);
    const filter = ref<FanoutStatus | null>(null);

    const counts = computed(() => {
      const next: Record<FanoutStatus, number> = {
        queued: 0,
        running: 0,
        retrying: 0,
        done: 0,
        failed: 0,
      };
      for (const task of props.tasks) next[task.status] += 1;
      return next;
    });

    const total = computed(() => props.tasks.length);
    const settled = computed(() => counts.value.done + counts.value.failed);
    const finished = computed(() => total.value > 0 && settled.value === total.value);
    const cost = computed(() =>
      props.tasks.reduce((sum, task) => sum + (finite(task.cost) ?? 0), 0),
    );

    const durations = computed(() => {
      const list: number[] = [];
      for (const task of props.tasks) {
        if (task.status !== "done") continue;
        const start = finite(task.start);
        const end = finite(task.end);
        if (start === undefined || end === undefined) continue;
        list.push(end - start);
      }
      return list;
    });
    const average = computed(() =>
      durations.value.length
        ? durations.value.reduce((sum, value) => sum + value, 0) / durations.value.length
        : 0,
    );
    const remaining = computed(() => total.value - settled.value);
    const lanes = computed(() =>
      Math.max(1, finite(props.workers) ?? counts.value.running + counts.value.retrying),
    );
    const left = computed(() =>
      durations.value.length >= 3 && remaining.value > 0
        ? (average.value * remaining.value) / lanes.value
        : null,
    );

    const clock = computed(() =>
      finished.value
        ? props.tasks.reduce((latest, task) => Math.max(latest, finite(task.end) ?? 0), 0)
        : (finite(props.now) ?? 0),
    );

    const active = computed(() => {
      const pinnedIndex =
        pinned.value === null ? -1 : props.tasks.findIndex((task) => task.id === pinned.value);
      return pinnedIndex >= 0 ? pinnedIndex : (hovered.value ?? focused.value);
    });
    const activeTask = computed(() => {
      const index = active.value;
      return index === null || index < 0 ? null : (props.tasks[index] ?? null);
    });

    const placeTip = () => {
      const tip = tipRef.value;
      const panel = panelRef.value;
      const index = active.value;
      if (index === null || index < 0 || !tip || !panel) return;
      const cell = cells[index];
      if (!cell) return;
      const panelRect = panel.getBoundingClientRect();
      const scale = panel.offsetWidth ? panelRect.width / panel.offsetWidth : 1;
      const cellRect = cell.getBoundingClientRect();
      const center = (cellRect.left + cellRect.width / 2 - panelRect.left) / scale;
      const top = (cellRect.top - panelRect.top) / scale;
      const bottom = (cellRect.bottom - panelRect.top) / scale;
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      const below = top - height - 10 < 4;
      const x = Math.max(8, Math.min(center - width / 2, panel.offsetWidth - width - 8));
      tip.style.left = `${x}px`;
      tip.style.top = `${below ? bottom + 10 : top - height - 10}px`;
      tip.style.setProperty("--x", `${center - x}px`);
      tip.dataset.side = below ? "below" : "above";
    };

    watch(
      () => [activeTask.value, panelRef.value] as const,
      () => {
        if (activeTask.value !== null) placeTip();
      },
      { flush: "post" },
    );

    let observer: ResizeObserver | undefined;
    watch(
      () => panelRef.value,
      (panel) => {
        observer?.disconnect();
        observer = undefined;
        if (!panel || typeof ResizeObserver === "undefined") return;
        observer = new ResizeObserver(() => placeTip());
        observer.observe(panel);
      },
      { flush: "post", immediate: true },
    );
    onScopeDispose(() => observer?.disconnect());

    const pick = (index: number | null): void => {
      const task = index === null ? undefined : props.tasks[index];
      const next = task && task.id !== pinned.value ? task.id : null;
      pinned.value = next;
      props.onSelect?.(next !== null && task ? task : null);
    };

    const register = (index: number, node: HTMLElement | null) => {
      cells[index] = node;
    };

    const columns = (): number => {
      const first = cells[0];
      if (!first) return 1;
      const top = first.offsetTop;
      let run = 0;
      for (const cell of cells) {
        if (!cell || cell.offsetTop !== top) break;
        run += 1;
      }
      return Math.max(1, run);
    };

    const onGridKeyDown = (event: KeyboardEvent): void => {
      if (total.value === 0) return;
      const current = focused.value ?? 0;
      const byColumn = columns();
      const step: Record<string, number> = {
        ArrowRight: 1,
        ArrowLeft: -1,
        ArrowDown: byColumn,
        ArrowUp: -byColumn,
        Home: -current,
        End: total.value - 1 - current,
      };
      const key = event.key;
      if (key in step) {
        event.preventDefault();
        pinned.value = null;
        focused.value = Math.max(0, Math.min(total.value - 1, current + (step[key] ?? 0)));
        return;
      }
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        pick(current);
        return;
      }
      if (key === "Escape") {
        pinned.value = null;
        focused.value = null;
        props.onSelect?.(null);
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const sums = counts.value;
      const stepValue = total.value ? Math.floor((settled.value / total.value) * 10) : 0;
      const live = finished.value
        ? `Finished: ${count(sums.done)} done, ${count(sums.failed)} failed, ${props.renderCost(cost.value)}.`
        : `${count(sums.done)} of ${count(total.value)} done${sums.failed ? `, ${count(sums.failed)} failed` : ""}.`;
      const tipStart = activeTask.value ? finite(activeTask.value.start) : undefined;
      const tipTook =
        activeTask.value && tipStart !== undefined
          ? span(
              (finite(activeTask.value.end) ?? Math.max(finite(props.now) ?? 0, tipStart)) -
                tipStart,
            )
          : undefined;
      const tipCost =
        activeTask.value && finite(activeTask.value.cost) !== undefined
          ? props.renderCost(finite(activeTask.value.cost) ?? 0)
          : undefined;
      const tipAttempts =
        activeTask.value && (finite(activeTask.value.attempts) ?? 1) > 1
          ? `${count(finite(activeTask.value.attempts) ?? 0)} attempts`
          : undefined;
      const activeIndex = active.value;

      return h(
        "div",
        { ...rest, class: cn("ui-fogc", props.className, attrClass as string | undefined) },
        [
          h("header", { class: "ui-fogc__bar" }, [
            h("span", { class: "ui-fogc__mark" }, [props.icon ?? h(FanoutMark)]),
            h("span", { class: "ui-fogc__title", title: props.title }, props.title),
            props.job
              ? h("span", { class: "ui-fogc__job", dir: "auto", title: props.job }, props.job)
              : null,
            h("span", { class: "ui-fogc__sum" }, [
              h("span", null, [h("b", null, count(sums.done)), ` / ${count(total.value)}`]),
              h("span", null, h("b", null, props.renderCost(cost.value))),
              h(
                "span",
                {
                  class: "ui-fogc__time",
                  "data-done": finished.value ? "" : undefined,
                },
                finished.value
                  ? `Finished in ${span(clock.value)}`
                  : left.value === null
                    ? `${span(clock.value)} so far`
                    : `~${span(left.value)} left`,
              ),
            ]),
          ]),
          h("div", { class: "ui-fogc__panel", ref: panelRef }, [
            h(
              "div",
              {
                class: "ui-fogc__grid",
                role: "group",
                "aria-label": `${count(total.value)} tasks – arrow keys move, Enter keeps the details`,
                "aria-describedby": activeTask.value ? tipId : undefined,
                tabIndex: 0,
                onKeydown: onGridKeyDown,
                onMouseleave: () => {
                  hovered.value = null;
                },
                onFocusout: () => {
                  focused.value = null;
                },
              },
              props.tasks.map((task, index) =>
                h("span", {
                  key: task.id,
                  class: "ui-fogc__cell",
                  "data-status": task.status,
                  "data-dim":
                    filter.value !== null && filter.value !== task.status ? "" : undefined,
                  "data-on": activeIndex === index ? "" : undefined,
                  "data-pinned": pinned.value === task.id ? "" : undefined,
                  style: withVars({ "--i": index, "--d": Math.min(index, CELL_CAP) }),
                  ref: (node: unknown) => register(index, node as HTMLElement | null),
                  onMouseenter: () => {
                    hovered.value = index;
                  },
                  onClick: () => pick(index),
                  onKeydown: (event: KeyboardEvent) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    pick(index);
                  },
                }),
              ),
            ),
            h("div", { class: "ui-fogc__foot" }, [
              h(
                "div",
                { class: "ui-fogc__legend", role: "group", "aria-label": "Show only" },
                LEGEND.map((status) =>
                  h(
                    Button,
                    {
                      unstyled: true,
                      key: status,
                      type: "button",
                      className: "ui-fogc__key",
                      "data-status": status,
                      "aria-pressed": filter.value === status,
                      "data-off": filter.value !== null && filter.value !== status ? "" : undefined,
                      "data-zero": sums[status] === 0 && status !== "done" ? "" : undefined,
                      onClick: () => {
                        filter.value = filter.value === status ? null : status;
                      },
                    },
                    () => [
                      h("span", { class: "ui-fogc__swatch", "aria-hidden": "true" }),
                      h("span", { class: "ui-fogc__n" }, count(sums[status])),
                      ` ${STATUS_WORD[status].toLowerCase()}`,
                    ],
                  ),
                ),
              ),
              props.onRetry && sums.failed > 0
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-fogc__retry",
                      onClick: () =>
                        props.onRetry?.(
                          props.tasks
                            .filter((task) => task.status === "failed")
                            .map((task) => task.id),
                        ),
                    },
                    () => [h(RetryIcon), "Retry failed"],
                  )
                : null,
            ]),
            activeTask.value
              ? h(
                  "div",
                  {
                    ref: tipRef,
                    id: tipId,
                    role: "tooltip",
                    class: "ui-fogc__tip",
                    "data-status": activeTask.value.status,
                  },
                  [
                    h("span", { class: "ui-fogc__tip-head" }, [
                      h(
                        "span",
                        { class: "ui-fogc__tip-label", dir: "auto" },
                        activeTask.value.label,
                      ),
                      h(
                        "span",
                        {
                          class: "ui-fogc__pill",
                          "data-status": activeTask.value.status,
                        },
                        STATUS_WORD[activeTask.value.status],
                      ),
                    ]),
                    h(
                      "span",
                      { class: "ui-fogc__tip-meta" },
                      [activeTask.value.worker, tipTook, tipCost, tipAttempts]
                        .filter(Boolean)
                        .join(" · ") || "Waiting for a worker",
                    ),
                    activeTask.value.error &&
                    (activeTask.value.status === "failed" || activeTask.value.status === "retrying")
                      ? h(
                          "span",
                          { class: "ui-fogc__tip-error", dir: "auto" },
                          activeTask.value.error,
                        )
                      : null,
                    activeTask.value.result && activeTask.value.status === "done"
                      ? h(
                          "span",
                          { class: "ui-fogc__tip-result", dir: "auto" },
                          activeTask.value.result,
                        )
                      : null,
                  ],
                )
              : null,
          ]),
          h(
            "div",
            {
              class: "ui-fogc__sr",
              "aria-live": "polite",
              "aria-atomic": "true",
              "data-step": stepValue,
            },
            live,
          ),
        ],
      );
    };
  },
});
