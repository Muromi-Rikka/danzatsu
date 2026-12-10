/* oxlint-disable */

import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type PropType,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/thinking-loader/thinking-loader.css";

export interface ThinkingLoaderProps {
  /** Labels the pill rolls through while it works */
  phases?: string[];
  /** How long each label stays, in ms (floored at 200) */
  interval?: number;
  /** Controlled phase index – freezes the roll */
  phase?: number;
  /** Wraps around instead of stopping at the last label */
  loop?: boolean;
  /** The work finished: spinner swaps for a check and the label settles */
  done?: boolean;
  /** The settled label – a string or a function of the seconds spent */
  doneLabel?: string | ((seconds: number) => string);
  size?: "sm" | "md";
  variant?: "pill" | "plain";
  className?: string;
}

const DEFAULT_PHASES = ["Thinking", "Searching the web", "Reading sources", "Writing response"];
const RAYS = Array.from({ length: 8 }, (_, index) => index);

function secondsLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

interface RollState {
  key: number;
  text: string;
}

function defaultDoneLabel(seconds: number): string {
  return `Thought for ${secondsLabel(seconds)}`;
}

export const ThinkingLoader = defineComponent({
  name: "ThinkingLoader",
  inheritAttrs: false,
  props: {
    phases: { type: Array as PropType<string[]>, default: () => DEFAULT_PHASES },
    interval: { type: Number, default: 2200 },
    phase: { type: Number, default: undefined },
    loop: { type: Boolean, default: false },
    done: { type: Boolean, default: false },
    doneLabel: {
      type: [String, Function] as PropType<string | ((seconds: number) => string)>,
      default: undefined,
    },
    size: { type: String as PropType<"sm" | "md">, default: "md" },
    variant: { type: String as PropType<"pill" | "plain">, default: "pill" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const { class: attrClass, ...rest } = attrs;

    const labels = Array.isArray(props.phases)
      ? props.phases.map((label) => String(label ?? ""))
      : [];
    const safe = labels.length ? labels : DEFAULT_PHASES.slice(0, 1);
    const step =
      Number.isFinite(props.interval) && (props.interval as number) > 0
        ? Math.max(props.interval as number, 200)
        : 2200;

    const index = shallowRef(0);
    const startedAt = shallowRef(Date.now());
    const frozen = shallowRef<number | null>(null);
    const seconds = () =>
      frozen.value ?? Math.max(1, Math.round((Date.now() - startedAt.value) / 1000));

    if (props.done && frozen.value === null) frozen.value = seconds();
    watch(
      () => props.done,
      (done) => {
        if (done && frozen.value === null) {
          frozen.value = seconds();
        } else if (!done && frozen.value !== null) {
          frozen.value = null;
          startedAt.value = Date.now();
          index.value = 0;
        }
      },
      { immediate: true, flush: "pre" },
    );

    let cleanup: (() => void) | undefined;
    watch(
      [() => props.done, () => props.phase, () => safe.length, () => step, () => props.loop],
      () => {
        if (
          props.done ||
          (props.phase !== undefined && Number.isFinite(props.phase)) ||
          safe.length < 2
        ) {
          return;
        }
        const timer = window.setInterval(() => {
          index.value =
            index.value + 1 < safe.length ? index.value + 1 : props.loop ? 0 : index.value;
        }, step);
        cleanup = () => window.clearInterval(timer);
      },
      { immediate: true, flush: "post" },
    );
    onScopeDispose(() => cleanup?.());

    const active = computed(() =>
      Math.min(
        Math.max(
          props.phase !== undefined && Number.isFinite(props.phase)
            ? Math.floor(props.phase)
            : index.value,
          0,
        ),
        Math.max(safe.length - 1, 0),
      ),
    );

    const text = computed(() => {
      const settled = props.done
        ? typeof props.doneLabel === "function"
          ? props.doneLabel(seconds())
          : (props.doneLabel ?? defaultDoneLabel(seconds()))
        : safe[active.value];
      return String(settled ?? "");
    });

    const current = shallowRef<RollState>({ key: 0, text: text.value });
    const out = shallowRef<RollState | null>(null);
    watch(
      text,
      (next) => {
        if (next === current.value.text) return;
        out.value = current.value;
        current.value = { key: current.value.key + 1, text: next };
      },
      { immediate: true },
    );

    const pillRef = ref<HTMLSpanElement | null>(null);
    const textRef = ref<HTMLSpanElement | null>(null);
    const labelRef = ref<HTMLSpanElement | null>(null);
    let started = false;

    function measure(): void {
      const pill = pillRef.value;
      const box = textRef.value;
      const label = labelRef.value;
      if (!pill || !box || !label) return;
      const natural = label.scrollWidth + 1;
      const parent = pill.parentElement;
      const saved = { width: box.style.width, transition: box.style.transition };
      box.style.transition = "none";
      box.style.width = `${natural}px`;
      const style = parent ? getComputedStyle(parent) : null;
      const contentWidth =
        parent && style
          ? parent.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight)
          : 0;
      const available = parent
        ? Math.floor(contentWidth - (pill.offsetWidth - box.offsetWidth))
        : natural;
      box.style.width = saved.width;
      box.getBoundingClientRect();
      box.style.transition = saved.transition;
      const cut = available > 0 && natural > available;
      pill.toggleAttribute("data-cut", cut);
      box.style.width = `${cut ? available : natural}px`;
    }

    watch(
      () => current.value.key,
      () => {
        const box = textRef.value;
        if (!box) return;
        if (!started) box.style.transition = "none";
        measure();
        if (!started) {
          box.getBoundingClientRect();
          box.style.transition = "";
          started = true;
        }
      },
      { flush: "post" },
    );

    onMounted(() => {
      const box = textRef.value;
      if (box) {
        if (!started) box.style.transition = "none";
        measure();
        if (!started) {
          box.getBoundingClientRect();
          box.style.transition = "";
          started = true;
        }
      }
      const parent = pillRef.value?.parentElement;
      if (!parent || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => measure());
      observer.observe(parent);
      onScopeDispose(() => observer.disconnect());
    });

    return () => {
      const currentState = current.value;
      return h(
        "span",
        {
          ...rest,
          ref: pillRef,
          class: cn("ui-tlc", props.className, attrClass as string | undefined),
          "data-size": props.size,
          "data-variant": props.variant,
          "data-done": props.done || undefined,
          role: "status",
          "aria-live": "polite",
        },
        [
          h("span", { class: "ui-tlc__icon", "aria-hidden": "true" }, [
            h("svg", { class: "ui-tlc__spinner", viewBox: "0 0 16 16" }, [
              RAYS.map((ray) =>
                h("line", {
                  key: ray,
                  x1: "8",
                  y1: "1.75",
                  x2: "8",
                  y2: "4.75",
                  transform: `rotate(${ray * 45} 8 8)`,
                  style: { animationDelay: `${(ray - 8) * 100}ms` },
                }),
              ),
            ]),
            h("svg", { class: "ui-tlc__check", viewBox: "0 0 16 16" }, [
              h("path", { d: "M3.5 8.4 6.6 11.3 12.5 4.9", pathLength: 1 }),
            ]),
          ]),
          h("span", { ref: textRef, class: "ui-tlc__text" }, [
            out.value
              ? h(
                  "span",
                  {
                    key: out.value.key,
                    class: "ui-tlc__label ui-tlc__label--out",
                    "aria-hidden": "true",
                    dir: "auto",
                    onAnimationend: () => {
                      out.value = null;
                    },
                  },
                  out.value.text,
                )
              : null,
            h(
              "span",
              {
                ref: labelRef,
                key: currentState.key,
                class: cn(
                  "ui-tlc__label",
                  currentState.key > 0 && "ui-tlc__label--in",
                  !props.done && "ui-tlc__shine",
                ),
                "data-text": currentState.text,
                title: currentState.text,
                dir: "auto",
              },
              currentState.text,
            ),
          ]),
        ],
      );
    };
  },
});
