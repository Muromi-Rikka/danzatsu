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
import { Toolbar, ToolbarButton } from "@ui-sdk/vue/toolbar";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-usage/model-usage.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type UsageMetric = "tokens" | "cost" | "requests";

export interface UsageModel {
  id: string;
  name: string;
  /** Usage per metric – tokens, cost in dollars, or a request count */
  usage?: Partial<Record<UsageMetric, number>>;
  /** Spend per task kind, per metric */
  tasks?: Record<string, Partial<Record<UsageMetric, number>>>;
}

export interface UsageCompany {
  id: string;
  name: string;
  color?: string;
  logo?: VNodeChild;
  models?: UsageModel[];
}

export interface UsageKind {
  label: string;
  color: string;
  icon?: VNodeChild;
}

export interface ModelUsageProps {
  companies: UsageCompany[];
  /** Measures to switch between, in order */
  metrics?: UsageMetric[];
  defaultMetric?: UsageMetric;
  title?: string;
  /** The same totals for the period before, for the change badge */
  previous?: Partial<Record<UsageMetric, number>>;
  since?: string;
  /** Extra task kinds beyond the built-in ones */
  kinds?: Record<string, UsageKind>;
  className?: string;
}

const COLORS = [
  "var(--dz-red, #f04438)",
  "var(--dz-amber, #e8b000)",
  "var(--dz-green, #5fc88a)",
  "var(--dz-blue, #0190fe)",
  "var(--dz-purple, #a651f0)",
  "var(--dz-teal, #13b3a0)",
  "var(--dz-pink, #ee3e9e)",
  "var(--dz-cyan, #14b3f0)",
];

const SHADES = [1, 0.5, 0.26, 0.14, 0.08];
const METRIC_LABELS: Record<UsageMetric, string> = {
  tokens: "Tokens",
  cost: "Cost",
  requests: "Requests",
};

const KindIcon = defineComponent({
  name: "KindIcon",
  props: { d: { type: String, required: true } },
  setup(props) {
    return () =>
      h(
        "svg",
        {
          width: "14",
          height: "14",
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "aria-hidden": "true",
        },
        [h("path", { d: props.d })],
      );
  },
});

const KIND_DATA: Record<string, { label: string; color: string; d: string }> = {
  search: {
    label: "Search",
    color: "var(--dz-red, #f04438)",
    d: "M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z",
  },
  analyze: {
    label: "Analyze",
    color: "var(--dz-amber, #e8b000)",
    d: "M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6",
  },
  code: {
    label: "Code",
    color: "var(--dz-green, #5fc88a)",
    d: "M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16",
  },
  test: {
    label: "Test",
    color: "var(--dz-blue, #0190fe)",
    d: "M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10",
  },
  plan: {
    label: "Plan",
    color: "var(--dz-purple, #a651f0)",
    d: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  },
  read: {
    label: "Read",
    color: "var(--dz-teal, #13b3a0)",
    d: "M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14",
  },
  write: {
    label: "Write",
    color: "var(--dz-cyan, #14b3f0)",
    d: "M15.2 5.3 18.7 8.8M4 20l1-4.5L16.1 4.4a2.5 2.5 0 0 1 3.5 3.5L8.5 19 4 20ZM13 20h7",
  },
  check: {
    label: "Check",
    color: "var(--dz-pink, #ee3e9e)",
    d: "M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  },
};

const positive = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

/** 12.4M / 830k / 61.2T … */
function big(value: number): string {
  if (value >= 1e12) return `${+(value / 1e12).toFixed(value >= 1e13 ? 0 : 1)}T`;
  if (value >= 1e9) return `${+(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  if (value >= 1e6) return `${+(value / 1e6).toFixed(value >= 1e7 ? 1 : 2)}M`;
  if (value >= 1e3) return `${+(value / 1e3).toFixed(value >= 1e4 ? 0 : 1)}k`;
  return String(value < 10 ? +value.toFixed(1) : Math.round(value));
}

function metricOf(value: number, metric: UsageMetric, compact = false): string {
  if (metric === "cost") {
    if (compact || value >= 1e5) return `$${big(value)}`;
    if (value >= 1e3) return `$${Math.round(value).toLocaleString("en-US")}`;
    return `$${value.toFixed(2)}`;
  }
  if (metric === "tokens" || compact || value >= 1e6) return big(value);
  return Math.round(value).toLocaleString("en-US");
}

function percentOf(part: number, total: number): string {
  if (!total || part <= 0) return "0%";
  const percent = Math.round((part / total) * 100);
  return percent < 1 ? "<1%" : `${percent}%`;
}

/** Smallest "nice" ceiling (1/1.2/1.6/2/2.4/3/4/5/6/8/10 × 10ⁿ) that fits the value. */
function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) {
    if (step * magnitude >= value) return step * magnitude;
  }
  return 10 * magnitude;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface RollItem {
  text: string;
  k: number;
  out: boolean;
}

const Roll = defineComponent({
  name: "Roll",
  props: { text: { type: String, required: true } },
  setup(props) {
    const items = shallowRef<RollItem[]>([{ text: props.text, k: 0, out: false }]);
    let seq = 0;
    let last = props.text;
    let timer: ReturnType<typeof setTimeout> | undefined;
    watch(
      () => props.text,
      (text) => {
        if (text === last) return;
        last = text;
        const key = (seq += 1);
        if (reducedMotion()) {
          items.value = [{ text, k: key, out: false }];
          return;
        }
        items.value = [
          ...items.value.filter((item) => !item.out).map((item) => ({ ...item, out: true })),
          { text, k: key, out: false },
        ];
      },
      { flush: "post" },
    );
    watch(
      items,
      (list, _previous, onCleanup) => {
        clearTimeout(timer);
        if (!list.some((item) => item.out)) return;
        timer = setTimeout(() => {
          items.value = items.value.filter((item) => !item.out);
        }, 520);
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post" },
    );
    onUnmounted(() => clearTimeout(timer));
    return () =>
      h(
        "span",
        { className: "ui-muc__roll" },
        items.value.map((item) =>
          h(
            "span",
            {
              key: item.k,
              "data-out": item.out ? "" : undefined,
              "data-in": item.k > 0 && !item.out ? "" : undefined,
              "aria-hidden": item.out || undefined,
            },
            item.text,
          ),
        ),
      );
  },
});

export const ModelUsage = defineComponent({
  name: "ModelUsage",
  inheritAttrs: false,
  props: {
    companies: { type: Array as PropType<UsageCompany[]>, required: true },
    metrics: {
      type: Array as PropType<UsageMetric[]>,
      default: () => ["tokens", "cost", "requests"],
    },
    defaultMetric: { type: String as PropType<UsageMetric>, default: undefined },
    title: { type: String, default: "This week" },
    previous: {
      type: Object as PropType<Partial<Record<UsageMetric, number>>>,
      default: undefined,
    },
    since: { type: String, default: "last week" },
    kinds: { type: Object as PropType<Record<string, UsageKind>>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const metric = shallowRef<UsageMetric>(
      props.defaultMetric && props.metrics.includes(props.defaultMetric)
        ? props.defaultMetric
        : (props.metrics[0] ?? "tokens"),
    );
    const hovered = shallowRef<number | null>(null);
    const tight = shallowRef(false);
    const id = useId();

    const kindOf = (key: string): UsageKind => {
      const custom = props.kinds?.[key];
      if (custom) return custom;
      const data = KIND_DATA[key];
      if (data) {
        return { label: data.label, color: data.color, icon: h(KindIcon, { d: data.d }) };
      }
      return {
        label: key.charAt(0).toUpperCase() + key.slice(1),
        color: "#8a8a8a",
      };
    };
    const colorOf = (index: number): string =>
      props.companies[index]?.color ?? COLORS[index % COLORS.length]!;
    const usageOf = (model: UsageModel): number => positive(model.usage?.[metric.value]);
    const firstMetric = computed<UsageMetric>(() => props.metrics[0] ?? "tokens");

    const sorted = computed(() =>
      props.companies.map((company) =>
        [...(company.models ?? [])].sort(
          (left, right) =>
            positive(right.usage?.[firstMetric.value]) - positive(left.usage?.[firstMetric.value]),
        ),
      ),
    );
    const totals = computed(() =>
      sorted.value.map((models) => models.reduce((sum, model) => sum + usageOf(model), 0)),
    );
    const grand = computed(() => totals.value.reduce((sum, total) => sum + total, 0));
    const top = computed(() =>
      niceCeil(Math.max(metric.value === "cost" ? 0 : grand.value ? 2 : 0, ...totals.value)),
    );
    const empty = computed(() => grand.value <= 0);
    const before = computed(() => positive(props.previous?.[metric.value]));
    const change = computed(() =>
      before.value ? Math.round(((grand.value - before.value) / before.value) * 100) : null,
    );

    const taskKeys = computed(() => {
      const sums = new Map<string, number>();
      for (const company of props.companies) {
        for (const model of company.models ?? []) {
          for (const [key, value] of Object.entries(model.tasks ?? {})) {
            sums.set(key, (sums.get(key) ?? 0) + positive(value?.[firstMetric.value]));
          }
        }
      }
      return [...sums].sort((left, right) => right[1] - left[1]).map(([key]) => key);
    });

    const tasksTotal = (key: string, only: number | null): number =>
      props.companies.reduce(
        (sum, company, index) =>
          only !== null && index !== only
            ? sum
            : sum +
              (company.models ?? []).reduce(
                (inner, model) => inner + positive(model.tasks?.[key]?.[metric.value]),
                0,
              ),
        0,
      );
    const tasksGrand = computed(() =>
      taskKeys.value.reduce((sum, key) => sum + tasksTotal(key, hovered.value), 0),
    );

    const sectionRef = ref<HTMLElement | null>(null);
    let observer: ResizeObserver | undefined;
    const check = () => {
      const element = sectionRef.value?.querySelector<HTMLElement>(".ui-muc__cols");
      if (!element) return;
      const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 0;
      const buttons = [...element.querySelectorAll<HTMLElement>(":scope > button")];
      tight.value = buttons.some(
        (button) =>
          (button.querySelector<HTMLElement>(".ui-muc__value")?.scrollWidth ?? 0) >
          button.clientWidth + gap - 2,
      );
    };
    onMounted(() => {
      const element = sectionRef.value?.querySelector<HTMLElement>(".ui-muc__cols");
      if (!element || typeof ResizeObserver === "undefined") return;
      check();
      observer = new ResizeObserver(check);
      observer.observe(element);
      element
        .querySelectorAll<HTMLElement>(".ui-muc__value")
        .forEach((value) => observer!.observe(value));
    });
    onUnmounted(() => observer?.disconnect());
    watch([() => props.companies, metric], check, { flush: "post" });

    const gridStyle = computed(() => ({
      gridTemplateColumns: `repeat(${Math.max(1, props.companies.length)}, minmax(0, 1fr))`,
    }));
    const hoveredCompany = computed(() =>
      hovered.value === null ? null : (props.companies[hovered.value] ?? null),
    );
    const tipSide = computed(() =>
      hovered.value !== null && hovered.value >= props.companies.length / 2 ? "left" : "right",
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-muc", props.className, attrClass as string | undefined);
      return h(
        "section",
        {
          ...rest,
          ref: sectionRef,
          className: classValue,
          "aria-label": `Model usage, ${props.title}`,
        },
        [
          h("div", { className: "ui-muc__head" }, [
            h("div", { className: "ui-muc__sum" }, [
              h("p", { className: "ui-muc__title" }, props.title),
              h("p", { className: "ui-muc__total" }, [
                h("b", {}, [h(Roll, { text: metricOf(grand.value, metric.value) })]),
                change.value === null
                  ? null
                  : h(
                      "span",
                      {
                        className: "ui-muc__change",
                        "data-down": change.value < 0 ? "" : undefined,
                      },
                      [
                        change.value > 0 ? "+" : "",
                        h(Roll, { text: `${change.value}%` }),
                        ` since ${props.since}`,
                      ],
                    ),
              ]),
            ]),
            props.metrics.length > 1
              ? h(
                  "div",
                  { className: "ui-muc__tabs", role: "group", "aria-label": "Measure" },
                  props.metrics.map((entry) =>
                    h(
                      Button,
                      {
                        key: entry,
                        unstyled: true,
                        type: "button",
                        className: "ui-muc__tab",
                        "aria-pressed": metric.value === entry,
                        onClick: () => {
                          metric.value = entry;
                        },
                      },
                      { default: () => METRIC_LABELS[entry] },
                    ),
                  ),
                )
              : null,
          ]),
          h("div", { className: "ui-muc__chart" }, [
            h(
              "div",
              { className: "ui-muc__grid", "aria-hidden": "true" },
              [1, 0.5, 0].map((level) =>
                h("span", { style: { bottom: `${level * 100}%` }, key: level }, [
                  h("i", {}, [
                    empty.value
                      ? ""
                      : h(Roll, { text: metricOf(top.value * level, metric.value, true) }),
                  ]),
                ]),
              ),
            ),
            empty.value
              ? h(
                  "p",
                  { className: "ui-muc__empty" },
                  `No usage ${
                    props.title.toLowerCase().startsWith("this") ? props.title.toLowerCase() : "yet"
                  }`,
                )
              : null,
            h(
              Toolbar,
              {
                class: "ui-muc__cols",
                role: "group",
                "data-tight": tight.value ? "" : undefined,
                "aria-label": `${METRIC_LABELS[metric.value]} per company`,
                style: gridStyle.value,
                onPointerleave: () => {
                  hovered.value = null;
                },
              },
              {
                default: () =>
                  props.companies.map((company, index) => {
                    const total = totals.value[index] ?? 0;
                    return h(
                      ToolbarButton,
                      {
                        key: company.id,
                        type: "button",
                        class: "ui-muc__col",
                        "aria-describedby": hovered.value === index ? id : undefined,
                        "aria-label": `${company.name}: ${metricOf(total, metric.value)}`,
                        "data-on": hovered.value === index ? "" : undefined,
                        "data-dim":
                          hovered.value !== null && hovered.value !== index ? "" : undefined,
                        style: withVars({
                          "--ui-muc-c": colorOf(index),
                          "--ui-muc-h": `${(total / top.value) * 100}%`,
                          animationDelay: `${index * 60}ms`,
                        }),
                        onPointerenter: () => {
                          hovered.value = index;
                        },
                        onFocusin: () => {
                          hovered.value = index;
                        },
                        onFocusout: () => {
                          if (hovered.value === index) hovered.value = null;
                        },
                      },
                      {
                        default: () => [
                          h("span", { className: "ui-muc__value" }, [
                            h(Roll, { text: metricOf(total, metric.value, true) }),
                          ]),
                          h(
                            "span",
                            { className: "ui-muc__stack" },
                            (sorted.value[index] ?? []).map((model, shade) =>
                              usageOf(model) > 0
                                ? h("i", {
                                    key: model.id,
                                    style: withVars({
                                      "--ui-muc-s": SHADES[Math.min(shade, SHADES.length - 1)]!,
                                      flexBasis: `${total ? (usageOf(model) / total) * 100 : 0}%`,
                                    }),
                                  })
                                : null,
                            ),
                          ),
                        ],
                      },
                    );
                  }),
                render: ({
                  props: partProps,
                  children,
                }: {
                  props: Record<string, unknown>;
                  children: () => VNodeChild;
                }) => h("div", { ...partProps, role: "group" }, children() as never),
              },
            ),
            h(
              "div",
              {
                id,
                role: "tooltip",
                className: "ui-muc__tip",
                "data-open": hoveredCompany.value ? "" : undefined,
                "data-side": tipSide.value,
                style:
                  hovered.value === null
                    ? undefined
                    : withVars({
                        "--ui-muc-x": `${
                          ((hovered.value + 0.5) / Math.max(1, props.companies.length)) * 100
                        }%`,
                        "--ui-muc-c": colorOf(hovered.value),
                      }),
              },
              (hoveredCompany.value && hovered.value !== null
                ? [
                    h("p", { className: "ui-muc__tip-head" }, [
                      hoveredCompany.value.logo
                        ? h("span", { className: "ui-muc__tip-logo" }, hoveredCompany.value.logo)
                        : null,
                      h("span", { dir: "auto" }, hoveredCompany.value.name),
                    ]),
                    h(
                      "ul",
                      {},
                      (sorted.value[hovered.value] ?? []).map((model, shade) => {
                        const value = usageOf(model);
                        return h(
                          "li",
                          {
                            key: model.id,
                            style: withVars({
                              "--ui-muc-s": SHADES[Math.min(shade, SHADES.length - 1)]!,
                            }),
                          },
                          [
                            h("i", { "aria-hidden": "true" }),
                            h("span", { dir: "auto" }, model.name),
                            h("em", {}, percentOf(value, totals.value[hovered.value!] ?? 0)),
                            h("b", {}, metricOf(value, metric.value)),
                          ],
                        );
                      }),
                    ),
                    h("p", { className: "ui-muc__tip-total" }, [
                      h("span", {}, "Total"),
                      h("b", {}, metricOf(totals.value[hovered.value] ?? 0, metric.value)),
                    ]),
                  ]
                : null) as never,
            ),
          ]),
          h(
            "div",
            { className: "ui-muc__axis", "aria-hidden": "true", style: gridStyle.value },
            props.companies.map((company, index) =>
              h(
                "span",
                {
                  key: company.id,
                  "data-on": hovered.value === index ? "" : undefined,
                  "data-dim": hovered.value !== null && hovered.value !== index ? "" : undefined,
                },
                [
                  company.logo ? h("span", { className: "ui-muc__axis-logo" }, company.logo) : null,
                  h("span", { className: "ui-muc__axis-name", title: company.name }, company.name),
                ],
              ),
            ),
          ),
          taskKeys.value.length
            ? h("div", { className: "ui-muc__tasks-wrap" }, [
                h("p", { className: "ui-muc__tasks-title" }, [
                  hoveredCompany.value
                    ? [
                        "Tasks",
                        hoveredCompany.value.logo
                          ? h(
                              "span",
                              { className: "ui-muc__tasks-logo" },
                              hoveredCompany.value.logo,
                            )
                          : null,
                        h("b", {}, hoveredCompany.value.name),
                      ]
                    : "Tasks across all models",
                ]),
                h(
                  "ul",
                  {
                    className: "ui-muc__tasks",
                    "aria-label": hoveredCompany.value
                      ? `Tasks, ${hoveredCompany.value.name}`
                      : "Tasks across all models",
                  },
                  taskKeys.value.map((key) => {
                    const value = tasksTotal(key, hovered.value);
                    const kind = kindOf(key);
                    return h(
                      "li",
                      {
                        key,
                        className: "ui-muc__task",
                        "data-none": value <= 0 ? "" : undefined,
                        title: `${kind.label}: ${metricOf(value, metric.value)}`,
                        style: withVars({ "--ui-muc-k": kind.color }),
                      },
                      [
                        h("span", { className: "ui-muc__icon", "aria-hidden": "true" }, [
                          kind.icon ?? h("i"),
                        ]),
                        h("span", { className: "ui-muc__task-name" }, kind.label),
                        h("span", { className: "ui-muc__task-bar", "aria-hidden": "true" }, [
                          h("i", {
                            style: {
                              width: `${tasksGrand.value ? (value / tasksGrand.value) * 100 : 0}%`,
                            },
                          }),
                        ]),
                        h("span", { className: "ui-muc__task-pct" }, [
                          h(Roll, { text: percentOf(value, tasksGrand.value) }),
                        ]),
                        h("span", { className: "ui-muc__sr" }, metricOf(value, metric.value)),
                      ],
                    );
                  }),
                ),
              ])
            : null,
        ],
      );
    };
  },
});
