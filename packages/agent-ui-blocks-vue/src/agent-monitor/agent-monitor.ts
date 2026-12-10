import {
  computed,
  defineComponent,
  h,
  isVNode,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-monitor/agent-monitor.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";

export type AgentRunState =
  | "idle"
  | "running"
  | "waiting"
  | "paused"
  | "finished"
  | "failed"
  | "cancelled";

export type AgentRunStepState = "queued" | "running" | "done" | "failed";

export type AgentStepKind = "read" | "search" | "edit" | "run" | "think" | "web";

export interface AgentRunStep {
  id: string;
  label: string;
  kind?: AgentStepKind;
  icon?: VNodeChild;
  state: AgentRunStepState;
  since?: number;
  took?: number;
  tool?: string;
  detail?: string;
  output?: string;
}

export interface AgentMonitorProps {
  state?: AgentRunState;
  agent?: { name: string; role?: string; mark?: VNodeChild };
  steps?: AgentRunStep[];
  current?: { label: string; kind?: AgentStepKind; icon?: VNodeChild };
  since?: number;
  until?: number;
  now?: number;
  pausedFor?: number;
  cost?: number;
  ask?: { title: string; command?: string; icon?: VNodeChild };
  outcome?: { added?: number; removed?: number; files?: number; note?: string };
  error?: string;
  onAllow?: () => void;
  onDecline?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  onOpenLog?: () => void;
  defaultFolded?: boolean;
  className?: string;
}

const STATE_LABEL: Record<AgentRunState, string> = {
  idle: "Idle",
  running: "Running",
  waiting: "Needs you",
  paused: "Paused",
  finished: "Finished",
  failed: "Failed",
  cancelled: "Cancelled",
};

const SWAP_MS = 420;

function renderCost(usd: number): string {
  if (!Number.isFinite(usd)) return "$0.00";
  if (usd > 0 && usd < 0.001) return "<$0.001";
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

const KIND_LABEL: Record<AgentStepKind, string> = {
  read: "Read",
  search: "Search",
  edit: "Edit",
  run: "Terminal",
  think: "Thinking",
  web: "Web",
};

/** Arrow keys scroll the finished-steps list the way a native scroll area does. */
function onStepsKeyDown(event: KeyboardEvent) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.scrollBy({
    top: event.key === "ArrowDown" ? 26 : -26,
  });
}

/** m:ss, or h:mm:ss past an hour, from a millisecond span. */
function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const rest = total % 3600;
  const mm = String(Math.floor(rest / 60)).padStart(2, "0");
  const ss = String(rest % 60).padStart(2, "0");
  return hours ? `${hours}:${mm}:${ss}` : `${Math.floor(rest / 60)}:${ss}`;
}

function strokeSvg(children: VNodeChild, width = "11"): VNode {
  return h(
    "svg",
    {
      width,
      height: width,
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [children],
  );
}

function PauseIcon(): VNode {
  return strokeSvg(h("path", { d: "M6 4v8M10 4v8" }));
}

function PlayIcon(): VNode {
  return strokeSvg(h("path", { d: "M5.5 3.75v8.5L12 8z" }));
}

function CancelIcon(): VNode {
  return strokeSvg(h("path", { d: "m5 5 6 6M11 5l-6 6" }));
}

function ArrowIcon(): VNode {
  return strokeSvg(h("path", { d: "M5.5 10.5 10.75 5.25M6 5h4.75v4.75" }), "12");
}

function FoldIcon(): VNode {
  return strokeSvg(h("path", { d: "m5 3 3 3 3-3M5 13l3-3 3 3" }), "12");
}

function CloseIcon(): VNode {
  return strokeSvg(h("path", { d: "m4.5 4.5 7 7M11.5 4.5l-7 7" }), "12");
}

function CheckIcon(): VNode {
  return strokeSvg(h("path", { d: "m3.75 8.25 2.75 2.75 5.75-6" }));
}

function WaitIcon(): VNode {
  return strokeSvg([
    h("path", {
      d: "M7.13 2.5a1 1 0 0 1 1.74 0l5.5 9.75a1 1 0 0 1-.87 1.5H2.5a1 1 0 0 1-.87-1.5z",
    }),
    h("path", { d: "M8 6.25v3M8 11.5v.25" }),
  ]);
}

function FailIcon(): VNode {
  return strokeSvg(h("path", { d: "m5 5 6 6M11 5l-6 6" }));
}

function RetryIcon(): VNode {
  return strokeSvg(h("path", { d: "M3.25 8a4.75 4.75 0 1 0 1.4-3.35M3.25 2.75v2.5h2.5" }), "12");
}

const KindIcon = defineComponent({
  name: "KindIcon",
  props: { kind: { type: String as PropType<AgentStepKind>, default: "think" } },
  setup(props) {
    return () => {
      let glyph: VNodeChild;
      switch (props.kind) {
        case "read":
          glyph = [
            h("path", { d: "M4 1.75h5.25L12 4.5v9.75H4z" }),
            h("path", { d: "M9 1.75V4.75h3M6.25 8h3.5M6.25 10.5h3.5" }),
          ];
          break;
        case "search":
          glyph = [
            h("circle", { cx: "7.25", cy: "7.25", r: "4.25" }),
            h("path", { d: "m10.5 10.5 3.25 3.25" }),
          ];
          break;
        case "edit":
          glyph = [
            h("path", { d: "M10.75 2.75 13.25 5.25 6 12.5H3.5V10z" }),
            h("path", { d: "m9.25 4.25 2.5 2.5" }),
          ];
          break;
        case "run":
          glyph = [
            h("rect", { x: "1.75", y: "2.75", width: "12.5", height: "10.5", rx: "2" }),
            h("path", { d: "m4.75 6.25 2 1.75-2 1.75M8.5 10h2.75" }),
          ];
          break;
        case "web":
          glyph = [
            h("circle", { cx: "8", cy: "8", r: "6.25" }),
            h("path", {
              d: "M1.75 8h12.5M8 1.75c1.75 1.9 2.6 4 2.6 6.25S9.75 12.35 8 14.25C6.25 12.35 5.4 10.25 5.4 8S6.25 3.65 8 1.75z",
            }),
          ];
          break;
        default:
          glyph = h("path", {
            d: "M8 1.75c.4 3.1 1.6 4.4 4.75 4.75-3.15.35-4.35 1.65-4.75 4.75-.4-3.1-1.6-4.4-4.75-4.75C6.4 6.15 7.6 4.85 8 1.75z",
          });
      }
      return h(
        "svg",
        {
          width: "12",
          height: "12",
          viewBox: "0 0 16 16",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "1.3",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "aria-hidden": "true",
        },
        Array.isArray(glyph) ? glyph : [glyph],
      );
    };
  },
});

interface SwapLayer {
  id: number;
  value: string;
  node: VNodeChild;
  state?: "leaving" | "coming";
}

/**
 * One soft swap: the old layer fades and shrinks away while the new one comes in.
 * When `measure` is set the host takes the incoming layer's measured width so the
 * room between the neighbours eases to the new size.
 */
const Swap = defineComponent({
  name: "Swap",
  props: {
    value: { type: String, required: true },
    className: { type: String, default: undefined },
    layerClassName: { type: String, required: true },
    measure: { type: Boolean, default: false },
  },
  setup(props, { slots }) {
    const layers = shallowRef<SwapLayer[]>([
      { id: 0, value: props.value, node: slots.default?.() ?? null },
    ]);
    const width = ref<number | undefined>(undefined);
    const host = shallowRef<HTMLSpanElement | null>(null);
    let seq = 0;

    watch(
      () => props.value,
      (value) => {
        const prev = layers.value;
        const top = prev[prev.length - 1];
        if (top && Object.is(top.value, value)) return;
        seq += 1;
        layers.value = [
          ...prev.map((layer) =>
            layer.state === "leaving" ? layer : { ...layer, state: "leaving" as const },
          ),
          {
            id: seq,
            value,
            node: slots.default?.() ?? null,
            state: "coming" as const,
          },
        ];
      },
      { flush: "post" },
    );

    watch(
      layers,
      (current, _previous, onCleanup) => {
        if (!current.some((layer) => layer.state !== undefined)) return;
        const timer = setTimeout(() => {
          const retained =
            current.length > 1 ? current.filter((layer) => layer.state !== "leaving") : current;
          layers.value = retained.map((layer) => ({ ...layer, state: undefined }));
        }, SWAP_MS);
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );

    watch(
      [() => props.measure, () => layers.value[layers.value.length - 1], host],
      ([measure, last], _previous, onCleanup) => {
        if (!measure || !last) return;
        const element = host.value;
        const target = element?.lastElementChild;
        if (!element || !(target instanceof HTMLElement)) return;
        const read = () => {
          // The host's own width clamps the layer while it animates, and entry animations scale
          // the rect, so measure the layout box unconstrained and untransformed.
          const previous = element.style.width;
          element.style.width = "auto";
          const size = target.offsetWidth;
          element.style.width = previous;
          width.value = size;
        };
        read();
        const fonts = document.fonts;
        const onFonts = () => read();
        fonts?.ready.then(onFonts).catch(() => {});
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(read);
        observer.observe(target);
        onCleanup(() => observer.disconnect());
      },
      { flush: "post", immediate: true },
    );

    return () =>
      h(
        "span",
        {
          ref: host,
          class: props.className,
          style:
            props.measure && width.value !== undefined ? { width: `${width.value}px` } : undefined,
        },
        layers.value.map((layer) =>
          h(
            "span",
            {
              key: layer.id,
              class: props.layerClassName,
              "data-leaving": layer.state === "leaving" ? "" : undefined,
              "data-coming": layer.state === "coming" ? "" : undefined,
              "aria-hidden": layer.state === "leaving" ? true : undefined,
            },
            [layer.node],
          ),
        ),
      );
  },
});

export const AgentMonitor = defineComponent({
  name: "AgentMonitor",
  inheritAttrs: false,
  props: {
    state: { type: String as PropType<AgentRunState>, default: "idle" },
    agent: {
      type: Object as PropType<{ name: string; role?: string; mark?: VNodeChild }>,
      default: () => ({ name: "Agent" }),
    },
    steps: { type: Array as PropType<AgentRunStep[]>, default: () => [] },
    current: {
      type: Object as PropType<{ label: string; kind?: AgentStepKind; icon?: VNodeChild }>,
      default: undefined,
    },
    since: { type: Number, default: undefined },
    until: { type: Number, default: undefined },
    now: { type: Number, default: undefined },
    pausedFor: { type: Number, default: 0 },
    cost: { type: Number, default: undefined },
    ask: {
      type: Object as PropType<{ title: string; command?: string; icon?: VNodeChild }>,
      default: undefined,
    },
    outcome: {
      type: Object as PropType<{
        added?: number;
        removed?: number;
        files?: number;
        note?: string;
      }>,
      default: undefined,
    },
    error: { type: String, default: undefined },
    onAllow: { type: Function as PropType<() => void>, default: undefined },
    onDecline: { type: Function as PropType<() => void>, default: undefined },
    onPause: { type: Function as PropType<() => void>, default: undefined },
    onResume: { type: Function as PropType<() => void>, default: undefined },
    onCancel: { type: Function as PropType<() => void>, default: undefined },
    onRetry: { type: Function as PropType<() => void>, default: undefined },
    onOpenLog: { type: Function as PropType<() => void>, default: undefined },
    defaultFolded: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const busy = computed(() => props.state === "running");
    const clockNow = useNow(
      () => busy.value || props.state === "waiting",
      () => props.now,
    );
    const [folded, setFolded] = useChange<boolean>(() => undefined, props.defaultFolded);
    const openInfo = shallowRef<{ id: string; from: "row" | "bar" } | null>(null);
    const hot = shallowRef<string | null>(null);
    const infoTop = ref<number | undefined>(undefined);
    const fade = shallowRef({ top: false, bottom: false });

    const cardId = useId();
    const cardRef = shallowRef<HTMLElement | null>(null);
    const stepsRef = shallowRef<HTMLOListElement | null>(null);
    const stripRef = shallowRef<HTMLDivElement | null>(null);
    const closeRef = shallowRef<HTMLElement | null>(null);
    const foldRef = shallowRef<HTMLElement | null>(null);
    let wasFolded = false;
    const hitRefs = new Map<string, HTMLElement>();
    const rowRefs = new Map<string, HTMLLIElement>();

    const running = computed(() => props.steps.find((step) => step.state === "running"));
    const nonQueued = computed(() => props.steps.filter((step) => step.state !== "queued"));
    const rows = computed(() =>
      nonQueued.value.filter((step) => step.state !== "running").toReversed(),
    );
    const started = computed(() => Math.min(props.steps.length, nonQueued.value.length));
    const head = computed(() => props.current ?? running.value);
    const end = computed(() => props.until ?? clockNow());
    const elapsed = computed(() =>
      props.since === undefined
        ? undefined
        : Math.max(0, end.value - props.since - props.pausedFor),
    );

    const baseNow = computed(() => clockNow());
    const durationOf = (step: AgentRunStep): number =>
      step.state === "running"
        ? step.since === undefined
          ? 0
          : Math.max(0, end.value - step.since)
        : (step.took ?? 0);
    const startedOf = (step: AgentRunStep): number =>
      step.since !== undefined && props.since !== undefined
        ? Math.max(0, step.since - props.since)
        : nonQueued.value
            .slice(0, nonQueued.value.indexOf(step))
            .reduce((sum, previous) => sum + durationOf(previous), 0);

    const segments = computed(() =>
      nonQueued.value.map((step) => ({
        id: step.id,
        label: step.label,
        state: step.state,
        since: step.since,
        took: step.took,
        ms: durationOf(step),
      })),
    );
    const segmentTotal = computed(() =>
      segments.value.reduce((sum, seg) => sum + Math.max(seg.ms, 1), 0),
    );
    const stripSegments = computed(() =>
      segments.value.map((seg) => ({
        ...seg,
        grow:
          segmentTotal.value > 0
            ? Math.max(seg.ms, 40) / segmentTotal.value
            : 1 / Math.max(segments.value.length, 1),
      })),
    );
    const stripLabel = computed(() =>
      nonQueued.value.map((step) => `${step.label}, ${formatSpan(durationOf(step))}`).join("; "),
    );

    const label = computed(
      () =>
        `${props.agent.name}: ${STATE_LABEL[props.state]}${
          props.state === "running" && head.value ? ` – ${head.value.label}` : ""
        }${props.state === "waiting" && props.ask ? ` – ${props.ask.title}` : ""}`,
    );
    const clock = computed(() =>
      elapsed.value === undefined ? undefined : formatClock(elapsed.value),
    );
    const showClock = computed(
      () =>
        elapsed.value !== undefined &&
        (props.state === "running" ||
          props.state === "paused" ||
          props.state === "waiting" ||
          props.state === "failed"),
    );
    const openStep = computed(() =>
      openInfo.value ? nonQueued.value.find((step) => step.id === openInfo.value?.id) : undefined,
    );
    const lit = computed(
      () => hot.value ?? (openStep.value && openInfo.value ? openInfo.value.id : null),
    );

    const syncFade = () => {
      const element = stepsRef.value;
      if (!element) return;
      const top = element.scrollTop > 2;
      const bottom = element.scrollHeight - element.clientHeight - element.scrollTop > 2;
      const current = fade.value;
      if (current.top === top && current.bottom === bottom) return;
      fade.value = { top, bottom };
    };

    watch(
      () => rows.value.length,
      () => {
        if (rows.value.length > 0) syncFade();
      },
      { flush: "post", immediate: true },
    );

    watch(
      [() => rows.value.length, stepsRef],
      (_values, _previous, onCleanup) => {
        const element = stepsRef.value;
        if (!element || rows.value.length === 0 || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(syncFade);
        observer.observe(element);
        onCleanup(() => observer.disconnect());
      },
      { flush: "post" },
    );

    watch(
      openInfo,
      (current, _previous, onCleanup) => {
        if (!current) return;
        const card = cardRef.value;
        const target = current.from === "row" ? rowRefs.get(current.id) : stripRef.value;
        if (card && target) {
          const cardRect = card.getBoundingClientRect();
          infoTop.value = target.getBoundingClientRect().bottom - cardRect.top + 6;
        }
        const close = () => closeRef.value?.focus({ preventScroll: true });
        const timer = setTimeout(close, 0);
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );

    watch(
      folded,
      (value) => {
        if (value) {
          wasFolded = true;
          return;
        }
        if (wasFolded) {
          wasFolded = false;
          foldRef.value?.focus();
        }
      },
      { flush: "post", immediate: true },
    );

    const closeInfo = (returnFocus: boolean) => {
      const id = openInfo.value?.id;
      openInfo.value = null;
      if (returnFocus && id) hitRefs.get(id)?.focus();
    };

    const onCardKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (openInfo.value) {
          event.preventDefault();
          closeInfo(true);
          return;
        }
        if (props.state === "waiting" && event.target === event.currentTarget) {
          event.preventDefault();
          props.onDecline?.();
        }
        return;
      }
      if (
        event.key === "Enter" &&
        props.state === "waiting" &&
        event.target === event.currentTarget &&
        !openInfo.value
      ) {
        event.preventDefault();
        props.onAllow?.();
      }
    };

    const toggleInfo = (id: string, from: "row" | "bar") => {
      openInfo.value = openInfo.value?.id === id ? null : { id, from };
    };

    const focusEntry = (id: string, scroll = false) => {
      hot.value = id;
      if (!scroll) return;
      const list = stepsRef.value;
      const row = rowRefs.get(id);
      if (!list || !row) return;
      if (
        row.offsetTop >= list.scrollTop &&
        row.offsetTop + row.offsetHeight <= list.scrollTop + list.clientHeight
      ) {
        return;
      }
      list.scrollTo({
        top: row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2,
        behavior: "smooth",
      });
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const nowValue = baseNow.value;
      const endValue = end.value;
      const elapsedValue = elapsed.value;
      const clockValue = clock.value;
      const labelValue = label.value;
      const open = openStep.value;
      const litValue = lit.value;
      const foldedValue = folded();
      const face = props.agent.mark ?? props.agent.name.trim().slice(0, 1).toUpperCase();

      interface FoldedTool {
        id: string;
        icon: VNodeChild;
        live?: "run" | "ask";
        tip: { title: string; sub: string };
      }

      const foldedTools: FoldedTool[] = [];
      const toolSlots = new Map<unknown, number>();
      for (const step of nonQueued.value) {
        const key = isVNode(step.icon)
          ? step.icon.type
          : (step.icon ?? `kind-${step.kind ?? "think"}`);
        const live = step.state === "running" && props.state === "running" ? "run" : undefined;
        const tip = {
          title: step.label,
          sub: [
            step.tool ?? KIND_LABEL[step.kind ?? "think"],
            step.state === "failed" ? "Failed" : formatSpan(durationOf(step)),
          ].join(" · "),
        };
        const slot = toolSlots.get(key);
        const existing = slot === undefined ? undefined : foldedTools[slot];
        if (slot !== undefined && existing) {
          foldedTools[slot] = { ...existing, live: live ?? existing.live, tip };
        } else {
          toolSlots.set(key, foldedTools.length);
          foldedTools.push({
            id: step.id,
            icon: step.icon ?? h(KindIcon, { kind: step.kind ?? "think" }),
            live,
            tip,
          });
        }
      }
      if (props.state === "waiting" && props.ask?.icon) {
        const key = isVNode(props.ask.icon) ? props.ask.icon.type : props.ask.icon;
        const tip = { title: props.ask.title, sub: "Waiting on you" };
        const slot = toolSlots.get(key);
        const existing = slot === undefined ? undefined : foldedTools[slot];
        if (slot !== undefined && existing) {
          foldedTools[slot] = { ...existing, live: "ask", tip };
        } else {
          toolSlots.set(key, foldedTools.length);
          foldedTools.push({ id: "ask", icon: props.ask.icon, live: "ask", tip });
        }
      }
      const shownTools = foldedTools.slice(-4);
      const toolOverflow = foldedTools.length - shownTools.length;

      if (foldedValue) {
        const endNode =
          props.state === "finished"
            ? h("span", { class: "ui-agmc__done-tag", "data-tone": "done" }, [
                CheckIcon(),
                formatDuration(elapsedValue ?? 0),
              ])
            : props.state === "waiting"
              ? h("span", { class: "ui-agmc__done-tag", "data-tone": "ask" }, [
                  WaitIcon(),
                  "Needs you",
                ])
              : props.state === "failed"
                ? h("span", { class: "ui-agmc__done-tag", "data-tone": "fail" }, [
                    FailIcon(),
                    "Failed",
                  ])
                : h(
                    "span",
                    {
                      class: cn(
                        "ui-agmc__icon-meta",
                        props.state === "running" && "ui-agmc__shine",
                      ),
                      "data-status": props.state,
                    },
                    [
                      props.state === "running" || props.state === "paused"
                        ? clockValue
                        : STATE_LABEL[props.state],
                    ],
                  );

        return h(
          "div",
          {
            ...rest,
            class: cn("ui-agmc", props.className, attrClass as string | undefined),
            "data-status": props.state,
            "data-folded": "",
          },
          [
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-agmc__icon",
                title: `${labelValue} – open`,
                "aria-label": `${labelValue} – open`,
                "aria-expanded": false,
                "aria-controls": cardId,
                onClick: () => setFolded(false),
              },
              {
                default: () => [
                  h("span", { class: "ui-agmc__face", "aria-hidden": "true" }, [face]),
                  h("span", { class: "ui-agmc__icon-name" }, [props.agent.name]),
                  shownTools.length > 0
                    ? h("span", { class: "ui-agmc__tools", "aria-hidden": "true" }, [
                        toolOverflow > 0
                          ? h("span", { class: "ui-agmc__tools-more" }, [`+${toolOverflow}`])
                          : null,
                        shownTools.map((tool) =>
                          h(
                            "span",
                            { key: tool.id, class: "ui-agmc__tool", "data-live": tool.live },
                            [
                              tool.icon,
                              h("span", { class: "ui-agmc__tip" }, [
                                h("span", { class: "ui-agmc__tip-title" }, [tool.tip.title]),
                                tool.tip.sub
                                  ? h("span", { class: "ui-agmc__tip-sub" }, [tool.tip.sub])
                                  : null,
                              ]),
                            ],
                          ),
                        ),
                      ])
                    : null,
                  h(
                    Swap,
                    {
                      className: "ui-agmc__morph ui-agmc__icon-end",
                      layerClassName: "ui-agmc__morph-layer",
                      measure: true,
                      value:
                        props.state === "running" || props.state === "paused"
                          ? "clock"
                          : props.state,
                    },
                    { default: () => [endNode] },
                  ),
                ],
              },
            ),
          ],
        );
      }

      let well: VNodeChild;
      if (props.state === "running" && head.value) {
        well = [
          h("span", { class: "ui-agmc__tile" }, [
            head.value.icon ?? h(KindIcon, { kind: head.value.kind ?? "think" }),
          ]),
          h("span", { class: "ui-agmc__task ui-agmc__shine" }, [head.value.label]),
        ];
      } else if (props.state === "waiting") {
        well = [
          props.ask?.icon ? h("span", { class: "ui-agmc__tile" }, [props.ask.icon]) : null,
          h("span", { class: "ui-agmc__task" }, [props.ask?.title ?? "Waiting on you"]),
          props.ask?.command
            ? h("code", { class: "ui-agmc__code", title: props.ask.command }, [props.ask.command])
            : null,
        ];
      } else if (props.state === "paused") {
        well = h("span", { class: "ui-agmc__task ui-agmc__task--quiet" }, [
          `Paused${head.value ? ` · ${head.value.label}` : ""}`,
        ]);
      } else if (props.state === "finished") {
        well = [
          h("span", { class: "ui-agmc__task ui-agmc__task--quiet" }, [
            `Finished in ${formatDuration(elapsedValue ?? 0)}`,
          ]),
          props.outcome && (props.outcome.added != null || props.outcome.removed != null)
            ? h("span", { class: "ui-agmc__diff" }, [
                h("span", { class: "ui-agmc__add" }, [`+${formatCount(props.outcome.added ?? 0)}`]),
                h("span", { class: "ui-agmc__del" }, [
                  `−${formatCount(props.outcome.removed ?? 0)}`,
                ]),
              ])
            : null,
          props.outcome?.files != null
            ? h("span", { class: "ui-agmc__note" }, [
                props.outcome.files === 1 ? "1 file" : `${props.outcome.files} files`,
              ])
            : null,
          props.outcome?.note ? h("span", { class: "ui-agmc__note" }, [props.outcome.note]) : null,
        ];
      } else if (props.state === "failed") {
        well = [
          h("span", { class: "ui-agmc__flag", "aria-hidden": "true" }),
          h("span", { class: "ui-agmc__task" }, [props.error ?? "Something went wrong"]),
        ];
      } else if (props.state === "cancelled") {
        well = h("span", { class: "ui-agmc__task ui-agmc__task--quiet" }, [
          `Cancelled after ${formatDuration(elapsedValue ?? 0)}`,
        ]);
      } else {
        well = h("span", { class: "ui-agmc__task ui-agmc__task--quiet" }, ["No task yet"]);
      }

      const steer =
        props.state === "running"
          ? props.onPause
          : props.state === "paused"
            ? props.onResume
            : undefined;
      const controls =
        props.state === "waiting"
          ? props.onDecline || props.onAllow
            ? h("span", { class: "ui-agmc__group" }, [
                props.onDecline
                  ? h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-agmc__btn",
                        onClick: props.onDecline,
                      },
                      { default: () => ["Decline ", h("kbd", {}, ["Esc"])] },
                    )
                  : null,
                props.onAllow
                  ? h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-agmc__btn ui-agmc__btn--go",
                        onClick: props.onAllow,
                      },
                      { default: () => ["Allow ", h("kbd", {}, ["⏎"])] },
                    )
                  : null,
              ])
            : null
          : props.state === "failed" && props.onRetry
            ? h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-agmc__btn ui-agmc__btn--go",
                  onClick: props.onRetry,
                },
                { default: () => [RetryIcon(), " Try again"] },
              )
            : (props.state === "running" || props.state === "paused") && (steer || props.onCancel)
              ? h("span", { class: "ui-agmc__group" }, [
                  steer
                    ? h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-agmc__seg-btn",
                          onClick: steer,
                        },
                        {
                          default: () => [
                            h(
                              Swap,
                              {
                                className: "ui-agmc__morph ui-agmc__seg-label",
                                layerClassName: "ui-agmc__morph-layer",
                                measure: true,
                                value: props.state === "paused" ? "Resume" : "Pause",
                              },
                              {
                                default: () => [
                                  props.state === "paused" ? PlayIcon() : PauseIcon(),
                                  props.state === "paused" ? "Resume" : "Pause",
                                ],
                              },
                            ),
                          ],
                        },
                      )
                    : null,
                  props.onCancel
                    ? h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-agmc__seg-btn",
                          onClick: props.onCancel,
                        },
                        { default: () => [CancelIcon(), " Cancel"] },
                      )
                    : null,
                ])
              : null;

      return h(
        Popover,
        {
          open: openInfo.value !== null,
          onOpenChange: (next: boolean) => {
            if (!next) closeInfo(true);
          },
        },
        {
          default: () => [
            h(
              "div",
              {
                class: cn("ui-agmc", props.className, attrClass as string | undefined),
                "data-status": props.state,
                "data-pointing": litValue ? "" : undefined,
              },
              [
                h(
                  "section",
                  {
                    id: cardId,
                    ref: cardRef,
                    class: "ui-agmc__card",
                    "aria-label": labelValue,
                    tabindex: props.state === "waiting" ? 0 : undefined,
                    onKeydown: onCardKeyDown,
                  },
                  [
                    h("div", { class: "ui-agmc__top" }, [
                      h("span", { class: "ui-agmc__face", "aria-hidden": "true" }, [face]),
                      h("span", { class: "ui-agmc__who" }, [
                        h("span", { class: "ui-agmc__name" }, [props.agent.name]),
                        props.agent.role
                          ? h("span", { class: "ui-agmc__role" }, [props.agent.role])
                          : null,
                      ]),
                      props.cost !== undefined && props.state !== "idle"
                        ? h(
                            "span",
                            {
                              class: "ui-agmc__cost",
                              "data-live": busy.value ? "" : undefined,
                              "aria-label": `Cost so far ${renderCost(props.cost)}`,
                            },
                            [renderCost(props.cost)],
                          )
                        : null,
                      h("span", { class: "ui-agmc__state", "data-status": props.state }, [
                        h("span", { class: "ui-agmc__dot" }),
                        h(
                          Swap,
                          {
                            className: "ui-agmc__roll",
                            layerClassName: "ui-agmc__roll-layer",
                            value: props.state,
                          },
                          { default: () => [STATE_LABEL[props.state]] },
                        ),
                      ]),
                      h(
                        Button,
                        {
                          unstyled: true,
                          ref: (instance: unknown) => {
                            foldRef.value = instanceElement(instance);
                          },
                          type: "button",
                          className: "ui-agmc__fold",
                          "aria-label": "Fold away",
                          title: "Fold away",
                          "aria-expanded": true,
                          "aria-controls": cardId,
                          onClick: () => setFolded(true),
                        },
                        { default: () => [FoldIcon()] },
                      ),
                    ]),
                    h("div", { class: "ui-agmc__well", "data-status": props.state }, [
                      h(
                        Swap,
                        {
                          className: "ui-agmc__roll ui-agmc__well-line",
                          layerClassName: "ui-agmc__roll-layer",
                          value: `${props.state}:${
                            props.state === "waiting"
                              ? (props.ask?.title ?? "")
                              : props.state === "failed"
                                ? (props.error ?? "")
                                : props.state === "finished"
                                  ? (props.outcome?.note ?? "")
                                  : (head.value?.label ?? "")
                          }`,
                        },
                        { default: () => [well] },
                      ),
                      showClock.value
                        ? h(
                            "span",
                            {
                              class: "ui-agmc__clock",
                              "aria-label": `Running for ${formatDuration(elapsedValue ?? 0)}`,
                            },
                            [clockValue],
                          )
                        : null,
                    ]),
                    segments.value.length > 0
                      ? h(
                          "div",
                          {
                            ref: stripRef,
                            class: "ui-agmc__strip-wrap",
                            role: "img",
                            "aria-label": stripLabel.value,
                          },
                          [
                            h("span", { class: "ui-agmc__strip", "aria-hidden": "true" }, [
                              stripSegments.value.map((seg) =>
                                h("span", {
                                  key: seg.id,
                                  class: "ui-agmc__seg",
                                  "data-state": seg.state,
                                  "data-hot": litValue === seg.id ? "" : undefined,
                                  title: `${seg.label} · ${formatSpan(seg.ms)}`,
                                  style: { flexGrow: seg.grow },
                                  onMouseenter: () => focusEntry(seg.id, true),
                                  onMouseleave: () => {
                                    hot.value = null;
                                  },
                                  onClick: () => toggleInfo(seg.id, "bar"),
                                }),
                              ),
                              props.state === "waiting"
                                ? h("span", { class: "ui-agmc__seg", "data-state": "waiting" })
                                : null,
                            ]),
                          ],
                        )
                      : null,
                    rows.value.length > 0
                      ? h(
                          "ol",
                          {
                            ref: stepsRef,
                            class: "ui-agmc__steps",
                            "aria-label": rows.value.length > 3 ? "Finished steps" : undefined,
                            tabindex: rows.value.length > 3 ? 0 : undefined,
                            style: withVars({ "--ui-agmc-shown": Math.min(3, rows.value.length) }),
                            "data-fade-top": fade.value.top ? "" : undefined,
                            "data-fade-bottom": fade.value.bottom ? "" : undefined,
                            onScroll: syncFade,
                            onKeydown: onStepsKeyDown,
                          },
                          [
                            rows.value.map((step) => {
                              const isOpen = openInfo.value?.id === step.id;
                              return h(
                                "li",
                                {
                                  key: step.id,
                                  ref: (element: unknown) => {
                                    if (element instanceof HTMLLIElement)
                                      rowRefs.set(step.id, element);
                                    else rowRefs.delete(step.id);
                                  },
                                  class: "ui-agmc__step",
                                  "data-id": step.id,
                                  "data-state": step.state,
                                  "data-hot": litValue === step.id ? "" : undefined,
                                  onMouseenter: () => focusEntry(step.id),
                                  onMouseleave: () => {
                                    hot.value = null;
                                  },
                                },
                                [
                                  h(
                                    Button,
                                    {
                                      unstyled: true,
                                      ref: (instance: unknown) => {
                                        const element = instanceElement(instance);
                                        if (element) hitRefs.set(step.id, element);
                                        else hitRefs.delete(step.id);
                                      },
                                      type: "button",
                                      className: "ui-agmc__step-hit",
                                      "aria-expanded": isOpen,
                                      "aria-label": `${step.label} – details`,
                                      onClick: () => toggleInfo(step.id, "row"),
                                    },
                                    { default: () => [] },
                                  ),
                                  h(
                                    "span",
                                    { class: "ui-agmc__step-icon", "aria-hidden": "true" },
                                    [step.icon ?? h(KindIcon, { kind: step.kind ?? "think" })],
                                  ),
                                  h("span", { class: "ui-agmc__step-label", title: step.label }, [
                                    step.label,
                                  ]),
                                  h("span", { class: "ui-agmc__step-time" }, [
                                    step.state === "failed"
                                      ? "Failed"
                                      : formatSpan(durationOf(step)),
                                  ]),
                                ],
                              );
                            }),
                          ],
                        )
                      : null,
                    h("div", { class: "ui-agmc__foot" }, [
                      controls
                        ? h(
                            Swap,
                            {
                              className: "ui-agmc__morph ui-agmc__controls",
                              layerClassName: "ui-agmc__morph-layer",
                              measure: true,
                              value: props.state,
                            },
                            { default: () => [controls] },
                          )
                        : null,
                      props.steps.length > 0 && props.state !== "idle"
                        ? h("span", { class: "ui-agmc__where" }, [
                            `${started.value}/${props.steps.length}`,
                          ])
                        : null,
                      props.onOpenLog
                        ? h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-agmc__btn ui-agmc__btn--quiet",
                              onClick: props.onOpenLog,
                            },
                            { default: () => ["Log", ArrowIcon()] },
                          )
                        : null,
                    ]),
                    open
                      ? h(
                          PopoverContent,
                          {
                            unstyled: true,
                            inline: true,
                            className: "ui-agmc__info",
                            role: "dialog",
                            "aria-label": open.label,
                            "data-state": open.state,
                            style:
                              infoTop.value === undefined
                                ? undefined
                                : { top: `${infoTop.value}px` },
                          },
                          {
                            default: () => [
                              h("div", { class: "ui-agmc__info-head" }, [
                                h("span", { class: "ui-agmc__tile", "aria-hidden": "true" }, [
                                  open.icon ?? h(KindIcon, { kind: open.kind ?? "think" }),
                                ]),
                                h("span", { class: "ui-agmc__info-title" }, [
                                  h("span", { class: "ui-agmc__info-label" }, [open.label]),
                                  h("span", { class: "ui-agmc__info-sub" }, [
                                    open.tool ?? KIND_LABEL[open.kind ?? "think"],
                                  ]),
                                ]),
                                h(
                                  Button,
                                  {
                                    unstyled: true,
                                    ref: (instance: unknown) => {
                                      closeRef.value = instanceElement(instance);
                                    },
                                    type: "button",
                                    className: "ui-agmc__info-close",
                                    "aria-label": "Close",
                                    onClick: () => closeInfo(true),
                                  },
                                  { default: () => [CloseIcon()] },
                                ),
                              ]),
                              h("dl", { class: "ui-agmc__info-facts" }, [
                                h("div", {}, [
                                  h("dt", {}, ["Started"]),
                                  h("dd", {}, [`+${formatClock(startedOf(open))}`]),
                                ]),
                                h("div", {}, [
                                  h("dt", {}, ["Took"]),
                                  h("dd", {}, [formatSpan(durationOf(open))]),
                                ]),
                                h("div", {}, [
                                  h("dt", {}, ["Share"]),
                                  h("dd", {}, [
                                    `${Math.max(1, Math.round((Math.max(durationOf(open), 1) / totalDuration()) * 100))}%`,
                                  ]),
                                ]),
                                h("div", {}, [
                                  h("dt", {}, ["State"]),
                                  h("dd", { "data-state": open.state }, [
                                    open.state === "running"
                                      ? "Running"
                                      : open.state === "failed"
                                        ? "Failed"
                                        : "Done",
                                  ]),
                                ]),
                              ]),
                              open.detail
                                ? h("p", { class: "ui-agmc__info-detail" }, [open.detail])
                                : null,
                              open.output
                                ? h("code", { class: "ui-agmc__info-output", title: open.output }, [
                                    open.output,
                                  ])
                                : null,
                            ],
                          },
                        )
                      : null,
                  ],
                ),
              ],
            ),
          ],
        },
      );

      function totalDuration(): number {
        return nonQueued.value.reduce((sum, step) => sum + Math.max(durationOf(step), 1), 0);
      }
    };
  },
});

function instanceElement(node: unknown): HTMLElement | null {
  if (!node) return null;
  if (node instanceof Element) return node as HTMLElement;
  if (typeof node !== "object") return null;
  const el = Reflect.get(node, "$el");
  return el instanceof HTMLElement ? el : null;
}
