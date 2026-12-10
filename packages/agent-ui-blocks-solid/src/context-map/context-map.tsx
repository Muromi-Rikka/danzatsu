/* oxlint-disable jsx-a11y/click-events-have-key-events typescript/no-unsafe-type-assertion -- the context tiles are pointer-only, matching the React package */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/context-map/context-map.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-solid/dropdown-menu";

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
  icon?: JSX.Element;
}

export interface ContextBlock {
  id: string;
  label: string;
  kind: ContextBlockKind;
  tokens: number;
  detail?: string;
  icon?: JSX.Element;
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
  icon?: JSX.Element;
}

export interface ContextMapProps {
  blocks: ContextBlock[];
  limit: number;
  model?: string;
  modelIcon?: JSX.Element;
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

const COMPARE_SIDES = ["before", "after"] as const;

const SPIN_LINES = Array.from({ length: 8 }, (_, index) => index);

type Fate = "kept" | "summarized" | "dropped";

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

/** An icon slot that hides itself when whatever it holds fails to load. */
function Logo(props: { class?: string; children?: JSX.Element }): JSX.Element {
  let logoEl: HTMLSpanElement | undefined;
  onSettled(() => {
    const element = logoEl;
    if (!element) return undefined;
    const listener = (event: Event): void => {
      const owner = (event.currentTarget ?? element) as HTMLElement;
      owner.style.display = "none";
    };
    element.addEventListener("error", listener, true);
    return () => element.removeEventListener("error", listener, true);
  });
  return (
    <span
      class={props.class ?? "ui-cmpc__logo"}
      aria-hidden="true"
      ref={(element) => {
        logoEl = element;
      }}
    >
      {props.children}
    </span>
  );
}

function RetainedIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="m2.5 6.3 2.3 2.2 4.7-5"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function DroppedIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="m3.2 3.2 5.6 5.6M8.8 3.2 3.2 8.8"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
      />
    </svg>
  );
}

function FoldIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M6 1.5v3.2M4.4 3.3 6 4.9l1.6-1.6M6 10.5V7.3M4.4 8.7 6 7.1l1.6 1.6M2 6h8"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function StatusSpinner() {
  return (
    <svg class="ui-cmpc__spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <For each={SPIN_LINES}>
        {(index) => (
          <line
            x1="8"
            y1="1.75"
            x2="8"
            y2="4.75"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            opacity={1 - index * 0.11}
            transform={`rotate(${-index * 45} 8 8)`}
          />
        )}
      </For>
    </svg>
  );
}

function MarkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.8" y="1.8" width="7" height="12.4" rx="1.6" fill="currentColor" />
      <rect x="10" y="1.8" width="4.2" height="6" rx="1.4" fill="currentColor" opacity="0.6" />
      <rect x="10" y="9" width="4.2" height="5.2" rx="1.4" fill="currentColor" opacity="0.3" />
    </svg>
  );
}

const FATE_ICON = { kept: RetainedIcon, summarized: FoldIcon, dropped: DroppedIcon } as const;

function FateGlyph(props: { fate: Fate }) {
  return <>{FATE_ICON[props.fate]()}</>;
}

/** Cross-fades the previous content out, keyed by the value that changed. */
function Roll(props: { k: string; children: JSX.Element }) {
  let inEl: HTMLSpanElement | undefined;
  const [key, setKey] = createSignal<string>(untrack(() => props.k));
  const [out, setOut] = createSignal<string | null>(null);
  createEffect(
    () => {
      const next = props.k;
      if (next === key()) return null;
      // Read before the children swap: the previous markup is what fades out.
      return { k: next, html: inEl?.innerHTML ?? "" };
    },
    (next) => {
      if (!next) return;
      setKey(() => next.k);
      setOut(() => next.html);
    },
  );
  createEffect(
    () => out(),
    (html) => {
      if (html === null) return undefined;
      const timer = window.setTimeout(() => setOut(() => null), 360);
      return () => window.clearTimeout(timer);
    },
  );
  return (
    <span class="ui-cmpc__roll">
      <Show when={out()} keyed>
        {(html) => <span class="ui-cmpc__roll-out" aria-hidden="true" innerHTML={html} />}
      </Show>
      <span
        class="ui-cmpc__roll-in"
        data-rolling={out() !== null ? "" : undefined}
        ref={(element) => {
          inEl = element;
        }}
      >
        {props.children}
      </span>
    </span>
  );
}

function FatesRow(props: {
  compaction: ContextCompactionState | null | undefined;
  after: ContextBlock[];
}) {
  const has = (): boolean => Boolean(props.compaction);
  const done = (): JSX.Element => {
    const compaction = props.compaction!;
    const count = (set: ContextBlock[]) =>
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
    const summary = props.after.find((block) => block.id === compaction.summary);
    return (
      <p class="ui-cmpc__fates">
        <b>
          {shortTokens(count(compaction.before))} → {shortTokens(count(props.after))}
        </b>
        <span class="ui-cmpc__fate" data-fate="kept">
          {retained.length} kept · {shortTokens(count(retained))}
        </span>
        <Show when={summarized.length > 0}>
          <span class="ui-cmpc__fate" data-fate="summarized">
            {summarized.length} summarized · {shortTokens(count(summarized))}
            <Show when={summary}>{(block) => <> into {shortTokens(block().tokens)}</>}</Show>
          </span>
        </Show>
        <Show when={dropped.length > 0}>
          <span class="ui-cmpc__fate" data-fate="dropped">
            {dropped.length} dropped · {shortTokens(count(dropped))}
          </span>
        </Show>
      </p>
    );
  };
  return (
    <div class="ui-cmpc__fates-row">
      <Roll k={has() ? "done" : "none"}>
        <Show
          when={has()}
          fallback={
            <p class="ui-cmpc__fates ui-cmpc__fates--none">
              Not compacted yet – once it is, compare before and after here.
            </p>
          }
        >
          {done()}
        </Show>
      </Roll>
    </div>
  );
}

export function ContextMap(props: ContextMapProps) {
  const titleId = createUniqueId();
  const list = createMemo(() => {
    const all = props.agents ?? NO_AGENTS;
    return all.filter(
      (entry, index) => entry && all.findIndex((other) => other?.id === entry.id) === index,
    );
  });
  const current = () => list().find((entry) => entry.id === props.agent) ?? list()[0];
  const compaction = () => props.compaction ?? null;
  const shown = createMemo(() => normalizeBlocks(props.blocks));
  const before = createMemo(() => normalizeBlocks(compaction()?.before ?? []));
  const normalizedCompaction = createMemo(() => {
    const value = compaction();
    return value ? { ...value, before: before() } : value;
  });

  const [menu, setMenu] = createSignal(false);
  const [pinned, setPinned] = createSignal<string | null>(null);
  const [hovered, setHovered] = createSignal<string | null>(null);
  const [measure, setMeasure] = createSignal({ w: 0, h: 0 });
  const [localSide, setLocalSide] = createSignal<"before" | "after">("after");

  let areaEl: HTMLDivElement | undefined;
  let tipEl: HTMLDivElement | undefined;

  createEffect(
    () => pinned(),
    (value) => {
      if (!value) return undefined;
      const escape = (event: globalThis.KeyboardEvent) => {
        if (event.key === "Escape") setPinned(() => null);
      };
      document.addEventListener("keydown", escape);
      return () => document.removeEventListener("keydown", escape);
    },
  );

  onSettled(() => {
    const node = areaEl;
    if (!node) return undefined;
    const read = () => {
      const rect = node.getBoundingClientRect();
      const w = node.clientWidth || rect.width;
      const h = node.clientHeight || rect.height;
      setMeasure((previous) => (previous.w === w && previous.h === h ? previous : { w, h }));
    };
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  });

  const side = (): "before" | "after" => (compaction() ? (props.view ?? localSide()) : "after");
  const changeSide = (next: "before" | "after") => {
    setLocalSide(() => next);
    props.onViewChange?.(next);
  };

  createEffect(
    () => compaction(),
    (value) => {
      if (!value) return;
      // a new compaction resets the comparison to after
      setLocalSide(() => "after");
    },
  );

  const sides = (): ContextBlock[] => (side() === "before" && compaction() ? before() : shown());
  const used = (): number => sides().reduce((sum, block) => sum + block.tokens, 0);
  const windowSize = (): number | undefined => current()?.limit ?? props.limit;
  const limitValue = (): number => {
    const size = windowSize();
    return validLimit(size) ? size : Math.max(1, used());
  };
  const free = (): number => Math.max(0, limitValue() - used());
  const ratio = (): number => used() / limitValue();
  const level = (): "full" | "high" | undefined =>
    ratio() >= 0.95 ? "full" : ratio() >= 0.8 ? "high" : undefined;

  const blocksById = createMemo(() => new Map(sides().map((block) => [block.id, block] as const)));
  const beforeIds = createMemo(() => new Set(before().map((block) => block.id)));

  const placed = createMemo(() => {
    const entries: Array<{ id: string; block: ContextBlock | null; value: number }> = sides()
      .filter((block) => block.tokens > 0)
      .map((block) => ({ id: block.id, block, value: block.tokens }));
    const spare = free();
    if (spare > 0) entries.push({ id: FREE_ID, block: null, value: spare });
    const boxes = new Map<string, Box>();
    const area = measure();
    if (area.w > 0 && area.h > 0 && entries.length > 0) {
      layout(entries, { x: GAP, y: GAP, w: area.w - GAP * 2, h: area.h - GAP * 2 }, boxes);
    }
    return entries.flatMap((entry) => {
      const box = boxes.get(entry.id);
      return box ? [{ ...entry, box }] : [];
    });
  });

  const activeKey = (): string | null =>
    hovered() !== null && hovered() !== FREE_ID ? hovered() : pinned();
  const activeBlock = (): ContextBlock | null => {
    const key = activeKey();
    return key ? (blocksById().get(key) ?? null) : null;
  };

  createEffect(
    () => [activeKey(), placed(), activeBlock()] as const,
    ([key, entries, block]) => {
      const tip = tipEl;
      const area = areaEl;
      const box = key ? entries.find((entry) => entry.id === key)?.box : undefined;
      if (!tip || !area || !box || !block) return;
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
  );

  const fateFor = (id: string): Fate =>
    compaction()?.summarized?.includes(id)
      ? "summarized"
      : compaction()?.dropped?.includes(id)
        ? "dropped"
        : "kept";

  const title = (): string => (props.title === undefined ? "Context" : props.title);

  return (
    <div class={cn("ui-cmpc", props.className)}>
      <header class="ui-cmpc__bar">
        <span class="ui-cmpc__mark">
          <MarkIcon />
        </span>
        <span class="ui-cmpc__title" id={titleId} title={title()}>
          {title()}
        </span>
        <span class="ui-cmpc__pick">
          <Show
            when={current()}
            fallback={
              props.model || props.modelIcon ? (
                <span class="ui-cmpc__who" title={props.model}>
                  <Show when={props.modelIcon}>
                    <Logo>{props.modelIcon}</Logo>
                  </Show>
                  <Show when={props.model}>
                    <span class="ui-cmpc__model">{props.model}</span>
                  </Show>
                  <Show when={validLimit(props.limit)}>
                    <span class="ui-cmpc__limit">{shortTokens(limitValue())}</span>
                  </Show>
                </span>
              ) : null
            }
          >
            {(agent) => (
              <DropdownMenu open={menu()} onOpenChange={(next) => setMenu(() => next)}>
                <DropdownMenuTrigger
                  unstyled
                  render={(partProps) => (
                    <Button
                      unstyled
                      {...partProps}
                      type="button"
                      class="ui-cmpc__who ui-cmpc__agent"
                      title={agent().name}
                    />
                  )}
                >
                  <Show when={agent().icon}>
                    <Logo>{agent().icon}</Logo>
                  </Show>
                  <span class="ui-cmpc__model">{agent().name}</span>
                  <Show when={validLimit(agent().limit)}>
                    <span class="ui-cmpc__limit">{shortTokens(limitValue())}</span>
                  </Show>
                  <svg class="ui-cmpc__chev" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="m3.5 4.75 2.5 2.5 2.5-2.5"
                      stroke="currentColor"
                      stroke-width="1.4"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  unstyled
                  class="ui-cmpc__menu"
                  render={(partProps) => <span {...partProps} />}
                >
                  <DropdownMenuRadioGroup
                    value={current()?.id ?? ""}
                    onValueChange={(next) => {
                      if (next !== current()?.id) props.onAgentChange?.(next);
                    }}
                  >
                    <For each={list()}>
                      {(candidate) => (
                        <DropdownMenuRadioItem
                          unstyled
                          closeOnSelect
                          value={candidate.id}
                          class="ui-cmpc__option"
                          render={(partProps) => <Button unstyled {...partProps} type="button" />}
                        >
                          <Logo>{candidate.icon}</Logo>
                          <span
                            class="ui-cmpc__option-text"
                            title={[candidate.name, candidate.model].filter(Boolean).join(" · ")}
                          >
                            <span class="ui-cmpc__option-name">{candidate.name}</span>
                            <Show when={candidate.model}>
                              <span class="ui-cmpc__option-model">{candidate.model}</span>
                            </Show>
                          </span>
                          <Show when={validLimit(candidate.limit)}>
                            <span class="ui-cmpc__limit">{shortTokens(candidate.limit ?? 0)}</span>
                          </Show>
                        </DropdownMenuRadioItem>
                      )}
                    </For>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </Show>
        </span>
        <span class="ui-cmpc__sum">
          <Show when={compaction()}>
            <span class="ui-cmpc__compare" role="group" aria-label="Compaction">
              <Show when={props.status} keyed>
                {(status) => (
                  <span class="ui-cmpc__status" title={status}>
                    <StatusSpinner />
                    <span class="ui-cmpc__status-text">{status}</span>
                  </span>
                )}
              </Show>
              <For each={COMPARE_SIDES}>
                {(entry) => (
                  <Button
                    unstyled
                    type="button"
                    aria-pressed={side() === entry ? "true" : "false"}
                    onClick={() => changeSide(entry)}
                  >
                    {entry === "before" ? "Before" : "After"}
                  </Button>
                )}
              </For>
            </span>
          </Show>
          <span>
            <b class="ui-cmpc__used">{shortTokens(used())}</b>
            {` / ${shortTokens(limitValue())}`}
          </span>
          <span class="ui-cmpc__pct" data-level={level()}>
            {Math.round(ratio() * 100)}%
          </span>
        </span>
      </header>

      <div
        class="ui-cmpc__area"
        role="list"
        aria-labelledby={titleId}
        ref={(element) => {
          areaEl = element;
        }}
        onMouseLeave={() => setHovered(() => null)}
      >
        <For each={placed()} keyed={(item) => item.id}>
          {(item) => {
            const isFree = (): boolean => item().id === FREE_ID;
            const block = (): ContextBlock | null => item().block;
            const box = (): Box => item().box;
            const named = (): boolean => box().w >= 54 && box().h >= 28;
            const tokensShown = (): boolean => named() && box().h >= 44;
            const kindShown = (): boolean => tokensShown() && box().w >= 120;
            const inBefore = (): boolean => beforeIds().has(item().id);
            const fate = (): string | undefined =>
              isFree() || !compaction()
                ? undefined
                : side() === "before"
                  ? inBefore()
                    ? fateFor(item().id)
                    : undefined
                  : item().id === compaction()?.summary
                    ? "summary"
                    : undefined;
            const label = (): string => {
              const entry = block();
              return entry
                ? `${entry.label}, ${KIND_LABEL[entry.kind]} – ${shortTokens(item().value)} tokens`
                : `Free – ${shortTokens(item().value)} tokens`;
            };
            return (
              <div
                role="listitem"
                class="ui-cmpc__tile"
                data-kind={isFree() ? "free" : block()?.kind}
                data-fate={fate()}
                data-dim={hovered() !== null && hovered() !== item().id ? "" : undefined}
                aria-label={label()}
                data-pinned={pinned() === item().id ? "" : undefined}
                style={withVars({
                  "--x": `${box().x}px`,
                  "--y": `${box().y}px`,
                  "--w": `${box().w}px`,
                  "--h": `${box().h}px`,
                })}
                onMouseEnter={() => setHovered(() => item().id)}
                onClick={() => {
                  if (isFree()) {
                    props.onSelect?.(null);
                    return;
                  }
                  setPinned((previous) => (previous === item().id ? null : item().id));
                  props.onSelect?.(block() ?? null);
                }}
              >
                <Show
                  when={
                    side() === "before" &&
                    block() !== null &&
                    inBefore() &&
                    fateFor(item().id) === "summarized" &&
                    box().w >= 40 &&
                    box().h >= 28
                  }
                >
                  <span
                    class="ui-cmpc__badge"
                    title="Summarized – click for more"
                    aria-hidden="true"
                  >
                    <FoldIcon />
                  </span>
                </Show>
                <span class="ui-cmpc__label" aria-hidden="true">
                  <span class="ui-cmpc__name" data-show={named() ? "" : undefined}>
                    <Show when={block()?.icon && !isFree()}>
                      <Logo class="ui-cmpc__icon">{block()!.icon}</Logo>
                    </Show>
                    {isFree() ? "Free" : block()?.label}
                  </span>
                  <span class="ui-cmpc__tokens" data-show={tokensShown() ? "" : undefined}>
                    {shortTokens(item().value)}
                    <Show when={block()}>
                      {(entry) => (
                        <span class="ui-cmpc__kind" data-show={kindShown() ? "" : undefined}>
                          {" "}
                          <Roll k={side() === "before" && inBefore() ? fateFor(item().id) : "kind"}>
                            {side() === "before" && inBefore() ? (
                              <span data-fate={fateFor(item().id)}>
                                {FATE_LABEL[fateFor(item().id)]}
                              </span>
                            ) : (
                              <>· {KIND_LABEL[entry().kind]}</>
                            )}
                          </Roll>
                        </span>
                      )}
                    </Show>
                  </span>
                </span>
              </div>
            );
          }}
        </For>
      </div>

      <Show when={activeBlock()} keyed>
        {(entry) => (
          <div
            class="ui-cmpc__tip"
            role="tooltip"
            ref={(element) => {
              tipEl = element;
            }}
          >
            <span class="ui-cmpc__tip-head">
              <Show
                when={entry.icon}
                fallback={
                  <span class="ui-cmpc__swatch" data-kind={entry.kind} aria-hidden="true" />
                }
              >
                <Logo>{entry.icon}</Logo>
              </Show>
              <span class="ui-cmpc__tip-name">{entry.label}</span>
            </span>
            <span class="ui-cmpc__tip-meta">
              {KIND_LABEL[entry.kind]} · {shortTokens(entry.tokens)} tokens ·{" "}
              {(Math.round((entry.tokens / limitValue()) * 1000) / 10).toLocaleString("en-US")}%
            </span>
            <Show when={entry.detail}>
              <span class="ui-cmpc__tip-detail">{entry.detail}</span>
            </Show>
            <Show when={compaction() && side() === "before" && beforeIds().has(entry.id)}>
              <span class="ui-cmpc__tip-fate" data-fate={fateFor(entry.id)}>
                <FateGlyph fate={fateFor(entry.id)} />
                {fateFor(entry.id) === "summarized"
                  ? "Folded into the summary"
                  : fateFor(entry.id) === "dropped"
                    ? "Dropped when it compacted"
                    : "Kept as it was"}
              </span>
            </Show>
            <Show when={compaction() && side() === "after" && entry.id === compaction()?.summary}>
              <span class="ui-cmpc__tip-fate" data-fate="summary">
                <FoldIcon />
                {(() => {
                  const folded = before().filter((item) =>
                    compaction()?.summarized?.includes(item.id),
                  );
                  return `From ${folded.length.toLocaleString("en-US")} ${
                    folded.length === 1 ? "block" : "blocks"
                  }, ${shortTokens(folded.reduce((sum, item) => sum + item.tokens, 0))} before`;
                })()}
              </span>
            </Show>
            <Show when={Array.isArray(entry.items) && (entry.items?.length ?? 0) > 0}>
              <ul class="ui-cmpc__tip-items">
                <For each={entry.items!.slice(0, entry.items!.length > 12 ? 11 : 12)}>
                  {(item) => (
                    <li>
                      <Show when={item.icon}>
                        <Logo>{item.icon}</Logo>
                      </Show>
                      <span class="ui-cmpc__tip-item">{item.label}</span>
                    </li>
                  )}
                </For>
                <Show when={entry.items!.length > 12}>
                  <li class="ui-cmpc__tip-more">
                    +{(entry.items!.length - 12 + 1).toLocaleString("en-US")} more
                  </li>
                </Show>
              </ul>
            </Show>
          </div>
        )}
      </Show>

      <FatesRow compaction={normalizedCompaction()} after={shown()} />
    </div>
  );
}
