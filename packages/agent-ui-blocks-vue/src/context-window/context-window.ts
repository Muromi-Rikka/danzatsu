import {
  computed,
  defineComponent,
  h,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/context-window/context-window.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface ContextItem {
  id: string;
  label: string;
  tokens: number;
}

export interface ContextPart {
  id: string;
  label: string;
  tokens?: number;
  items?: ContextItem[];
  locked?: boolean;
  /** Share of the part's tokens the compacted summary keeps, 0..1. Default 0.3. */
  compact?: number;
  color?: string;
}

export interface ContextWindowProps {
  parts: ContextPart[];
  limit: number;
  title?: string;
  model?: string;
  modelIcon?: VNode | string | number | null;
  onRemoveItem?: (partId: string, itemId: string) => void;
  onCompact?: (partId: string) => void | Promise<void>;
  action?: { label: string; onClick: () => void };
  warnAt?: number;
  cells?: number;
  columns?: number;
  className?: string;
}

type Vars = CSSProperties & Record<string, string | number>;

const COLORS = [
  "var(--ui-cwc-c1)",
  "var(--ui-cwc-c2)",
  "var(--ui-cwc-c3)",
  "var(--ui-cwc-c4)",
  "var(--ui-cwc-c5)",
  "var(--ui-cwc-c6)",
] as const;

const itemKey = (partId: string, itemId: string) => `${partId}:${itemId}`;

/** Token figure in the chunk's style: 175600 → "175.6K", 200000 → "200.0K". */
function tokenFigure(n: number): string {
  const value = Math.max(0, Number.isFinite(n) ? n : 0);
  if (value >= 999_950_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 999_950) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return `${Math.round(value)}`;
}

/** Same label without the pointless ".0": 200000 → "200K". */
function tokenShort(n: number): string {
  return tokenFigure(n).replace(/\.0(?=[KMB]$)/, "");
}

/** Locale-grouped tokens, for titles: 12800 → "12,800". */
const tokenCount = (n: number) =>
  Math.round(Number.isFinite(n) ? Math.max(0, n) : 0).toLocaleString("en-US");

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function delay(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, ms);
  return promise;
}

function isTokenMap(value: unknown): value is Record<string, number> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((entry) => typeof entry === "number")
  );
}

/** Ease token figures between targets, the chunk's 640 ms quartic glide. */
function useAnimatedMap(target: () => Record<string, number>, duration: number) {
  const shown = shallowRef(target());
  let latest = target();
  let frame = 0;
  watch(
    () => JSON.stringify(target()),
    (key) => {
      const parsed: unknown = JSON.parse(key);
      if (!isTokenMap(parsed)) return;
      const next = parsed;
      const from = { ...latest };
      if (prefersReducedMotion() || Object.keys(next).every((id) => from[id] === next[id])) {
        latest = next;
        shown.value = next;
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - progress) ** 4;
        const merged: Record<string, number> = {};
        for (const id in next) {
          const wanted = next[id] ?? 0;
          const base = from[id] ?? wanted;
          merged[id] = base + (wanted - base) * eased;
        }
        latest = merged;
        shown.value = merged;
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    },
    { immediate: true, flush: "post" },
  );
  onScopeDispose(() => cancelAnimationFrame(frame));
  return shown;
}

type Tone = "ok" | "warn" | "full";

interface SwapNode {
  id: string;
  tone?: Tone;
  nodes: VNode[];
}

/** Cross-fades one caption for the next, keyed by id (percent changes do not roll). */
const SwapText = defineComponent({
  name: "SwapText",
  props: {
    sid: { type: String, required: true },
    tone: { type: String as PropType<Tone>, default: undefined },
  },
  setup(props, { slots }) {
    const current = shallowRef<{ id: string; tone?: Tone }>({ id: props.sid, tone: props.tone });
    const out = shallowRef<SwapNode | null>(null);
    let lastNodes: VNode[] = [];

    watch(
      () => props.sid,
      () => {
        out.value = { id: current.value.id, tone: current.value.tone, nodes: lastNodes };
        current.value = { id: props.sid, tone: props.tone };
      },
      { flush: "pre" },
    );

    watch(
      out,
      (value, _old, onCleanup) => {
        if (!value) return;
        const timer = window.setTimeout(() => {
          out.value = null;
        }, 260);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    return () => {
      const nodes = (slots.default?.() ?? []) as VNode[];
      lastNodes = nodes;
      return h("span", { class: "ui-cwc__swap" }, [
        out.value
          ? h(
              "span",
              {
                class: "ui-cwc__swap-item",
                "data-out": "",
                "data-tone": out.value.tone,
                "aria-hidden": "true",
                key: `out-${out.value.id}`,
              },
              out.value.nodes,
            )
          : null,
        h(
          "span",
          { class: "ui-cwc__swap-item", key: current.value.id, "data-tone": props.tone },
          nodes,
        ),
      ]);
    };
  },
});

function CompactIcon() {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M6 1.5v3m0 0L4.6 3.1M6 4.5l1.4-1.4M6 10.5v-3m0 0L4.6 8.9M6 7.5l1.4 1.4M2 6h8",
        stroke: "currentColor",
        "stroke-width": 1.1,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

function CheckIcon() {
  return h(
    "svg",
    { width: 12, height: 12, viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
    [
      h("path", {
        d: "M2.5 6.25 5 8.75l4.5-5.5",
        stroke: "currentColor",
        "stroke-width": 1.1,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    ],
  );
}

function narrowColumns(columns: number): number {
  return Math.max(8, Math.round((columns * 2) / 3));
}

export const ContextWindow = defineComponent({
  name: "ContextWindow",
  inheritAttrs: false,
  props: {
    parts: { type: Array as PropType<ContextPart[]>, required: true },
    limit: { type: Number, required: true },
    title: { type: String, default: "Context window" },
    model: { type: String, default: undefined },
    modelIcon: {
      type: [Object, String, Number, Function] as PropType<VNode | string | number | null>,
      default: undefined,
    },
    onRemoveItem: {
      type: Function as PropType<(partId: string, itemId: string) => void>,
      default: undefined,
    },
    onCompact: {
      type: Function as PropType<(partId: string) => void | Promise<void>>,
      default: undefined,
    },
    action: {
      type: Object as PropType<{ label: string; onClick: () => void }>,
      default: undefined,
    },
    warnAt: { type: Number, default: 0.8 },
    cells: { type: Number, default: 216 },
    columns: { type: Number, default: 36 },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const autoId = useId();
    const titleId = `${autoId}-title`;
    let mounted = true;
    const removed = shallowRef<Record<string, boolean>>({});
    const shrunk = shallowRef<Record<string, number>>({});
    const leavingItems = shallowRef<Record<string, boolean>>({});
    const busy = shallowRef<string | null>(null);
    const expanded = shallowRef<string | null>(null);
    const hot = shallowRef<string | null>(null);
    const note = shallowRef<{ id: number; amount: number } | null>(null);
    const leaver = shallowRef<{ id: string; leaving: boolean } | null>(null);
    const pending = shallowRef<{ id: string; before: number } | null>(null);
    onScopeDispose(() => {
      mounted = false;
    });

    watch(
      leaver,
      (value, _old, onCleanup) => {
        if (!value) return;
        const timer = window.setTimeout(
          () => {
            leaver.value = value.leaving ? null : { ...value, leaving: true };
          },
          value.leaving ? 420 : 1500,
        );
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    watch(
      note,
      (value, _old, onCleanup) => {
        if (!value) return;
        const timer = window.setTimeout(() => {
          note.value = null;
        }, 3200);
        onCleanup(() => window.clearTimeout(timer));
      },
      { flush: "post" },
    );

    const itemized = computed(() =>
      Object.fromEntries(
        props.parts.map((part) => [
          part.id,
          part.items?.filter(
            (item) => props.onRemoveItem || !removed.value[itemKey(part.id, item.id)],
          ),
        ]),
      ),
    );

    const sized = computed(() =>
      props.parts.map((part, index) => {
        const partItems = itemized.value[part.id];
        const own = partItems
          ? partItems.reduce((sum, item) => sum + item.tokens, 0)
          : (part.tokens ?? 0);
        const shrunkTo = shrunk.value[part.id];
        const tokens = shrunkTo !== undefined && !props.onCompact ? Math.min(own, shrunkTo) : own;
        return {
          part,
          index,
          own,
          items: itemized.value[part.id],
          tokens,
          color: part.color ?? COLORS[index % COLORS.length] ?? COLORS[0],
        };
      }),
    );

    const used = computed(() => sized.value.reduce((sum, entry) => sum + entry.tokens, 0));
    const limitValue = computed(() => Math.max(0, Number.isFinite(props.limit) ? props.limit : 0));
    const ratio = computed(() => (limitValue.value > 0 ? used.value / limitValue.value : 0));
    const level = computed<"ok" | Tone>(() =>
      ratio.value >= 0.95 ? "full" : ratio.value >= props.warnAt ? "warn" : "ok",
    );
    const left = computed(() => Math.max(0, limitValue.value - used.value));

    const field = computed(() => {
      const slots: Array<{ part: number | null; key: string }> = Array.from(
        { length: props.cells },
        (_, slot) => ({ part: null, key: `slot-${slot}` }),
      );
      let before = 0;
      let cursor = 0;
      if (limitValue.value > 0) {
        sized.value.forEach((entry, index) => {
          before += entry.tokens;
          const end = Math.min(
            props.cells,
            Math.max(
              entry.tokens > 0 ? cursor + 1 : cursor,
              Math.round(before / (limitValue.value / props.cells)),
            ),
          );
          for (let slot = cursor; slot < end; slot += 1) {
            const cell = slots[slot];
            if (cell) cell.part = index;
          }
          cursor = end;
        });
      }
      return slots;
    });

    const hotEntry = computed(() =>
      hot.value ? (sized.value.find((entry) => entry.part.id === hot.value) ?? null) : null,
    );
    const isCompacted = (entry: { part: ContextPart; tokens: number }) => {
      const limitTokens = shrunk.value[entry.part.id];
      return limitTokens !== undefined && entry.tokens <= limitTokens;
    };

    const pendingTokens = computed(() =>
      pending.value
        ? (sized.value.find((entry) => entry.part.id === pending.value!.id)?.tokens ?? 0)
        : 0,
    );
    watch(
      [pending, pendingTokens],
      () => {
        const value = pending.value;
        if (!value || pendingTokens.value >= value.before) return;
        shrunk.value = { ...shrunk.value, [value.id]: pendingTokens.value };
        note.value = { id: Date.now(), amount: value.before - pendingTokens.value };
        pending.value = null;
      },
      { flush: "post" },
    );

    const compact = async (part: ContextPart) => {
      if (busy.value) return;
      busy.value = part.id;
      const before = sized.value.find((entry) => entry.part.id === part.id)?.tokens ?? 0;
      await Promise.all([
        Promise.resolve(props.onCompact?.(part.id)).catch(() => {}),
        delay(prefersReducedMotion() ? 0 : 1300),
      ]);
      if (!mounted) return;
      busy.value = null;
      shrunk.value = { ...shrunk.value, [part.id]: before };
      leaver.value = { id: part.id, leaving: false };
      if (props.onCompact) {
        pending.value = { id: part.id, before };
        return;
      }
      const share = typeof part.compact === "number" ? part.compact : 0.3;
      const shrunkTokens = Math.round(before * share);
      shrunk.value = { ...shrunk.value, [part.id]: shrunkTokens };
      note.value = { id: Date.now(), amount: before - shrunkTokens };
    };

    const remove = async (partId: string, itemId: string) => {
      const key = itemKey(partId, itemId);
      leavingItems.value = { ...leavingItems.value, [key]: true };
      if (!prefersReducedMotion()) {
        await delay(240);
      }
      if (!mounted) return;
      const next = { ...leavingItems.value };
      delete next[key];
      leavingItems.value = next;
      if (props.onRemoveItem) props.onRemoveItem(partId, itemId);
      else removed.value = { ...removed.value, [key]: true };
    };

    const toggle = (partId: string) => {
      expanded.value = expanded.value === partId ? null : partId;
    };

    const figure = useAnimatedMap(
      () => ({
        "#used": used.value,
        "#figure": hotEntry.value ? hotEntry.value.tokens : used.value,
        ...Object.fromEntries(sized.value.map((entry) => [entry.part.id, entry.tokens])),
      }),
      640,
    );

    return () => {
      const { class: attrClass, ...restAttrs } = attrs;
      const currentSized = sized.value;
      const hotValue = hotEntry.value;
      const currentLevel = level.value;
      const figureValue = figure.value;

      let caption: VNode[] | string;
      let captionId = "rest";
      let captionTone: Tone | undefined;
      if (busy.value) {
        caption = [
          h("span", { class: "ui-cwc__shimmer", "data-text": "Compacting…" }, "Compacting…"),
        ];
        captionId = "busy";
      } else if (hotValue) {
        const share = hotValue.tokens / limitValue.value;
        caption = [
          h("b", { dir: "auto" }, hotValue.part.label),
          h("span", {}, [
            " · ",
            limitValue.value > 0
              ? `${(share * 100).toFixed(share < 0.1 ? 0 : 1)}% of the window`
              : "0% of the window",
          ]),
        ];
        captionId = `hot-${hotValue.part.id}`;
      } else if (note.value) {
        caption = ["Saved ", h("b", {}, tokenShort(note.value.amount)), " tokens"] as never;
        captionId = `saved-${note.value.id}`;
        captionTone = "ok";
      } else if (currentLevel !== "ok") {
        caption =
          currentLevel === "full"
            ? used.value > limitValue.value
              ? `${tokenShort(used.value - limitValue.value)} over the limit`
              : "Window is full"
            : `${tokenShort(left.value)} left`;
        captionId = currentLevel;
        captionTone = currentLevel;
      } else {
        caption = `${tokenShort(left.value)} free`;
      }

      const partChildren: VNodeChild[] = currentSized.map((entry) => {
        const { part, items: partItems, tokens, color } = entry;
        const foldId = `${autoId}-${part.id}`;
        const isOpen = expanded.value === part.id;
        const compacted = isCompacted(entry);
        const showCompact =
          Boolean(part.compact) && !part.locked && (!compacted || leaver.value?.id === part.id);

        const label = h("span", { class: "ui-cwc__label", title: part.label }, [
          h("span", { class: "ui-cwc__label-text", dir: "auto" }, part.label),
          part.items
            ? h("span", { class: "ui-cwc__open", "data-open": isOpen ? "" : undefined }, [
                h(
                  "svg",
                  {
                    class: "ui-cwc__chevron",
                    width: 16,
                    height: 16,
                    viewBox: "0 0 16 16",
                    fill: "none",
                    "aria-hidden": "true",
                  },
                  [
                    h("path", {
                      d: "m5 6.75 3 3 3-3",
                      stroke: "currentColor",
                      "stroke-width": 1.1,
                      "stroke-linecap": "round",
                      "stroke-linejoin": "round",
                    }),
                  ],
                ),
              ])
            : null,
        ]);

        const compactButton = showCompact
          ? h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-cwc__compact",
                "aria-label": compacted ? `${part.label} is compacted` : `Compact ${part.label}`,
                "data-busy": busy.value === part.id ? "" : undefined,
                "data-done": compacted ? "" : undefined,
                "data-leaving":
                  leaver.value?.id === part.id && leaver.value.leaving ? "" : undefined,
                disabled: Boolean(busy.value) || tokens === 0 || compacted,
                onClick: () => void compact(part),
              },
              [
                h("span", { class: "ui-cwc__compact-icon" }, [
                  busy.value === part.id
                    ? h("span", { class: "ui-cwc__spinner" })
                    : compacted
                      ? CheckIcon()
                      : CompactIcon(),
                ]),
                h("span", { class: "ui-cwc__compact-text" }, compacted ? "Compacted" : "Compact"),
              ],
            )
          : null;

        const value = h(
          "span",
          { class: "ui-cwc__value", title: `${tokenCount(tokens)} tokens` },
          tokenFigure(figureValue[part.id] ?? tokens),
        );

        const mainContents = [
          h("span", {
            class: "ui-cwc__swatch",
            style: { background: color },
            "aria-hidden": "true",
          }),
          label,
          compactButton,
          value,
        ];

        const row = part.items
          ? h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-cwc__main",
                "aria-expanded": isOpen,
                "aria-controls": foldId,
                onClick: () => toggle(part.id),
                onFocus: () => {
                  hot.value = part.id;
                },
                onBlur: () => {
                  hot.value = null;
                },
              },
              mainContents,
            )
          : h("div", { class: "ui-cwc__main" }, mainContents);

        const fold = part.items
          ? h(
              "div",
              {
                id: foldId,
                class: "ui-cwc__fold",
                "data-open": isOpen ? "" : undefined,
                inert: isOpen ? undefined : true,
              },
              [
                h("div", { class: "ui-cwc__clip" }, [
                  h(
                    "ul",
                    { class: "ui-cwc__items" },
                    (partItems ?? []).length === 0
                      ? [h("li", { class: "ui-cwc__empty" }, "Nothing attached")]
                      : (partItems ?? []).map((item) =>
                          h(
                            "li",
                            {
                              key: item.id,
                              class: "ui-cwc__fold ui-cwc__fold--item",
                              "data-open": leavingItems.value[itemKey(part.id, item.id)]
                                ? undefined
                                : "",
                            },
                            [
                              h("div", { class: "ui-cwc__clip" }, [
                                h("div", { class: "ui-cwc__item" }, [
                                  h(
                                    "span",
                                    { class: "ui-cwc__item-label", title: item.label, dir: "auto" },
                                    item.label,
                                  ),
                                  h(
                                    "span",
                                    {
                                      class: "ui-cwc__item-value",
                                      title: `${tokenCount(item.tokens)} tokens`,
                                    },
                                    tokenFigure(item.tokens),
                                  ),
                                  h(
                                    Button,
                                    {
                                      unstyled: true,
                                      type: "button",
                                      className: "ui-cwc__remove",
                                      "aria-label": `Remove ${item.label}`,
                                      onClick: () => void remove(part.id, item.id),
                                    },
                                    [
                                      h(
                                        "svg",
                                        {
                                          width: 16,
                                          height: 16,
                                          viewBox: "0 0 16 16",
                                          fill: "none",
                                          "aria-hidden": "true",
                                        },
                                        [
                                          h("path", {
                                            d: "m5 5 6 6m0-6-6 6",
                                            stroke: "currentColor",
                                            "stroke-width": 1.1,
                                            "stroke-linecap": "round",
                                            "stroke-linejoin": "round",
                                          }),
                                        ],
                                      ),
                                    ],
                                  ),
                                ]),
                              ]),
                            ],
                          ),
                        ),
                  ),
                ]),
              ],
            )
          : null;

        return h(
          "li",
          {
            key: part.id,
            class: "ui-cwc__part",
            "data-hot": hot.value === part.id ? "" : undefined,
            "data-dim": hot.value && hot.value !== part.id ? "" : undefined,
            onPointerenter: (event: PointerEvent) => {
              if (event.pointerType === "mouse") hot.value = part.id;
            },
          },
          [h("div", { class: "ui-cwc__row" }, [row]), fold],
        );
      });

      return h(
        "div",
        {
          ...restAttrs,
          class: cn("ui-cwc", props.className, attrClass as string | undefined) || undefined,
          role: "group",
          "aria-labelledby": titleId,
          "data-level": currentLevel,
          onPointerleave: () => {
            hot.value = null;
          },
        },
        [
          h("div", { class: "ui-cwc__card" }, [
            h("div", { class: "ui-cwc__head" }, [
              h(
                "span",
                { id: titleId, class: "ui-cwc__title", title: props.title, dir: "auto" },
                props.title,
              ),
              props.model
                ? h("span", { class: "ui-cwc__model", title: props.model }, [
                    props.modelIcon
                      ? h("span", { class: "ui-cwc__model-icon" }, [props.modelIcon])
                      : null,
                    h("span", {}, props.model),
                  ])
                : null,
            ]),
            h("div", { class: "ui-cwc__figure" }, [
              h(
                "span",
                { class: "ui-cwc__big", "aria-hidden": "true" },
                tokenFigure(figureValue["#figure"] ?? used.value),
              ),
              h("span", { class: "ui-cwc__of", "aria-hidden": "true" }, [
                h(
                  SwapText,
                  { sid: hotValue ? hotValue.part.id : "total" },
                  {
                    default: () =>
                      hotValue
                        ? [hotValue.part.label]
                        : [`of ${tokenShort(limitValue.value)} tokens`],
                  },
                ),
              ]),
              h(
                "span",
                { class: "ui-cwc__pill", "aria-hidden": "true" },
                limitValue.value > 0
                  ? `${Math.round(((figureValue["#used"] ?? used.value) / limitValue.value) * 100)}%`
                  : "0%",
              ),
              h("span", { class: "ui-cwc__sr" }, [
                `${tokenShort(used.value)} of ${tokenShort(limitValue.value)} tokens used, `,
                `${Math.round(ratio.value * 100)} percent`,
              ]),
            ]),
            h(
              "div",
              {
                class: "ui-cwc__field",
                "aria-hidden": "true",
                "data-hot": hot.value ? "" : undefined,
                style: {
                  "--ui-cwc-cols": props.columns,
                  "--ui-cwc-cols-narrow": narrowColumns(props.columns),
                } as Vars,
              },
              field.value.map((cell, index) => {
                const item = cell.part === null ? null : currentSized[cell.part];
                const style: Vars = { "--i": index };
                if (item) style["--ui-cwc-color"] = item.color;
                return h("span", {
                  key: cell.key,
                  class: "ui-cwc__cell",
                  "data-free": item ? undefined : "",
                  "data-on": item && hot.value === item.part.id ? "" : undefined,
                  "data-busy": item && busy.value === item.part.id ? "" : undefined,
                  style,
                  onPointerenter: (event: PointerEvent) => {
                    if (event.pointerType === "mouse") hot.value = item ? item.part.id : null;
                  },
                });
              }),
            ),
            h("ul", { class: "ui-cwc__parts" }, partChildren),
          ]),
          h("div", { class: "ui-cwc__foot" }, [
            h("span", { class: "ui-cwc__caption", "aria-live": "polite" }, [
              h(
                SwapText,
                { sid: captionId, tone: captionTone },
                {
                  default: () => (typeof caption === "string" ? [caption] : caption),
                },
              ),
            ]),
            props.action
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-cwc__action",
                    title: props.action.label,
                    onClick: props.action.onClick,
                  },
                  [
                    h("span", { class: "ui-cwc__action-label" }, props.action.label),
                    h(
                      "svg",
                      {
                        width: 16,
                        height: 16,
                        viewBox: "0 0 16 16",
                        fill: "none",
                        "aria-hidden": "true",
                      },
                      [
                        h("path", {
                          d: "M3.5 8h9M9 4.5 12.5 8 9 11.5",
                          stroke: "currentColor",
                          "stroke-width": 1.1,
                          "stroke-linecap": "round",
                          "stroke-linejoin": "round",
                        }),
                      ],
                    ),
                  ],
                )
              : null,
          ]),
        ],
      );
    };
  },
});
