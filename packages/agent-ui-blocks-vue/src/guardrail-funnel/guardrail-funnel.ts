import {
  computed,
  defineComponent,
  h,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import {
  DeliveredGlyph,
  InputGlyph,
  OutputGlyph,
  PiiGlyph,
  RequestsGlyph,
  ToolGlyph,
} from "./guardrail-funnel-icons";
import "@danzatsu/agent-ui-core/css/guardrail-funnel/guardrail-funnel.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type GuardrailNode = VNode | string | number | GuardrailNode[] | null | undefined;

export interface GuardrailExample {
  id: string;
  text: string;
  match?: string;
  replace?: string;
  rule?: string;
  at?: string;
  code?: boolean;
  logo?: GuardrailNode;
  action?: string;
  resolved?: string;
}

export interface GuardrailPart {
  id: string;
  label: string;
  value: string | number;
  note?: string;
  share?: number;
}

export type GuardrailIcon = "requests" | "input" | "pii" | "tool" | "output" | "delivered";

export interface GuardrailStage {
  id: string;
  label: string;
  hint?: string;
  passed: number;
  blocked?: number;
  changed?: number;
  verb?: string;
  changedVerb?: string;
  tone?: string;
  icon?: GuardrailIcon;
  examples?: GuardrailExample[];
  parts?: GuardrailPart[];
}

export interface GuardrailFunnelProps {
  stages: GuardrailStage[];
  title?: string;
  agent?: string;
  ranges?: string[];
  range?: string;
  onRangeChange?: (range: string) => void;
  live?: boolean;
  defaultStage?: string;
  onStageChange?: (id: string) => void;
  onAction?: (stageId: string, exampleId: string) => void;
  className?: string;
}

const ICONS: Record<GuardrailIcon, unknown> = {
  requests: RequestsGlyph,
  input: InputGlyph,
  pii: PiiGlyph,
  tool: ToolGlyph,
  output: OutputGlyph,
  delivered: DeliveredGlyph,
};

const TONES = ["blue", "pink", "purple", "orange", "amber", "green"];

const FUNNEL_WIDTH = 229;
const BAND_HEIGHT = 16;
const BAND_STEP = 40;

const number = new Intl.NumberFormat("en-US");

function shareOf(part: number, whole: number): string {
  if (whole <= 0) return "0%";
  return `${Number(((part / whole) * 100).toFixed(1))}%`;
}

function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

const Mark = defineComponent({
  name: "GuardrailMark",
  props: {
    id: { type: String, required: true },
    busy: { type: Boolean, required: true },
  },
  setup(props) {
    return () => {
      const bits = fnv1a(props.id) & 0x1ff;
      return h(
        "span",
        {
          class: "ui-gdfc__mark",
          "data-busy": props.busy ? "" : undefined,
          "aria-hidden": "true",
        },
        Array.from({ length: 9 }, (_, cell) =>
          h("i", {
            key: cell,
            "data-on": Math.floor(bits / 2 ** cell) % 2 ? "" : undefined,
            style: { animationDelay: `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` },
          }),
        ),
      );
    };
  },
});

const CheckIcon = defineComponent({
  name: "GuardrailCheckIcon",
  setup() {
    return () =>
      h("svg", { class: "ui-gdfc__check", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
        h("path", {
          d: "M2.5 6.2L4.8 8.5L9.5 3.8",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "1.6",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      ]);
  },
});

function round(value: number): number {
  return Number(value.toFixed(4));
}

/** The band of a stage is as wide as what reached it; the blocked part shows in a stage's colour at its ends. */
function widthsOf(stages: GuardrailStage[]): { inner: number[]; outer: number[] } {
  const total = stages[0]?.passed ?? 0;
  const inner = stages.map((stage) =>
    total > 0
      ? Math.min(FUNNEL_WIDTH, FUNNEL_WIDTH * (Math.max(0, stage.passed) / total) ** 2)
      : FUNNEL_WIDTH,
  );
  const outer = inner.map((width, index) =>
    index === 0 ? width : Math.max(width, inner[index - 1] ?? width),
  );
  return { inner, outer };
}

/* The example text with the matched span marked; a replacement shows the masked value. */
function textOf(example: GuardrailExample): GuardrailNode {
  const mark = example.replace ?? example.match;
  if (!mark || !example.match || !example.text.includes(example.match)) return example.text;
  const [before = "", ...rest] = example.text.split(example.match);
  return [
    before,
    h(
      "mark",
      {
        class: "ui-gdfc__hit",
        "data-masked": example.replace !== undefined ? "" : undefined,
      },
      mark,
    ),
    rest.join(example.match),
  ];
}

/* Stages without an icon pick one by position; past the six glyphs they fall back to requests. */
const FALLBACK_ICONS: GuardrailIcon[] = ["requests", "input", "pii", "tool", "output", "delivered"];

export const GuardrailFunnel = defineComponent({
  name: "GuardrailFunnel",
  inheritAttrs: false,
  props: {
    stages: { type: Array as PropType<GuardrailStage[]>, required: true },
    title: { type: String, default: "Guardrails" },
    agent: { type: String, default: undefined },
    ranges: { type: Array as PropType<string[]>, default: undefined },
    range: { type: String, default: undefined },
    onRangeChange: { type: Function as PropType<(range: string) => void>, default: undefined },
    live: { type: Boolean, default: false },
    defaultStage: { type: String, default: undefined },
    onStageChange: { type: Function as PropType<(id: string) => void>, default: undefined },
    onAction: {
      type: Function as PropType<(stageId: string, exampleId: string) => void>,
      default: undefined,
    },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const titleId = `${uid}-t`;
    const panelId = `${uid}-p`;

    const firstCaught = props.stages.find(
      (stage) => (stage.blocked ?? 0) > 0 || (stage.changed ?? 0) > 0,
    );
    const initial = props.defaultStage ?? firstCaught?.id ?? props.stages[0]?.id ?? null;

    const picked = shallowRef<string | null>(initial);
    const shown = shallowRef<string | null>(initial);
    const ownRange = shallowRef<string | undefined>(props.range);

    watch(
      () => props.range,
      (next) => {
        ownRange.value = next;
      },
    );

    const rows = new Map<string, HTMLElement>();

    const activeRange = computed(() => ownRange.value ?? props.ranges?.[0]);

    const pickRange = (next: string) => {
      ownRange.value = next;
      props.onRangeChange?.(next);
    };

    const moveRange = (delta: number | "first" | "last"): void => {
      if (!props.ranges || props.ranges.length === 0) return;
      const index = Math.max(0, props.ranges.indexOf(activeRange.value ?? ""));
      const nextIndex =
        delta === "first"
          ? 0
          : delta === "last"
            ? props.ranges.length - 1
            : (index + delta + props.ranges.length) % props.ranges.length;
      const next = props.ranges[nextIndex];
      if (next !== undefined) pickRange(next);
    };

    const stage = computed(() =>
      shown.value === null ? undefined : props.stages.find((entry) => entry.id === shown.value),
    );

    const focusStage = (id: string | undefined): void => {
      if (id === undefined) return;
      shown.value = id;
      rows.get(id)?.focus();
    };

    const onListKeyDown = (event: KeyboardEvent): void => {
      const ids = props.stages.map((entry) => entry.id);
      const index = shown.value === null ? -1 : ids.indexOf(shown.value);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        focusStage(ids[Math.min(ids.length - 1, index + 1)]);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        focusStage(ids[Math.max(0, index - 1)]);
      } else if (event.key === "Home") {
        event.preventDefault();
        focusStage(ids[0]);
      } else if (event.key === "End") {
        event.preventDefault();
        focusStage(ids[ids.length - 1]);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (shown.value !== null) {
          picked.value = shown.value;
          props.onStageChange?.(shown.value);
        }
      } else if (event.key === "Escape") {
        event.preventDefault();
        shown.value = picked.value;
        if (picked.value !== null) rows.get(picked.value)?.focus();
      }
    };

    const pickStage = (id: string): void => {
      picked.value = id;
      shown.value = id;
      props.onStageChange?.(id);
    };

    const runAction = (stageId: string, example: GuardrailExample): void => {
      props.onAction?.(stageId, example.id);
    };

    const total = computed(() => props.stages[0]?.passed ?? 0);
    const widths = computed(() => widthsOf(props.stages));
    const last = computed(() => props.stages.length - 1);

    const metaOf = (entry: GuardrailStage, index: number): string => {
      if (index === 0) return "Came in";
      if (index === last.value) return "Reached the user";
      if ((entry.changed ?? 0) > 0) {
        return `${number.format(entry.changed ?? 0)} ${entry.changedVerb ?? "redacted"}`;
      }
      if ((entry.blocked ?? 0) > 0) {
        return `${number.format(entry.blocked ?? 0)} ${entry.verb ?? "blocked"}`;
      }
      return "";
    };

    const labelOf = (entry: GuardrailStage): string => {
      const through = `${number.format(entry.passed)} through`;
      const share = `${shareOf(entry.passed, total.value)} of all requests`;
      const drop =
        (entry.blocked ?? 0) > 0
          ? `, ${number.format(entry.blocked ?? 0)} ${entry.verb ?? "blocked"} (${shareOf(entry.blocked ?? 0, total.value)})`
          : (entry.changed ?? 0) > 0
            ? `, ${number.format(entry.changed ?? 0)} ${entry.changedVerb ?? "changed"} (${shareOf(entry.changed ?? 0, total.value)})`
            : "";
      const hint = entry.hint ? `, ${entry.hint}` : "";
      return `${entry.label}${hint}: ${through}${drop}, ${share}`;
    };

    const examples = computed(() => stage.value?.examples ?? []);
    const parts = computed(() => stage.value?.parts ?? []);
    const funnelHeight = computed(() => props.stages.length * BAND_STEP);

    const renderExample = (example: GuardrailExample): VNode =>
      h("li", { class: "ui-gdfc__ex", key: example.id }, [
        example.logo
          ? h("span", { class: "ui-gdfc__logo", "aria-hidden": "true" }, [example.logo])
          : null,
        h("span", { class: "ui-gdfc__ex-body" }, [
          h(
            "span",
            {
              class: "ui-gdfc__ex-text",
              "data-code": example.code ? "" : undefined,
              dir: "auto",
              title: example.replace ? undefined : example.text,
            },
            [textOf(example)],
          ),
          h("span", { class: "ui-gdfc__ex-meta" }, [
            example.rule
              ? h("span", { class: "ui-gdfc__rule", dir: "auto", title: example.rule }, [
                  example.rule,
                ])
              : null,
            example.at ? h("span", { class: "ui-gdfc__at" }, example.at) : null,
          ]),
        ]),
        example.resolved
          ? h("span", { class: "ui-gdfc__done" }, [
              h(CheckIcon),
              h("span", { dir: "auto" }, example.resolved),
            ])
          : example.action && props.onAction
            ? h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-gdfc__act",
                  title: example.action,
                  onClick: () => runAction(stage.value!.id, example),
                },
                () => example.action,
              )
            : null,
      ]);

    const renderPart = (part: GuardrailPart): VNode =>
      h("li", { class: "ui-gdfc__part", key: part.id }, [
        h("span", { class: "ui-gdfc__part-line" }, [
          h("span", { class: "ui-gdfc__part-label" }, part.label),
          part.note ? h("span", { class: "ui-gdfc__part-note" }, part.note) : null,
          h("span", { class: "ui-gdfc__part-value" }, [
            typeof part.value === "number" ? number.format(part.value) : part.value,
          ]),
          part.share !== undefined
            ? h("span", { class: "ui-gdfc__part-pct" }, [shareOf(part.share, 1)])
            : null,
        ]),
        part.share !== undefined
          ? h("span", { class: "ui-gdfc__part-track" }, [
              h("span", {
                class: "ui-gdfc__part-fill",
                style: { width: `${Math.max(0, Math.min(1, part.share)) * 100}%` },
              }),
            ])
          : null,
      ]);

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-gdfc", props.className, attrClass as string | undefined);
      const entries = props.stages;
      return h("section", { ...rest, class: classValue, "aria-labelledby": titleId }, [
        h("header", { class: "ui-gdfc__bar" }, [
          h("span", { class: "ui-gdfc__title", id: titleId, dir: "auto" }, props.title),
          props.agent
            ? h("span", { class: "ui-gdfc__agent", dir: "auto", title: props.agent }, [
                h(Mark, { id: props.agent, busy: props.live }),
                h("span", { class: "ui-gdfc__agent-name" }, props.agent),
              ])
            : null,
          h("span", { class: "ui-gdfc__state" }, [
            props.live
              ? h("span", { class: "ui-gdfc__live" }, [
                  h("span", { class: "ui-gdfc__dot", "aria-hidden": "true" }),
                  h("span", { class: "ui-gdfc__live-word" }, "Live"),
                ])
              : null,
            props.ranges && props.ranges.length > 1
              ? h(
                  "span",
                  {
                    class: "ui-gdfc__ranges",
                    role: "radiogroup",
                    "aria-label": "Time range",
                    tabindex: -1,
                    onKeydown: (event: KeyboardEvent) => {
                      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                        event.preventDefault();
                        moveRange(1);
                      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                        event.preventDefault();
                        moveRange(-1);
                      } else if (event.key === "Home") {
                        event.preventDefault();
                        moveRange("first");
                      } else if (event.key === "End") {
                        event.preventDefault();
                        moveRange("last");
                      }
                    },
                  },
                  props.ranges.map((entry) =>
                    h(
                      Button,
                      {
                        unstyled: true,
                        key: entry,
                        type: "button",
                        role: "radio",
                        "aria-checked": entry === activeRange.value,
                        tabindex: entry === activeRange.value ? 0 : -1,
                        className: "ui-gdfc__range",
                        onClick: () => pickRange(entry),
                      },
                      () => entry,
                    ),
                  ),
                )
              : null,
          ]),
        ]),
        h(
          "div",
          {
            class: "ui-gdfc__stages",
            style: {
              gridTemplateRows: `repeat(${Math.max(1, entries.length)}, ${BAND_STEP}px)`,
            },
          },
          [
            h(
              "ul",
              {
                class: "ui-gdfc__list",
                role: "listbox",
                "aria-label": "Guardrail stages",
                "aria-orientation": "vertical",
                onKeydown: onListKeyDown,
              },
              entries.map((entry, index) => {
                const tone = entry.tone ?? TONES[index % TONES.length];
                const Glyph = ICONS[entry.icon ?? FALLBACK_ICONS[index] ?? "requests"];
                const isShown = entry.id === shown.value;
                return h(
                  "li",
                  {
                    key: entry.id,
                    ref: (element: unknown) => {
                      const node = element as HTMLElement | null;
                      if (node) rows.set(entry.id, node);
                      else rows.delete(entry.id);
                    },
                    role: "option",
                    "aria-selected": isShown,
                    "aria-controls": panelId,
                    "aria-label": labelOf(entry),
                    tabindex: isShown ? 0 : -1,
                    class: "ui-gdfc__row",
                    "data-on": isShown ? "" : undefined,
                    style: withVars({ "--ui-gdfc-c": `var(--ui-gdfc-t-${tone})` }),
                    onFocusin: () => {
                      shown.value = entry.id;
                    },
                    onMouseenter: () => {
                      shown.value = entry.id;
                    },
                    onClick: () => pickStage(entry.id),
                  },
                  [
                    h("span", { class: "ui-gdfc__name" }, [
                      h("span", { class: "ui-gdfc__head" }, [
                        h("span", { class: "ui-gdfc__icon" }, [h(Glyph as never)]),
                        h("span", { class: "ui-gdfc__label", dir: "auto", title: entry.label }, [
                          entry.label,
                        ]),
                      ]),
                      h("span", { class: "ui-gdfc__meta", dir: "auto" }, [metaOf(entry, index)]),
                    ]),
                    h("span", { class: "ui-gdfc__gap", "aria-hidden": "true" }),
                    h("span", { class: "ui-gdfc__nums" }, [
                      h("span", { class: "ui-gdfc__count" }, [number.format(entry.passed)]),
                      h("span", { class: "ui-gdfc__pct" }, [shareOf(entry.passed, total.value)]),
                    ]),
                  ],
                );
              }),
            ),
            h("div", { class: "ui-gdfc__funnel", "aria-hidden": "true" }, [
              h(
                "svg",
                {
                  class: "ui-gdfc__svg",
                  width: FUNNEL_WIDTH,
                  height: funnelHeight.value,
                  viewBox: `0 0 ${FUNNEL_WIDTH} ${funnelHeight.value}`,
                },
                [
                  h("defs", null, [
                    h("linearGradient", { id: `${uid}-core`, x1: "0", y1: "0", x2: "0", y2: "1" }, [
                      h("stop", { offset: "0", class: "ui-gdfc__g-core-a" }),
                      h("stop", { offset: "1", class: "ui-gdfc__g-core-b" }),
                    ]),
                    h(
                      "linearGradient",
                      { id: `${uid}-sheen`, x1: "0", y1: "0", x2: "1", y2: "0" },
                      [
                        h("stop", {
                          offset: "0",
                          class: "ui-gdfc__g-sheen",
                          "stop-opacity": "0",
                        }),
                        h("stop", { offset: "0.5", class: "ui-gdfc__g-sheen" }),
                        h("stop", {
                          offset: "1",
                          class: "ui-gdfc__g-sheen",
                          "stop-opacity": "0",
                        }),
                      ],
                    ),
                    ...entries.map((entry, index) => {
                      const width = widths.value.outer[index] ?? FUNNEL_WIDTH;
                      const x = (FUNNEL_WIDTH - width) / 2;
                      return h("clipPath", { id: `${uid}-c${index}`, key: `clip-${entry.id}` }, [
                        h("rect", {
                          class: "ui-gdfc__clip",
                          x,
                          y: 12 + index * BAND_STEP,
                          width,
                          height: BAND_HEIGHT,
                          rx: "5",
                        }),
                      ]);
                    }),
                  ]),
                  ...entries.slice(1).map((entry, offset) => {
                    const index = offset + 1;
                    const width = widths.value.outer[index] ?? FUNNEL_WIDTH;
                    const x = (FUNNEL_WIDTH - width) / 2;
                    const right = x + width;
                    const top = 12 + (index - 1) * BAND_STEP + BAND_HEIGHT;
                    const bottom = 12 + index * BAND_STEP;
                    const middle = (top + bottom) / 2;
                    const path = `M${round(x)} ${top}C${round(x)} ${middle} ${round(x)} ${middle} ${round(x)} ${bottom}H${round(right)}C${round(right)} ${middle} ${round(right)} ${middle} ${round(right)} ${top}Z`;
                    const typed = `path("M ${round(x)} ${top} C ${round(x)} ${middle} ${round(x)} ${middle} ${round(x)} ${bottom} H ${round(right)} C ${round(right)} ${middle} ${round(right)} ${middle} ${round(right)} ${top} Z")`;
                    return h("path", {
                      key: `taper-${entry.id}`,
                      class: "ui-gdfc__taper",
                      d: path,
                      style: { d: typed },
                    });
                  }),
                  ...entries.map((entry, index) => {
                    const y = 12 + index * BAND_STEP;
                    const core = widths.value.inner[index] ?? FUNNEL_WIDTH;
                    const outerWidth = widths.value.outer[index] ?? core;
                    const coreX = (FUNNEL_WIDTH - core) / 2;
                    const outerX = (FUNNEL_WIDTH - outerWidth) / 2;
                    const sheenWidth = outerWidth * 0.35;
                    const sheenX = outerX - sheenWidth;
                    const run = outerWidth + sheenWidth;
                    const tone = entry.tone ?? TONES[index % TONES.length];
                    const shrinks = outerWidth > core + 0.0001;
                    const changed = entry.changed ?? 0;
                    const band = core * Math.min(1, changed / entry.passed);
                    const bandX = coreX + (core - band) / 2;
                    return h(
                      "g",
                      {
                        key: `stage-${entry.id}`,
                        class: "ui-gdfc__stage",
                        style: withVars({
                          "--ui-gdfc-c": `var(--ui-gdfc-t-${tone})`,
                          "--ui-gdfc-i": index,
                        }),
                      },
                      [
                        shrinks
                          ? h("rect", {
                              class: "ui-gdfc__end",
                              y,
                              height: BAND_HEIGHT,
                              rx: "5",
                              x: round(outerX),
                              width: round(outerWidth),
                              style: { x: `${round(outerX)}px`, width: `${round(outerWidth)}px` },
                            })
                          : null,
                        h("rect", {
                          class: "ui-gdfc__core",
                          "data-last": index === last.value ? "" : undefined,
                          y,
                          height: BAND_HEIGHT,
                          rx: "5",
                          fill: `url(#${uid}-core)`,
                          x: round(coreX),
                          width: round(core),
                          style: { x: `${round(coreX)}px`, width: `${round(core)}px` },
                        }),
                        changed > 0 && entry.passed > 0
                          ? h("rect", {
                              class: "ui-gdfc__band",
                              y: y + 3,
                              height: 10,
                              rx: "3",
                              x: round(bandX),
                              width: round(band),
                              style: { x: `${round(bandX)}px`, width: `${round(band)}px` },
                            })
                          : null,
                        h("g", { "clip-path": `url(#${uid}-c${index})` }, [
                          h("rect", {
                            class: "ui-gdfc__sheen",
                            x: round(sheenX),
                            y,
                            width: round(sheenWidth),
                            height: BAND_HEIGHT,
                            fill: `url(#${uid}-sheen)`,
                            style: withVars({ "--ui-gdfc-run": `${round(run)}px` }),
                          }),
                        ]),
                      ],
                    );
                  }),
                ],
              ),
            ]),
          ],
        ),
        stage.value
          ? h(
              "div",
              {
                class: "ui-gdfc__panel",
                id: panelId,
                role: "region",
                "aria-label": `Caught at ${stage.value.label}`,
                "aria-live": "polite",
                style: withVars({
                  "--ui-gdfc-c": `var(--ui-gdfc-t-${
                    stage.value.tone ?? TONES[entries.indexOf(stage.value) % TONES.length]
                  })`,
                }),
              },
              [
                h("div", { class: "ui-gdfc__panel-head" }, [
                  h(
                    "span",
                    { class: "ui-gdfc__panel-title", dir: "auto", title: stage.value.label },
                    stage.value.label,
                  ),
                  stage.value.hint
                    ? h("span", { class: "ui-gdfc__panel-hint", dir: "auto" }, [stage.value.hint])
                    : null,
                ]),
                examples.value.length > 0 || parts.value.length > 0
                  ? h("ul", { class: "ui-gdfc__examples", style: { height: "156px" } }, [
                      ...examples.value.map(renderExample),
                      examples.value.length === 0 ? parts.value.map(renderPart) : null,
                    ])
                  : h("div", { class: "ui-gdfc__empty" }, [
                      stage.value.blocked || stage.value.changed
                        ? "No examples kept for this range"
                        : stage.value === entries[0] || stage.value === entries[last.value]
                          ? "Pick a check to see what it caught"
                          : "Nothing caught in this range",
                    ]),
              ],
            )
          : null,
      ]);
    };
  },
});
