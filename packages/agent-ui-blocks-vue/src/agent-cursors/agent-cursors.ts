import {
  computed,
  defineComponent,
  h,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  watch,
  watchEffect,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-cursors/agent-cursors.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Input } from "@danzatsu/agent-ui-vue/input";
import { Tabs, TabsList, TabsTrigger } from "@danzatsu/agent-ui-vue/tabs";

export type CursorKind = "title" | "heading" | "paragraph" | "item" | "code" | "image" | "table";

export interface CursorBlock {
  id: string;
  kind?: CursorKind;
  text?: string;
  width?: number;
  ratio?: number;
  float?: "left" | "right";
  loading?: boolean;
  src?: string;
  alt?: string;
  tone?: "gray" | "blue" | "green" | "amber";
  rows?: CursorBlock[][];
  addRow?: boolean;
}

export interface CursorAgent {
  id: string;
  name: string;
  color?: string;
  avatar?: VNode | string | number | null;
  tint?: string;
  cost?: number;
}

export interface CursorState {
  block: string;
  at?: number;
  in?: string;
  select?: number;
  point?: string;
  doing?: string;
  typing?: boolean;
  press?: boolean;
}

export interface CursorComment {
  id: string;
  agent: string;
  block: string;
  at?: number;
  x?: number;
  y?: number;
  text: string;
  open?: boolean;
}

export interface CursorSuggestion {
  id: string;
  agent: string;
  block: string;
  at: number;
  remove?: number;
  insert?: string;
  note?: string;
}

export interface AgentCursorsProps {
  agents: CursorAgent[];
  blocks: CursorBlock[];
  cursors?: Record<string, CursorState | null>;
  comments?: CursorComment[];
  onResolveComment?: (comment: CursorComment) => void;
  onReply?: (comment: CursorComment, text: string) => void;
  height?: number;
  tabs?: { id: string; label: string }[];
  tab?: string;
  onTabChange?: (id: string) => void;
  renderCost?: (cost: number) => string;
  suggestions?: CursorSuggestion[];
  onAccept?: (suggestion: CursorSuggestion) => void;
  onReject?: (suggestion: CursorSuggestion) => void;
  onAcceptAll?: () => void;
  following?: string | null;
  onFollowingChange?: (id: string | null) => void;
  title?: string;
  className?: string;
}

const NO_COMMENTS: CursorComment[] = [];
const NO_SUGGESTIONS: CursorSuggestion[] = [];
const NO_CURSORS: Record<string, CursorState | null> = {};

const PIN_WIDTH = 248;
const DRAWER_WIDTH = 260;

type Rect = { x: number; y: number; w: number; h: number };

type Layout = {
  cursors: Record<string, Rect>;
  marks: { key: string; rect: Rect; color: string; dim: boolean }[];
  pins: Record<string, { x: number; y: number; up: boolean }>;
  drawerPositions: Record<string, { x: number; y: number }>;
};

const EMPTY_LAYOUT: Layout = { cursors: {}, marks: [], pins: {}, drawerPositions: {} };

function dollars(amount: number): string {
  if (amount <= 0) return "$0";
  return `$${amount.toFixed(2)}`;
}

function bitsOf(seed: string): boolean[] {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Array.from({ length: 9 }, (_, bit) => ((hash >>> bit) & 1) === 1);
}

function Mark({ seed }: { seed: string }): VNode {
  const bits = bitsOf(seed);
  return h(
    "svg",
    { viewBox: "0 0 3 3", "aria-hidden": "true" },
    bits.map((on, index) =>
      on
        ? h("rect", {
            key: index,
            x: (index % 3) + 0.12,
            y: Math.floor(index / 3) + 0.12,
            width: 0.76,
            height: 0.76,
            rx: 0.18,
            fill: "currentColor",
          })
        : null,
    ),
  );
}

type Segment = { node: Text; start: number; end: number };

function segmentsOf(root: HTMLElement): Segment[] {
  const out: Segment[] = [];
  let cursor = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node instanceof Text)) continue;
    const text = node;
    const parent = text.parentElement;
    if (parent?.closest(".ui-acuc__ins")) continue;
    const length = text.data.length;
    // Whitespace-only nodes are template indentation, not part of the block text, so they
    // must not advance the offset the cursor anchors are measured against.
    if (!length || !/\S/.test(text.data)) continue;
    out.push({ node: text, start: cursor, end: cursor + length });
    cursor += length;
  }
  return out;
}

function nodeAt(segments: Segment[], offset: number): { node: Text; offset: number } | null {
  for (const segment of segments) {
    if (offset >= segment.start && offset <= segment.end)
      return {
        node: segment.node,
        offset: Math.min(segment.node.data.length, offset - segment.start),
      };
  }
  const last = segments.at(-1);
  return last ? { node: last.node, offset: last.node.data.length } : null;
}

function rectBetween(root: HTMLElement, from: number, to: number): Rect | null {
  const segments = segmentsOf(root);
  const left = nodeAt(segments, from);
  const right = nodeAt(segments, to);
  if (!left || !right) return null;
  const range = document.createRange();
  range.setStart(left.node, left.offset);
  range.setEnd(right.node, right.offset);
  if (typeof range.getBoundingClientRect !== "function") return null;
  const box = range.getBoundingClientRect();
  if (!box.width && !box.height) return null;
  return { x: box.left, y: box.top, w: box.width, h: box.height };
}

/** Writes one suggestion into the text it points at and moves the others in that block along. */
export function acceptSuggestion(
  blocks: CursorBlock[],
  suggestions: CursorSuggestion[],
  id: string,
): { blocks: CursorBlock[]; suggestions: CursorSuggestion[] } {
  const target = suggestions.find((entry) => entry.id === id);
  if (!target) return { blocks, suggestions };
  const grow = (target.insert ?? "").length - (target.remove ?? 0);
  return {
    blocks: blocks.map((block) => {
      if (block.id !== target.block || block.text === undefined) return block;
      const head = block.text.slice(0, target.at);
      const tail = block.text.slice(target.at + (target.remove ?? 0));
      return { ...block, text: head + (target.insert ?? "") + tail };
    }),
    suggestions: suggestions
      .filter((entry) => entry.id !== id)
      .map((entry) =>
        entry.block === target.block && entry.at >= target.at + (target.remove ?? 0)
          ? Object.assign({}, entry, { at: Math.max(target.at, entry.at + grow) })
          : entry,
      ),
  };
}

const elementOf = (node: unknown): HTMLElement | null => {
  const instance = node as { $el?: HTMLElement } | null;
  return instance?.$el ?? (node as HTMLElement | null);
};

export const AgentCursors = defineComponent({
  name: "AgentCursors",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<CursorAgent[]>, required: true },
    blocks: { type: Array as PropType<CursorBlock[]>, required: true },
    cursors: {
      type: Object as PropType<Record<string, CursorState | null>>,
      default: () => NO_CURSORS,
    },
    comments: { type: Array as PropType<CursorComment[]>, default: () => NO_COMMENTS },
    onResolveComment: {
      type: Function as PropType<(comment: CursorComment) => void>,
      default: undefined,
    },
    onReply: {
      type: Function as PropType<(comment: CursorComment, text: string) => void>,
      default: undefined,
    },
    height: { type: Number, default: undefined },
    tabs: { type: Array as PropType<{ id: string; label: string }[]>, default: undefined },
    tab: { type: String, default: undefined },
    onTabChange: {
      type: Function as PropType<(id: string) => void>,
      default: undefined,
    },
    renderCost: {
      type: Function as PropType<(cost: number) => string>,
      default: dollars,
    },
    suggestions: { type: Array as PropType<CursorSuggestion[]>, default: () => NO_SUGGESTIONS },
    onAccept: {
      type: Function as PropType<(suggestion: CursorSuggestion) => void>,
      default: undefined,
    },
    onReject: {
      type: Function as PropType<(suggestion: CursorSuggestion) => void>,
      default: undefined,
    },
    onAcceptAll: { type: Function as PropType<() => void>, default: undefined },
    following: { type: String as PropType<string | null>, default: undefined },
    onFollowingChange: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    title: { type: String, default: "Untitled" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId();
    const sheetRef = shallowRef<HTMLElement | null>(null);
    const blockNodes = new Map<string, HTMLElement>();
    const anchorNodes = new Map<string, HTMLElement>();
    const pinNodes = new Map<string, HTMLElement>();

    const ownTab = shallowRef<string | undefined>(props.tabs?.[0]?.id);
    const ownFollow = shallowRef<string | null>(null);
    const openSuggestion = shallowRef<string | null>(null);
    const openPin = shallowRef<string | null>(null);
    const reply = shallowRef("");
    const layout = shallowRef<Layout>(EMPTY_LAYOUT);
    const liveWord = shallowRef("");
    const announced = shallowRef<Set<string> | null>(null);
    const acceptRef = shallowRef<HTMLElement | null>(null);

    const activeTab = computed(() => props.tab ?? ownTab.value);
    const followed = computed(() =>
      props.following === undefined ? ownFollow.value : props.following,
    );

    const agentOf = (id: string | undefined): CursorAgent | undefined =>
      id === undefined ? undefined : props.agents.find((entry) => entry.id === id);

    const pick = (id: string | null): void => {
      if (props.following === undefined) ownFollow.value = id;
      props.onFollowingChange?.(id);
    };

    const editsByBlock = computed(() => {
      const map = new Map<string, CursorSuggestion[]>();
      for (const edit of props.suggestions) {
        const list = map.get(edit.block);
        if (list) list.push(edit);
        else map.set(edit.block, [edit]);
      }
      return map;
    });

    const holders = computed(() => {
      const map = new Map<string, string>();
      for (const [agentId, state] of Object.entries(props.cursors)) {
        if (state?.point) map.set(state.point, agentId);
      }
      return map;
    });

    const measure = () => {
      const sheet = sheetRef.value;
      if (!sheet) return;
      const origin = sheet.getBoundingClientRect();
      const rebase = (rect: Rect): Rect => ({
        x: rect.x - origin.left,
        y: rect.y - origin.top,
        w: rect.w,
        h: rect.h,
      });
      const next: Layout = { cursors: {}, marks: [], pins: {}, drawerPositions: {} };

      for (const suggestion of props.suggestions) {
        const node = anchorNodes.get(suggestion.id);
        if (!node) continue;
        const box = node.getBoundingClientRect();
        const rect = rebase({ x: box.left, y: box.top, w: box.width, h: box.height });
        next.drawerPositions[suggestion.id] = {
          x: Math.max(4, Math.min(rect.x, origin.width - DRAWER_WIDTH - 4)),
          y: rect.y + Math.max(18, rect.h) + 10,
        };
      }

      for (const comment of props.comments) {
        const block = blockNodes.get(comment.block);
        if (!block) continue;
        const base =
          comment.at !== undefined ? rectBetween(block, comment.at, comment.at + 1) : null;
        const blockBox = block.getBoundingClientRect();
        const x = base
          ? rebase(base).x
          : blockBox.left - origin.left + (comment.x ?? 0.5) * blockBox.width;
        const y = base ? rebase(base).y : blockBox.top - origin.top + (comment.y ?? 0);
        next.pins[comment.id] = {
          x: Math.max(12, x),
          y,
          up: y + (comment.open ? PIN_WIDTH : 30) - 12 > 320 + (props.height ?? 0) / 2 && y < 180,
        };
      }

      for (const [agentId, state] of Object.entries(props.cursors)) {
        if (!state) continue;
        const block = blockNodes.get(state.block);
        if (!block) continue;
        const caret =
          state.in !== undefined
            ? (() => {
                const node = anchorNodes.get(state.in);
                if (!node) return null;
                const box = node.getBoundingClientRect();
                const rect = rebase({ x: box.left, y: box.top, w: box.width, h: box.height });
                const at = state.at ?? 0;
                return rectBetween(block, at, at + 1) ?? { x: rect.x, y: rect.y, w: 0, h: rect.h };
              })()
            : rectBetween(block, state.at ?? 0, (state.at ?? 0) + 1);
        if (!caret) continue;
        const point = rebase(caret);
        next.cursors[agentId] = { x: point.x, y: point.y, w: 0, h: Math.max(12, point.h) };
        const select = state.select ?? 0;
        if (select > 0) {
          const range = rectBetween(block, state.at ?? 0, (state.at ?? 0) + select);
          if (range) {
            const rect = rebase(range);
            next.marks.push({
              key: `${uid}-${agentId}-select`,
              rect,
              color: agentOf(agentId)?.color ?? "var(--ui-acuc-agent)",
              dim:
                followed.value !== null &&
                followed.value !== undefined &&
                followed.value !== agentId,
            });
          }
        }
      }
      layout.value = next;
    };

    watchEffect(measure, { flush: "post" });

    onMounted(() => {
      const sheet = sheetRef.value;
      if (!sheet || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => measure());
      observer.observe(sheet);
      onScopeDispose(() => observer.disconnect());
    });

    watch(
      [() => props.suggestions, () => props.comments],
      () => {
        const ids = new Set([
          ...props.suggestions.map((suggestion) => suggestion.id),
          ...props.comments.map((comment) => comment.id),
        ]);
        if (announced.value) {
          const nextSuggestion = props.suggestions.find((entry) => !announced.value?.has(entry.id));
          const nextComment = props.comments.find((entry) => !announced.value?.has(entry.id));
          if (nextSuggestion) {
            const name = agentOf(nextSuggestion.agent)?.name;
            if (name)
              liveWord.value = `${name} suggests a change${nextSuggestion.note ? `: ${nextSuggestion.note}` : ""}`;
          } else if (nextComment) {
            const name = agentOf(nextComment.agent)?.name;
            if (name) liveWord.value = `${name} is writing a comment`;
          }
        }
        announced.value = ids;
      },
      { flush: "post" },
    );

    watch(
      openSuggestion,
      (id) => {
        if (!id) return;
        void nextTick(() => acceptRef.value?.focus());
      },
      { flush: "post" },
    );

    const renderBlockText = (block: CursorBlock): string | (string | VNode)[] => {
      const edits = [...(editsByBlock.value.get(block.id) ?? [])].toSorted(
        (left, right) => left.at - right.at,
      );
      const text = block.text ?? "";
      if (!edits.length) return text;
      const pieces: Array<string | VNode> = [];
      let cursor = 0;
      for (const edit of edits) {
        const from = Math.min(text.length, Math.max(cursor, edit.at));
        if (from > cursor) pieces.push(text.slice(cursor, from));
        const agent = agentOf(edit.agent);
        const color = agent?.color ?? "var(--ui-acuc-agent)";
        const label = `${agent?.name ?? "An agent"} suggests ${edit.remove ? "removing" : "adding"}: ${
          edit.insert ?? text.slice(edit.at, edit.at + (edit.remove ?? 0))
        }`;
        const open = openSuggestion.value === edit.id;
        const toggle = () => {
          openSuggestion.value = edit.id;
        };
        const keydown = (event: KeyboardEvent) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openSuggestion.value = edit.id;
          }
        };
        const bindAnchor = (node: unknown) => {
          const el = elementOf(node);
          if (el) anchorNodes.set(edit.id, el);
        };
        if (edit.remove) {
          pieces.push(
            h(
              "span",
              {
                key: `del-${edit.id}`,
                ref: bindAnchor,
                class: "ui-acuc__del",
                style: withVars({ "--ui-acuc-c": color }),
                role: "button",
                tabindex: 0,
                "aria-label": label,
                "aria-haspopup": "dialog",
                "data-open": open ? "" : undefined,
                onClick: toggle,
                onKeydown: keydown,
              },
              [text.slice(edit.at, edit.at + (edit.remove ?? 0))],
            ),
          );
        }
        if ((edit.insert ?? "").length > 0) {
          pieces.push(
            h(
              "span",
              {
                key: `ins-${edit.id}`,
                ref: bindAnchor,
                class: "ui-acuc__ins",
                style: withVars({ "--ui-acuc-c": color }),
                role: "button",
                tabindex: 0,
                "aria-label": label,
                "aria-haspopup": "dialog",
                "data-open": open ? "" : undefined,
                onClick: toggle,
                onKeydown: keydown,
              },
              [edit.insert],
            ),
          );
        }
        cursor = Math.min(text.length, from + (edit.remove ?? 0));
      }
      if (cursor < text.length) pieces.push(text.slice(cursor));
      return pieces;
    };

    const bind = (id: string) => (node: unknown) => {
      const el = elementOf(node);
      if (el) blockNodes.set(id, el);
      else blockNodes.delete(id);
    };

    const renderImage = (block: CursorBlock): VNode => {
      const holder = holders.value.get(block.id);
      const state = holder ? props.cursors[holder] : null;
      const held = Boolean(state?.point);
      const width = block.float ? `${Math.round((block.width ?? 0.5) * 100)}%` : "100%";
      return h(
        "figure",
        {
          key: block.id,
          class: "ui-acuc__figure",
          "data-float": block.float,
          style: { width },
          ref: bind(block.id),
        },
        [
          h(
            "div",
            {
              class: "ui-acuc__img",
              "data-held": held ? "" : undefined,
              style: withVars({
                aspectRatio: String(block.ratio ?? 1.5),
                "--ui-acuc-c": agentOf(holder)?.color ?? "var(--ui-acuc-agent)",
              }),
            },
            [
              block.loading ? h("span", { class: "ui-acuc__shimmer" }) : null,
              block.src ? h("img", { src: block.src, alt: block.alt ?? "" }) : null,
              ...(held
                ? [
                    ...(["tl", "tr", "bl", "br"] as const).map((at) =>
                      h("span", {
                        key: `handle-${at}`,
                        class: "ui-acuc__handle",
                        "data-at": at,
                        "aria-hidden": "true",
                      }),
                    ),
                    h("span", { key: "size", class: "ui-acuc__size" }, [
                      `${Math.round((block.width ?? 0.5) * 100)}%`,
                    ]),
                  ]
                : []),
            ],
          ),
          block.text ? h("figcaption", { class: "ui-acuc__caption" }, [block.text]) : null,
        ],
      );
    };

    const renderTable = (block: CursorBlock): VNode => {
      const rows = block.rows ?? [];
      const [head = [], ...rest] = rows;
      return h("div", { key: block.id, class: "ui-acuc__table-card", ref: bind(block.id) }, [
        h("table", { class: "ui-acuc__table" }, [
          head.length
            ? h("thead", undefined, [
                h("tr", undefined, [
                  head.map((cell) => h("th", { key: cell.id, scope: "col" }, [cell.text])),
                ]),
              ])
            : null,
          h("tbody", undefined, [
            rest.map((row) =>
              h("tr", { key: row[0]?.id ?? row.map((cell) => cell.id).join("-") }, [
                row.map((cell) =>
                  h("td", { key: cell.id }, [
                    cell.tone
                      ? h("span", { class: "ui-acuc__pill", "data-tone": cell.tone }, [cell.text])
                      : cell.text,
                  ]),
                ),
              ]),
            ),
          ]),
          block.addRow
            ? h("tfoot", undefined, [
                h("tr", undefined, [
                  h("td", { colspan: Math.max(head.length, 1), "aria-label": "Add row" }, [
                    h(
                      "span",
                      {
                        class: "ui-acuc__add",
                        "data-block": `${block.id}:add`,
                        "data-hover": Object.values(props.cursors).some(
                          (state) => state?.block === `${block.id}:add`,
                        )
                          ? ""
                          : undefined,
                        "data-pressed": Object.values(props.cursors).some(
                          (state) => state?.block === `${block.id}:add` && state.press,
                        )
                          ? ""
                          : undefined,
                      },
                      [
                        h(
                          "svg",
                          {
                            width: "14",
                            height: "14",
                            viewBox: "0 0 24 24",
                            fill: "none",
                            stroke: "currentColor",
                            "stroke-width": "2",
                            "stroke-linecap": "round",
                            "aria-hidden": "true",
                          },
                          [h("path", { d: "M12 5v14M5 12h14" })],
                        ),
                        h("span", { "data-from": "0" }, ["Add row"]),
                      ],
                    ),
                  ]),
                ]),
              ])
            : null,
        ]),
      ]);
    };

    const renderBlock = (block: CursorBlock): VNode => {
      if (block.kind === "image") return renderImage(block);
      if (block.kind === "table") return renderTable(block);
      if (block.kind === "code")
        return h("pre", { key: block.id, class: "ui-acuc__code" }, [
          h("code", { class: "ui-acuc__block", ref: bind(block.id) }, [renderBlockText(block)]),
        ]);
      if (block.kind === "title")
        return h(
          "h1",
          { key: block.id, class: "ui-acuc__block ui-acuc__block--title", ref: bind(block.id) },
          [renderBlockText(block)],
        );
      if (block.kind === "heading")
        return h(
          "h2",
          { key: block.id, class: "ui-acuc__block ui-acuc__block--heading", ref: bind(block.id) },
          [renderBlockText(block)],
        );
      return h("p", { key: block.id, class: "ui-acuc__block", ref: bind(block.id) }, [
        renderBlockText(block),
      ]);
    };

    const renderBody = (): VNode[] => {
      const out: VNode[] = [];
      let items: CursorBlock[] = [];
      const flush = (): void => {
        if (!items.length) return;
        const list = items;
        items = [];
        out.push(
          h("ul", { key: `list-${list[0]?.id ?? "x"}`, class: "ui-acuc__list" }, [
            list.map((item) =>
              h(
                "li",
                { key: item.id, class: "ui-acuc__block ui-acuc__block--item", ref: bind(item.id) },
                [renderBlockText(item)],
              ),
            ),
          ]),
        );
      };
      for (const block of props.blocks) {
        if (block.kind === "item") {
          items.push(block);
          continue;
        }
        flush();
        out.push(renderBlock(block));
      }
      flush();
      return out;
    };

    const followedHere = (agentId: string): boolean => {
      const state = props.cursors[agentId];
      return Boolean(state && state.block === activeTab.value);
    };

    const total = computed(() => props.agents.reduce((sum, agent) => sum + (agent.cost ?? 0), 0));
    const openEdit = computed(
      () => props.suggestions.find((edit) => edit.id === openSuggestion.value) ?? null,
    );

    const closeDrawer = (): void => {
      const id = openSuggestion.value;
      openSuggestion.value = null;
      if (id) anchorNodes.get(id)?.focus();
    };

    const pinKeyDown = (_comment: CursorComment) => (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        openPin.value = null;
        reply.value = "";
      }
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const current = activeTab.value;
      const follow = followed.value;
      const openEditValue = openEdit.value;

      const faceStyle = (agent: CursorAgent, index: number) =>
        withVars({
          "--ui-acuc-c": agent.color ?? "var(--ui-acuc-agent)",
          "--ui-acuc-tint":
            agent.tint ??
            `color-mix(in srgb, ${agent.color ?? "var(--ui-acuc-agent)"} 16%, var(--ui-acuc-card))`,
          zIndex: index + 1,
        });

      const tabsList = props.tabs?.length
        ? h(
            TabsList,
            { unstyled: true, className: "ui-acuc__tabs", "aria-label": "Documents" },
            {
              default: () =>
                props.tabs!.map((entry) =>
                  h(
                    TabsTrigger,
                    { unstyled: true, key: entry.id, value: entry.id, className: "ui-acuc__tab" },
                    { default: () => [entry.label] },
                  ),
                ),
            },
          )
        : null;

      const people = h("span", { class: "ui-acuc__people" }, [
        ...props.agents.map((agent, index) => {
          const here = followedHere(agent.id);
          const state = props.cursors[agent.id];
          const cost = agent.cost ?? 0;
          return h(
            Button,
            {
              key: agent.id,
              unstyled: true,
              type: "button",
              className: "ui-acuc__face",
              "aria-pressed": follow === agent.id,
              "aria-label": `${agent.name}, ${state?.doing ?? "looking on"}`,
              "data-here": here ? "" : undefined,
              style: faceStyle(agent, index),
              onClick: () => pick(follow === agent.id ? null : agent.id),
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  pick(follow === agent.id ? null : agent.id);
                }
              },
            },
            {
              default: () => [
                agent.avatar
                  ? h("span", { class: "ui-acuc__face-mark" }, [agent.avatar])
                  : h("span", { class: "ui-acuc__face-initial" }, [agent.name.slice(0, 1)]),
                h("span", { class: "ui-acuc__face-tip", role: "presentation" }, [
                  h("b", undefined, [agent.name]),
                  h("span", undefined, [
                    cost > 0
                      ? `${state?.doing ?? "Looking on"} · ${props.renderCost(cost)}`
                      : (state?.doing ?? "Looking on"),
                  ]),
                ]),
              ],
            },
          );
        }),
        props.agents.length > 4
          ? h("span", { class: "ui-acuc__face ui-acuc__face-more" }, [
              `+${String(props.agents.length - 4)}`,
            ])
          : null,
      ]);

      const notes = h(
        "div",
        { class: "ui-acuc__notes" },
        props.comments.map((comment) => {
          const agent = agentOf(comment.agent);
          const spot = layout.value.pins[comment.id];
          const open = comment.open === true || openPin.value === comment.id;
          return h(
            "span",
            {
              key: comment.id,
              class: "ui-acuc__pin",
              ref: (node: unknown) => {
                const el = elementOf(node);
                if (el) pinNodes.set(comment.id, el);
              },
              "data-open": open ? "" : undefined,
              "data-up": spot?.up ? "" : undefined,
              style: withVars({
                left: `${String(spot?.x ?? 0)}px`,
                top: `${String(spot?.y ?? 0)}px`,
                "--ui-acuc-c": agent?.color ?? "var(--ui-acuc-agent)",
                "--ui-acuc-pin-x": "0px",
              }),
              onKeydown: pinKeyDown(comment),
            },
            [
              h("span", { class: "ui-acuc__pin-box" }, [
                h("span", { class: "ui-acuc__pin-mark", "aria-hidden": "true" }, [
                  Mark({ seed: comment.agent }),
                ]),
                h(Button, {
                  unstyled: true,
                  type: "button",
                  className: "ui-acuc__pin-hit",
                  "aria-label": `${agent?.name ?? "An agent"} commented: ${comment.text}`,
                  "aria-expanded": open,
                  onClick: () => (openPin.value = open && !comment.open ? null : comment.id),
                }),
                h("span", { class: "ui-acuc__pin-body" }, [
                  h("span", { class: "ui-acuc__note-head" }, [
                    Mark({ seed: comment.agent }),
                    h("b", undefined, [agent?.name ?? "An agent"]),
                    h("span", undefined, ["now"]),
                  ]),
                  h("p", { class: "ui-acuc__note-text" }, [comment.text]),
                  props.onReply || props.onResolveComment
                    ? h("span", { class: "ui-acuc__pin-actions" }, [
                        props.onReply
                          ? h(Input, {
                              unstyled: true,
                              className: "ui-acuc__reply",
                              placeholder: "Reply…",
                              value: openPin.value === comment.id ? reply.value : "",
                              onFocus: () => {
                                openPin.value = comment.id;
                              },
                              onInput: (event: Event) => {
                                reply.value = (event.target as HTMLInputElement).value;
                              },
                              onKeydown: (event: KeyboardEvent) => {
                                if (event.key !== "Enter") return;
                                event.preventDefault();
                                const text = reply.value.trim();
                                if (!text) return;
                                props.onReply?.(comment, text);
                                reply.value = "";
                              },
                            })
                          : null,
                        props.onResolveComment
                          ? h(
                              Button,
                              {
                                unstyled: true,
                                type: "button",
                                className: "ui-acuc__resolve",
                                "aria-label": "Resolve comment",
                                onClick: () => props.onResolveComment?.(comment),
                              },
                              {
                                default: () => [
                                  h(
                                    "svg",
                                    {
                                      width: "14",
                                      height: "14",
                                      viewBox: "0 0 24 24",
                                      fill: "none",
                                    },
                                    [
                                      h("path", {
                                        d: "M5 13l4 4L19 7",
                                        stroke: "currentColor",
                                        "stroke-width": "2.2",
                                        "stroke-linecap": "round",
                                        "stroke-linejoin": "round",
                                      }),
                                    ],
                                  ),
                                ],
                              },
                            )
                          : null,
                      ])
                    : null,
                ]),
              ]),
            ],
          );
        }),
      );

      const cursors = h("div", { class: "ui-acuc__cursors", "aria-hidden": "true" }, [
        ...props.agents.map((agent) => {
          const state = props.cursors[agent.id];
          if (!state) return null;
          const spot = layout.value.cursors[agent.id];
          if (!spot) return null;
          const dim = follow !== null && follow !== undefined && follow !== agent.id;
          const color = agent.color ?? "var(--ui-acuc-agent)";
          return h(
            "span",
            {
              key: agent.id,
              class: "ui-acuc__cursor-in",
              style: withVars({ "--ui-acuc-c": color }),
            },
            [
              h(
                "span",
                {
                  class: "ui-acuc__cursor",
                  "data-typing": state.typing ? "" : undefined,
                  "data-free": state.point ? "" : undefined,
                  "data-in-note": state.in ? "" : undefined,
                  "data-dim": dim ? "" : undefined,
                  style: withVars({
                    transform: `translate(${String(spot.x)}px, ${String(spot.y)}px)`,
                    "--ui-acuc-h": `${String(spot.h)}px`,
                    "--ui-acuc-c": color,
                    zIndex: dim ? 1 : 2,
                  }),
                },
                [
                  h("span", { class: "ui-acuc__caret" }),
                  h(
                    "svg",
                    { class: "ui-acuc__arrow", viewBox: "0 0 19 23", "aria-hidden": "true" },
                    [
                      h("path", {
                        d: "M2.2 1.4c-.9-.4-1.8.5-1.4 1.4l4.9 17.4c.4 1.4 2.3 1.5 2.9.2l2.4-5.3 5.8-1.4c1.4-.3 1.7-2.2.4-2.9z",
                      }),
                    ],
                  ),
                  h("span", { class: "ui-acuc__flag" }, [
                    h("span", { class: "ui-acuc__flag-row" }, [
                      h("span", { class: "ui-acuc__flag-name" }, [agent.name]),
                      h("span", { class: "ui-acuc__flag-tags" }, [
                        (agent.cost ?? 0) > 0
                          ? h("span", { class: "ui-acuc__flag-tag" }, [
                              props.renderCost(agent.cost ?? 0),
                            ])
                          : null,
                      ]),
                    ]),
                    state.doing
                      ? h("span", { class: "ui-acuc__flag-doing", "data-on": "" }, [
                          h("span", undefined, [state.doing]),
                        ])
                      : h("span", { class: "ui-acuc__flag-doing" }, [h("span")]),
                  ]),
                ],
              ),
            ],
          );
        }),
      ]);

      const drawer = openEditValue
        ? h(
            "div",
            {
              class: "ui-acuc__pop",
              role: "dialog",
              "aria-label": `${agentOf(openEditValue.agent)?.name ?? "An agent"} suggestion`,
              style: {
                left: `${String(layout.value.drawerPositions[openEditValue.id]?.x ?? 0)}px`,
                top: `${String(layout.value.drawerPositions[openEditValue.id]?.y ?? 0)}px`,
              },
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeDrawer();
                }
              },
            },
            [
              h("span", { class: "ui-acuc__pop-head" }, [
                h("span", { class: "ui-acuc__pop-mark" }, [Mark({ seed: openEditValue.agent })]),
                h("b", undefined, [agentOf(openEditValue.agent)?.name ?? "An agent"]),
                h("span", undefined, [
                  openEditValue.remove ? "suggests a change" : "suggests adding",
                ]),
              ]),
              openEditValue.note
                ? h("p", { class: "ui-acuc__pop-note" }, [openEditValue.note])
                : null,
              h("span", { class: "ui-acuc__pop-actions" }, [
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-acuc__btn",
                    onClick: () => {
                      props.onReject?.(openEditValue);
                      openSuggestion.value = null;
                    },
                  },
                  { default: () => ["Reject"] },
                ),
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-acuc__btn ui-acuc__btn--primary",
                    ref: (node: unknown) => {
                      acceptRef.value = elementOf(node);
                    },
                    onClick: () => {
                      props.onAccept?.(openEditValue);
                      openSuggestion.value = null;
                    },
                  },
                  { default: () => ["Accept"] },
                ),
              ]),
            ],
          )
        : null;

      const sheet = h(
        "div",
        {
          class: "ui-acuc__sheet",
          ref: (node: unknown) => {
            sheetRef.value = elementOf(node);
          },
        },
        [
          h("div", { class: "ui-acuc__paper", "aria-hidden": "true" }),
          h("div", { class: "ui-acuc__bar" }, [
            h("span", { class: "ui-acuc__doc", "aria-hidden": "true" }, [
              h("svg", { width: "15", height: "15", viewBox: "0 0 24 24", fill: "none" }, [
                h("path", {
                  d: "M6 3h8l4 4v14H6z",
                  stroke: "currentColor",
                  "stroke-width": "1.6",
                  "stroke-linejoin": "round",
                }),
                h("path", {
                  d: "M14 3v4h4",
                  stroke: "currentColor",
                  "stroke-width": "1.6",
                  "stroke-linejoin": "round",
                }),
              ]),
            ]),
            h("span", { class: "ui-acuc__title" }, [props.title]),
            h("span", { class: "ui-acuc__sum" }, [
              props.suggestions.length === 1
                ? "1 suggestion"
                : `${String(props.suggestions.length)} suggestions`,
              h(
                "span",
                { class: "ui-acuc__spent", "data-zero": total.value <= 0 ? "" : undefined },
                [props.renderCost(total.value)],
              ),
            ]),
            props.suggestions.length > 1 && props.onAcceptAll
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-acuc__all",
                    onClick: () => props.onAcceptAll?.(),
                  },
                  { default: () => ["Accept all"] },
                )
              : null,
            people,
          ]),
          h("div", { class: "ui-acuc__text" }, [renderBody()]),
          h("div", { class: "ui-acuc__marks", "aria-hidden": "true" }, [
            layout.value.marks.map((mark) =>
              h("span", {
                key: mark.key,
                class: "ui-acuc__mark",
                "data-dim": mark.dim ? "" : undefined,
                style: withVars({
                  left: `${String(mark.rect.x)}px`,
                  top: `${String(mark.rect.y)}px`,
                  width: `${String(mark.rect.w)}px`,
                  height: `${String(mark.rect.h)}px`,
                  "--ui-acuc-c": mark.color,
                }),
              }),
            ),
          ]),
          notes,
          cursors,
          drawer,
          h("div", { class: "ui-acuc__shade", "aria-hidden": "true" }, [h("span")]),
        ],
      );

      const classValue = cn("ui-acuc", props.className, attrClass as string | undefined);

      return h(
        "div",
        {
          ...rest,
          class: classValue || undefined,
          "data-fade": props.height !== undefined ? "" : undefined,
          style:
            props.height === undefined
              ? undefined
              : withVars({ "--ui-acuc-height": `${props.height}px` }),
        },
        [
          h(
            Tabs,
            {
              unstyled: true,
              className: "ui-acuc__stage",
              value: current ?? null,
              onValueChange: (id: string | null) => {
                if (id === null) return;
                ownTab.value = id;
                props.onTabChange?.(id);
              },
            },
            { default: () => [tabsList, sheet] },
          ),
          h("div", { class: "ui-acuc__live", "aria-live": "polite" }, [liveWord.value]),
        ],
      );
    };
  },
});
