import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  onUpdated,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-steering/agent-steering.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export type SteerStatus = "running" | "paused" | "done";

export type SteerPick = "next" | "now";

export interface SteerNote {
  id: string;
  text: string;
  picked?: SteerPick;
}

export interface SteerStep {
  id: string;
  title: string;
  status?: "done" | "active" | "pending";
  duration?: number;
  startedAt?: number;
  notes?: SteerNote[];
}

export interface AgentSteeringProps {
  title?: string;
  agent?: string;
  steps?: SteerStep[];
  queue?: SteerNote[];
  status?: SteerStatus;
  startedAt?: number | Date;
  onQueue?: (text: string) => void;
  onInterrupt?: (text: string, queuedId?: string) => void;
  onRemove?: (id: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  draft?: string;
  onDraftChange?: (text: string) => void;
  placeholder?: string;
  /** Steps to keep in focus; every other step fades. */
  highlight?: string[];
  /** Set to false to hide the note field, e.g. when the page shows its own composer. */
  compose?: boolean;
  className?: string;
}

const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

function timestamp(value: number | Date): number {
  return typeof value === "number" ? value : value.getTime();
}

/** The header clock floors seconds. */
function formatClock(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** The step span keeps tenths for everything under a minute. */
function formatStepSpan(ms: number): string {
  if (!Number.isFinite(ms)) return "";
  if (ms < 60_000) return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
  return formatClock(ms);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function shortcutKey(): string {
  if (typeof navigator === "undefined") return "Ctrl";
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";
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

function StepIcon({ status }: { status: "done" | "active" | "pending" }): VNode {
  const children: VNode[] = [];
  if (status === "done") {
    children.push(
      h("circle", { cx: "8", cy: "8", r: "6.5", fill: "currentColor" }),
      h("path", {
        d: "m5.4 8.2 1.8 1.8 3.4-3.7",
        fill: "none",
        stroke: "#fff",
        "stroke-width": "1.5",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    );
  }
  if (status === "active") {
    children.push(
      h("circle", {
        cx: "8",
        cy: "8",
        r: "5.8",
        fill: "none",
        stroke: "currentColor",
        "stroke-opacity": "0.2",
        "stroke-width": "1.6",
      }),
      h("path", {
        d: "M8 2.2a5.8 5.8 0 0 1 5.8 5.8",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
      }),
    );
  }
  if (status === "pending") {
    children.push(
      h("circle", {
        cx: "8",
        cy: "8",
        r: "5.8",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.2",
        "stroke-dasharray": "2 2.2",
      }),
    );
  }
  return h("svg", { width: "16", height: "16", viewBox: "0 0 16 16" }, children);
}

function PauseIcon(): VNode {
  return h("svg", { width: "16", height: "16", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("rect", { x: "4.2", y: "3.4", width: "2.6", height: "9.2", rx: "0.9", fill: "currentColor" }),
    h("rect", { x: "9.2", y: "3.4", width: "2.6", height: "9.2", rx: "0.9", fill: "currentColor" }),
  ]);
}

function PlayIcon(): VNode {
  return h("svg", { width: "16", height: "16", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", {
      d: "M5 3.6v8.8c0 .6.6.9 1.1.6l6.6-4.4a.7.7 0 0 0 0-1.2L6.1 3c-.5-.3-1.1 0-1.1.6Z",
      fill: "currentColor",
    }),
  ]);
}

function SendIcon(): VNode {
  return h("svg", { width: "16", height: "16", viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", {
      d: "M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function NowIcon(): VNode {
  return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
    h("path", { d: "M6.9 1 2.6 6.6h3l-.5 4.4 4.3-5.6h-3L6.9 1Z", fill: "currentColor" }),
  ]);
}

function CloseIcon(): VNode {
  return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
    h("path", {
      d: "m3.4 3.4 5.2 5.2M8.6 3.4 3.4 8.6",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function NoteIcon(): VNode {
  return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
    h("path", {
      d: "M3 2.4v3.4c0 .9.7 1.6 1.6 1.6h4.6M7.6 5.6l1.8 1.8-1.8 1.8",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function CheckIcon(): VNode {
  return h("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
    h("path", {
      d: "m2.8 6.2 2 2 4.4-4.6",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function instanceElement(node: unknown): HTMLElement | null {
  if (!node) return null;
  if (node instanceof Element) return node as HTMLElement;
  if (typeof node !== "object") return null;
  const el = Reflect.get(node, "$el");
  return el instanceof HTMLElement ? el : null;
}

export const AgentSteering = defineComponent({
  name: "AgentSteering",
  inheritAttrs: false,
  props: {
    title: { type: String, default: undefined },
    agent: { type: String, default: undefined },
    steps: { type: Array as PropType<SteerStep[]>, default: () => [] },
    queue: { type: Array as PropType<SteerNote[]>, default: () => [] },
    status: { type: String as PropType<SteerStatus>, default: "running" },
    startedAt: { type: [Number, Date] as PropType<number | Date>, default: undefined },
    onQueue: { type: Function as PropType<(text: string) => void>, default: undefined },
    onInterrupt: {
      type: Function as PropType<(text: string, queuedId?: string) => void>,
      default: undefined,
    },
    onRemove: { type: Function as PropType<(id: string) => void>, default: undefined },
    onPause: { type: Function as PropType<() => void>, default: undefined },
    onResume: { type: Function as PropType<() => void>, default: undefined },
    draft: { type: String, default: undefined },
    onDraftChange: { type: Function as PropType<(text: string) => void>, default: undefined },
    placeholder: { type: String, default: "Steer the agent…" },
    highlight: { type: Array as PropType<string[]>, default: undefined },
    compose: { type: Boolean, default: true },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [text, setText] = useChange<string>(() => props.draft, "", props.onDraftChange);
    const announcement = ref("");
    const field = shallowRef<HTMLTextAreaElement | null>(null);
    const card = shallowRef<HTMLElement | null>(null);
    const nodes = new Map<string, HTMLElement>();
    const id = useId();
    const fieldId = `${id}-field`;
    const hintId = `${id}-hint`;
    const now = useNow(
      () => props.status === "running",
      () => undefined,
      100,
    );
    const open = computed(() => props.status !== "done");
    const fallbackStart = Date.now();
    const origin = computed(() =>
      props.startedAt === undefined ? fallbackStart : timestamp(props.startedAt),
    );
    const activeStarts = shallowRef<Record<string, number>>({});

    const trimmed = computed(() => text().trim());
    const doneCount = computed(() => props.steps.filter((step) => step.status === "done").length);
    const shortcut = shortcutKey();

    const signature = computed(() =>
      JSON.stringify([
        props.steps.map((step) => [
          step.id,
          step.status,
          step.title,
          (step.notes ?? []).map((note) => note.id),
        ]),
        props.queue.map((note) => note.id),
      ]),
    );
    let layout: { signature: string; from: Map<string, DOMRect>; height: number } | null = null;
    let resizeDone: (() => void) | null = null;

    onScopeDispose(() => resizeDone?.());

    /** Ease the card from its old height to its new one so queue open/close never jumps. */
    function resizeCard(node: HTMLElement, from: number, to: number) {
      resizeDone?.();
      node.style.transition = "none";
      node.style.height = `${from}px`;
      node.getBoundingClientRect();
      node.style.transition = `height 480ms ${EASE}`;
      node.style.height = `${to}px`;
      let timer = 0;
      const finish = () => {
        window.clearTimeout(timer);
        node.removeEventListener("transitionend", onEnd);
        node.style.transition = "";
        node.style.height = "";
        resizeDone = null;
      };
      const onEnd = (event: TransitionEvent) => {
        if (event.target === node && event.propertyName === "height") finish();
      };
      node.addEventListener("transitionend", onEnd);
      timer = window.setTimeout(finish, 600);
      resizeDone = finish;
    }

    const captureLayout = () => {
      const from = new Map<string, DOMRect>();
      for (const [key, node] of nodes) from.set(key, node.getBoundingClientRect());
      const height = card.value?.offsetHeight ?? 0;
      const previous = layout;
      layout = { signature: signature.value, from, height };
      if (!previous || previous.signature === signature.value || prefersReducedMotion()) return;

      const cardNode = card.value;
      if (cardNode && previous.height) {
        const natural = cardNode.offsetHeight;
        if (Math.abs(natural - previous.height) > 1) {
          resizeCard(cardNode, previous.height, natural);
        }
      }

      for (const [key, node] of nodes) {
        const noteId = key.slice(key.indexOf(":") + 1);
        const prior =
          previous.from.get(key) ??
          (key.startsWith("note:") ? previous.from.get(`queued:${noteId}`) : undefined);
        const current = node.getBoundingClientRect();
        if (typeof node.animate !== "function") continue;
        if (prior === undefined) {
          node.animate(
            [
              { opacity: 0, transform: "translateY(6px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 360, easing: EASE },
          );
          continue;
        }
        const dx = prior.left - current.left;
        const dy = prior.top - current.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        const fresh = !previous.from.has(key);
        node.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)`, zIndex: "2" },
            { transform: "none", zIndex: "2" },
          ],
          { duration: fresh ? 620 : 480, easing: EASE },
        );
        if (fresh) node.setAttribute("data-landed", "");
      }
    };

    onMounted(() => {
      captureLayout();
      const el = field.value;
      if (!el) return;
      el.style.height = "0px";
      el.style.height = `${Math.min(el.scrollHeight, 60)}px`;
    });
    onUpdated(captureLayout);

    const seenPicked = new Set(
      props.steps.flatMap((step) =>
        (step.notes ?? []).filter((note) => note.picked).map((note) => note.id),
      ),
    );
    watch(
      [() => props.steps, () => props.agent],
      () => {
        let message: string | null = null;
        for (const step of props.steps) {
          for (const note of step.notes ?? []) {
            if (!note.picked || seenPicked.has(note.id)) continue;
            seenPicked.add(note.id);
            message = `${props.agent ?? "The agent"} picked up: ${note.text}`;
          }
        }
        if (message) announcement.value = message;
      },
      { immediate: true },
    );

    watch(
      () => props.steps,
      () => {
        const missing = props.steps.filter(
          (step) => step.status === "active" && step.startedAt === undefined,
        );
        if (missing.length === 0) return;
        const at = Date.now();
        const additions = missing.filter((step) => activeStarts.value[step.id] === undefined);
        if (additions.length === 0) return;
        const next = { ...activeStarts.value };
        for (const step of additions) next[step.id] = at;
        activeStarts.value = next;
      },
      { immediate: true, flush: "post" },
    );

    watch(
      () => text(),
      () => {
        const el = field.value;
        if (!el) return;
        el.style.height = "0px";
        el.style.height = `${Math.min(el.scrollHeight, 60)}px`;
      },
      { flush: "post" },
    );

    const stepStart = (step: SteerStep): number =>
      step.startedAt !== undefined
        ? timestamp(step.startedAt)
        : (activeStarts.value[step.id] ?? now());

    const stepTime = (step: SteerStep): string => {
      const state = step.status ?? "pending";
      if (state === "done") return step.duration === undefined ? "" : formatStepSpan(step.duration);
      if (state === "active" && props.status === "running") {
        return formatStepSpan(now() - stepStart(step));
      }
      return "";
    };

    const setNode = (key: string) => (node: unknown) => {
      const element = instanceElement(node) ?? (node instanceof HTMLElement ? node : null);
      if (element) nodes.set(key, element);
      else nodes.delete(key);
    };

    const send = (interrupt: boolean) => {
      const value = trimmed.value;
      if (!value || !open.value) return;
      if (interrupt) props.onInterrupt?.(value);
      else props.onQueue?.(value);
      announcement.value = interrupt
        ? `Interrupting: ${value}`
        : `Queued for the next step: ${value}`;
      setText("");
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        send(event.metaKey || event.ctrlKey);
        return;
      }
      if (event.key === "Escape" && trimmed.value) {
        event.stopPropagation();
        setText("");
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const clock = formatClock(now() - origin.value);
      const stateText =
        props.status === "done"
          ? `Done in ${clock}`
          : props.status === "paused"
            ? "Paused"
            : `Running · ${clock}`;
      const countText =
        props.status === "done"
          ? `${formatCount(props.steps.length)} ${props.steps.length === 1 ? "step" : "steps"}`
          : `Step ${formatCount(Math.min(doneCount.value + 1, props.steps.length))} of ${formatCount(props.steps.length)}`;

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-stc", props.className, attrClass as string | undefined),
          "data-status": props.status,
        },
        [
          h("div", { class: "ui-stc__card", ref: card }, [
            h("header", { class: "ui-stc__head" }, [
              h("span", { class: "ui-stc__spark" }, [SparkIcon()]),
              h("div", { class: "ui-stc__heading" }, [
                h("span", { class: "ui-stc__title", dir: "auto", title: props.title }, [
                  props.title,
                ]),
                h("span", { class: "ui-stc__sub" }, [
                  props.agent !== undefined
                    ? [
                        h("span", { class: "ui-stc__agent", title: props.agent }, [props.agent]),
                        props.steps.length > 0
                          ? h("span", { class: "ui-stc__dot", "aria-hidden": "true" }, ["·"])
                          : null,
                      ]
                    : null,
                  props.steps.length > 0
                    ? h("span", { class: "ui-stc__count" }, [countText])
                    : null,
                ]),
              ]),
              h("span", { class: "ui-stc__state", "data-status": props.status }, [
                h("span", { class: "ui-stc__pulse", "aria-hidden": "true" }),
                stateText,
              ]),
              props.status === "running" && props.onPause
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-stc__icon-btn",
                      "aria-label": "Pause the run",
                      title: "Pause",
                      onClick: props.onPause,
                    },
                    { default: () => [PauseIcon()] },
                  )
                : null,
              props.status === "paused" && props.onResume
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-stc__icon-btn",
                      "aria-label": "Resume the run",
                      title: "Resume",
                      onClick: props.onResume,
                    },
                    { default: () => [PlayIcon()] },
                  )
                : null,
            ]),
            props.steps.length > 0
              ? h(
                  "ol",
                  { class: "ui-stc__plan", "aria-label": "Plan" },
                  props.steps.map((step) => {
                    const state = step.status ?? "pending";
                    return h(
                      "li",
                      {
                        key: step.id,
                        ref: setNode(`step:${step.id}`),
                        class: "ui-stc__step",
                        "data-status": state,
                        "data-faded":
                          props.highlight && !props.highlight.includes(step.id) ? "" : undefined,
                        "aria-current": state === "active" ? "step" : undefined,
                      },
                      [
                        h("div", { class: "ui-stc__step-row" }, [
                          h(
                            "span",
                            {
                              class: "ui-stc__step-icon",
                              "data-status": state,
                              "aria-hidden": "true",
                            },
                            [StepIcon({ status: state })],
                          ),
                          h(
                            "span",
                            { class: "ui-stc__step-title", dir: "auto", title: step.title },
                            [step.title],
                          ),
                          h("span", { class: "ui-stc__step-time" }, [stepTime(step)]),
                        ]),
                        (step.notes ?? []).map((note) =>
                          h(
                            "div",
                            {
                              key: note.id,
                              ref: setNode(`note:${note.id}`),
                              class: "ui-stc__note",
                              "data-picked": note.picked,
                            },
                            [
                              NoteIcon(),
                              h("span", { class: "ui-stc__note-text", dir: "auto" }, [note.text]),
                              note.picked !== undefined
                                ? h("span", { class: "ui-stc__note-tag" }, [
                                    CheckIcon(),
                                    note.picked === "now" ? "Interrupted" : "Picked up",
                                  ])
                                : null,
                            ],
                          ),
                        ),
                      ],
                    );
                  }),
                )
              : null,
            props.queue.length > 0
              ? h("div", { class: "ui-stc__queue", ref: setNode("queue:box") }, [
                  h("div", { class: "ui-stc__label" }, [
                    "Queued for the next step ",
                    h("span", {}, [formatCount(props.queue.length)]),
                  ]),
                  h(
                    "ul",
                    { class: "ui-stc__queued" },
                    props.queue.map((note) =>
                      h(
                        "li",
                        { key: note.id, ref: setNode(`queued:${note.id}`), class: "ui-stc__chip" },
                        [
                          h("span", { class: "ui-stc__chip-text", dir: "auto" }, [note.text]),
                          props.onInterrupt && open.value
                            ? h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-stc__chip-btn",
                                  title: `Apply now (${shortcut}↵)`,
                                  onClick: () => props.onInterrupt?.(note.text, note.id),
                                },
                                { default: () => [NowIcon(), "Now"] },
                              )
                            : null,
                          props.onRemove
                            ? h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-stc__chip-x",
                                  "aria-label": `Remove “${note.text}”`,
                                  onClick: () => props.onRemove?.(note.id),
                                },
                                { default: () => [CloseIcon()] },
                              )
                            : null,
                        ],
                      ),
                    ),
                  ),
                ])
              : null,
            props.compose
              ? h(
                  "div",
                  {
                    class: "ui-stc__compose",
                    ref: setNode("compose:box"),
                    "data-disabled": open.value ? undefined : "",
                  },
                  [
                    h(
                      "div",
                      {
                        class: "ui-stc__field",
                        onClick: (event: MouseEvent) => {
                          if (
                            !(event.target instanceof Element && event.target.closest("button"))
                          ) {
                            field.value?.focus({ preventScroll: true });
                          }
                        },
                      },
                      [
                        h(Textarea, {
                          unstyled: true,
                          ref: (instance: unknown) => {
                            field.value = instanceElement(instance) as HTMLTextAreaElement | null;
                          },
                          id: fieldId,
                          rows: 1,
                          value: text(),
                          disabled: !open.value,
                          placeholder: open.value ? props.placeholder : "The run has finished",
                          "aria-label": "Steer the agent",
                          dir: "auto",
                          "aria-describedby": hintId,
                          onValueChange: (value: string) => setText(value),
                          onKeydown: onKeyDown,
                        }),
                        h(
                          Button,
                          {
                            unstyled: true,
                            type: "button",
                            className: "ui-stc__send",
                            "aria-label": "Queue for the next step",
                            disabled: !trimmed.value || !open.value,
                            onClick: () => send(false),
                          },
                          { default: () => [SendIcon()] },
                        ),
                      ],
                    ),
                    h("div", { class: "ui-stc__hint", id: hintId }, [
                      open.value
                        ? [
                            h("span", {}, [h("kbd", {}, ["↵"]), " next step"]),
                            props.onInterrupt
                              ? h("span", {}, [
                                  h("kbd", {}, [shortcut]),
                                  h("kbd", {}, ["↵"]),
                                  " interrupt now",
                                ])
                              : null,
                          ]
                        : h("span", {}, ["Notes still in the queue were not used"]),
                    ]),
                  ],
                )
              : null,
          ]),
          h(
            "span",
            { class: "ui-stc__sr", "aria-live": "polite" },
            announcement.value ? [announcement.value] : [],
          ),
        ],
      );
    };
  },
});
