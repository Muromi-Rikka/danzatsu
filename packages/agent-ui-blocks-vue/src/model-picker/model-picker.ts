import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/model-picker/model-picker.css";
import { withVars } from "../lib/css";

export interface PickerModel {
  id: string;
  name: string;
  description?: string;
  /** A rendered avatar; the name's first glyph is used without one */
  icon?: VNodeChild;
  /** 0–5, shown as the three meters in the menu */
  speed?: number;
  quality?: number;
  cost?: number;
  /** Typical time to the first token, in ms */
  latencyMs?: number;
  /** Dollars per million tokens */
  pricePerM?: number;
}

export type PickerEffort = "low" | "medium" | "high";

export interface ModelPickerProps {
  models: PickerModel[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  thinking?: boolean;
  defaultThinking?: boolean;
  onThinkingChange?: (on: boolean) => void;
  webSearch?: boolean;
  defaultWebSearch?: boolean;
  onWebSearchChange?: (on: boolean) => void;
  effort?: PickerEffort;
  defaultEffort?: PickerEffort;
  onEffortChange?: (effort: PickerEffort) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  side?: "bottom" | "top";
  className?: string;
}

interface Numbers {
  latency: number;
  price: number;
}

const EFFORTS: Array<{ id: PickerEffort; label: string }> = [
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
];

const EFFORT_MULT: Record<PickerEffort, number> = { low: 1.6, medium: 2.5, high: 4 };

const METERS = [
  { key: "speed" as const, label: "Speed" },
  { key: "quality" as const, label: "Quality" },
  { key: "cost" as const, label: "Cost" },
];

const easeOutQuart = (t: number): number => 1 - (1 - t) ** 4;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const clamp5 = (value: number | undefined): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(5, Math.round(value as number))) : 0;

/**
 * React simulates `onPointerEnter`/`onPointerLeave` from the bubbling `pointerover`/`pointerout`
 * pair; the demo storyboard dispatches exactly those. Bind the same pair so a synthetic
 * pointer crossing a boundary moves the highlight like a real one.
 */
function crossed(event: PointerEvent): boolean {
  const from = event.relatedTarget;
  return !(from instanceof Node && (event.currentTarget as Element | null)?.contains(from));
}

const pad2 = (value: number): string => String(value).padStart(2, "0");

function latencyLabel(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${pad2(Math.floor(seconds % 60))}s`;
  return `${Math.floor(minutes / 60)}h ${pad2(minutes % 60)}m`;
}

function priceLabel(value: number, exact: number): string {
  if (exact > 0 && exact < 0.01) return "<$0.01";
  const digits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

const finite = (value: number | undefined): number | undefined =>
  value !== undefined && Number.isFinite(value) ? value : undefined;

const initialOf = (name: string): string => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase();

const STROKE = {
  stroke: "currentColor",
  "stroke-width": 1.2,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
} as const;

const Chevron = () =>
  h(
    "svg",
    {
      class: "ui-mdpc__chevron",
      width: "14",
      height: "14",
      viewBox: "0 0 12 12",
      fill: "none",
      "aria-hidden": "true",
    },
    [h("path", { d: "m3 4.5 3 3 3-3", ...STROKE })],
  );

const Check = () =>
  h(
    "svg",
    {
      class: "ui-mdpc__check",
      width: "16",
      height: "16",
      viewBox: "0 0 14 14",
      fill: "none",
      "aria-hidden": "true",
    },
    [h("path", { d: "m3.4 7.3 2.4 2.4 4.8-5.2", ...STROKE, "stroke-width": 1.3 })],
  );

const Bulb = () =>
  h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 14 14", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M5.3 10.6h3.4M5.8 12.3h2.4M7 1.7a3.9 3.9 0 0 0-2.3 7c.4.3.6.7.6 1.1v.1h3.4v-.1c0-.4.2-.8.6-1.1A3.9 3.9 0 0 0 7 1.7Z",
        ...STROKE,
      }),
    ],
  );

const Globe = () =>
  h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 14 14", fill: "none", "aria-hidden": "true" },
    [
      h("circle", { cx: "7", cy: "7", r: "5.3", ...STROKE }),
      h("path", {
        d: "M1.9 7h10.2M7 1.7c1.4 1.5 2 3.3 2 5.3s-.6 3.8-2 5.3c-1.4-1.5-2-3.3-2-5.3s.6-3.8 2-5.3Z",
        ...STROKE,
      }),
    ],
  );

const Glyph = defineComponent({
  name: "Glyph",
  props: { model: { type: Object as PropType<PickerModel>, required: true } },
  setup(props) {
    return () =>
      h(
        "span",
        { className: "ui-mdpc__glyph", "aria-hidden": "true" },
        props.model.icon ?? initialOf(props.model.name),
      );
  },
});

const OptionRow = defineComponent({
  name: "OptionRow",
  props: {
    model: { type: Object as PropType<PickerModel>, required: true },
    index: { type: Number, required: true },
    optionId: { type: String, required: true },
    selected: { type: Boolean, required: true },
    active: { type: Boolean, required: true },
    lit: { type: Boolean, required: true },
    onPoint: { type: Function as PropType<(index: number) => void>, required: true },
    onPick: { type: Function as PropType<(index: number) => void>, required: true },
  },
  setup(props) {
    return () => {
      const metered =
        props.model.speed !== undefined ||
        props.model.quality !== undefined ||
        props.model.cost !== undefined;
      return h(
        "div",
        {
          id: props.optionId,
          role: "option",
          "aria-selected": props.selected,
          "aria-label": `${props.model.name}${
            props.model.description ? `, ${props.model.description}` : ""
          }${
            metered
              ? `. Speed ${clamp5(props.model.speed)}, quality ${clamp5(
                  props.model.quality,
                )}, cost ${clamp5(props.model.cost)} of 5`
              : ""
          }`,
          className: "ui-mdpc__option",
          "data-active": props.active ? "" : undefined,
          "data-lit": props.lit ? "" : undefined,
          onPointerover: (event: PointerEvent) => {
            if (event.pointerType === "mouse" && crossed(event)) props.onPoint(props.index);
          },
          onClick: () => props.onPick(props.index),
        },
        [
          h(Glyph, { model: props.model }),
          h("span", { className: "ui-mdpc__text" }, [
            h("span", { className: "ui-mdpc__title" }, [
              h(
                "span",
                { className: "ui-mdpc__title-name", dir: "auto", title: props.model.name },
                props.model.name,
              ),
              props.selected ? Check() : null,
            ]),
            props.model.description
              ? h(
                  "span",
                  {
                    className: "ui-mdpc__desc",
                    dir: "auto",
                    title: props.model.description,
                  },
                  props.model.description,
                )
              : null,
          ]),
          metered
            ? h(
                "span",
                { className: "ui-mdpc__bars", "aria-hidden": "true" },
                METERS.map((meter, column) => {
                  const level = clamp5(props.model[meter.key]);
                  return h(
                    "span",
                    {
                      className: "ui-mdpc__meter",
                      style: withVars({ "--c": column }),
                    },
                    [0, 1, 2, 3, 4].map((seg) =>
                      h("span", {
                        className: "ui-mdpc__seg",
                        "data-on": seg < level ? "" : undefined,
                        style: withVars({ "--s": seg }),
                      }),
                    ),
                  );
                }),
              )
            : h("span", { className: "ui-mdpc__varies", "aria-hidden": "true" }, "Varies"),
        ],
      );
    };
  },
});

const Swap = defineComponent({
  name: "Swap",
  props: {
    id: { type: String, required: true },
  },
  setup(props, { slots }) {
    const current = shallowRef(props.id);
    const out = shallowRef<{ id: string; node: VNodeChild } | null>(null);
    let snapshot: { id: string; node: VNodeChild } = { id: props.id, node: null };
    let timer: ReturnType<typeof setTimeout> | undefined;
    watch(
      () => props.id,
      (id) => {
        out.value = snapshot;
        current.value = id;
        clearTimeout(timer);
        timer = setTimeout(() => {
          out.value = null;
        }, 260);
      },
      { flush: "sync" },
    );
    onUnmounted(() => clearTimeout(timer));
    return () => {
      const node = slots.default?.() ?? null;
      snapshot = { id: props.id, node };
      return h("span", { className: "ui-mdpc__swap" }, [
        out.value
          ? h(
              "span",
              {
                className: "ui-mdpc__swap-item",
                "data-out": "",
                "aria-hidden": "true",
                key: `out-${out.value.id}`,
              },
              [out.value.node],
            )
          : null,
        h("span", { className: "ui-mdpc__swap-item", dir: "auto", key: props.id }, [node]),
      ]);
    };
  },
});

export const ModelPicker = defineComponent({
  name: "ModelPicker",
  inheritAttrs: false,
  props: {
    models: { type: Array as PropType<PickerModel[]>, required: true },
    value: { type: String, default: undefined },
    defaultValue: { type: String, default: undefined },
    onChange: { type: Function as PropType<(id: string) => void>, default: undefined },
    thinking: { type: Boolean, default: undefined },
    defaultThinking: { type: Boolean, default: false },
    onThinkingChange: { type: Function as PropType<(on: boolean) => void>, default: undefined },
    webSearch: { type: Boolean, default: undefined },
    defaultWebSearch: { type: Boolean, default: false },
    onWebSearchChange: { type: Function as PropType<(on: boolean) => void>, default: undefined },
    effort: { type: String as PropType<PickerEffort>, default: undefined },
    defaultEffort: { type: String as PropType<PickerEffort>, default: "medium" },
    onEffortChange: {
      type: Function as PropType<(effort: PickerEffort) => void>,
      default: undefined,
    },
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: false },
    onOpenChange: { type: Function as PropType<(open: boolean) => void>, default: undefined },
    align: { type: String as PropType<"start" | "end">, default: "start" },
    side: { type: String as PropType<"bottom" | "top">, default: "bottom" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const id = useId();
    const rootRef = ref<HTMLDivElement | null>(null);
    const triggerRef = ref<HTMLButtonElement | null>(null);
    const listRef = ref<HTMLDivElement | null>(null);

    const innerValue = shallowRef(props.defaultValue ?? props.models[0]?.id);
    const innerThinking = shallowRef(props.defaultThinking);
    const innerSearch = shallowRef(props.defaultWebSearch);
    const innerEffort = shallowRef<PickerEffort>(props.defaultEffort);
    const innerOpen = shallowRef(props.defaultOpen);

    const currentValue = computed(() => props.value ?? innerValue.value);
    const thinkingOn = computed(() => props.thinking ?? innerThinking.value);
    const searchOn = computed(() => props.webSearch ?? innerSearch.value);
    const effortLevel = computed(() => props.effort ?? innerEffort.value);
    const isOpen = computed(() => props.open ?? innerOpen.value);
    const selectedAt = computed(() =>
      Math.max(
        0,
        props.models.findIndex((model) => model.id === currentValue.value),
      ),
    );
    const selected = computed(() => props.models[selectedAt.value]);
    const activeAt = shallowRef(selectedAt.value);
    const pointing = shallowRef(false);
    const hint = shallowRef<"search" | null>(null);
    const active = computed(
      () => props.models[pointing.value ? activeAt.value : selectedAt.value] ?? selected.value,
    );

    const setOpen = (next: boolean, focus?: "list" | "trigger"): void => {
      if (next !== isOpen.value) {
        if (next) {
          activeAt.value = selectedAt.value;
          pointing.value = false;
        } else {
          hint.value = null;
        }
        innerOpen.value = next;
        props.onOpenChange?.(next);
      }
      if (focus === "list") {
        requestAnimationFrame(() => listRef.value?.focus({ preventScroll: true }));
      }
      if (focus === "trigger") triggerRef.value?.focus({ preventScroll: true });
    };

    let wasOpen = isOpen.value;
    watch(
      [isOpen, selectedAt],
      ([open]) => {
        if (open && !wasOpen) {
          activeAt.value = selectedAt.value;
          pointing.value = false;
        }
        wasOpen = open;
      },
      { flush: "post" },
    );

    const drawerRef = ref<HTMLDivElement | null>(null);
    const shift = shallowRef(0);
    const fit = () => {
      if (!isOpen.value) return;
      const rect = triggerRef.value?.getBoundingClientRect();
      const width = drawerRef.value?.offsetWidth ?? 0;
      if (!rect || !width) return;
      const viewport = document.documentElement.clientWidth;
      const left = props.align === "end" ? rect.right - width : rect.left;
      shift.value =
        left < 12
          ? 12 - left
          : left + width > viewport - 12
            ? Math.min(0, viewport - 12 - (left + width))
            : 0;
    };
    onMounted(() => {
      fit();
      window.addEventListener("resize", fit);
    });
    onUnmounted(() => window.removeEventListener("resize", fit));
    watch([isOpen, () => props.align], fit, { flush: "post" });

    const onDocumentPointerDown = (event: PointerEvent) => {
      if (isOpen.value && !rootRef.value?.contains(event.target as Node)) setOpen(false);
    };
    onMounted(() => document.addEventListener("pointerdown", onDocumentPointerDown));
    onUnmounted(() => document.removeEventListener("pointerdown", onDocumentPointerDown));

    const focusInPicker = (): boolean => rootRef.value?.contains(document.activeElement) ?? false;

    const pick = (at: number): void => {
      const model = props.models[at];
      if (!model) return;
      const previous = currentValue.value;
      innerValue.value = model.id;
      if (model.id !== previous) props.onChange?.(model.id);
      setOpen(false, focusInPicker() ? "trigger" : undefined);
    };

    const toggleThinking = (): void => {
      const next = !thinkingOn.value;
      innerThinking.value = next;
      props.onThinkingChange?.(next);
    };

    const toggleSearch = (): void => {
      const next = !searchOn.value;
      innerSearch.value = next;
      props.onWebSearchChange?.(next);
    };

    const setEffort = (next: PickerEffort): void => {
      const previous = effortLevel.value;
      innerEffort.value = next;
      if (next !== previous) props.onEffortChange?.(next);
    };

    const onPoint = (at: number) => {
      activeAt.value = at;
      pointing.value = true;
    };

    watch(
      [activeAt, isOpen],
      () => {
        const list = listRef.value;
        const option = list?.children[activeAt.value] as HTMLElement | undefined;
        if (isOpen.value && list && option) {
          if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
          else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
            list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
          }
        }
      },
      { flush: "post" },
    );

    const triggerKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setOpen(true, "list");
      }
    };

    const listKey = (event: KeyboardEvent) => {
      const count = props.models.length;
      if (!count) return;
      const move = (next: number): void => {
        event.preventDefault();
        activeAt.value = ((next % count) + count) % count;
        pointing.value = true;
      };
      if (event.key === "ArrowDown") move(activeAt.value + 1);
      else if (event.key === "ArrowUp") move(activeAt.value - 1);
      else if (event.key === "Home") move(0);
      else if (event.key === "End") move(count - 1);
      else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        pick(activeAt.value);
      }
    };

    const segmentedRef = ref<HTMLDivElement | null>(null);
    const thumb = shallowRef<{ x: number; w: number } | null>(null);
    const measureThumb = () => {
      const button = segmentedRef.value?.querySelector<HTMLElement>(
        `[data-effort="${effortLevel.value}"]`,
      );
      if (button) thumb.value = { x: button.offsetLeft, w: button.offsetWidth };
    };
    onMounted(measureThumb);
    watch([effortLevel, isOpen, thinkingOn], measureThumb, { flush: "post" });

    const effortKey = (event: KeyboardEvent) => {
      const at = EFFORTS.findIndex((entry) => entry.id === effortLevel.value);
      const direction =
        event.key === "ArrowRight" || event.key === "ArrowDown"
          ? 1
          : event.key === "ArrowLeft" || event.key === "ArrowUp"
            ? -1
            : 0;
      if (!direction) return;
      event.preventDefault();
      const next = EFFORTS[(at + direction + EFFORTS.length) % EFFORTS.length]!;
      setEffort(next.id);
      rootRef.value?.querySelector<HTMLElement>(`[data-effort="${next.id}"]`)?.focus();
    };

    const rootKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen.value) {
        event.stopPropagation();
        setOpen(false, "trigger");
      }
    };

    const latency = computed(() => finite(active.value?.latencyMs));
    const price = computed(() => finite(active.value?.pricePerM));
    const mult = computed(() => (thinkingOn.value ? EFFORT_MULT[effortLevel.value] : 1));
    const latencyWithEffort = computed(() => (latency.value ?? 0) * mult.value);
    const pricePerM = computed(() => price.value ?? 0);
    const animated = shallowRef<Numbers>({
      latency: latencyWithEffort.value,
      price: pricePerM.value,
    });

    watch(
      () => JSON.stringify({ latency: latencyWithEffort.value, price: pricePerM.value }),
      (_key, _previous, onCleanup) => {
        const goal: Numbers = {
          latency: latencyWithEffort.value,
          price: pricePerM.value,
        };
        const from = { ...animated.value };
        if (
          reducedMotion() ||
          (Object.keys(goal) as Array<keyof Numbers>).every((k) => from[k] === goal[k])
        ) {
          animated.value = goal;
          return;
        }
        const start = performance.now();
        let frame = 0;
        const tick = (now: number): void => {
          const t = Math.min(1, (now - start) / 560);
          const eased = easeOutQuart(t);
          const next = {} as Numbers;
          for (const k of Object.keys(goal) as Array<keyof Numbers>) {
            next[k] = from[k] + (goal[k] - from[k]) * eased;
          }
          animated.value = next;
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        onCleanup(() => cancelAnimationFrame(frame));
      },
      { flush: "post" },
    );

    const metered = computed(() => latency.value !== undefined || price.value !== undefined);

    const caption = computed<VNodeChild>(() => {
      if (hint.value === "search") {
        return searchOn.value
          ? "Looks things up on the web when it helps"
          : "Answers from what it already knows";
      }
      if (!metered.value) {
        return active.value?.description ?? active.value?.name ?? "";
      }
      const parts: VNodeChild[] = [];
      if (latency.value !== undefined) {
        parts.push(
          h("span", { key: "l" }, [
            "~",
            h("b", {}, latencyLabel(animated.value.latency ?? latencyWithEffort.value)),
            " first token",
          ]),
        );
      }
      if (price.value !== undefined) {
        parts.push(
          h("span", { key: "p" }, [
            h("b", {}, priceLabel(animated.value.price ?? pricePerM.value, price.value)),
            " / M tokens",
          ]),
        );
      }
      return parts.flatMap((part, at) =>
        at ? [h("span", { className: "ui-mdpc__dot", key: `d${at}` }, [" · "]), part] : [part],
      );
    });

    const captionKey = computed(() => {
      if (hint.value === "search") return `search-${searchOn.value}`;
      if (!metered.value) return `plain-${active.value?.id}`;
      return "stats";
    });

    const announced = computed(() => {
      if (hint.value === "search") {
        return searchOn.value
          ? "Looks things up on the web when it helps"
          : "Answers from what it already knows";
      }
      if (!metered.value) {
        const text = active.value?.description ?? active.value?.name ?? "";
        return `${active.value?.name ?? ""}: ${text}`;
      }
      const spoken: string[] = [];
      if (latency.value !== undefined)
        spoken.push(`about ${latencyLabel(latencyWithEffort.value)} to the first token`);
      if (price.value !== undefined)
        spoken.push(`${priceLabel(price.value, price.value)} per million tokens`);
      return `${active.value?.name ?? ""}: ${spoken.join(", ")}`;
    });

    const activeId = computed(() =>
      props.models[activeAt.value] ? `${id}-opt-${activeAt.value}` : undefined,
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-mdpc", props.className, attrClass as string | undefined);
      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          className: classValue,
          "data-open": isOpen.value ? "" : undefined,
          "data-align": props.align,
          "data-side": props.side,
          onKeydown: rootKey,
          onFocusout: (event: FocusEvent) => {
            if (
              isOpen.value &&
              event.relatedTarget &&
              !rootRef.value?.contains(event.relatedTarget as Node)
            )
              setOpen(false);
          },
        },
        [
          h(
            "button",
            {
              ref: triggerRef,
              type: "button",
              className: "ui-mdpc__trigger",
              "aria-haspopup": "dialog",
              "aria-expanded": isOpen.value,
              "aria-controls": `${id}-menu`,
              "aria-label": `Model: ${selected.value?.name ?? "none"}${
                thinkingOn.value ? ", extended thinking" : ""
              }`,
              onClick: () => setOpen(!isOpen.value, isOpen.value ? undefined : "list"),
              onKeydown: triggerKey,
            },
            [
              selected.value ? h(Glyph, { model: selected.value }) : null,
              h("span", { className: "ui-mdpc__name", title: selected.value?.name }, [
                h(
                  Swap,
                  { id: selected.value?.id ?? "none" },
                  {
                    default: () => selected.value?.name ?? "Choose a model",
                  },
                ),
              ]),
              h(
                "span",
                {
                  className: "ui-mdpc__flag",
                  "data-on": thinkingOn.value ? "" : undefined,
                  "aria-hidden": "true",
                },
                [h("span", {}, [Bulb()])],
              ),
              Chevron(),
            ],
          ),
          h(
            "div",
            {
              id: `${id}-menu`,
              ref: drawerRef,
              className: "ui-mdpc__pop",
              style: shift.value ? { translate: `${shift.value}px 0` } : undefined,
              role: "dialog",
              "aria-label": "Model settings",
              inert: !isOpen.value ? "" : undefined,
            },
            [
              h("div", { className: "ui-mdpc__card" }, [
                h("div", { className: "ui-mdpc__head", "aria-hidden": "true" }, [
                  h("span", {}, "Model"),
                  h(
                    "span",
                    { className: "ui-mdpc__cols" },
                    METERS.map((meter) => h("span", { key: meter.key }, meter.label)),
                  ),
                ]),
                props.models.length === 0
                  ? h("div", { className: "ui-mdpc__empty" }, "No models available")
                  : null,
                h(
                  "div",
                  {
                    ref: listRef,
                    className: "ui-mdpc__list",
                    role: "listbox",
                    "aria-label": "Model",
                    tabindex: 0,
                    "aria-activedescendant": isOpen.value ? activeId.value : undefined,
                    "data-pointing": pointing.value ? "" : undefined,
                    onKeydown: listKey,
                    onPointerout: (event: PointerEvent) => {
                      if (crossed(event)) pointing.value = false;
                    },
                  },
                  props.models.map((model, at) =>
                    h(OptionRow, {
                      key: model.id,
                      model,
                      index: at,
                      optionId: `${id}-opt-${at}`,
                      selected: at === selectedAt.value,
                      active: at === activeAt.value,
                      lit: model.id === active.value?.id,
                      onPoint,
                      onPick: pick,
                    }),
                  ),
                ),
                h("div", { className: "ui-mdpc__settings" }, [
                  h(
                    "button",
                    {
                      type: "button",
                      role: "switch",
                      "aria-checked": thinkingOn.value,
                      className: "ui-mdpc__toggle",
                      onClick: toggleThinking,
                    },
                    [
                      h("span", { className: "ui-mdpc__toggle-icon" }, [Bulb()]),
                      h("span", { className: "ui-mdpc__toggle-label" }, "Extended thinking"),
                      h("span", { className: "ui-mdpc__switch", "aria-hidden": "true" }),
                    ],
                  ),
                  h(
                    "div",
                    {
                      className: "ui-mdpc__fold",
                      "data-open": thinkingOn.value ? "" : undefined,
                      inert: !thinkingOn.value ? "" : undefined,
                    },
                    [
                      h("div", { className: "ui-mdpc__clip" }, [
                        h("div", { className: "ui-mdpc__effort" }, [
                          h(
                            "span",
                            { className: "ui-mdpc__effort-label", id: `${id}-effort` },
                            "Effort",
                          ),
                          h(
                            "div",
                            {
                              ref: segmentedRef,
                              className: "ui-mdpc__segmented",
                              role: "radiogroup",
                              "aria-labelledby": `${id}-effort`,
                              style: thumb.value
                                ? withVars({
                                    "--x": `${thumb.value.x}px`,
                                    "--w": `${thumb.value.w}px`,
                                  })
                                : undefined,
                              onKeydown: effortKey,
                            },
                            [
                              h("span", { className: "ui-mdpc__thumb", "aria-hidden": "true" }),
                              ...EFFORTS.map((entry) =>
                                h(
                                  "button",
                                  {
                                    key: entry.id,
                                    type: "button",
                                    role: "radio",
                                    "aria-checked": entry.id === effortLevel.value,
                                    tabindex: entry.id === effortLevel.value ? 0 : -1,
                                    "data-effort": entry.id,
                                    className: "ui-mdpc__seg-btn",
                                    onClick: () => setEffort(entry.id),
                                  },
                                  entry.label,
                                ),
                              ),
                            ],
                          ),
                        ]),
                      ]),
                    ],
                  ),
                  h(
                    "button",
                    {
                      type: "button",
                      role: "switch",
                      "aria-checked": searchOn.value,
                      className: "ui-mdpc__toggle",
                      onClick: toggleSearch,
                      onPointerover: (event: PointerEvent) => {
                        if (event.pointerType === "mouse" && crossed(event)) hint.value = "search";
                      },
                      onPointerout: (event: PointerEvent) => {
                        if (crossed(event)) hint.value = null;
                      },
                      onFocusin: () => {
                        hint.value = "search";
                      },
                      onFocusout: () => {
                        hint.value = null;
                      },
                    },
                    [
                      h("span", { className: "ui-mdpc__toggle-icon" }, [Globe()]),
                      h("span", { className: "ui-mdpc__toggle-label" }, "Web search"),
                      h("span", { className: "ui-mdpc__switch", "aria-hidden": "true" }),
                    ],
                  ),
                ]),
              ]),
              h("div", { className: "ui-mdpc__foot" }, [
                h("span", { className: "ui-mdpc__caption", "aria-hidden": "true" }, [
                  h(Swap, { id: captionKey.value }, { default: () => caption.value }),
                ]),
                h("span", { className: "ui-mdpc__keys", "aria-hidden": "true" }, [
                  h("kbd", {}, "↑↓"),
                  h("kbd", {}, "↵"),
                ]),
                h(
                  "span",
                  { className: "ui-mdpc__sr", "aria-live": "polite" },
                  isOpen.value ? announced.value : "",
                ),
              ]),
            ],
          ),
        ],
      );
    };
  },
});
