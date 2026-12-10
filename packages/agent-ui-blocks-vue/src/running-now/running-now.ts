/* oxlint-disable */

import {
  defineComponent,
  h,
  onScopeDispose,
  reactive,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/running-now/running-now.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui-vue/popover";

export type RunningTaskState = "running" | "paused" | "needs-you" | "done";

export interface RunningTask {
  id: string;
  title: string;
  step: string;
  done: number;
  total: number;
  state: RunningTaskState;
}

export interface RunningNowLabels {
  title: string;
  running: string;
  attention: string;
  attentionOne: string;
  attentionBadge: string;
  paused: string;
  pausedCount: string;
  done: string;
  pause: string;
  resume: string;
  open: string;
  openAll: string;
  empty: string;
  idle: string;
}

export interface RunningNowProps {
  tasks?: RunningTask[];
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  onOpen?: (id: string) => void;
  onOpenAll?: () => void;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  labels?: Partial<RunningNowLabels>;
  className?: string;
  /** Drops the root `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
}

const DEFAULT_LABELS: RunningNowLabels = {
  title: "Background tasks",
  running: "running",
  attention: "need you",
  attentionOne: "needs you",
  attentionBadge: "Needs you",
  paused: "paused",
  pausedCount: "paused",
  done: "done",
  pause: "Pause",
  resume: "Resume",
  open: "Open",
  openAll: "Open Tasks",
  empty: "No background tasks",
  idle: "No tasks running",
};

const NO_TASKS: RunningTask[] = [];

/* The pie's circumference, r = 2 in the 14 × 14 mark. */
const PIE = 2 * Math.PI * 2;
const SWAP_MS = 340;

function ringColor(task: RunningTask): string {
  if (task.state === "paused") return "var(--ui-rnc-muted)";
  if (task.state === "done") return "var(--ui-rnc-blue)";
  if (task.state === "needs-you") return "var(--ui-rnc-amber)";
  const share = task.total > 0 ? Math.min(1, task.done / task.total) : 0;
  if (share >= 0.75) return "var(--ui-rnc-teal)";
  if (share >= 0.34) return "var(--ui-rnc-amber)";
  return "var(--ui-rnc-orange)";
}

function ringFill(task: RunningTask): string {
  const share = task.total > 0 ? Math.min(1, task.done / task.total) : 0;
  return `${(share * PIE).toFixed(5)}, ${PIE.toFixed(5)}`;
}

function RowMark(task: RunningTask): VNode {
  return h(
    "svg",
    {
      class: "ui-rnc__mark",
      viewBox: "0 0 14 14",
      width: "14",
      height: "14",
      "aria-hidden": "true",
      style: { color: ringColor(task) },
    },
    [
      h("circle", {
        cx: "7",
        cy: "7",
        r: "6",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.5",
      }),
      h("circle", {
        class: "ui-rnc__pie",
        cx: "7",
        cy: "7",
        r: "2",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "4",
        transform: "rotate(-90 7 7)",
        style: { strokeDasharray: ringFill(task) },
      }),
    ],
  );
}

function Chevron(className?: string): VNode {
  return h(
    "svg",
    {
      class: className,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18" })],
  );
}

function PauseGlyph(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M4 7C4 5.59 4 4.88 4.44 4.44C4.88 4 5.59 4 7 4C8.41 4 9.12 4 9.56 4.44C10 4.88 10 5.59 10 7V17C10 18.41 10 19.12 9.56 19.56C9.12 20 8.41 20 7 20C5.59 20 4.88 20 4.44 19.56C4 19.12 4 18.41 4 17V7Z",
      }),
      h("path", {
        d: "M14 7C14 5.59 14 4.88 14.44 4.44C14.88 4 15.59 4 17 4C18.41 4 19.12 4 19.56 4.44C20 4.88 20 5.59 20 7V17C20 18.41 20 19.12 19.56 19.56C19.12 20 18.41 20 17 20C15.59 20 14.88 20 14.44 19.56C14 19.12 14 18.41 14 17V7Z",
      }),
    ],
  );
}

function ResumeGlyph(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M18.89 12.85C18.54 14.19 16.87 15.14 13.53 17.04C10.3 18.87 8.68 19.79 7.38 19.42C6.84 19.27 6.35 18.98 5.96 18.58C5 17.61 5 15.74 5 12C5 8.26 5 6.39 5.96 5.42C6.35 5.02 6.84 4.73 7.38 4.58C8.68 4.21 10.3 5.13 13.53 6.96C16.87 8.86 18.54 9.81 18.89 11.15C19.04 11.71 19.04 12.29 18.89 12.85Z",
      }),
    ],
  );
}

function DoneGlyph(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M4.5 12.5 9.5 17.5 19.5 6.5" })],
  );
}

function TasksGlyph(): VNode {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [
      h("path", {
        d: "M13.5 2H8.5C7.67 2 7 2.67 7 3.5C7 4.33 7.67 5 8.5 5H13.5C14.33 5 15 4.33 15 3.5C15 2.67 14.33 2 13.5 2Z",
      }),
      h("path", { d: "M7 15H10.43M7 11H15" }),
      h("path", {
        d: "M19 13.5V9.48C19 6.65 19 5.24 18.12 4.36C17.48 3.72 16.55 3.55 15 3.5M12 22L9 22C6.17 22 4.76 22 3.88 21.12C3 20.24 3 18.83 3 16L3 9.48C3 6.65 3 5.24 3.88 4.36C4.52 3.72 5.44 3.55 7 3.5",
      }),
      h("path", { d: "M14 20C14 20 15 20 16 22C16 22 18.17 17 21 16" }),
    ],
  );
}

const SwapText = defineComponent({
  name: "RunningNowSwapText",
  props: {
    value: { type: String, required: true },
    wrapper: { type: String, required: true },
    item: { type: String, default: undefined },
    title: { type: String, default: undefined },
  },
  setup(props) {
    const current = shallowRef(props.value);
    const leaving = shallowRef<string | null>(null);
    const fresh = shallowRef(false);
    let timer: ReturnType<typeof setTimeout> | undefined;

    watch(
      () => props.value,
      (next) => {
        if (next === current.value) return;
        clearTimeout(timer);
        leaving.value = current.value;
        current.value = next;
        fresh.value = true;
        timer = setTimeout(() => {
          leaving.value = null;
          fresh.value = false;
          timer = undefined;
        }, SWAP_MS);
      },
      { immediate: true },
    );
    onScopeDispose(() => {
      if (timer !== undefined) clearTimeout(timer);
    });

    return () =>
      h("span", { class: props.wrapper }, [
        leaving.value !== null
          ? h(
              "span",
              {
                class: props.item,
                "data-out": "",
                dir: "auto",
                title: props.title === undefined ? undefined : leaving.value,
              },
              leaving.value,
            )
          : null,
        h(
          "span",
          {
            class: props.item,
            "data-fresh": fresh.value ? "" : undefined,
            dir: "auto",
            title: props.title === undefined ? undefined : current.value,
          },
          current.value,
        ),
      ]);
  },
});

export const RunningNow = defineComponent({
  name: "RunningNow",
  inheritAttrs: false,
  props: {
    tasks: { type: Array as PropType<RunningTask[]>, default: () => NO_TASKS },
    onPause: { type: Function as PropType<(id: string) => void>, default: undefined },
    onResume: { type: Function as PropType<(id: string) => void>, default: undefined },
    onOpen: { type: Function as PropType<(id: string) => void>, default: undefined },
    onOpenAll: { type: Function as PropType<() => void>, default: undefined },
    defaultOpen: { type: Boolean, default: false },
    open: { type: Boolean, default: undefined },
    onOpenChange: { type: Function as PropType<(open: boolean) => void>, default: undefined },
    align: { type: String as PropType<"start" | "end">, default: "end" },
    labels: { type: Object as PropType<Partial<RunningNowLabels>>, default: undefined },
    className: { type: String, default: undefined },
    unstyled: { type: Boolean, default: false },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;
    const text = reactive<RunningNowLabels>({ ...DEFAULT_LABELS });
    watch(
      () => props.labels,
      (labels) => Object.assign(text, DEFAULT_LABELS, labels),
      { deep: true, immediate: true },
    );
    const [isOpen, setOpen] = useChange<boolean>(
      () => props.open,
      props.defaultOpen,
      props.onOpenChange,
    );
    const root = shallowRef<HTMLDivElement | null>(null);
    const focusedId = shallowRef<string | null>(null);
    const focusedIndex = shallowRef(0);

    const running = () => props.tasks.filter((task) => task.state === "running").length;
    const paused = () => props.tasks.filter((task) => task.state === "paused").length;
    const needs = () => props.tasks.filter((task) => task.state === "needs-you").length;

    const parts = () =>
      [
        running() > 0 ? `${running()} ${text.running}` : "",
        needs() > 0 ? `${needs()} ${needs() === 1 ? text.attentionOne : text.attention}` : "",
        paused() > 0 ? `${paused()} ${text.pausedCount}` : "",
      ].filter(Boolean);

    const summary = () => {
      const list = parts();
      return list.length > 0 ? list.join(", ") : text.idle;
    };
    const both = () => running() > 0 && needs() > 0;
    const long = () => props.tasks.some((task) => task.done >= 1000 || task.total >= 1000);

    function focusRow(index: number): void {
      const list = [...(root.value?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
      if (list.length === 0) return;
      list[(index + list.length) % list.length]?.focus();
    }

    function openList(index: number): void {
      setOpen(true);
      requestAnimationFrame(() => focusRow(index));
    }

    /* Focus never drops to the page: when the focused task leaves the list, land on its neighbour. */
    watch(
      [() => props.tasks, isOpen],
      () => {
        if (!isOpen()) return;
        const id = focusedId.value;
        if (id === null) return;
        if (props.tasks.some((task) => task.id === id)) return;
        const list = [...(root.value?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
        if (list.length === 0) return;
        focusedId.value = props.tasks[Math.min(focusedIndex.value, list.length - 1)]?.id ?? null;
        list[Math.min(focusedIndex.value, list.length - 1)]?.focus();
      },
      { flush: "post" },
    );

    const announced = new Map<string, RunningTaskState>();
    const announcement = shallowRef("");
    watch(
      [() => props.tasks, () => text.attentionOne, () => text.done],
      () => {
        const messages: string[] = [];
        for (const task of props.tasks) {
          const before = announced.get(task.id);
          if (before !== undefined && before !== task.state) {
            if (task.state === "needs-you") messages.push(`${task.title} ${text.attentionOne}`);
            if (task.state === "done") messages.push(`${task.title} ${text.done}`);
          }
        }
        announced.clear();
        for (const task of props.tasks) announced.set(task.id, task.state);
        if (messages.length > 0) announcement.value = messages.join(". ");
      },
      { immediate: true, flush: "post" },
    );

    function onRootKey(event: KeyboardEvent): void {
      if (!isOpen()) return;
      const list = [...(root.value?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
      const active = document.activeElement;
      const index = active instanceof HTMLButtonElement ? list.indexOf(active) : -1;
      if (index === -1) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        focusRow(index + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        focusRow(index - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        focusRow(0);
      } else if (event.key === "End") {
        event.preventDefault();
        focusRow(-1);
      }
    }

    function onTriggerKey(event: KeyboardEvent): void {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openList(event.key === "ArrowDown" ? 0 : -1);
      }
    }

    function rowAction(task: RunningTask): VNode {
      if (task.state === "running") {
        return h(
          Button,
          {
            unstyled: true,
            type: "button",
            class: "ui-rnc__btn",
            "aria-label": `${text.pause} ${task.title}`,
            title: text.pause,
            onClick: () => props.onPause?.(task.id),
          },
          { default: () => PauseGlyph() },
        );
      }
      if (task.state === "paused") {
        return h(
          Button,
          {
            unstyled: true,
            type: "button",
            class: "ui-rnc__btn",
            "aria-label": `${text.resume} ${task.title}`,
            title: text.resume,
            onClick: () => props.onResume?.(task.id),
          },
          { default: () => ResumeGlyph() },
        );
      }
      if (task.state === "needs-you") {
        return h(
          Button,
          {
            unstyled: true,
            type: "button",
            class: "ui-rnc__btn ui-rnc__btn--text",
            "aria-label": `${text.open} ${task.title} – ${text.attentionBadge.toLowerCase()}`,
            onClick: () => props.onOpen?.(task.id),
          },
          { default: () => text.open },
        );
      }
      return h("span", { class: "ui-rnc__btn", "aria-hidden": "true" }, [DoneGlyph()]);
    }

    function rowState(task: RunningTask): string {
      if (task.state === "needs-you") return text.attentionBadge;
      if (task.state === "paused" || task.state === "done") {
        return task.state.charAt(0).toUpperCase() + task.state.slice(1);
      }
      return text.running;
    }

    return () => {
      const rows = props.tasks.map((task, index) =>
        h(
          "li",
          {
            key: task.id,
            class: "ui-rnc__row",
            "data-state": task.state,
            "data-id": task.id,
          },
          [
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                class: "ui-rnc__main",
                "aria-label": `${task.title} – ${rowState(task)}. ${task.step}. ${task.done} of ${task.total} steps`,
                onFocus: () => {
                  focusedId.value = task.id;
                  focusedIndex.value = index;
                },
                onClick: () => props.onOpen?.(task.id),
              },
              {
                default: () => [
                  RowMark(task),
                  h("span", { class: "ui-rnc__text" }, [
                    h(
                      "span",
                      { class: "ui-rnc__title", dir: "auto", title: task.title },
                      task.title,
                    ),
                    h(SwapText, {
                      value: task.step,
                      wrapper: "ui-rnc__swap ui-rnc__step",
                      title: task.step,
                    }),
                  ]),
                  task.state === "needs-you"
                    ? h("span", { class: "ui-rnc__badge" }, text.attentionBadge)
                    : h("span", { class: "ui-rnc__steps" }, `${task.done}/${task.total}`),
                ],
              },
            ),
            h("span", { class: "ui-rnc__act" }, [rowAction(task)]),
          ],
        ),
      );

      return h(
        Popover,
        { open: isOpen(), onOpenChange: (next: boolean) => setOpen(next) },
        {
          default: () => [
            h(
              "div",
              {
                ...rest,
                ref: root,
                class: props.unstyled
                  ? cn(props.className, attrClass as string | undefined)
                  : cn("ui-rnc", props.className, attrClass as string | undefined),
                "data-align": props.align,
                "data-open": isOpen() ? "" : undefined,
                "data-both": both() ? "" : undefined,
                "data-long": long() ? "" : undefined,
                onKeydown: onRootKey,
              },
              [
                h("p", { class: "ui-rnc__sr", "aria-live": "polite" }, announcement.value),
                h(
                  PopoverContent,
                  {
                    unstyled: true,
                    inline: true,
                    keepMounted: true,
                    initialFocus: (() =>
                      root.value?.querySelector<HTMLElement>(".ui-rnc__main") ?? null) as never,
                    class: "ui-rnc__panel",
                    role: "dialog",
                    "aria-label": text.title,
                    tabIndex: -1,
                  },
                  {
                    default: () => [
                      h("div", { class: "ui-rnc__head" }, [
                        h("span", { class: "ui-rnc__label" }, text.title),
                        h("span", { class: "ui-rnc__count" }, props.tasks.length),
                      ]),
                      h("div", { class: "ui-rnc__body" }, [
                        props.tasks.length === 0
                          ? h("p", { class: "ui-rnc__empty" }, text.empty)
                          : h("ul", { class: "ui-rnc__list" }, rows),
                      ]),
                      props.onOpenAll
                        ? h("div", { class: "ui-rnc__foot" }, [
                            h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                class: "ui-rnc__all",
                                onClick: props.onOpenAll,
                              },
                              {
                                default: () => [
                                  TasksGlyph(),
                                  h("span", {}, text.openAll),
                                  Chevron("ui-rnc__chev"),
                                ],
                              },
                            ),
                          ])
                        : null,
                    ],
                  },
                ),
                h(
                  PopoverTrigger,
                  { unstyled: true },
                  {
                    render: ({ props: triggerProps }: { props: Record<string, unknown> }) =>
                      h(
                        Button,
                        {
                          ...triggerProps,
                          unstyled: true,
                          type: "button",
                          class: cn("ui-rnc__trigger", triggerProps.class as string | undefined),
                          "aria-label": `${text.title}: ${summary()}`,
                          onKeydown: onTriggerKey,
                        },
                        {
                          default: () => [
                            running() > 0
                              ? h("span", { class: "ui-rnc__part" }, [
                                  h("span", {
                                    class: "ui-rnc__ring",
                                    "data-idle": running() === 0 ? "" : undefined,
                                    "aria-hidden": "true",
                                  }),
                                  h(SwapText, {
                                    value: String(running()),
                                    wrapper: "ui-rnc__swap",
                                    item: "ui-rnc__n",
                                  }),
                                  h("span", { class: "ui-rnc__word" }, text.running),
                                ])
                              : null,
                            running() > 0 && needs() > 0
                              ? h("span", { class: "ui-rnc__sep", "aria-hidden": "true" }, "·")
                              : null,
                            needs() > 0
                              ? h("span", { class: "ui-rnc__part" }, [
                                  h("span", { class: "ui-rnc__dot", "aria-hidden": "true" }),
                                  h(SwapText, {
                                    value: String(needs()),
                                    wrapper: "ui-rnc__swap",
                                    item: "ui-rnc__n",
                                  }),
                                  h(
                                    "span",
                                    { class: "ui-rnc__word" },
                                    needs() === 1 ? text.attentionOne : text.attention,
                                  ),
                                ])
                              : null,
                            running() === 0 && needs() === 0 && paused() > 0
                              ? h("span", { class: "ui-rnc__part" }, [
                                  h(SwapText, {
                                    value: String(paused()),
                                    wrapper: "ui-rnc__swap",
                                    item: "ui-rnc__n",
                                  }),
                                  h("span", { class: "ui-rnc__word" }, text.pausedCount),
                                ])
                              : null,
                            parts().length === 0
                              ? h("span", { class: "ui-rnc__word" }, text.idle)
                              : null,
                            Chevron("ui-rnc__chev"),
                          ],
                        },
                      ),
                  },
                ),
              ],
            ),
          ],
        },
      );
    };
  },
});
