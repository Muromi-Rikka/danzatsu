import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/reasoning-summary/reasoning-summary.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface ReasonStep {
  id: string;
  kind: string;
  label: string;
  model?: string;
  ms?: number;
  running?: boolean;
}

export type ReasonEffort = "low" | "medium" | "high" | "max";

export interface ReasonModel {
  id: string;
  name: string;
  logo?: VNode | string | number | null;
  effort?: ReasonEffort;
  role?: string;
  provider?: string;
  tokens?: { input?: number; output?: number };
  cost?: number;
  note?: string;
}

export interface ReasonSource {
  id?: string;
  name: string;
  detail?: string;
  href?: string;
  logo?: VNode | string | number | null;
}

export interface ReasonKind {
  label: string;
  color: string;
  icon?: VNode | string | number | null;
}

export interface ReasoningSummaryProps {
  steps: ReasonStep[];
  models?: ReasonModel[];
  sources?: ReasonSource[];
  sourceCount?: number;
  running?: boolean;
  estimate?: number;
  kinds?: Record<string, ReasonKind>;
  agent?: { id: string; color?: string };
  defaultOpen?: boolean;
  className?: string;
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  "stroke-width": 1.8,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
} as const;

const icon =
  (path: string): (() => VNode) =>
  () =>
    h("svg", { width: 14, height: 14, viewBox: "0 0 24 24", ...stroke, "aria-hidden": "true" }, [
      h("path", { d: path }),
    ]);

type BuiltInKind = ReasonKind & { glyph?: () => VNode };

const BUILT_IN: Record<string, BuiltInKind> = {
  search: {
    label: "Search",
    color: "var(--dz-red, #f04438)",
    glyph: icon("M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z"),
  },
  analyze: {
    label: "Analyze",
    color: "var(--dz-amber, #e8b000)",
    glyph: icon("M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6"),
  },
  code: {
    label: "Code",
    color: "var(--dz-green, #5fc88a)",
    glyph: icon("M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16"),
  },
  test: {
    label: "Test",
    color: "var(--dz-blue, #0190fe)",
    glyph: icon(
      "M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10",
    ),
  },
  plan: {
    label: "Plan",
    color: "var(--dz-purple, #a651f0)",
    glyph: icon("M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"),
  },
  read: {
    label: "Read",
    color: "var(--dz-teal, #13b3a0)",
    glyph: icon(
      "M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14",
    ),
  },
  write: {
    label: "Write",
    color: "var(--dz-cyan, #14b3f0)",
    glyph: icon(
      "M15.2 5.3 18.7 8.8M4 20l1-4.5L16.1 4.4a2.5 2.5 0 0 1 3.5 3.5L8.5 19 4 20ZM13 20h7",
    ),
  },
  check: {
    label: "Check",
    color: "var(--dz-pink, #ee3e9e)",
    glyph: icon("M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"),
  },
};

const UNKNOWN: ReasonKind = { label: "Working", color: "#8a8a8a" };
const EFFORT: Record<ReasonEffort, number> = { low: 1, medium: 2, high: 3, max: 4 };
const NO_MODELS: ReasonModel[] = [];
const NO_SOURCES: ReasonSource[] = [];
const PIXEL_SLOTS = ["px0", "px1", "px2", "px3", "px4", "px5", "px6", "px7", "px8"];

/** Tenths under ten seconds, whole seconds under a minute, then minutes and hours. */
const spanText = (ms: number): string => {
  const total = Math.max(0, Number.isFinite(ms) ? ms : 0) / 1_000;
  if (total < 60) return `${total < 10 ? total.toFixed(1) : Math.round(total)}s`;
  const minutes = Math.floor(total / 60);
  return minutes < 60
    ? `${minutes}m ${String(Math.round(total % 60)).padStart(2, "0")}s`
    : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
};

const countText = (value: number): string | null =>
  !Number.isFinite(value)
    ? null
    : value >= 1_000_000
      ? `${(value / 1_000_000).toFixed(1)}M`
      : value >= 1_000
        ? `${(value / 1_000).toFixed(1)}k`
        : String(Math.round(value));

/** Deterministic 3×3 pixel mark for an agent id, lit in a diagonal wave. */
function pixelsOf(id: string): boolean[] {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const cell = (hash >> (attempt % 26)) & 63;
    const bits = [0, 1, 2].flatMap((column) => {
      const bit = (cell >> (column * 2)) & 1;
      return [bit, (cell >> (column * 2 + 1)) & 1, bit];
    });
    if (bits.filter(Boolean).length >= 5) return bits.map(Boolean);
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [true, false, true, false, true, false, true, false, true];
}

export const ReasoningSummary = defineComponent({
  name: "ReasoningSummary",
  inheritAttrs: false,
  props: {
    steps: { type: Array as PropType<ReasonStep[]>, required: true },
    models: { type: Array as PropType<ReasonModel[]>, default: () => NO_MODELS },
    sources: { type: Array as PropType<ReasonSource[]>, default: () => NO_SOURCES },
    sourceCount: { type: Number, default: undefined },
    running: { type: Boolean, default: false },
    estimate: { type: Number, default: undefined },
    kinds: { type: Object as PropType<Record<string, ReasonKind>>, default: undefined },
    agent: { type: Object as PropType<{ id: string; color?: string }>, default: undefined },
    defaultOpen: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId();
    const stepsId = `${uid}-steps`;
    const sourcesId = `${uid}-sources`;
    const clock = shallowRef(Date.now());
    const starts = shallowRef<Record<string, number>>({});
    const known = shallowRef(new Set(props.steps.map((step) => step.id)));
    const note = shallowRef("");
    const kindFocus = shallowRef<string | null>(null);
    const stepFocus = shallowRef<string | null>(null);
    const kindTab = shallowRef<string | null>(null);
    const modelTab = shallowRef<string | null>(null);
    const modelFocus = shallowRef<string | null>(null);
    const openModel = shallowRef<string | null>(null);
    const openSteps = shallowRef(props.defaultOpen);
    const openSources = shallowRef(false);
    const growHeight = shallowRef<number | null>(null);
    const growRef = shallowRef<HTMLElement | null>(null);
    let lastToggle: HTMLElement | null = null;
    const still =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const counting = computed(() => props.running || props.steps.some((step) => step.running));
    const liveStep = computed(() =>
      props.steps.some((step) => step.running && step.ms === undefined),
    );

    let clockFrame = 0;
    watch(
      liveStep,
      (live, _old, onCleanup) => {
        if (!live) return;
        const tick = () => {
          clock.value = Date.now();
          clockFrame = requestAnimationFrame(tick);
        };
        clockFrame = requestAnimationFrame(tick);
        onCleanup(() => cancelAnimationFrame(clockFrame));
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [liveStep, () => props.steps],
      () => {
        if (!liveStep.value) return;
        const now = Date.now();
        let changed = false;
        const next = { ...starts.value };
        for (const step of props.steps) {
          if (step.running && step.ms === undefined && next[step.id] === undefined) {
            next[step.id] = now;
            changed = true;
          }
        }
        if (changed) starts.value = next;
      },
      { immediate: true, flush: "post" },
    );

    watch(
      () => props.steps,
      (_value, _old, onCleanup) => {
        const timer = window.setTimeout(() => {
          known.value = new Set(props.steps.map((step) => step.id));
        }, 700);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    onMounted(() => {
      const node = growRef.value;
      if (!node) return;
      const measure = () => {
        growHeight.value = node.getBoundingClientRect().height;
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      onScopeDispose(() => observer.disconnect());
    });

    watch(
      [openModel, openSteps, openSources],
      (_value, _old, onCleanup) => {
        if (openModel.value === null && !openSteps.value && !openSources.value) return;
        const close = (event: KeyboardEvent) => {
          if (event.key !== "Escape") return;
          openModel.value = null;
          openSteps.value = false;
          openSources.value = false;
          lastToggle?.focus();
        };
        document.addEventListener("keydown", close);
        onCleanup(() => document.removeEventListener("keydown", close));
      },
      { immediate: true, flush: "post" },
    );

    const dictionary = computed(() => {
      const merged: Record<string, BuiltInKind> = { ...BUILT_IN };
      for (const [key, value] of Object.entries(props.kinds ?? {})) {
        merged[key] = value;
      }
      return merged;
    });

    const kindOf = (kind: string): BuiltInKind =>
      dictionary.value[kind] ?? {
        color: UNKNOWN.color,
        label: kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : UNKNOWN.label,
      };

    const kindGlyph = (kind: string) => {
      const info = kindOf(kind);
      return info.glyph?.() ?? info.icon ?? h("i");
    };

    const timeOf = (step: ReasonStep): number => {
      if (typeof step.ms === "number" && Number.isFinite(step.ms)) return Math.max(0, step.ms);
      if (step.running) return Math.max(0, clock.value - (starts.value[step.id] ?? clock.value));
      return 0;
    };

    const kindTimes = computed(() => {
      const perKind = new Map<string, number>();
      for (const step of props.steps) {
        perKind.set(step.kind, (perKind.get(step.kind) ?? 0) + timeOf(step));
      }
      const total = props.steps.reduce((sum, step) => sum + timeOf(step), 0);
      return { perKind, total, kindOrder: [...perKind.keys()] };
    });

    const brightest = computed(
      () =>
        [...kindTimes.value.perKind.entries()].toSorted(
          (left, right) => right[1] - left[1],
        )[0]?.[0],
    );

    const stepsOfModel = (id: string) => props.steps.filter((step) => step.model === id);
    const timeOfModel = (id: string) =>
      stepsOfModel(id).reduce((sum, step) => sum + timeOf(step), 0);
    const dominantKind = (id: string) => {
      const own = stepsOfModel(id);
      if (own.length === 0) return brightest.value;
      const tally = new Map<string, number>();
      for (const step of own) tally.set(step.kind, (tally.get(step.kind) ?? 0) + timeOf(step));
      return [...tally.entries()].toSorted((left, right) => right[1] - left[1])[0]?.[0];
    };
    const fill = computed(() =>
      Math.max(
        kindTimes.value.total,
        props.estimate !== undefined && Number.isFinite(props.estimate) ? props.estimate : 0,
        counting.value ? kindTimes.value.total / 0.82 : 0,
        1,
      ),
    );
    const rest = computed(() => fill.value - kindTimes.value.total);

    const sourceTotal = computed(() =>
      props.sourceCount !== undefined && Number.isFinite(props.sourceCount)
        ? Math.max(0, Math.round(props.sourceCount))
        : props.sources.length,
    );
    const pixels = computed(() => pixelsOf(props.agent?.id ?? "agent"));

    let wasRunning = counting.value;
    const noteText = () =>
      counting.value
        ? ""
        : `Reasoned for ${spanText(kindTimes.value.total)}, ${props.steps.length} steps`;
    watch(
      counting,
      (value) => {
        if (wasRunning && !value) note.value = noteText();
        wasRunning = value;
      },
      { immediate: true, flush: "post" },
    );

    const kindTabStop = computed(() => kindTab.value ?? kindTimes.value.kindOrder[0] ?? null);
    const modelTabStop = computed(() => modelTab.value ?? props.models[0]?.id ?? null);
    const barLabel = computed(() =>
      kindTimes.value.kindOrder
        .map((kind) => `${kindOf(kind).label} ${spanText(kindTimes.value.perKind.get(kind) ?? 0)}`)
        .join(", "),
    );

    const selected = (step: ReasonStep): boolean =>
      kindFocus.value === null && modelFocus.value === null && stepFocus.value === null
        ? true
        : (kindFocus.value !== null && step.kind === kindFocus.value) ||
          (modelFocus.value !== null && step.model === modelFocus.value) ||
          (stepFocus.value !== null && step.id === stepFocus.value);

    const dimOfKind = (kind: string) => {
      if (kindFocus.value !== null) return kindFocus.value !== kind;
      if (modelFocus.value !== null)
        return !props.steps.some((step) => step.model === modelFocus.value && step.kind === kind);
      if (stepFocus.value !== null)
        return !props.steps.some((step) => step.id === stepFocus.value && step.kind === kind);
      return false;
    };

    const dimOfModel = (id: string) => {
      if (openModel.value === id) return false;
      if (modelFocus.value !== null) return modelFocus.value !== id;
      if (kindFocus.value !== null)
        return !props.steps.some((step) => step.model === id && step.kind === kindFocus.value);
      if (stepFocus.value !== null)
        return !props.steps.some((step) => step.model === id && step.id === stepFocus.value);
      return false;
    };

    const walkKinds = (event: KeyboardEvent) => {
      const kindOrder = kindTimes.value.kindOrder;
      if (kindOrder.length === 0) return;
      const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const index = kindTabStop.value === null ? -1 : kindOrder.indexOf(kindTabStop.value);
      const delta =
        event.key === "ArrowRight"
          ? 1
          : event.key === "ArrowLeft"
            ? -1
            : event.key === "ArrowDown"
              ? 2
              : event.key === "ArrowUp"
                ? -2
                : 0;
      const nextIndex =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? kindOrder.length - 1
            : Math.max(0, Math.min(kindOrder.length - 1, index + delta));
      const next = kindOrder[nextIndex] ?? null;
      if (next === null) return;
      kindTab.value = next;
      kindFocus.value = next;
      (event.currentTarget as HTMLElement)
        .querySelector<HTMLElement>(`[data-kind="${CSS.escape(next)}"]`)
        ?.focus();
    };

    const walkModels = (event: KeyboardEvent) => {
      if (props.models.length === 0) return;
      const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const index = props.models.findIndex((entry) => entry.id === modelTabStop.value);
      const forward =
        event.key === "ArrowDown" || event.key === "ArrowRight"
          ? 1
          : event.key === "ArrowUp" || event.key === "ArrowLeft"
            ? -1
            : 0;
      const nextIndex =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? props.models.length - 1
            : Math.max(0, Math.min(props.models.length - 1, index + forward));
      const next = props.models[nextIndex];
      if (!next) return;
      modelTab.value = next.id;
      modelFocus.value = next.id;
      (event.currentTarget as HTMLElement)
        .querySelector<HTMLElement>(`[data-model="${CSS.escape(next.id)}"]`)
        ?.focus();
    };

    return () => {
      const { class: attrClass, ...restAttrs } = attrs;
      const currentCounting = counting.value;
      const currentTotal = kindTimes.value.total;
      const currentKindOrder = kindTimes.value.kindOrder;
      const currentPerKind = kindTimes.value.perKind;
      const currentKindTab = kindTabStop.value;
      const currentModelTab = modelTabStop.value;

      const kindsChildren =
        currentKindOrder.length > 0
          ? h(
              "ul",
              {
                class: "ui-rsc__kinds",
                "aria-label": "Time per kind",
                onKeydown: walkKinds,
                onPointerleave: () => {
                  kindFocus.value = null;
                },
              },
              currentKindOrder.map((kind) => {
                const info = kindOf(kind);
                return h("li", { key: kind }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-rsc__kind",
                      "data-kind": kind,
                      "data-hover": kindFocus.value === kind ? "" : undefined,
                      "data-dim": dimOfKind(kind) ? "" : undefined,
                      tabindex: kind === currentKindTab ? 0 : -1,
                      "aria-pressed": kindFocus.value === kind,
                      onPointerenter: () => {
                        kindFocus.value = kind;
                      },
                      onFocus: () => {
                        kindFocus.value = kind;
                      },
                      onBlur: () => {
                        kindFocus.value = null;
                      },
                      onClick: () => {
                        kindFocus.value = kindFocus.value === kind ? null : kind;
                      },
                      style: withVars({ "--ui-rsc-k": info.color }),
                    },
                    [
                      h("span", { class: "ui-rsc__icon", "aria-hidden": "true" }, [
                        kindGlyph(kind),
                      ]),
                      h("span", { class: "ui-rsc__kind-name" }, info.label),
                      h(
                        "span",
                        { class: "ui-rsc__kind-time" },
                        spanText(currentPerKind.get(kind) ?? 0),
                      ),
                    ],
                  ),
                ]);
              }),
            )
          : null;

      const modelChildren =
        props.models.length > 0
          ? h(
              "ul",
              {
                class: "ui-rsc__block ui-rsc__models",
                "aria-label": "Models",
                onKeydown: walkModels,
              },
              props.models.map((entry) => {
                const effort = entry.effort ?? "medium";
                const own = stepsOfModel(entry.id);
                const kind = dominantKind(entry.id);
                const colour = kind === undefined ? undefined : kindOf(kind).color;
                const isRunning = own.some((step) => step.running);
                const open = openModel.value === entry.id;
                const moreId = `${uid}-${entry.id}`;
                const selecting =
                  kindFocus.value !== null || modelFocus.value !== null || stepFocus.value !== null;
                const lit = open || (selecting && own.some(selected));
                const tokenTotal = (entry.tokens?.input ?? 0) + (entry.tokens?.output ?? 0);
                const facts = [
                  entry.provider,
                  `${own.length} ${own.length === 1 ? "step" : "steps"}`,
                  tokenTotal > 0
                    ? `${countText(tokenTotal)} ${tokenTotal === 1 ? "token" : "tokens"}`
                    : null,
                  entry.cost !== undefined && Number.isFinite(entry.cost)
                    ? `$${entry.cost < 0.01 ? entry.cost.toFixed(3) : entry.cost.toFixed(2)}`
                    : null,
                ].filter((fact): fact is string => fact !== undefined && fact !== null);
                return h(
                  "li",
                  {
                    key: entry.id,
                    class: "ui-rsc__model",
                    "data-on": isRunning ? "" : undefined,
                    "data-lit": lit ? "" : undefined,
                    "data-dim": dimOfModel(entry.id) ? "" : undefined,
                    style: colour === undefined ? undefined : withVars({ "--ui-rsc-k": colour }),
                    onPointerenter: () => {
                      modelFocus.value = entry.id;
                    },
                    onPointerleave: () => {
                      modelFocus.value = null;
                    },
                  },
                  [
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-rsc__model-btn",
                        "data-model": entry.id,
                        tabindex: entry.id === currentModelTab ? 0 : -1,
                        "aria-expanded": open,
                        "aria-controls": moreId,
                        "aria-label": `${entry.name}${entry.role ? `, ${entry.role}` : ""}, ${spanText(timeOfModel(entry.id))}${entry.effort ? `, ${entry.effort} effort` : ""}`,
                        onFocus: () => {
                          modelFocus.value = entry.id;
                        },
                        onBlur: () => {
                          modelFocus.value = null;
                        },
                        onClick: (event: MouseEvent) => {
                          lastToggle = event.currentTarget as HTMLElement;
                          openModel.value = open ? null : entry.id;
                        },
                      },
                      [
                        h("span", { class: "ui-rsc__logo", "aria-hidden": "true" }, [
                          entry.logo ?? h("b", {}, entry.name.slice(0, 1)),
                        ]),
                        h(
                          "span",
                          { class: "ui-rsc__model-name", dir: "auto", title: entry.name },
                          entry.name,
                        ),
                        h("span", { class: "ui-rsc__effort", "aria-hidden": "true" }, [
                          [1, 2, 3, 4].map((level) =>
                            h("i", {
                              key: level,
                              "data-on": level <= EFFORT[effort] ? "" : undefined,
                              style: { height: `${4.5 + (level - 1) * 1.5}px` },
                            }),
                          ),
                        ]),
                        h("span", { class: "ui-rsc__role", dir: "auto", title: entry.role }, [
                          isRunning
                            ? h("span", { class: "ui-rsc__live" }, entry.role)
                            : h("span", {}, entry.role),
                        ]),
                        h("b", { class: "ui-rsc__mtime" }, spanText(timeOfModel(entry.id))),
                      ],
                    ),
                    h(
                      "div",
                      { class: "ui-rsc__more", id: moreId, "data-open": open ? "" : undefined },
                      [
                        h("div", { class: "ui-rsc__more-in" }, [
                          open
                            ? h("div", { class: "ui-rsc__md" }, [
                                own.length > 0
                                  ? h(
                                      "div",
                                      { class: "ui-rsc__md-bar", "aria-hidden": "true" },
                                      own.map((step) =>
                                        h("i", {
                                          key: step.id,
                                          style: withVars({
                                            "--ui-rsc-k": kindOf(step.kind).color,
                                            flexGrow: Math.max(1, timeOf(step)),
                                          }),
                                        }),
                                      ),
                                    )
                                  : null,
                                h(
                                  "p",
                                  { class: "ui-rsc__md-facts" },
                                  facts.map((fact) => h("span", { key: fact }, fact)),
                                ),
                                entry.note
                                  ? h("p", { class: "ui-rsc__md-note" }, entry.note)
                                  : null,
                              ])
                            : null,
                        ]),
                      ],
                    ),
                  ],
                );
              }),
            )
          : null;

      const footChildren: VNodeChild[] = [];
      if (sourceTotal.value > 0) {
        footChildren.push(
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-rsc__sources",
              disabled: props.sources.length === 0,
              "aria-expanded": openSources.value,
              "aria-controls": sourcesId,
              onClick: () => {
                if (props.sources.length === 0) return;
                lastToggle = null;
                openSources.value = !openSources.value;
              },
            },
            [
              h("span", { class: "ui-rsc__stack", "aria-hidden": "true" }, [
                props.sources.slice(0, 4).map((source, index) =>
                  h(
                    "span",
                    {
                      class: "ui-rsc__src",
                      title: source.name,
                      key: source.id ?? `${source.name}-${index}`,
                    },
                    [source.logo ?? h("b", {}, source.name.slice(0, 1))],
                  ),
                ),
              ]),
              h("span", {}, [
                `Searched ${sourceTotal.value.toLocaleString("en-US")} `,
                sourceTotal.value === 1 ? "source" : "sources",
              ]),
            ],
          ),
        );
      } else {
        footChildren.push(h("span", { class: "ui-rsc__sources ui-rsc__muted" }, "No sources"));
      }
      if (props.steps.length > 0) {
        footChildren.push(
          h(
            Button,
            {
              unstyled: true,
              type: "button",
              className: "ui-rsc__toggle",
              "aria-label": "Steps",
              title: "Steps",
              "aria-expanded": openSteps.value,
              "aria-controls": stepsId,
              onClick: (event: MouseEvent) => {
                lastToggle = event.currentTarget as HTMLElement;
                openSteps.value = !openSteps.value;
              },
            },
            [
              h(
                "svg",
                { width: 16, height: 16, viewBox: "0 0 24 24", ...stroke, "aria-hidden": "true" },
                [h("path", { d: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" })],
              ),
            ],
          ),
        );
      }

      const stepsList = h(
        "ol",
        { class: "ui-rsc__steps", "aria-label": "Steps" },
        props.steps.map((step) =>
          h(
            "li",
            {
              key: step.id,
              class: "ui-rsc__step",
              "data-running": step.running ? "" : undefined,
              style: withVars({ "--ui-rsc-k": kindOf(step.kind).color }),
            },
            [
              h("span", { class: "ui-rsc__icon", "aria-hidden": "true" }, [kindGlyph(step.kind)]),
              h("span", { class: "ui-rsc__step-label", dir: "auto", title: step.label }, [
                step.running
                  ? h("span", { class: "ui-rsc__live" }, step.label)
                  : h("span", {}, step.label),
              ]),
              step.model
                ? h(
                    "span",
                    {
                      class: "ui-rsc__step-model",
                      title:
                        props.models.find((entry) => entry.id === step.model)?.name ?? step.model,
                    },
                    [props.models.find((entry) => entry.id === step.model)?.logo],
                  )
                : null,
              h("span", { class: "ui-rsc__step-time" }, spanText(timeOf(step))),
            ],
          ),
        ),
      );

      const sourcesList = h("ul", { class: "ui-rsc__steps", "aria-label": "Sources" }, [
        ...props.sources.map((source, index) =>
          h("li", { class: "ui-rsc__step", key: source.id ?? `${source.name}-${index}` }, [
            h("span", { class: "ui-rsc__src", "aria-hidden": "true" }, [
              source.logo ?? h("b", {}, source.name.slice(0, 1)),
            ]),
            h("span", { class: "ui-rsc__step-label", dir: "auto", title: source.name }, [
              source.href
                ? h("a", { href: source.href, target: "_blank", rel: "noreferrer" }, source.name)
                : h("span", {}, source.name),
            ]),
            source.detail
              ? h(
                  "span",
                  { class: "ui-rsc__src-detail", dir: "auto", title: source.detail },
                  source.detail,
                )
              : null,
          ]),
        ),
        sourceTotal.value > props.sources.length
          ? h(
              "li",
              { class: "ui-rsc__step ui-rsc__src-more" },
              `+${(sourceTotal.value - props.sources.length).toLocaleString("en-US")} more`,
            )
          : null,
      ]);

      return h(
        "section",
        {
          ...restAttrs,
          class: cn("ui-rsc", props.className, attrClass as string | undefined) || undefined,
          "aria-label": "Reasoning summary",
        },
        [
          h("div", { class: "ui-rsc__block" }, [
            h("div", { class: "ui-rsc__head" }, [
              h("p", { class: "ui-rsc__title" }, [
                h(
                  "span",
                  {
                    class: "ui-rsc__mark",
                    "data-busy": currentCounting ? "" : undefined,
                    "aria-hidden": "true",
                    style: props.agent?.color
                      ? withVars({ "--ui-rsc-mark": props.agent.color })
                      : undefined,
                  },
                  PIXEL_SLOTS.map((slot, index) =>
                    h("i", {
                      key: slot,
                      "data-on": pixels.value[index] ? "" : undefined,
                      style: {
                        animationDelay: `${(Math.floor(index / 3) + (index % 3)) * 120}ms`,
                      },
                    }),
                  ),
                ),
                h("span", { class: "ui-rsc__label" }, [
                  currentCounting
                    ? h("span", { class: "ui-rsc__live" }, "Reasoning")
                    : h("span", {}, "Reasoned for"),
                ]),
              ]),
              h("p", { class: "ui-rsc__total" }, [h("b", {}, spanText(currentTotal))]),
            ]),
            h(
              "div",
              {
                class: "ui-rsc__bar",
                role: "img",
                "aria-label": barLabel.value || "No steps yet",
              },
              [
                ...props.steps.map((step) =>
                  h("span", {
                    key: step.id,
                    class: "ui-rsc__seg",
                    "data-fresh": !known.value.has(step.id) && !still ? "" : undefined,
                    "data-dim": selected(step) ? undefined : "",
                    "data-running": step.running ? "" : undefined,
                    title: `${step.label} · ${spanText(timeOf(step))}`,
                    style: withVars({
                      "--ui-rsc-k": kindOf(step.kind).color,
                      flexGrow: timeOf(step),
                    }),
                    onPointerenter: () => {
                      stepFocus.value = step.id;
                    },
                    onPointerleave: () => {
                      if (stepFocus.value === step.id) stepFocus.value = null;
                    },
                  }),
                ),
                rest.value > 1 || props.steps.length === 0
                  ? h("span", {
                      class: "ui-rsc__rest",
                      "aria-hidden": "true",
                      style: { flexGrow: Math.max(1, rest.value) },
                    })
                  : null,
              ],
            ),
            h(
              "div",
              {
                class: "ui-rsc__grow",
                style: growHeight.value === null ? undefined : { height: `${growHeight.value}px` },
              },
              [h("div", { ref: growRef }, [kindsChildren])],
            ),
          ]),
          modelChildren,
          h("div", { class: "ui-rsc__block ui-rsc__foot" }, footChildren),
          h(
            "div",
            {
              class: "ui-rsc__more",
              id: stepsId,
              "data-open": openSteps.value ? "" : undefined,
              hidden: props.steps.length === 0,
            },
            [h("div", { class: "ui-rsc__more-in" }, [stepsList])],
          ),
          h(
            "div",
            {
              class: "ui-rsc__more",
              id: sourcesId,
              "data-open": openSources.value ? "" : undefined,
              hidden: props.sources.length === 0,
            },
            [h("div", { class: "ui-rsc__more-in" }, [sourcesList])],
          ),
          h("span", { class: "ui-rsc__sr", "aria-live": "polite" }, note.value),
        ],
      );
    };
  },
});
