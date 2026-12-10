import {
  computed,
  defineComponent,
  h,
  onBeforeUpdate,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  watchEffect,
  type CSSProperties,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/context-map/context-map.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-vue/dropdown-menu";

export type ContextBlockKind =
  | "system"
  | "tools"
  | "memory"
  | "file"
  | "chat"
  | "result"
  | "summary";

export interface ContextBlockItem {
  label: string;
  icon?: VNode | string | number | null;
}

export interface ContextBlock {
  id: string;
  label: string;
  kind: ContextBlockKind;
  tokens: number;
  detail?: string;
  icon?: VNode | string | number | null;
  items?: ContextBlockItem[];
}

export interface ContextCompactionState {
  before: ContextBlock[];
  summarized?: string[];
  dropped?: string[];
  /** Id of the summary block in `blocks`. */
  summary?: string;
}

export interface ContextAgent {
  id: string;
  name: string;
  limit?: number;
  limitLabel?: string;
  model?: string;
  icon?: VNode | string | number | null;
}

export interface ContextMapProps {
  blocks: ContextBlock[];
  limit: number;
  model?: string;
  modelIcon?: VNode | string | number | null;
  agents?: ContextAgent[];
  agent?: string;
  onAgentChange?: (id: string) => void;
  compaction?: ContextCompactionState | null;
  view?: "before" | "after";
  onViewChange?: (view: "before" | "after") => void;
  status?: string;
  onSelect?: (block: ContextBlock | null) => void;
  title?: string;
  className?: string;
}

const NO_AGENTS: ContextAgent[] = [];

const GAP = 3;

const KIND_LABEL: Record<ContextBlockKind, string> = {
  system: "System prompt",
  tools: "Tools",
  memory: "Memory",
  file: "File",
  chat: "Chat",
  result: "Tool result",
  summary: "Summary",
};

const FATE_LABEL = {
  kept: "· kept",
  summarized: "· summarized",
  dropped: "· dropped",
} as const;

const FREE_ID = "__free";

type TileStyle = CSSProperties & Record<"--x" | "--y" | "--w" | "--h", string>;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Compact token label in the chunk's style: 4800 → "4.8k", 169600 → "170k". */
function shortTokens(tokens: number): string {
  const value = Number.isFinite(tokens) ? Math.max(0, tokens) : 0;
  if (value >= 999_500) {
    return `${(value / 1_000_000).toFixed(value >= 995_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  }
  if (value >= 100_000) return `${Math.round(value / 1000)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(value));
}

function validLimit(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** Dedupe ids, fall back to file/its label and clamp token counts. */
function normalizeBlocks(blocks: ContextBlock[]): ContextBlock[] {
  const seen = new Map<string, number>();
  const normalized: ContextBlock[] = [];
  const source = Array.isArray(blocks) ? blocks : [];
  for (const block of source) {
    if (!block) continue;
    const base = block.id;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    const kind: ContextBlockKind = block.kind in KIND_LABEL ? block.kind : "file";
    normalized.push({
      ...block,
      id: count > 1 ? `${base}#${count}` : base,
      kind,
      label: block.label.trim() || KIND_LABEL[kind],
      tokens: Number.isFinite(block.tokens) ? Math.max(0, block.tokens) : 0,
    });
  }
  return normalized;
}

function hideBroken(event: Event) {
  (event.currentTarget as HTMLElement).style.display = "none";
}

/** Split the box by half the running total, recursively: the chunk's treemap. */
function layout(
  entries: Array<{ id: string; value: number }>,
  box: Box,
  out: Map<string, Box>,
): void {
  if (!entries.length) return;
  if (entries.length === 1) {
    out.set(entries[0]!.id, box);
    return;
  }
  const total = entries.reduce((sum, entry) => sum + entry.value, 0) || 1;
  let running = 0;
  let count = 1;
  for (
    let index = 0;
    index < entries.length - 1 &&
    ((running += entries[index]!.value), (count = index + 1), !(running >= total / 2));
    index += 1
  );
  const share = entries.slice(0, count).reduce((sum, entry) => sum + entry.value, 0) / total;
  if (box.w >= box.h) {
    const split = box.w * share;
    layout(entries.slice(0, count), { x: box.x, y: box.y, w: split, h: box.h }, out);
    layout(entries.slice(count), { x: box.x + split, y: box.y, w: box.w - split, h: box.h }, out);
  } else {
    const split = box.h * share;
    layout(entries.slice(0, count), { x: box.x, y: box.y, w: box.w, h: split }, out);
    layout(entries.slice(count), { x: box.x, y: box.y + split, w: box.w, h: box.h - split }, out);
  }
}

/** The nearest ancestor that clips, so the tooltip stays inside the card's frame. */
function clipRect(node: HTMLElement): { left: number; top: number; right: number; bottom: number } {
  let parent = node.parentElement;
  while (parent && parent !== document.body && getComputedStyle(parent).overflow === "visible") {
    parent = parent.parentElement;
  }
  return parent && parent !== document.body
    ? parent.getBoundingClientRect()
    : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
}

function RetainedIcon(): VNode {
  return h("svg", { viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "m2.5 6.3 2.3 2.2 4.7-5",
      stroke: "currentColor",
      "stroke-width": "1.3",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function DroppedIcon(): VNode {
  return h("svg", { viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "m3.2 3.2 5.6 5.6M8.8 3.2 3.2 8.8",
      stroke: "currentColor",
      "stroke-width": "1.3",
      "stroke-linecap": "round",
    }),
  ]);
}

function FoldIcon(): VNode {
  return h("svg", { viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" }, [
    h("path", {
      d: "M6 1.5v3.2M4.4 3.3 6 4.9l1.6-1.6M6 10.5V7.3M4.4 8.7 6 7.1l1.6 1.6M2 6h8",
      stroke: "currentColor",
      "stroke-width": "1.2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  ]);
}

function StatusSpinner(): VNode {
  return h(
    "svg",
    { class: "ui-cmpc__spin", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    Array.from({ length: 8 }, (_, index) =>
      h("line", {
        key: index,
        x1: "8",
        y1: "1.75",
        x2: "8",
        y2: "4.75",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
        opacity: 1 - index * 0.11,
        transform: `rotate(${-index * 45} 8 8)`,
      }),
    ),
  );
}

function MarkIcon(): VNode {
  return h(
    "svg",
    { width: "16", height: "16", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    [
      h("rect", {
        x: "1.8",
        y: "1.8",
        width: "7",
        height: "12.4",
        rx: "1.6",
        fill: "currentColor",
      }),
      h("rect", {
        x: "10",
        y: "1.8",
        width: "4.2",
        height: "6",
        rx: "1.4",
        fill: "currentColor",
        opacity: "0.6",
      }),
      h("rect", {
        x: "10",
        y: "9",
        width: "4.2",
        height: "5.2",
        rx: "1.4",
        fill: "currentColor",
        opacity: "0.3",
      }),
    ],
  );
}

const FATE_ICON = { kept: RetainedIcon, summarized: FoldIcon, dropped: DroppedIcon } as const;

type Fate = keyof typeof FATE_LABEL;

/** Cross-fades the previous content out, keyed by the value that changed. */
const Roll = defineComponent({
  name: "Roll",
  props: {
    k: { type: String, required: true },
  },
  setup(props, { slots }) {
    const inEl = shallowRef<HTMLElement | null>(null);
    const key = shallowRef(props.k);
    const outHtml = shallowRef<string | null>(null);
    let timer: number | undefined;

    const clear = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    };

    onBeforeUpdate(() => {
      if (props.k === key.value) return;
      outHtml.value = inEl.value?.innerHTML ?? "";
      key.value = props.k;
      clear();
      timer = window.setTimeout(() => {
        outHtml.value = null;
      }, 360);
    });

    onScopeDispose(clear);

    return () =>
      h("span", { class: "ui-cmpc__roll" }, [
        outHtml.value !== null
          ? h("span", {
              class: "ui-cmpc__roll-out",
              "aria-hidden": "true",
              key: `out-${key.value}`,
              innerHTML: outHtml.value,
            })
          : null,
        h(
          "span",
          {
            class: "ui-cmpc__roll-in",
            "data-rolling": outHtml.value !== null ? "" : undefined,
            key: props.k,
            ref: inEl,
          },
          slots.default ? slots.default() : [],
        ),
      ]);
  },
});

function dateRow(
  compaction: ContextCompactionState | null | undefined,
  after: ContextBlock[],
): VNode {
  if (!compaction) {
    return h("div", { class: "ui-cmpc__fates-row" }, [
      h(
        Roll,
        { k: "none" },
        {
          default: () =>
            h("p", { class: "ui-cmpc__fates ui-cmpc__fates--none" }, [
              "Not compacted yet – once it is, compare before and after here.",
            ]),
        },
      ),
    ]);
  }
  const tokens = (set: ContextBlock[]) =>
    set.reduce((sum, block) => sum + Math.max(0, block.tokens), 0);
  const pick = (fate: Fate) =>
    compaction.before.filter(
      (block) =>
        (compaction.summarized?.includes(block.id)
          ? "summarized"
          : compaction.dropped?.includes(block.id)
            ? "dropped"
            : "kept") === fate,
    );
  const retained = pick("kept");
  const summarized = pick("summarized");
  const dropped = pick("dropped");
  const summary = after.find((block) => block.id === compaction.summary);
  return h("div", { class: "ui-cmpc__fates-row" }, [
    h(
      Roll,
      { k: "done" },
      {
        default: () =>
          h("p", { class: "ui-cmpc__fates" }, [
            h("b", undefined, [
              `${shortTokens(tokens(compaction.before))} → ${shortTokens(tokens(after))}`,
            ]),
            h("span", { class: "ui-cmpc__fate", "data-fate": "kept" }, [
              `${retained.length} kept · ${shortTokens(tokens(retained))}`,
            ]),
            summarized.length > 0
              ? h("span", { class: "ui-cmpc__fate", "data-fate": "summarized" }, [
                  `${summarized.length} summarized · ${shortTokens(tokens(summarized))}`,
                  summary ? ` into ${shortTokens(summary.tokens)}` : null,
                ])
              : null,
            dropped.length > 0
              ? h("span", { class: "ui-cmpc__fate", "data-fate": "dropped" }, [
                  `${dropped.length} dropped · ${shortTokens(tokens(dropped))}`,
                ])
              : null,
          ]),
      },
    ),
  ]);
}

export const ContextMap = defineComponent({
  name: "ContextMap",
  inheritAttrs: false,
  props: {
    blocks: { type: Array as PropType<ContextBlock[]>, required: true },
    limit: { type: Number, required: true },
    model: { type: String, default: undefined },
    modelIcon: { type: null, default: undefined },
    agents: { type: Array as PropType<ContextAgent[]>, default: () => NO_AGENTS },
    agent: { type: String, default: undefined },
    onAgentChange: {
      type: Function as PropType<(id: string) => void>,
      default: undefined,
    },
    compaction: { type: Object as PropType<ContextCompactionState | null>, default: undefined },
    view: { type: String as PropType<"before" | "after">, default: undefined },
    onViewChange: {
      type: Function as PropType<(view: "before" | "after") => void>,
      default: undefined,
    },
    status: { type: String, default: undefined },
    onSelect: {
      type: Function as PropType<(block: ContextBlock | null) => void>,
      default: undefined,
    },
    title: { type: String, default: "Context" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const titleId = useId();

    const list = computed(() =>
      (props.agents ?? []).filter(
        (entry, index, all) => entry && all.findIndex((other) => other?.id === entry.id) === index,
      ),
    );
    const current = computed(
      () => list.value.find((entry) => entry.id === props.agent) ?? list.value[0],
    );
    const shown = computed(() => normalizeBlocks(props.blocks));
    const before = computed(() => normalizeBlocks(props.compaction?.before ?? []));

    const menu = shallowRef(false);
    const pinned = shallowRef<string | null>(null);
    const hovered = shallowRef<string | null>(null);
    const measure = shallowRef({ w: 0, h: 0 });
    const localSide = shallowRef<"before" | "after">("after");

    const areaRef = shallowRef<HTMLElement | null>(null);
    const tipRef = shallowRef<HTMLElement | null>(null);

    watch(pinned, (value, _previous, onCleanup) => {
      if (!value) return;
      const escape = (event: KeyboardEvent) => {
        if (event.key === "Escape") pinned.value = null;
      };
      document.addEventListener("keydown", escape);
      onCleanup(() => document.removeEventListener("keydown", escape));
    });

    onMounted(() => {
      const node = areaRef.value;
      if (!node) return;
      let observer: ResizeObserver | undefined;
      const read = () => {
        const rect = node.getBoundingClientRect();
        const w = node.clientWidth || rect.width;
        const h = node.clientHeight || rect.height;
        if (measure.value.w !== w || measure.value.h !== h) measure.value = { w, h };
      };
      read();
      if (typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver(read);
      observer.observe(node);
      onScopeDispose(() => observer?.disconnect());
    });

    watch(
      () => props.compaction,
      (value) => {
        if (value) localSide.value = "after";
      },
    );

    const derived = computed(() => {
      const side: "before" | "after" = props.compaction ? (props.view ?? localSide.value) : "after";
      const sides = side === "before" && props.compaction ? before.value : shown.value;
      const used = sides.reduce((sum, block) => sum + block.tokens, 0);
      const windowSize = current.value?.limit ?? props.limit;
      const limitValue = validLimit(windowSize) ? windowSize : Math.max(1, used);
      const free = Math.max(0, limitValue - used);
      const ratio = used / limitValue;
      const level = ratio >= 0.95 ? "full" : ratio >= 0.8 ? "high" : undefined;
      const blocksById = new Map(sides.map((block) => [block.id, block] as const));
      const beforeIds = new Set(before.value.map((block) => block.id));
      return { side, sides, used, limitValue, free, ratio, level, blocksById, beforeIds };
    });

    const placed = computed(() => {
      const { sides, free } = derived.value;
      const entries: Array<{ id: string; block: ContextBlock | null; value: number }> = sides
        .filter((block) => block.tokens > 0)
        .map((block) => ({ id: block.id, block, value: block.tokens }));
      if (free > 0) entries.push({ id: FREE_ID, block: null, value: free });
      const boxes = new Map<string, Box>();
      const { w, h } = measure.value;
      if (w > 0 && h > 0 && entries.length > 0) {
        layout(entries, { x: GAP, y: GAP, w: w - GAP * 2, h: h - GAP * 2 }, boxes);
      }
      return entries.flatMap((entry) => {
        const box = boxes.get(entry.id);
        return box ? [{ ...entry, box }] : [];
      });
    });

    const activeKey = computed(() =>
      hovered.value && hovered.value !== FREE_ID ? hovered.value : pinned.value,
    );
    const activeBlock = computed(() => {
      const key = activeKey.value;
      return key ? (derived.value.blocksById.get(key) ?? null) : null;
    });

    {
      watchEffect(
        () => {
          const tip = tipRef.value;
          const area = areaRef.value;
          const key = activeKey.value;
          const box = key ? placed.value.find((entry) => entry.id === key)?.box : undefined;
          if (!tip || !area || !box || !activeBlock.value) return;
          const width = tip.offsetWidth;
          const height = tip.offsetHeight;
          const origin = area.getBoundingClientRect();
          const clip = clipRect(area);
          const frame = {
            l: clip.left - origin.left + 8,
            t: clip.top - origin.top + 8,
            r: clip.right - origin.left - 8,
            b: clip.bottom - origin.top - 8,
          };
          const left = Math.max(frame.l, Math.min(box.x + box.w / 2 - width / 2, frame.r - width));
          const above = box.y - height - 8;
          const below = box.y + box.h + 8;
          const top =
            above >= frame.t
              ? above
              : below + height <= frame.b
                ? below
                : Math.max(frame.t, Math.min(box.y + 8, frame.b - height));
          tip.style.left = `${left}px`;
          tip.style.top = `${top}px`;
        },
        { flush: "post" },
      );
    }

    const fateFor = (id: string): Fate =>
      props.compaction?.summarized?.includes(id)
        ? "summarized"
        : props.compaction?.dropped?.includes(id)
          ? "dropped"
          : "kept";

    const changeSide = (next: "before" | "after") => {
      localSide.value = next;
      props.onViewChange?.(next);
    };

    return () => {
      const { side, sides, used, limitValue, ratio, level, beforeIds } = derived.value;
      const { class: attrClass, ...rest } = attrs;
      const currentAgent = current.value;

      const logo = (icon: VNode | string | number | null | undefined) =>
        h("span", { class: "ui-cmpc__logo", "aria-hidden": "true", onErrorCapture: hideBroken }, [
          icon,
        ]);

      const triggerChildren = () => [
        currentAgent?.icon ? logo(currentAgent.icon) : null,
        h("span", { class: "ui-cmpc__model" }, [currentAgent?.name]),
        validLimit(currentAgent?.limit)
          ? h("span", { class: "ui-cmpc__limit" }, [shortTokens(limitValue)])
          : null,
        h(
          "svg",
          { class: "ui-cmpc__chev", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
          [
            h("path", {
              d: "m3.5 4.75 2.5 2.5 2.5-2.5",
              stroke: "currentColor",
              "stroke-width": "1.4",
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            }),
          ],
        ),
      ];

      const pick = h("span", { class: "ui-cmpc__pick" }, [
        h(
          DropdownMenu,
          {
            open: menu.value,
            onOpenChange: (next: boolean) => {
              menu.value = next;
            },
          },
          {
            default: () => [
              currentAgent
                ? h(
                    DropdownMenuTrigger,
                    { unstyled: true, asChild: true },
                    {
                      default: triggerChildren,
                      render: ({
                        props: partProps,
                        children,
                      }: {
                        props: Record<string, unknown>;
                        children?: unknown;
                      }) =>
                        h(
                          Button,
                          {
                            ...partProps,
                            unstyled: true,
                            type: "button",
                            className: "ui-cmpc__who ui-cmpc__agent",
                            title: currentAgent.name,
                          },
                          { default: () => (children ? h(children as never) : triggerChildren()) },
                        ),
                    },
                  )
                : (props.model || props.modelIcon) &&
                  h("span", { class: "ui-cmpc__who", title: props.model }, [
                    props.modelIcon ? logo(props.modelIcon) : null,
                    props.model ? h("span", { class: "ui-cmpc__model" }, [props.model]) : null,
                    validLimit(props.limit)
                      ? h("span", { class: "ui-cmpc__limit" }, [shortTokens(limitValue)])
                      : null,
                  ]),
              currentAgent
                ? h(
                    DropdownMenuContent,
                    { unstyled: true, className: "ui-cmpc__menu" },
                    {
                      render: ({
                        props: partProps,
                        children,
                      }: {
                        props: Record<string, unknown>;
                        children?: unknown;
                      }) => h("span", partProps, [h(children as never)]),
                      default: () => [
                        h(
                          DropdownMenuRadioGroup,
                          {
                            value: currentAgent.id,
                            onValueChange: (next: string) => {
                              if (next !== currentAgent.id) props.onAgentChange?.(next);
                            },
                          },
                          {
                            default: () =>
                              list.value.map((candidate) =>
                                h(
                                  DropdownMenuRadioItem,
                                  {
                                    key: candidate.id,
                                    unstyled: true,
                                    closeOnSelect: true,
                                    value: candidate.id,
                                    className: "ui-cmpc__option",
                                  },
                                  {
                                    default: () => [
                                      logo(candidate.icon),
                                      h(
                                        "span",
                                        {
                                          class: "ui-cmpc__option-text",
                                          title: [candidate.name, candidate.model]
                                            .filter(Boolean)
                                            .join(" · "),
                                        },
                                        [
                                          h("span", { class: "ui-cmpc__option-name" }, [
                                            candidate.name,
                                          ]),
                                          candidate.model
                                            ? h("span", { class: "ui-cmpc__option-model" }, [
                                                candidate.model,
                                              ])
                                            : null,
                                        ],
                                      ),
                                      validLimit(candidate.limit)
                                        ? h("span", { class: "ui-cmpc__limit" }, [
                                            shortTokens(candidate.limit),
                                          ])
                                        : null,
                                    ],
                                  },
                                ),
                              ),
                          },
                        ),
                      ],
                    },
                  )
                : null,
            ],
          },
        ),
      ]);
      const header = h("header", { class: "ui-cmpc__bar" }, [
        h("span", { class: "ui-cmpc__mark" }, [MarkIcon()]),
        h("span", { class: "ui-cmpc__title", id: titleId, title: props.title }, [props.title]),
        pick,
        props.status
          ? h("span", { class: "ui-cmpc__status", title: props.status, key: props.status }, [
              StatusSpinner(),
              h("span", { class: "ui-cmpc__status-text" }, [props.status]),
            ])
          : null,
        h("span", { class: "ui-cmpc__sum" }, [
          props.compaction
            ? h(
                "span",
                { class: "ui-cmpc__compare", role: "group", "aria-label": "Compaction" },
                (["before", "after"] as const).map((entry) =>
                  h(
                    Button,
                    {
                      key: entry,
                      unstyled: true,
                      type: "button",
                      "aria-pressed": side === entry,
                      onClick: () => changeSide(entry),
                    },
                    { default: () => (entry === "before" ? "Before" : "After") },
                  ),
                ),
              )
            : null,
          h("span", undefined, [
            h("b", { class: "ui-cmpc__used" }, [shortTokens(used)]),
            ` / ${shortTokens(limitValue)}`,
          ]),
          h("span", { class: "ui-cmpc__pct", "data-level": level }, [
            `${Math.round(ratio * 100)}%`,
          ]),
        ]),
      ]);

      const area = h(
        "div",
        {
          ref: areaRef,
          class: "ui-cmpc__area",
          role: "list",
          "aria-labelledby": titleId,
          onMouseleave: () => {
            hovered.value = null;
          },
        },
        placed.value.map((item) => {
          const isFree = item.id === FREE_ID;
          const block = item.block;
          const { box } = item;
          const name = box.w >= 54 && box.h >= 28;
          const tokens = name && box.h >= 44;
          const kind = tokens && box.w >= 120;
          const fate: Fate | "summary" | undefined =
            isFree || !props.compaction
              ? undefined
              : side === "before"
                ? beforeIds.has(item.id)
                  ? fateFor(item.id)
                  : undefined
                : item.id === props.compaction.summary
                  ? "summary"
                  : undefined;
          const label = block
            ? `${block.label}, ${KIND_LABEL[block.kind]} – ${shortTokens(item.value)} tokens`
            : `Free – ${shortTokens(item.value)} tokens`;
          return h(
            "div",
            {
              key: item.id,
              role: "listitem",
              class: "ui-cmpc__tile",
              "data-kind": isFree ? "free" : block?.kind,
              "data-fate": fate,
              "data-dim": hovered.value && hovered.value !== item.id ? "" : undefined,
              "aria-label": label,
              "data-pinned": pinned.value === item.id ? "" : undefined,
              style: {
                "--x": `${box.x}px`,
                "--y": `${box.y}px`,
                "--w": `${box.w}px`,
                "--h": `${box.h}px`,
              } as TileStyle,
              onMouseenter: () => {
                hovered.value = item.id;
              },
              onClick: () => {
                if (isFree) {
                  props.onSelect?.(null);
                  return;
                }
                pinned.value = pinned.value === item.id ? null : item.id;
                props.onSelect?.(block ?? null);
              },
            },
            [
              side === "before" &&
              block &&
              beforeIds.has(item.id) &&
              fateFor(item.id) === "summarized" &&
              box.w >= 40 &&
              box.h >= 28
                ? h(
                    "span",
                    {
                      class: "ui-cmpc__badge",
                      title: "Summarized – click for more",
                      "aria-hidden": "true",
                    },
                    [FoldIcon()],
                  )
                : null,
              h("span", { class: "ui-cmpc__label", "aria-hidden": "true" }, [
                h("span", { class: "ui-cmpc__name", "data-show": name ? "" : undefined }, [
                  block?.icon && !isFree
                    ? h("span", { class: "ui-cmpc__icon", onErrorCapture: hideBroken }, [
                        block.icon,
                      ])
                    : null,
                  isFree ? "Free" : block?.label,
                ]),
                h("span", { class: "ui-cmpc__tokens", "data-show": tokens ? "" : undefined }, [
                  shortTokens(item.value),
                  block
                    ? h("span", { class: "ui-cmpc__kind", "data-show": kind ? "" : undefined }, [
                        " ",
                        side === "before" && beforeIds.has(item.id)
                          ? h(
                              Roll,
                              { k: fateFor(item.id) },
                              {
                                default: () =>
                                  h("span", { "data-fate": fateFor(item.id) }, [
                                    FATE_LABEL[fateFor(item.id)],
                                  ]),
                              },
                            )
                          : h(
                              Roll,
                              { k: "kind" },
                              {
                                default: () => `· ${KIND_LABEL[block.kind]}`,
                              },
                            ),
                      ])
                    : null,
                ]),
              ]),
            ],
          );
        }),
      );

      const active = activeBlock.value;
      const tip =
        activeKey.value && active
          ? h("div", { ref: tipRef, class: "ui-cmpc__tip", role: "tooltip" }, [
              h("span", { class: "ui-cmpc__tip-head" }, [
                active.icon
                  ? logo(active.icon)
                  : h("span", {
                      class: "ui-cmpc__swatch",
                      "data-kind": active.kind,
                      "aria-hidden": "true",
                    }),
                h("span", { class: "ui-cmpc__tip-name" }, [active.label]),
              ]),
              h("span", { class: "ui-cmpc__tip-meta" }, [
                `${KIND_LABEL[active.kind]} · ${shortTokens(active.tokens)} tokens · `,
                `${(Math.round((active.tokens / limitValue) * 1000) / 10).toLocaleString("en-US")}%`,
              ]),
              active.detail ? h("span", { class: "ui-cmpc__tip-detail" }, [active.detail]) : null,
              props.compaction && side === "before" && beforeIds.has(active.id)
                ? h("span", { class: "ui-cmpc__tip-fate", "data-fate": fateFor(active.id) }, [
                    FATE_ICON[fateFor(active.id)](),
                    fateFor(active.id) === "summarized"
                      ? "Folded into the summary"
                      : fateFor(active.id) === "dropped"
                        ? "Dropped when it compacted"
                        : "Kept as it was",
                  ])
                : null,
              props.compaction && side === "after" && active.id === props.compaction.summary
                ? h("span", { class: "ui-cmpc__tip-fate", "data-fate": "summary" }, [
                    FoldIcon(),
                    (() => {
                      const folded = before.value.filter((entry) =>
                        props.compaction?.summarized?.includes(entry.id),
                      );
                      return `From ${folded.length.toLocaleString("en-US")} ${
                        folded.length === 1 ? "block" : "blocks"
                      }, ${shortTokens(folded.reduce((sum, entry) => sum + entry.tokens, 0))} before`;
                    })(),
                  ])
                : null,
              Array.isArray(active.items) && active.items.length > 0
                ? h("ul", { class: "ui-cmpc__tip-items" }, [
                    ...active.items.slice(0, active.items.length > 12 ? 11 : 12).map((entry) =>
                      h("li", { key: entry.label }, [
                        entry.icon
                          ? h(
                              "span",
                              {
                                class: "ui-cmpc__logo",
                                "aria-hidden": "true",
                                onErrorCapture: hideBroken,
                              },
                              [entry.icon],
                            )
                          : null,
                        h("span", { class: "ui-cmpc__tip-item" }, [entry.label]),
                      ]),
                    ),
                    active.items.length > 12
                      ? h("li", { class: "ui-cmpc__tip-more" }, [
                          `+${(active.items.length - 12 + 1).toLocaleString("en-US")} more`,
                        ])
                      : null,
                  ])
                : null,
            ])
          : null;

      const classValue = cn("ui-cmpc", props.className, attrClass as string | undefined);

      return h("div", { ...rest, class: classValue || undefined }, [
        header,
        area,
        tip,
        dateRow(
          props.compaction ? { ...props.compaction, before: before.value } : props.compaction,
          shown.value,
        ),
      ]);
    };
  },
});
