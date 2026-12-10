import {
  computed,
  defineComponent,
  h,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type ComponentPublicInstance,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/agent-plan/agent-plan.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";

export type PlanStatus = "draft" | "running" | "done";
export type PlanStepStatus = "pending" | "active" | "done" | "failed" | "skipped";

export interface PlanStep {
  id: string;
  title: string;
  detail?: string;
  tool?: string;
  status?: PlanStepStatus;
  duration?: number;
  error?: string;
}

export interface AgentPlanProps {
  steps?: PlanStep[];
  defaultSteps?: PlanStep[];
  status?: PlanStatus;
  onChange?: (steps: PlanStep[]) => void;
  onRun?: (steps: PlanStep[]) => void;
  onCancel?: () => void;
  onRetry?: (stepId: string) => void;
  title?: string;
  estimate?: string;
  className?: string;
}

const NO_STEPS: PlanStep[] = [];

const SHORTCUTS = "Press Enter to rename, Alt plus arrow keys to move, Delete to remove.";
const FOOT_HINT = "Drag to reorder · double-click to rename";
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const CLOCK_MS = 100;

const STATE_LABEL: Record<PlanStepStatus, string> = {
  pending: "Pending",
  active: "In progress",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

function GripIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16" }, [
    h("circle", { cx: "6", cy: "4", r: "1.1" }),
    h("circle", { cx: "10", cy: "4", r: "1.1" }),
    h("circle", { cx: "6", cy: "8", r: "1.1" }),
    h("circle", { cx: "10", cy: "8", r: "1.1" }),
    h("circle", { cx: "6", cy: "12", r: "1.1" }),
    h("circle", { cx: "10", cy: "12", r: "1.1" }),
  ]);
}

function PlanIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16" }, [
    h("path", { d: "M6.5 4.5h7M6.5 8h7M6.5 11.5h7" }),
    h("circle", { cx: "3.25", cy: "4.5", r: ".6" }),
    h("circle", { cx: "3.25", cy: "8", r: ".6" }),
    h("circle", { cx: "3.25", cy: "11.5", r: ".6" }),
  ]);
}

function ClockIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("circle", { cx: "8", cy: "8", r: "6" }),
    h("path", { d: "M8 5v3.2l2 1.3" }),
  ]);
}

function CloseIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", { d: "M4.5 4.5l7 7M11.5 4.5l-7 7" }),
  ]);
}

function PlusIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16" }, [h("path", { d: "M8 4.5v7M4.5 8h7" })]);
}

function PlayIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", { d: "M5.5 3.8v8.4L12 8z" }),
  ]);
}

function RetryIcon(): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", { d: "M13 8a5 5 0 1 1-1.6-3.7" }),
    h("path", { d: "M13 3v2.6h-2.6" }),
  ]);
}

function Spinner(): VNode {
  return h(
    "svg",
    { class: "ui-plc__spinner", viewBox: "0 0 16 16" },
    RAYS.map((angle, index) =>
      h("line", {
        key: angle,
        x1: "8",
        y1: "1.75",
        x2: "8",
        y2: "4.75",
        transform: `rotate(${angle} 8 8)`,
        style: { animationDelay: `${-800 + index * 100}ms` },
      }),
    ),
  );
}

function DoneBadge(): VNode {
  return h("svg", { class: "ui-plc__badge", viewBox: "0 0 16 16" }, [
    h("circle", { cx: "8", cy: "8", r: "7" }),
    h("path", { d: "M5.2 8.2 7.1 10l3.7-4", pathLength: "1", class: "ui-plc__draw" }),
  ]);
}

function FailedBadge(): VNode {
  return h("svg", { class: "ui-plc__badge", viewBox: "0 0 16 16" }, [
    h("circle", { cx: "8", cy: "8", r: "7" }),
    h("path", { d: "M8 4.8v3.8M8 11.2h.01" }),
  ]);
}

function DoneMark(): VNode {
  return h("svg", { class: "ui-plc__mark", viewBox: "0 0 16 16" }, [
    h("path", { d: "M4.2 8.4 6.8 11l5-5.6", pathLength: "1", class: "ui-plc__draw" }),
  ]);
}

function FailedMark(): VNode {
  return h("svg", { class: "ui-plc__mark", viewBox: "0 0 16 16" }, [
    h("path", { d: "M8 4.2v4.4M8 11.6h.01" }),
  ]);
}

/** The inline offset our own settle animation or drag left on a row. */
function offsetOf(element: HTMLElement): number {
  const match = element.style.transform.match(/translateY\((-?[\d.]+)px\)/);
  return match?.[1] === undefined ? 0 : Number(match[1]);
}

interface DragInfo {
  from: number;
  target: number;
  startY: number;
  slot: number;
  steps: PlanStep[];
}

function instanceElement(node: Element | ComponentPublicInstance | null): HTMLElement | null {
  if (!node) return null;
  if (node instanceof Element) return node as HTMLElement;
  return (node as ComponentPublicInstance).$el as HTMLElement;
}

export const AgentPlan = defineComponent({
  name: "AgentPlan",
  inheritAttrs: false,
  props: {
    steps: { type: Array as PropType<PlanStep[]>, default: undefined },
    defaultSteps: { type: Array as PropType<PlanStep[]>, default: () => NO_STEPS },
    status: { type: String as PropType<PlanStatus>, default: "draft" },
    onChange: { type: Function as PropType<(steps: PlanStep[]) => void>, default: undefined },
    onRun: { type: Function as PropType<(steps: PlanStep[]) => void>, default: undefined },
    onCancel: { type: Function as PropType<() => void>, default: undefined },
    onRetry: { type: Function as PropType<(stepId: string) => void>, default: undefined },
    title: { type: String, default: undefined },
    estimate: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [steps, setSteps] = useChange<PlanStep[]>(
      () => props.steps,
      props.defaultSteps,
      (next) => props.onChange?.(next),
    );

    const uid = useId();
    let sequence = 0;
    const rowRefs = new Map<string, HTMLLIElement>();
    const addRef = shallowRef<HTMLInputElement | ComponentPublicInstance | null>(null);
    const editRef = shallowRef<HTMLInputElement | ComponentPublicInstance | null>(null);
    let dragInfo: DragInfo | null = null;
    const dragCleanup = shallowRef<() => void>(() => {});
    let dropTops: Map<string, number> | null = null;
    let lastTops = new Map<string, number>();
    let lastOrder: string[] = steps().map((step) => step.id);
    let announce = {
      status: props.status,
      steps: new Map<string, PlanStepStatus | undefined>(
        steps().map((step) => [step.id, step.status]),
      ),
    };
    let statusRef = props.status;

    const runStart = shallowRef<number | null>(props.status === "running" ? Date.now() : null);
    const runEnd = shallowRef<number | null>(null);
    const clocks = shallowRef<{
      starts: Record<string, number>;
      took: Record<string, number>;
    }>({ starts: {}, took: {} });

    const editing = shallowRef<string | null>(null);
    const draft = shallowRef("");
    const adding = shallowRef("");
    const removing = shallowRef<string | null>(null);
    const entering = shallowRef<string | null>(null);
    const dragging = shallowRef<string | null>(null);
    const message = shallowRef("");

    const editable = computed(() => props.status === "draft");
    const hintId = `${uid}-hint`;
    const tick = useNow(
      () => props.status === "running",
      () => undefined,
      CLOCK_MS,
    );

    const measured = computed(() =>
      steps().reduce((total, step) => total + (step.duration ?? 0), 0),
    );
    const elapsed = computed(() =>
      runStart.value === null
        ? 0
        : Math.max(
            0,
            (props.status === "running" ? tick() : (runEnd.value ?? tick())) - runStart.value,
          ),
    );
    const total = computed(() => (runStart.value === null ? measured.value : elapsed.value));

    watch(
      () => props.status,
      (status) => {
        const previous = statusRef;
        if (previous === status) return;
        statusRef = status;
        if (status === "running") {
          runStart.value = Date.now();
          runEnd.value = null;
          return;
        }
        if (status === "draft") {
          runStart.value = null;
          runEnd.value = null;
          return;
        }
        runEnd.value = Date.now();
      },
      { flush: "post" },
    );

    // Track when each step turned active, and freeze its own span when it settles.
    watch(
      [steps, () => props.status],
      () => {
        const now = Date.now();
        const current = clocks.value;
        const status = props.status;
        if (status === "draft") {
          if (Object.keys(current.starts).length || Object.keys(current.took).length) {
            clocks.value = { starts: {}, took: {} };
          }
          return;
        }
        const starts = { ...current.starts };
        const took = { ...current.took };
        let changed = false;
        const ids = new Set(steps().map((step) => step.id));
        for (const step of steps()) {
          if (step.status === "active") {
            if (starts[step.id] === undefined) {
              starts[step.id] = now;
              changed = true;
            }
            continue;
          }
          const started = starts[step.id];
          if (started !== undefined) {
            if (step.status === "done" || step.status === "skipped") took[step.id] = now - started;
            delete starts[step.id];
            changed = true;
          }
        }
        for (const id of Object.keys(starts)) {
          if (!ids.has(id)) {
            delete starts[id];
            changed = true;
          }
        }
        for (const id of Object.keys(took)) {
          if (!ids.has(id)) {
            delete took[id];
            changed = true;
          }
        }
        if (changed) clocks.value = { starts, took };
      },
      { immediate: true, flush: "post" },
    );

    watch(
      editing,
      (value) => {
        if (!value) return;
        instanceElement(editRef.value)?.focus();
      },
      { flush: "post" },
    );

    // Announce run progress: the run starting, each step settling, and the finished total.
    watch(
      [steps, () => props.status, runStart, measured],
      () => {
        const previousStatus = announce.status;
        const previous = announce.steps;
        const next = new Map<string, PlanStepStatus | undefined>();
        for (const step of steps()) next.set(step.id, step.status);

        let notice = "";
        if (props.status !== previousStatus) {
          if (props.status === "running") notice = "Running plan";
          else if (props.status === "done") {
            const span =
              runStart.value === null ? measured.value : Math.max(0, Date.now() - runStart.value);
            notice = `Plan done in ${formatDuration(span)}`;
          }
        } else if (props.status === "running") {
          for (const [index, step] of steps().entries()) {
            if (step.status === previous.get(step.id)) continue;
            const position = index + 1;
            if (step.status === "done") notice = `Step ${position} done: ${step.title}`;
            else if (step.status === "failed") {
              notice = `Step ${position} failed: ${step.title}${step.error ? `. ${step.error}` : ""}`;
            } else if (step.status === "skipped")
              notice = `Step ${position} skipped: ${step.title}`;
          }
        }

        announce = { status: props.status, steps: next };
        if (notice) message.value = notice;
      },
      { immediate: true, flush: "post" },
    );

    // FLIP: reorders from the keyboard, from props, and from a drop glide into place.
    watch(
      [steps, dragging],
      () => {
        const order = steps().map((step) => step.id);
        const tops = new Map<string, number>();
        for (const [id, element] of rowRefs) tops.set(id, element.offsetTop);

        const dropped = dropTops;
        dropTops = null;
        const reordered =
          order.length === lastOrder.length && order.some((id, index) => id !== lastOrder[index]);
        const source = dropped ?? (reordered ? lastTops : null);

        if (source) {
          for (const [id, element] of rowRefs) {
            const before = source.get(id);
            if (before === undefined) continue;
            const delta = before - (tops.get(id) ?? before);
            element.style.transition = "none";
            element.style.transform = delta === 0 ? "" : `translateY(${delta}px)`;
            requestAnimationFrame(() => {
              element.style.transition = "";
              element.style.transform = "";
            });
          }
        }

        lastTops = tops;
        lastOrder = order;
      },
      { flush: "post", immediate: true },
    );

    const focusStep = (id: string): void => {
      queueMicrotask(() => rowRefs.get(id)?.focus());
    };

    const startEdit = (step: PlanStep): void => {
      if (!editable.value) return;
      editing.value = step.id;
      draft.value = step.title;
    };

    const saveEdit = (step: PlanStep): void => {
      const value = draft.value.trim();
      editing.value = null;
      if (!value || value === step.title) return;
      const next = steps().map((item) => (item.id === step.id ? { ...item, title: value } : item));
      setSteps(next);
      message.value = `Renamed '${step.title}' to '${value}'`;
    };

    const cancelEdit = (): void => {
      editing.value = null;
    };

    const move = (index: number, delta: number): void => {
      if (!editable.value) return;
      const target = index + delta;
      if (target < 0 || target >= steps().length) return;
      const next = [...steps()];
      const [item] = next.splice(index, 1);
      if (!item) return;
      next.splice(target, 0, item);
      setSteps(next);
      message.value = `Moved '${item.title}' to position ${target + 1} of ${next.length}`;
      focusStep(item.id);
    };

    const remove = (step: PlanStep): void => {
      if (!editable.value) return;
      const list = steps();
      const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const finish = (): void => {
        removing.value = null;
        setSteps(list.filter((item) => item.id !== step.id));
      };
      if (instant) {
        finish();
      } else {
        removing.value = step.id;
        setTimeout(finish, 260);
      }
      message.value = `Removed '${step.title}'`;
    };

    const addStep = (): void => {
      const value = adding.value.trim();
      if (!value) return;
      sequence += 1;
      const step: PlanStep = { id: `${uid}-${sequence}`, title: value };
      const next = [...steps(), step];
      adding.value = "";
      entering.value = step.id;
      setSteps(next);
      message.value = `Added '${value}' at position ${next.length} of ${next.length}`;
      setTimeout(() => {
        entering.value = null;
      }, 400);
      instanceElement(addRef.value)?.focus();
    };

    const onRowKey = (event: KeyboardEvent, step: PlanStep, index: number): void => {
      if (event.target !== event.currentTarget) return;
      if (editable.value && event.altKey && event.key === "ArrowUp") {
        event.preventDefault();
        move(index, -1);
        return;
      }
      if (editable.value && event.altKey && event.key === "ArrowDown") {
        event.preventDefault();
        move(index, 1);
        return;
      }
      if (!event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        const neighbour = steps()[index + (event.key === "ArrowUp" ? -1 : 1)];
        if (!neighbour) return;
        event.preventDefault();
        focusStep(neighbour.id);
        return;
      }
      if (!editable.value) return;
      if (event.key === "Enter") {
        event.preventDefault();
        startEdit(step);
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        remove(step);
      }
    };

    const failed = computed(() => steps().some((step) => step.status === "failed"));
    const phase = computed(() =>
      props.status === "running" && failed.value ? "failed" : props.status,
    );

    const position = computed(() => {
      const active = steps().findIndex((step) => step.status === "active");
      if (active >= 0) return active + 1;
      const failedAt = steps().findIndex((step) => step.status === "failed");
      if (failedAt >= 0) return failedAt + 1;
      return steps().filter((step) => step.status === "done" || step.status === "skipped").length;
    });

    const reached = computed(() =>
      steps().length === 0 ? 0 : Math.min(steps().length, Math.max(1, position.value)),
    );

    const statusLabel = computed(() =>
      props.status === "running"
        ? phase.value === "failed"
          ? `Stopped · step ${reached.value} failed`
          : `Running · ${reached.value} of ${steps().length}`
        : `Done in ${formatDuration(total.value)}`,
    );

    const spanOf = (step: PlanStep): number | undefined => {
      if (step.status === "active") {
        const started = clocks.value.starts[step.id];
        return started === undefined ? 0 : Math.max(0, tick() - started);
      }
      return step.duration ?? clocks.value.took[step.id];
    };

    const paintDrag = (info: DragInfo, dy: number): void => {
      const slot = info.slot;
      const target = Math.max(
        0,
        Math.min(info.steps.length - 1, info.from + Math.trunc(dy / slot)),
      );
      info.target = target;
      for (const [index, step] of info.steps.entries()) {
        const element = rowRefs.get(step.id);
        if (!element) continue;
        let offset = 0;
        if (index === info.from) offset = dy;
        else if (info.from < target && index > info.from && index <= target) offset = -slot;
        else if (info.from > target && index >= target && index < info.from) offset = slot;
        element.style.transform = offset === 0 ? "" : `translateY(${offset}px)`;
      }
    };

    const startDrag = (event: PointerEvent, step: PlanStep, index: number): void => {
      if (!editable.value || event.button !== 0) return;
      const row = rowRefs.get(step.id);
      if (!row) return;
      event.preventDefault();
      const info: DragInfo = {
        from: index,
        target: index,
        startY: event.clientY,
        slot: row.offsetHeight,
        steps: [...steps()],
      };
      dragInfo = info;
      dragging.value = step.id;

      const onMove = (moveEvent: PointerEvent): void => {
        const current = dragInfo;
        if (!current) return;
        paintDrag(current, moveEvent.clientY - current.startY);
      };
      const finish = (revert: boolean): void => {
        const current = dragInfo;
        dragInfo = null;
        cleanup();
        dragging.value = null;
        if (!current) return;

        const visual = new Map<string, number>();
        for (const [id, element] of rowRefs) {
          visual.set(id, element.offsetTop + offsetOf(element));
        }

        const target = revert ? current.from : current.target;
        if (target !== current.from) {
          const next = [...current.steps];
          const [item] = next.splice(current.from, 1);
          if (item) {
            next.splice(target, 0, item);
            setSteps(next);
            message.value = `Moved '${item.title}' to position ${target + 1} of ${next.length}`;
          }
        }
        dropTops = visual;
      };
      const onUp = (): void => finish(false);
      const onPointerCancel = (): void => finish(true);
      const cleanup = (): void => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        dragCleanup.value = () => {};
      };
      dragCleanup.value = cleanup;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onPointerCancel);
    };

    onScopeDispose(() => dragCleanup.value());

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentSteps = steps();
      const currentPhase = phase.value;

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-plc", props.className, attrClass as string | undefined),
          "data-status": props.status,
          "data-dragging": dragging.value ? "" : undefined,
        },
        [
          h("div", { class: "ui-plc__card" }, [
            h("div", { class: "ui-plc__head" }, [
              h("div", { class: "ui-plc__meta" }, [
                h("span", { class: "ui-plc__state" }, [
                  h("span", { class: "ui-plc__state-icon", "aria-hidden": "true" }, [PlanIcon()]),
                  h(
                    "span",
                    { class: "ui-plc__state-label" },
                    `Plan · ${currentSteps.length} ${currentSteps.length === 1 ? "step" : "steps"}`,
                  ),
                ]),
                editable.value && props.estimate
                  ? h("span", { class: "ui-plc__estimate", title: props.estimate }, [
                      ClockIcon(),
                      h("span", null, [
                        h("span", { class: "ui-plc__sr" }, "Estimated time"),
                        props.estimate,
                      ]),
                    ])
                  : null,
              ]),
              props.title ? h("h3", { class: "ui-plc__title", dir: "auto" }, props.title) : null,
            ]),
            h("p", { id: hintId, class: "ui-plc__sr" }, SHORTCUTS),
            h(
              "ol",
              {
                class: "ui-plc__list",
                "aria-label": props.title ? `Plan: ${props.title}` : "Plan",
              },
              currentSteps.map((step, index) => {
                const state = step.status;
                const editingThis = editing.value === step.id;
                const span = spanOf(step);
                return h(
                  "li",
                  {
                    key: step.id,
                    ref: (element: unknown) => {
                      if (element) rowRefs.set(step.id, element as HTMLLIElement);
                      else rowRefs.delete(step.id);
                    },
                    class: "ui-plc__step",
                    tabindex: editable.value ? 0 : undefined,
                    "data-step": state,
                    "data-dragging": dragging.value === step.id ? "" : undefined,
                    "data-removing": removing.value === step.id ? "" : undefined,
                    "data-enter": entering.value === step.id ? "" : undefined,
                    "aria-current": state === "active" ? "step" : undefined,
                    "aria-describedby": editable.value ? hintId : undefined,
                    onKeydown: (event: KeyboardEvent) => onRowKey(event, step, index),
                  },
                  [
                    editable.value
                      ? h(
                          "span",
                          {
                            class: "ui-plc__grip",
                            "aria-hidden": "true",
                            title: "Drag to reorder",
                            onPointerdown: (event: PointerEvent) => startDrag(event, step, index),
                          },
                          [GripIcon()],
                        )
                      : null,
                    h("span", { class: "ui-plc__marker", "aria-hidden": "true" }, [
                      state === "active"
                        ? Spinner()
                        : state === "done"
                          ? DoneMark()
                          : state === "failed"
                            ? FailedMark()
                            : h("span", { class: "ui-plc__num" }, index + 1),
                    ]),
                    h(
                      "div",
                      {
                        class: "ui-plc__main",
                        onDblclick: () => {
                          if (!editingThis) startEdit(step);
                        },
                      },
                      [
                        editingThis
                          ? h(Input, {
                              unstyled: true,
                              className: "ui-plc__edit",
                              value: draft.value,
                              "aria-label": "Step title",
                              ref: editRef,
                              onInput: (event: Event) => {
                                draft.value = (event.currentTarget as HTMLInputElement).value;
                              },
                              onBlur: () => saveEdit(step),
                              onKeydown: (event: KeyboardEvent) => {
                                event.stopPropagation();
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  saveEdit(step);
                                  focusStep(step.id);
                                }
                                if (event.key === "Escape") {
                                  event.preventDefault();
                                  cancelEdit();
                                  focusStep(step.id);
                                }
                              },
                            })
                          : h("span", { class: "ui-plc__name", dir: "auto" }, step.title),
                        step.detail || step.tool
                          ? h("span", { class: "ui-plc__sub" }, [
                              step.detail
                                ? h("span", { class: "ui-plc__detail", dir: "auto" }, step.detail)
                                : null,
                              step.tool
                                ? h("code", { class: "ui-plc__tool", title: step.tool }, step.tool)
                                : null,
                            ])
                          : null,
                        state
                          ? h("span", { class: "ui-plc__sr" }, `, ${STATE_LABEL[state]}`)
                          : null,
                        state === "failed" && (step.error || props.onRetry)
                          ? h("span", { class: "ui-plc__fail" }, [
                              step.error
                                ? h("span", { class: "ui-plc__error", dir: "auto" }, step.error)
                                : null,
                              props.onRetry
                                ? h(
                                    Button,
                                    {
                                      unstyled: true,
                                      type: "button",
                                      className: "ui-plc__retry",
                                      onClick: () => props.onRetry?.(step.id),
                                    },
                                    { default: () => [RetryIcon(), "Retry from here"] },
                                  )
                                : null,
                            ])
                          : null,
                      ],
                    ),
                    h("span", { class: "ui-plc__aside" }, [
                      editable.value
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-plc__remove",
                              "aria-label": `Remove step ${index + 1}: ${step.title}`,
                              onClick: () => remove(step),
                            },
                            { default: () => [CloseIcon()] },
                          )
                        : state === "active"
                          ? h("span", { class: "ui-plc__time", "aria-hidden": "true" }, [
                              formatSpan(span ?? 0),
                            ])
                          : (state === "done" || state === "skipped") && span !== undefined
                            ? h("span", { class: "ui-plc__time ui-plc__time--done" }, [
                                h("span", { class: "ui-plc__sr" }, "took "),
                                formatSpan(span),
                              ])
                            : null,
                    ]),
                    index < currentSteps.length - 1
                      ? h("span", { class: "ui-plc__rail", "aria-hidden": "true" })
                      : null,
                  ],
                );
              }),
            ),
            h("div", { class: "ui-plc__tail", inert: !editable.value || undefined }, [
              h("div", { class: "ui-plc__tail-inner" }, [
                h("label", { class: "ui-plc__add", for: `${uid}-add-step` }, [
                  h("span", { class: "ui-plc__add-icon", "aria-hidden": "true" }, [PlusIcon()]),
                  h(Input, {
                    unstyled: true,
                    ref: addRef,
                    id: `${uid}-add-step`,
                    value: adding.value,
                    placeholder: "Add step",
                    "aria-label": "Add a step at the end",
                    enterKeyHint: "done",
                    onInput: (event: Event) => {
                      adding.value = (event.currentTarget as HTMLInputElement).value;
                    },
                    onKeydown: (event: KeyboardEvent) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addStep();
                      }
                    },
                  }),
                ]),
              ]),
            ]),
            h("div", { class: "ui-plc__foot", "data-phase": currentPhase }, [
              props.status === "draft"
                ? h("span", { class: "ui-plc__hint", "aria-hidden": "true" }, FOOT_HINT)
                : null,
              props.status === "draft"
                ? h("span", { class: "ui-plc__actions" }, [
                    props.onCancel
                      ? h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-plc__btn ui-plc__btn--secondary",
                            onClick: () => props.onCancel?.(),
                            key: "cancel",
                          },
                          { default: () => "Cancel" },
                        )
                      : null,
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-plc__btn ui-plc__btn--primary ui-plc__run",
                        onClick: () => props.onRun?.(currentSteps),
                        key: "run",
                      },
                      { default: () => ["Run plan", PlayIcon()] },
                    ),
                  ])
                : h("span", { class: "ui-plc__status" }, [
                    h("span", { class: "ui-plc__status-icon", "aria-hidden": "true" }, [
                      props.status === "running" && currentPhase === "running"
                        ? Spinner()
                        : currentPhase === "failed"
                          ? FailedBadge()
                          : DoneBadge(),
                    ]),
                    h(
                      "span",
                      {
                        class: cn(
                          "ui-plc__status-label",
                          props.status === "running" &&
                            currentPhase === "running" &&
                            "ui-plc__shimmer",
                        ),
                        "data-text": statusLabel.value,
                      },
                      statusLabel.value,
                    ),
                  ]),
              props.status === "running" && currentPhase === "running"
                ? h("span", { class: "ui-plc__elapsed", "aria-hidden": "true" }, [
                    formatDuration(elapsed.value),
                  ])
                : null,
              props.status === "done" && props.onRun
                ? h("span", { class: "ui-plc__actions" }, [
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-plc__btn ui-plc__btn--secondary ui-plc__again",
                        onClick: () => props.onRun?.(currentSteps),
                      },
                      { default: () => [RetryIcon(), "Run again"] },
                    ),
                  ])
                : null,
            ]),
          ]),
          h("p", { class: "ui-plc__sr", role: "status", "aria-live": "polite" }, message.value),
        ],
      );
    };
  },
});
