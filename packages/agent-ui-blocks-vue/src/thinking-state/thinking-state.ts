import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/thinking-state/thinking-state.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface ThinkingSource {
  label: string;
  href?: string;
  tooltip?: string;
  icon?: VNodeChild;
}

export interface ThinkingStep {
  kind?: "step";
  label: string;
}

export interface ThinkingSearchStep {
  kind: "search";
  label: string;
  /** Label shown while this step is the active one */
  activeLabel?: string;
  sources: ThinkingSource[];
  /** Sources behind the "+N more" chip */
  moreSources?: ThinkingSource[];
}

export type ThinkingEntry = ThinkingStep | ThinkingSearchStep;

export interface ThinkingStateProps {
  steps: ThinkingEntry[];
  doneLabel?: string;
  /** How long each step stays, in ms */
  stepMs?: number;
  /** Starts over a few seconds after finishing */
  loop?: boolean;
  /** Folds the list away when the work finishes */
  collapseOnDone?: boolean;
  onDone?: (seconds: number) => void;
  className?: string;
}

const STEP_DELAY = 160;
const MAX_SHOWN = 12;
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const GLOBE_PATHS = [
  "M22 12A10 10 0 1 0 12 22",
  "M20 5.7c-.93.07-2.13.43-2.96 1.5-1.5 1.94-3 2.1-4 1.46-1.5-.97-.24-2.54-2-3.4-1.15-.56-1.31-2.07-.67-3.26",
  "M2 11c.76.66 1.83 1.27 3.09 1.27 2.6 0 3.12.5 3.12 2.48s0 1.99.52 3.48c.34.97.46 1.94-.22 2.77",
  "m19.9 19.93 2.1 2.07m-.89-4.95a4.05 4.05 0 1 1-8.11 0 4.05 4.05 0 0 1 8.11 0Z",
];

function durationLabel(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

const Timer = defineComponent({
  name: "Timer",
  props: { since: { type: Number, required: true } },
  setup(props) {
    const now = shallowRef(Date.now());
    let timer: ReturnType<typeof setInterval> | undefined;
    onMounted(() => {
      timer = setInterval(() => {
        now.value = Date.now();
      }, 250);
    });
    onUnmounted(() => clearInterval(timer));
    return () => durationLabel((now.value - props.since) / 1000);
  },
});

function sourcesOf(value: unknown): ThinkingSource[] {
  return Array.isArray(value)
    ? value
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => ({
          ...(entry as ThinkingSource),
          label: String((entry as ThinkingSource).label ?? ""),
        }))
    : [];
}

type Normalized =
  | { kind: "step"; label: string }
  | {
      kind: "search";
      label: string;
      activeLabel?: string;
      sources: ThinkingSource[];
      moreSources: ThinkingSource[];
    };

function normalize(steps: ThinkingEntry[]): Normalized[] {
  return Array.isArray(steps)
    ? steps
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) =>
          entry.kind === "search"
            ? {
                ...entry,
                label: String(entry.label ?? ""),
                sources: sourcesOf(entry.sources),
                moreSources: sourcesOf(entry.moreSources),
              }
            : { kind: "step" as const, label: String(entry.label ?? "") },
        )
    : [];
}

const SourceChip = defineComponent({
  name: "SourceChip",
  props: {
    source: { type: Object as PropType<ThinkingSource>, required: true },
    delay: { type: Number, required: true },
  },
  setup(props) {
    return () => {
      const tip = props.source.tooltip ?? props.source.href?.replace(/^https?:\/\//, "");
      const content = [
        props.source.icon
          ? h(
              "span",
              {
                className: "ui-thinkc__favicon",
                onError: (event: Event) => {
                  (event.currentTarget as HTMLElement).style.display = "none";
                },
              },
              props.source.icon,
            )
          : null,
        h(
          "span",
          {
            className: "ui-thinkc__source-label",
            dir: "auto",
            title: tip ? undefined : props.source.label,
          },
          props.source.label,
        ),
        tip ? h("span", { className: "ui-thinkc__tip", "aria-hidden": "true" }, tip) : null,
      ];
      const partProps = {
        className: "ui-thinkc__source",
        "data-count": !props.source.icon ? "true" : undefined,
        style: { animationDelay: `${props.delay}ms` },
      };
      return props.source.href
        ? h(
            "a",
            { ...partProps, href: props.source.href, target: "_blank", rel: "noreferrer" },
            content,
          )
        : h("span", partProps, content);
    };
  },
});

export const ThinkingState = defineComponent({
  name: "ThinkingState",
  inheritAttrs: false,
  props: {
    steps: { type: Array as PropType<ThinkingEntry[]>, required: true },
    doneLabel: { type: String, default: "Finished thinking" },
    stepMs: { type: Number, default: 1300 },
    loop: { type: Boolean, default: false },
    collapseOnDone: { type: Boolean, default: false },
    onDone: { type: Function as PropType<(seconds: number) => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const normalized = computed(() => normalize(props.steps));
    const pace = computed(() =>
      Number.isFinite(props.stepMs) && props.stepMs >= 0 ? props.stepMs : 1300,
    );
    const round = shallowRef(0);
    const shown = shallowRef(Math.min(1, normalized.value.length));
    const done = shallowRef(false);
    const seconds = shallowRef(0);
    const startedAt = shallowRef(Date.now());
    const open = shallowRef(true);
    const more = shallowRef<Set<number>>(new Set());
    const started = { current: false };

    watch(
      [round, normalized, pace, () => props.loop, () => props.onDone],
      (_values, _previous, onCleanup) => {
        const begin = Date.now();
        startedAt.value = begin;
        shown.value = Math.min(1, normalized.value.length);
        done.value = false;
        seconds.value = 0;
        open.value = true;
        more.value = new Set();
        const timers: Array<ReturnType<typeof setTimeout>> = [];
        let wait = 0;
        normalized.value.forEach((entry, index) => {
          if (index > 0)
            timers.push(
              setTimeout(() => {
                shown.value = index + 1;
              }, wait),
            );
          wait +=
            pace.value +
            (entry.kind === "search"
              ? (Math.min(entry.sources.length, MAX_SHOWN) + 1) * STEP_DELAY
              : 0);
        });
        timers.push(
          setTimeout(() => {
            const spent = Math.max(1, Math.round((Date.now() - begin) / 1000));
            seconds.value = spent;
            done.value = true;
            if (props.collapseOnDone) open.value = false;
            props.onDone?.(spent);
          }, wait),
        );
        if (props.loop) {
          timers.push(
            setTimeout(() => {
              if (!started.current) round.value += 1;
            }, wait + 4000),
          );
        }
        onCleanup(() => {
          for (const timer of timers) clearTimeout(timer);
        });
      },
      { immediate: true, flush: "post" },
    );

    const active = computed(() => (done.value ? -1 : shown.value - 1));

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-thinkc", props.className, attrClass as string | undefined);
      const rootProps = {
        ...rest,
        key: round.value,
        className: classValue,
        "data-done": done.value || undefined,
      };
      return h("div", rootProps, [
        h(
          Button,
          {
            unstyled: true,
            type: "button",
            className: "ui-thinkc__head",
            "aria-expanded": open.value,
            onClick: () => {
              open.value = !open.value;
            },
          },
          {
            default: () => [
              h(
                "span",
                { className: "ui-thinkc__mark", "aria-hidden": "true" },
                Array.from({ length: 9 }, (_, pixel) =>
                  h("i", {
                    key: pixel,
                    style: { animationDelay: `${MARK_DELAYS[pixel]}ms` },
                  }),
                ),
              ),
              h(
                "span",
                { className: "ui-thinkc__title", key: done.value ? "done" : "busy" },
                done.value
                  ? `Worked for ${durationLabel(seconds.value)}`
                  : [
                      h(
                        "span",
                        { className: "ui-thinkc__shimmer", "data-text": "Thinking" },
                        "Thinking",
                      ),
                      h("span", { className: "ui-thinkc__time" }, [
                        h(Timer, { since: startedAt.value }),
                      ]),
                    ],
              ),
              h("span", { className: "ui-thinkc__chevron", "aria-hidden": "true" }, [
                h("svg", { viewBox: "0 0 16 16" }, [h("path", { d: "M4.5 6.25 8 9.75l3.5-3.5" })]),
              ]),
            ],
          },
        ),
        h("div", { className: "ui-thinkc__body", "data-open": open.value }, [
          h("div", { className: "ui-thinkc__clip" }, [
            h("ol", { className: "ui-thinkc__list", "aria-live": "polite" }, [
              ...normalized.value.slice(0, shown.value).map((entry, at) => {
                const isActive = at === active.value;
                const label =
                  entry.kind === "search" && isActive
                    ? (entry.activeLabel ?? "Searching")
                    : entry.label;
                return h(
                  "li",
                  {
                    className: "ui-thinkc__item",
                    "data-kind": entry.kind,
                    "data-active": isActive || undefined,
                    key: at,
                  },
                  [
                    h("span", { className: "ui-thinkc__node", "aria-hidden": "true" }, [
                      entry.kind === "search"
                        ? h(
                            "svg",
                            { viewBox: "0 0 24 24", class: "ui-thinkc__globe" },
                            GLOBE_PATHS.map((d) => h("path", { d, key: d })),
                          )
                        : h("span", { className: "ui-thinkc__dot" }),
                    ]),
                    h("div", { className: "ui-thinkc__content" }, [
                      h(
                        "span",
                        {
                          className: isActive
                            ? "ui-thinkc__label ui-thinkc__shimmer"
                            : "ui-thinkc__label",
                          "data-text": label,
                          dir: "auto",
                        },
                        label,
                      ),
                      entry.kind === "search"
                        ? h("div", { className: "ui-thinkc__sources" }, [
                            ...[
                              ...entry.sources,
                              ...(more.value.has(at) ? (entry.moreSources ?? []) : []),
                            ].map((source, index) =>
                              h(SourceChip, {
                                source,
                                delay:
                                  index < entry.sources.length
                                    ? 120 + Math.min(index, MAX_SHOWN) * STEP_DELAY
                                    : Math.min(index - entry.sources.length, MAX_SHOWN) * 70,
                                key: source.label + index,
                              }),
                            ),
                            entry.moreSources?.length
                              ? h(
                                  Button,
                                  {
                                    unstyled: true,
                                    type: "button",
                                    className: "ui-thinkc__source ui-thinkc__more",
                                    "aria-expanded": more.value.has(at),
                                    style: {
                                      animationDelay: `${
                                        120 + Math.min(entry.sources.length, MAX_SHOWN) * STEP_DELAY
                                      }ms`,
                                    },
                                    onClick: () => {
                                      started.current = true;
                                      const next = new Set(more.value);
                                      if (next.has(at)) next.delete(at);
                                      else next.add(at);
                                      more.value = next;
                                    },
                                    key: at,
                                  },
                                  {
                                    default: () =>
                                      more.value.has(at)
                                        ? "Show less"
                                        : `+${entry.moreSources!.length.toLocaleString("en-US")} more`,
                                  },
                                )
                              : null,
                          ])
                        : null,
                    ]),
                  ],
                );
              }),
              done.value
                ? h("li", { className: "ui-thinkc__item", "data-kind": "done" }, [
                    h("span", { className: "ui-thinkc__node", "aria-hidden": "true" }, [
                      h("svg", { viewBox: "0 0 16 16", class: "ui-thinkc__check" }, [
                        h("circle", { cx: "8", cy: "8", r: "6.5" }),
                        h("path", { d: "M5.4 8.3l1.75 1.75L10.7 6.4" }),
                      ]),
                    ]),
                    h("div", { className: "ui-thinkc__content" }, [
                      h("span", { className: "ui-thinkc__label", dir: "auto" }, props.doneLabel),
                    ]),
                  ])
                : null,
            ]),
          ]),
        ]),
      ]);
    };
  },
});
