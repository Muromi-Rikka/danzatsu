import {
  Fragment,
  computed,
  defineComponent,
  h,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-router/model-router.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Switch } from "@danzatsu/agent-ui-vue/switch";

export interface RouterModel {
  id: string;
  name: string;
  provider?: string;
  logo?: VNode | string | number | null;
  color?: string;
  p95: number;
  cost: number;
}

export interface RouterStrategy {
  id: string;
  label: string;
  shares: Record<string, number>;
}

export interface RouterPolicy {
  strategy: string;
  fallback: { enabled: boolean; from: string; to: string };
}

export interface ModelRouterProps {
  models: RouterModel[];
  strategies: RouterStrategy[];
  live: RouterPolicy;
  version?: number;
  environment?: string;
  onDeploy?: (policy: RouterPolicy) => void | Promise<void>;
  onChange?: (policy: RouterPolicy) => void;
  title?: string;
  className?: string;
}

const COLORS = [
  "var(--dz-red, #f04438)",
  "var(--dz-amber, #e8b000)",
  "var(--dz-green, #5fc88a)",
  "var(--dz-blue, #0190fe)",
];

const ROW = 30;
const FIRST = 15;
const LABEL = 22;
const SLACK = 34;
const STREAKS = 12;

function moneyOf(cost: number): string {
  return `$${cost >= 1 ? cost.toFixed(2) : cost >= 0.1 ? cost.toFixed(3) : cost.toFixed(4)}`;
}

function secondsOf(p95: number): string {
  return `${p95.toFixed(2)} s`;
}

function rounding(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((value) => (value / total) * 100);
  const rounded = raw.map((value) => Math.round(value));
  const drift = 100 - rounded.reduce((sum, value) => sum + value, 0);
  if (drift !== 0 && rounded.length > 0) {
    const index = raw.reduce((best, value, at) => (value < raw[best]! ? at : best), 0);
    rounded[index] = rounded[index]! + drift;
  }
  return rounded;
}

function pathOf(ground: number, lane: number, width: number): string {
  const stem = width * 0.1577;
  const bend = width * 0.3018;
  const end = width * 0.5811;
  return `M4 ${ground}H${stem}C${stem + (bend - stem) * 0.55} ${ground} ${stem + (bend - stem) * 0.45} ${lane} ${bend} ${lane}H${end}`;
}

interface RollItem {
  text: string;
  k: number;
  out: boolean;
}

const Roll = defineComponent({
  name: "Roll",
  props: {
    text: { type: String, required: true },
  },
  setup(props) {
    const items = shallowRef<RollItem[]>([{ text: props.text, k: 0, out: false }]);
    let seq = 0;
    let timer: number | undefined;

    const clear = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    };

    watch(
      () => props.text,
      (text) => {
        const reduce =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        seq += 1;
        const key = seq;
        if (reduce) {
          items.value = [{ text, k: key, out: false }];
        } else {
          items.value = [
            ...items.value
              .filter((item) => !item.out)
              .map((item) => ({ text: item.text, k: item.k, out: true })),
            { text, k: key, out: false },
          ];
        }
        clear();
        timer = window.setTimeout(() => {
          if (items.value.some((item) => item.out))
            items.value = items.value.filter((item) => !item.out);
        }, 460);
      },
      { flush: "post" },
    );

    onScopeDispose(clear);

    return () =>
      h("span", { class: "ui-mrc__roll" }, [
        items.value.map((item) =>
          h(
            "span",
            {
              key: item.k,
              "data-out": item.out ? "" : undefined,
              "data-in": item.k > 0 && !item.out ? "" : undefined,
              "aria-hidden": item.out || undefined,
            },
            [item.text],
          ),
        ),
      ]);
  },
});

function ChevronIcon(): VNode {
  return h(
    "svg",
    {
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M6 9l6 6 6-6" })],
  );
}

function CheckIcon(): VNode {
  return h(
    "svg",
    {
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M5 12.5l4.5 4.5L19 7" })],
  );
}

function ArrowIcon(): VNode {
  return h(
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
    [h("path", { d: "M4 12h16M14 6l6 6-6 6" })],
  );
}

function SpinnerIcon(): VNode {
  return h(
    "svg",
    {
      class: "ui-mrc__spinner",
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M12 3a9 9 0 0 1 9 9" })],
  );
}

const elementOf = (node: unknown): HTMLElement | null => {
  const instance = node as { $el?: HTMLElement } | null;
  return instance?.$el ?? (node as HTMLElement | null);
};

export const ModelRouter = defineComponent({
  name: "ModelRouter",
  inheritAttrs: false,
  props: {
    models: { type: Array as PropType<RouterModel[]>, required: true },
    strategies: { type: Array as PropType<RouterStrategy[]>, required: true },
    live: { type: Object as PropType<RouterPolicy>, required: true },
    version: { type: Number, default: 1 },
    environment: { type: String, default: undefined },
    onDeploy: {
      type: Function as PropType<(policy: RouterPolicy) => void | Promise<void>>,
      default: undefined,
    },
    onChange: {
      type: Function as PropType<(policy: RouterPolicy) => void>,
      default: undefined,
    },
    title: { type: String, default: "Model router" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [strategy, setStrategy] = useChange<string>(() => undefined, props.live.strategy);
    const fallback = shallowRef(props.live.fallback);
    const deployedPolicy = shallowRef<RouterPolicy>({
      strategy: props.live.strategy,
      fallback: props.live.fallback,
    });
    const revision = shallowRef(props.version);
    const deployed = shallowRef(false);
    const busy = shallowRef(false);
    const hover = shallowRef<number | null>(null);
    const menu = shallowRef<"from" | "to" | null>(null);
    const pickActive = shallowRef(0);
    const width = shallowRef(444);

    const flowRef = shallowRef<HTMLElement | null>(null);
    const svgRef = shallowRef<SVGSVGElement | null>(null);
    const pickRefs: Record<string, HTMLElement | null> = {};
    const deployRef = shallowRef<HTMLElement | null>(null);
    const itemRefs: Array<HTMLElement | null> = [];
    const tabRefs: Array<HTMLElement | null> = [];

    const count = computed(() => props.models.length);
    const height = computed(() => count.value * ROW + SLACK);
    const activeIndex = computed(() =>
      Math.max(
        0,
        props.strategies.findIndex((entry) => entry.id === strategy()),
      ),
    );
    const active = computed(() => props.strategies[activeIndex.value]);
    const percents = computed(() => {
      const rawShares = props.models.map((model) =>
        Math.max(0, active.value?.shares[model.id] ?? 0),
      );
      const evenShare = rawShares.some((value) => value > 0) ? null : props.models.map(() => 1);
      return rounding(evenShare ?? rawShares);
    });
    const blended = computed(() =>
      percents.value.reduce(
        (sum, percent, index) => sum + (percent / 100) * (props.models[index]?.cost ?? 0),
        0,
      ),
    );

    const liveStrategy = computed(() =>
      props.strategies.find((entry) => entry.id === deployedPolicy.value.strategy),
    );
    const livePercents = computed(() => {
      const liveShares = props.models.map((model) =>
        Math.max(0, liveStrategy.value?.shares[model.id] ?? 0),
      );
      return rounding(
        liveShares.some((value) => value > 0) ? liveShares : props.models.map(() => 1),
      );
    });
    const liveBlended = computed(() =>
      livePercents.value.reduce(
        (sum, percent, index) => sum + (percent / 100) * (props.models[index]?.cost ?? 0),
        0,
      ),
    );

    const fromId = computed(() =>
      props.models.some((model) => model.id === fallback.value.from)
        ? fallback.value.from
        : (props.models[0]?.id ?? ""),
    );
    const toId = computed(() =>
      props.models.some((model) => model.id === fallback.value.to && model.id !== fromId.value)
        ? fallback.value.to
        : (props.models.find((model) => model.id !== fromId.value)?.id ?? ""),
    );
    const fromModel = computed(() => props.models.find((model) => model.id === fromId.value));
    const toModel = computed(() => props.models.find((model) => model.id === toId.value));

    const dirty = computed(
      () =>
        strategy() !== deployedPolicy.value.strategy ||
        fallback.value.enabled !== deployedPolicy.value.fallback.enabled ||
        fromId.value !== deployedPolicy.value.fallback.from ||
        toId.value !== deployedPolicy.value.fallback.to,
    );
    const policy = computed<RouterPolicy>(() => ({
      strategy: strategy(),
      fallback: { enabled: fallback.value.enabled, from: fromId.value, to: toId.value },
    }));
    const total = computed(() => props.strategies.length);

    const edit = (next: RouterPolicy): void => {
      setStrategy(next.strategy);
      fallback.value = next.fallback;
      deployed.value = false;
      props.onChange?.(next);
    };

    const deploy = async (): Promise<void> => {
      if (!dirty.value || busy.value) return;
      busy.value = true;
      try {
        const reduce =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        await Promise.all([
          props.onDeploy?.(policy.value),
          new Promise<void>((resolve) => window.setTimeout(resolve, reduce ? 0 : 900)),
        ]);
        deployedPolicy.value = policy.value;
        revision.value += 1;
        deployed.value = true;
      } finally {
        busy.value = false;
      }
    };

    const revert = (): void => {
      setStrategy(deployedPolicy.value.strategy);
      fallback.value = deployedPolicy.value.fallback;
      deployed.value = false;
      props.onChange?.(deployedPolicy.value);
      deployRef.value?.focus();
    };

    onMounted(() => {
      const element = flowRef.value;
      if (!element) return;
      const measure = (): void => {
        const next = Math.max(0, element.clientWidth);
        if (next > 0) width.value = next;
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
    });

    let stopStreaks: (() => void) | undefined;

    const startStreaks = (): (() => void) | undefined => {
      const svg = svgRef.value;
      if (!svg || count.value === 0) return undefined;
      const groups = Array.from(svg.querySelectorAll<SVGGElement>(".ui-mrc__streak"));
      const shares = percents.value;
      const reduce =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const paint = (offset: number): void => {
        groups.forEach((group, index) => {
          const model = index % Math.max(1, count.value);
          const share = (shares[model] ?? 0) / 100;
          const period = 4.2 - share * 2.4;
          const phase = (index / Math.max(1, count.value)) * 0.37;
          const head = ((offset / (period * 1000) + phase) % 1) * 328.563;
          const paths = group.querySelectorAll<SVGPathElement>("path");
          paths.forEach((path, layer) => {
            path.style.strokeDashoffset = `${-(head - layer * 1.5)}`;
          });
          group.style.opacity = `${0.12 + 0.88 * Math.min(1, share * 4)}`;
        });
      };
      if (reduce) {
        paint(0);
        return undefined;
      }
      let frame = 0;
      const start = performance.now();
      const tick = (): void => {
        paint(performance.now() - start);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    };

    onMounted(() => {
      stopStreaks?.();
      stopStreaks = startStreaks();
    });

    watch(
      [count, percents],
      () => {
        stopStreaks?.();
        stopStreaks = startStreaks();
      },
      { flush: "post" },
    );

    onScopeDispose(() => stopStreaks?.());

    watch(
      menu,
      (value, _previous, onCleanup) => {
        if (value === null) return;
        const close = (event: PointerEvent): void => {
          const pick = pickRefs[value];
          if (pick && event.target instanceof Node && pick.contains(event.target)) return;
          menu.value = null;
        };
        document.addEventListener("pointerdown", close);
        onCleanup(() => document.removeEventListener("pointerdown", close));
      },
      { flush: "post" },
    );

    watch(
      [menu, pickActive],
      ([value, activeIndexValue]) => {
        if (value === null) return;
        void nextTick(() => itemRefs[activeIndexValue]?.focus());
      },
      { flush: "post" },
    );

    const ground = computed(() => height.value / 2);
    const endX = computed(() => width.value * 0.5811);
    const lanes = computed(() => props.models.map((_, index) => FIRST + index * ROW + LABEL / 2));
    const busiest = computed(() =>
      props.models
        .map((model, index) => ({ index, share: percents.value[index] ?? 0 }))
        .toSorted((a, b) => b.share - a.share || a.index - b.index)
        .map((entry) => entry.index),
    );

    const tabKey = (event: KeyboardEvent, index: number): void => {
      if (total.value === 0) return;
      let nextIndex = index;
      if (event.key === "ArrowRight" || event.key === "ArrowDown")
        nextIndex = (index + 1) % total.value;
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
        nextIndex = (index - 1 + total.value) % total.value;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = total.value - 1;
      else return;
      event.preventDefault();
      tabRefs[nextIndex]?.focus();
      const entry = props.strategies[nextIndex];
      if (entry) edit({ strategy: entry.id, fallback: fallback.value });
    };

    const pickKey = (event: KeyboardEvent, index: number): void => {
      if (props.models.length === 0) return;
      let nextIndex = index;
      if (event.key === "ArrowDown") nextIndex = (index + 1) % props.models.length;
      else if (event.key === "ArrowUp")
        nextIndex = (index - 1 + props.models.length) % props.models.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = props.models.length - 1;
      else return;
      event.preventDefault();
      pickActive.value = nextIndex;
    };

    const choose = (side: "from" | "to", id: string): void => {
      const next =
        side === "from"
          ? {
              enabled: fallback.value.enabled,
              from: id,
              to: id === toId.value ? fromId.value : toId.value,
            }
          : {
              enabled: fallback.value.enabled,
              from: id === fromId.value ? toId.value : fromId.value,
              to: id,
            };
      edit({ strategy: strategy(), fallback: next });
      menu.value = null;
      pickRefs[side]?.focus();
    };

    const pickMenu = (side: "from" | "to", current: string): VNode => {
      const label = side === "from" ? "If this model fails" : "Retry on";
      return h("div", { class: "ui-mrc__menu", role: "menu", "aria-label": label }, [
        h("span", { class: "ui-mrc__menu-label" }, [label]),
        props.models.map((model, index) =>
          h(
            Button,
            {
              key: model.id,
              ref: (node: unknown) => {
                itemRefs[index] = elementOf(node);
              },
              unstyled: true,
              type: "button",
              role: "menuitemradio",
              "aria-checked": model.id === current,
              tabindex: index === pickActive.value ? 0 : -1,
              className: "ui-mrc__item",
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  menu.value = null;
                  pickRefs[side]?.focus();
                  return;
                }
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  choose(side, model.id);
                  return;
                }
                pickKey(event, index);
              },
              onClick: () => choose(side, model.id),
              onPointermove: () => {
                pickActive.value = index;
              },
            },
            {
              default: () => [
                h("span", { class: "ui-mrc__logo" }, [model.logo ?? null]),
                h("span", { class: "ui-mrc__item-name" }, [model.name]),
                h("em", undefined, [moneyOf(model.cost)]),
                h("span", { class: "ui-mrc__item-check" }, [
                  model.id === current ? CheckIcon() : null,
                ]),
              ],
            },
          ),
        ),
      ]);
    };

    const pickButton = (
      side: "from" | "to",
      model: RouterModel | undefined,
      label: string,
    ): VNode =>
      h("span", { class: "ui-mrc__pick" }, [
        h(
          Button,
          {
            unstyled: true,
            ref: (node: unknown) => {
              pickRefs[side] = elementOf(node);
            },
            type: "button",
            className: "ui-mrc__pick-btn",
            "aria-label": `${label}: ${model?.name ?? ""}`,
            "aria-haspopup": "menu",
            "aria-expanded": menu.value === side,
            disabled: !fallback.value.enabled || props.models.length < 2,
            onClick: () => {
              pickActive.value = Math.max(
                0,
                props.models.findIndex((entry) => entry.id === model?.id),
              );
              menu.value = menu.value === side ? null : side;
            },
            onKeydown: (event: KeyboardEvent) => {
              if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                pickActive.value = Math.max(
                  0,
                  props.models.findIndex((entry) => entry.id === model?.id),
                );
                menu.value = side;
              }
              if (event.key === "Escape") menu.value = null;
              if (event.key === "Tab") menu.value = null;
            },
          },
          {
            default: () => [
              h("span", { class: "ui-mrc__pick-logo" }, [model?.logo ?? null]),
              h("span", { class: "ui-mrc__pick-name" }, [model?.name ?? ""]),
              ChevronIcon(),
            ],
          },
        ),
        menu.value === side ? pickMenu(side, model?.id ?? "") : null,
      ]);

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentModels = props.models;
      const percentList = percents.value;
      const isDirty = dirty.value;
      const isBusy = busy.value;
      const anyLive = liveBlended.value;

      const delta = anyLive ? Math.round(((blended.value - anyLive) / anyLive) * 100) : 0;

      const deltaNode = !isDirty
        ? h("span", { class: "ui-mrc__quiet" }, ["Live policy"])
        : delta === 0
          ? h("span", { class: "ui-mrc__quiet" }, ["Same as live"])
          : h(Fragment, undefined, [
              h("span", { class: "ui-mrc__delta", "data-up": delta > 0 ? "" : undefined }, [
                `${delta > 0 ? "+" : "−"}${Math.abs(delta)}%`,
              ]),
              " vs live",
            ]);

      const head = h("div", { class: "ui-mrc__head" }, [
        h("b", { class: "ui-mrc__title" }, [props.title]),
        props.environment
          ? h("span", { class: "ui-mrc__env", title: `Live on ${props.environment}` }, [
              h("i", { "aria-hidden": "true" }),
              h("span", undefined, [props.environment]),
            ])
          : null,
      ]);

      const empty =
        count.value === 0
          ? h(Fragment, undefined, [
              h("p", { class: "ui-mrc__empty" }, ["No models to route to"]),
              h("div", { class: "ui-mrc__foot" }, [
                h("p", { class: "ui-mrc__status", "aria-live": "polite" }, [
                  h("i", { "data-state": "live", "aria-hidden": "true" }),
                  h("span", undefined, [
                    `Policy v${props.version}${props.environment ? ` · Live on ${props.environment}` : " · Live"}`,
                  ]),
                ]),
              ]),
            ])
          : null;

      const summary =
        count.value === 0
          ? null
          : h("div", { class: "ui-mrc__summary" }, [
              h("div", { class: "ui-mrc__cost" }, [
                h("p", { class: "ui-mrc__label" }, ["Blended cost", deltaNode]),
                h("p", { class: "ui-mrc__price" }, [
                  h("b", undefined, [h(Roll, { text: moneyOf(blended.value) })]),
                  h("span", undefined, ["/ 1K tokens"]),
                ]),
              ]),
              h("div", { class: "ui-mrc__tabs", role: "radiogroup", "aria-label": "Strategy" }, [
                ...props.strategies.map((entry, index) => {
                  const checked = entry.id === strategy();
                  const tabStop = checked ? 0 : index === activeIndex.value ? 0 : -1;
                  return h(
                    Button,
                    {
                      key: entry.id,
                      unstyled: true,
                      ref: (node: unknown) => {
                        tabRefs[index] = elementOf(node);
                      },
                      type: "button",
                      role: "radio",
                      "aria-checked": checked,
                      tabindex: checked || total.value === 1 ? 0 : tabStop,
                      className: "ui-mrc__tab",
                      onClick: () => edit({ strategy: entry.id, fallback: fallback.value }),
                      onKeydown: (event: KeyboardEvent) => tabKey(event, index),
                    },
                    { default: () => [h("span", { title: entry.label }, [entry.label])] },
                  );
                }),
              ]),
            ]);

      const flow =
        count.value === 0
          ? null
          : h(
              "div",
              {
                class: "ui-mrc__flow",
                ref: (node: unknown) => {
                  flowRef.value = elementOf(node);
                },
                style: { height: `${height.value}px` },
                "data-hover": hover.value !== null ? "" : undefined,
              },
              [
                h(
                  "svg",
                  {
                    ref: (node: unknown) => {
                      svgRef.value = elementOf(node) as SVGSVGElement | null;
                    },
                    width: width.value,
                    height: height.value,
                    viewBox: `0 0 ${width.value} ${height.value}`,
                    "aria-hidden": "true",
                  },
                  [
                    ...currentModels.map((model, index) => {
                      const color = model.color ?? COLORS[index % COLORS.length]!;
                      const lane = lanes.value[index] ?? ground.value;
                      const percent = percentList[index] ?? 0;
                      const strokeWidth = Number((2 + percent * 0.16).toFixed(2));
                      const d = pathOf(ground.value, lane, width.value);
                      return h(
                        "g",
                        {
                          key: model.id,
                          class: "ui-mrc__route",
                          style: withVars({ "--ui-mrc-c": color }),
                          "data-on": hover.value === index ? "" : undefined,
                        },
                        [
                          h("path", {
                            d,
                            class: "ui-mrc__band",
                            style: { strokeWidth },
                          }),
                          h("path", { d, class: "ui-mrc__line" }),
                          h("circle", {
                            cx: endX.value,
                            cy: lane,
                            r: "3.5",
                            class: "ui-mrc__end",
                          }),
                        ],
                      );
                    }),
                    ...busiest.value.map((index) => {
                      const model = currentModels[index]!;
                      const color = model.color ?? COLORS[index % COLORS.length]!;
                      const lane = lanes.value[index] ?? ground.value;
                      const d = pathOf(ground.value, lane, width.value);
                      return h(
                        "g",
                        {
                          key: `${model.id}-streak`,
                          class: "ui-mrc__streak",
                          style: { opacity: 0, stroke: color, color },
                        },
                        Array.from({ length: STREAKS }, (_, layer) =>
                          h("path", {
                            key: layer,
                            d,
                            style: { strokeDasharray: `${3 * (layer + 1)}, 328.563` },
                          }),
                        ),
                      );
                    }),
                    h("circle", {
                      cx: "4",
                      cy: ground.value,
                      r: "3.5",
                      class: "ui-mrc__port",
                    }),
                  ],
                ),
                h(
                  "ul",
                  { class: "ui-mrc__ends", style: { left: `${endX.value + 10}px` } },
                  currentModels.map((model, index) =>
                    h(
                      "li",
                      {
                        key: model.id,
                        style: { top: `${FIRST + index * ROW}px` },
                        "data-on": hover.value === index ? "" : undefined,
                      },
                      [
                        h("span", { class: "ui-mrc__logo" }, [model.logo ?? null]),
                        h("span", { class: "ui-mrc__end-name", dir: "auto", title: model.name }, [
                          model.name,
                        ]),
                      ],
                    ),
                  ),
                ),
              ],
            );

      const routes =
        count.value === 0
          ? null
          : h(
              "table",
              {
                class: "ui-mrc__routes",
                "data-hover": hover.value !== null ? "" : undefined,
                onMouseleave: () => {
                  hover.value = null;
                },
              },
              [
                h("thead", undefined, [
                  h("tr", undefined, [
                    h("th", { scope: "col" }, ["Routes"]),
                    h("th", { scope: "col" }, ["Share"]),
                    h("th", { scope: "col", class: "ui-mrc__lat" }, ["p95"]),
                    h("th", { scope: "col" }, ["$ / 1K"]),
                  ]),
                ]),
                h("tbody", undefined, [
                  currentModels.map((model, index) => {
                    const color = model.color ?? COLORS[index % COLORS.length]!;
                    const percent = percentList[index] ?? 0;
                    return h(
                      "tr",
                      {
                        key: model.id,
                        style: withVars({ "--ui-mrc-c": color }),
                        "data-on": hover.value === index ? "" : undefined,
                        onMouseenter: () => {
                          hover.value = index;
                        },
                      },
                      [
                        h(
                          "th",
                          {
                            scope: "row",
                            "aria-label": model.provider
                              ? `${model.name}, ${model.provider}`
                              : model.name,
                          },
                          [
                            h("span", { class: "ui-mrc__model" }, [
                              h("span", { class: "ui-mrc__logo" }, [model.logo ?? null]),
                              h(
                                "span",
                                {
                                  class: "ui-mrc__name",
                                  dir: "auto",
                                  title: model.provider
                                    ? `${model.name} · ${model.provider}`
                                    : model.name,
                                },
                                [model.name],
                              ),
                            ]),
                          ],
                        ),
                        h("td", undefined, [
                          h("span", { class: "ui-mrc__share" }, [
                            h("span", { class: "ui-mrc__bar", "aria-hidden": "true" }, [
                              h("i", { style: { width: `${percent}%` } }),
                            ]),
                            h(Roll, { text: `${percent}%` }),
                          ]),
                        ]),
                        h("td", { class: "ui-mrc__lat" }, [secondsOf(model.p95)]),
                        h("td", undefined, [moneyOf(model.cost)]),
                      ],
                    );
                  }),
                ]),
              ],
            );

      const fallbackRule =
        currentModels.length > 1
          ? h(
              "div",
              { class: "ui-mrc__fallback", "data-off": fallback.value.enabled ? undefined : "" },
              [
                h(
                  Switch,
                  {
                    unstyled: true,
                    className: "ui-mrc__switch",
                    "aria-label": "Fallback",
                    style: { colorScheme: "light" },
                    checked: fallback.value.enabled,
                    onCheckedChange: (checked: boolean) =>
                      edit({
                        strategy: strategy(),
                        fallback: { enabled: checked, from: fromId.value, to: toId.value },
                      }),
                  },
                  { default: () => [h("i", { "aria-hidden": "true" })] },
                ),
                h("b", undefined, ["Fallback"]),
                h("span", { class: "ui-mrc__rule" }, [
                  pickButton("from", fromModel.value, "If this model fails"),
                  h("span", { class: "ui-mrc__arrow", "aria-hidden": "true" }, [ArrowIcon()]),
                  pickButton("to", toModel.value, "Retry on"),
                ]),
              ],
            )
          : null;

      const foot =
        count.value === 0
          ? null
          : h("div", { class: "ui-mrc__foot" }, [
              h("p", { class: "ui-mrc__status", "aria-live": "polite" }, [
                h("i", {
                  "data-state": isBusy ? "busy" : isDirty ? "dirty" : "live",
                  "aria-hidden": "true",
                }),
                h("span", undefined, [
                  `Policy v${revision.value}${isBusy ? " · Deploying…" : isDirty ? " · Unsaved changes" : props.environment ? ` · ${deployed.value ? "Deployed to" : "Live on"} ${props.environment}` : " · Live"}`,
                ]),
              ]),
              isDirty && !isBusy
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-mrc__ghost",
                      onClick: revert,
                    },
                    { default: () => ["Revert"] },
                  )
                : null,
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  ref: (node: unknown) => {
                    deployRef.value = elementOf(node);
                  },
                  className: "ui-mrc__deploy",
                  "aria-disabled": !isDirty || isBusy,
                  onClick: () => void deploy(),
                },
                {
                  default: () =>
                    isBusy
                      ? [SpinnerIcon(), "Deploying"]
                      : deployed.value && !isDirty
                        ? [CheckIcon(), "Deployed"]
                        : ["Deploy policy"],
                },
              ),
            ]);

      return h(
        "section",
        {
          ...rest,
          class: cn("ui-mrc", props.className, attrClass as string | undefined),
          "aria-label": props.title,
        },
        [head, empty, ...(count.value === 0 ? [] : [summary, flow, routes, fallbackRule, foot])],
      );
    };
  },
});
