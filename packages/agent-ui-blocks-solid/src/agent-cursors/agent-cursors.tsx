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
import "@danzatsu/agent-ui-core/css/agent-cursors/agent-cursors.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";
import { Tabs, TabsList, TabsTrigger } from "@danzatsu/agent-ui-solid/tabs";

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
  avatar?: JSX.Element;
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

const HANDLES = ["tl", "tr", "bl", "br"] as const;

type Rect = { x: number; y: number; w: number; h: number };
type Layout = {
  cursors: Record<string, Rect>;
  marks: { key: string; rect: Rect; color: string; dim: boolean }[];
  pins: Record<string, { x: number; y: number; up: boolean }>;
  drawerPositions: Record<string, { x: number; y: number }>;
};

const EMPTY_LAYOUT: Layout = { cursors: {}, marks: [], pins: {}, drawerPositions: {} };

interface MeasureInput {
  agents: CursorAgent[];
  blocks: CursorBlock[];
  comments: CursorComment[];
  cursors: Record<string, CursorState | null>;
  suggestions: CursorSuggestion[];
  followed: string | null | undefined;
  height: number | undefined;
}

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

function Mark(props: { seed: string }) {
  const bits = () => bitsOf(props.seed);
  return (
    <svg viewBox="0 0 3 3" aria-hidden="true">
      <For each={bits()}>
        {(on, index) =>
          on ? (
            <rect
              x={(index() % 3) + 0.12}
              y={Math.floor(index() / 3) + 0.12}
              width={0.76}
              height={0.76}
              rx={0.18}
              fill="currentColor"
            />
          ) : null
        }
      </For>
    </svg>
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

export function AgentCursors(props: AgentCursorsProps) {
  const uid = createUniqueId();
  let sheetEl: HTMLDivElement | undefined;
  const blockNodes = new Map<string, HTMLElement>();
  const anchorNodes = new Map<string, HTMLElement>();
  const pinNodes = new Map<string, HTMLElement>();

  const [ownTab, setOwnTab] = createSignal<string | undefined>(untrack(() => props.tabs?.[0]?.id));
  const [ownFollow, setOwnFollow] = createSignal<string | null>(null);
  const [openSuggestion, setOpenSuggestion] = createSignal<string | null>(null);
  const [openPin, setOpenPin] = createSignal<string | null>(null);
  const [reply, setReply] = createSignal("");
  const [layout, setLayout] = createSignal<Layout>(EMPTY_LAYOUT);
  const [liveWord, setLiveWord] = createSignal("");

  const agents = () => props.agents;
  const cursors = () => (props.cursors === undefined ? NO_CURSORS : props.cursors);
  const comments = () => (props.comments === undefined ? NO_COMMENTS : props.comments);
  const suggestions = () => (props.suggestions === undefined ? NO_SUGGESTIONS : props.suggestions);
  const activeTab = () => props.tab ?? ownTab();
  const followed = () => (props.following === undefined ? ownFollow() : props.following);
  const renderCost = (cost: number) => (props.renderCost ?? dollars)(cost);
  const agentOf = (id: string | undefined) =>
    id === undefined ? undefined : agents().find((entry) => entry.id === id);

  const pick = (id: string | null) => {
    if (props.following === undefined) setOwnFollow(() => id);
    props.onFollowingChange?.(id);
  };

  const editsByBlock = createMemo(() => {
    const map = new Map<string, CursorSuggestion[]>();
    for (const edit of suggestions()) {
      const list = map.get(edit.block);
      if (list) list.push(edit);
      else map.set(edit.block, [edit]);
    }
    return map;
  });

  const holders = createMemo(() => {
    const map = new Map<string, string>();
    for (const [agentId, state] of Object.entries(cursors())) {
      if (state?.point) map.set(state.point, agentId);
    }
    return map;
  });

  const measure = (input: MeasureInput) => {
    const sheet = sheetEl;
    if (!sheet) return;
    const origin = sheet.getBoundingClientRect();
    // Only rebase when the sheet has a real box; jsdom reports zeros.
    const rebase = (rect: Rect): Rect => ({
      x: rect.x - origin.left,
      y: rect.y - origin.top,
      w: rect.w,
      h: rect.h,
    });
    const next: Layout = { cursors: {}, marks: [], pins: {}, drawerPositions: {} };
    const findAgent = (id: string) => input.agents.find((entry) => entry.id === id);
    const liveBlock = (id: string) => {
      const node = blockNodes.get(id);
      return node?.isConnected ? node : null;
    };
    const liveAnchor = (id: string) => {
      const node = anchorNodes.get(id);
      return node?.isConnected ? node : null;
    };

    for (const suggestion of input.suggestions) {
      const node = liveAnchor(suggestion.id);
      if (!node) continue;
      const box = node.getBoundingClientRect();
      const rect = rebase({ x: box.left, y: box.top, w: box.width, h: box.height });
      next.drawerPositions[suggestion.id] = {
        x: Math.max(4, Math.min(rect.x, origin.width - DRAWER_WIDTH - 4)),
        y: rect.y + Math.max(18, rect.h) + 10,
      };
    }

    for (const comment of input.comments) {
      const block = liveBlock(comment.block);
      if (!block) continue;
      const base = comment.at !== undefined ? rectBetween(block, comment.at, comment.at + 1) : null;
      const blockBox = block.getBoundingClientRect();
      const x = base
        ? rebase(base).x
        : blockBox.left - origin.left + (comment.x ?? 0.5) * blockBox.width;
      const y = base ? rebase(base).y : blockBox.top - origin.top + (comment.y ?? 0);
      next.pins[comment.id] = {
        x: Math.max(12, x),
        y,
        up: y + (comment.open ? PIN_WIDTH : 30) - 12 > 320 + (input.height ?? 0) / 2 && y < 180,
      };
    }

    for (const [agentId, state] of Object.entries(input.cursors)) {
      if (!state) continue;
      const block = liveBlock(state.block);
      if (!block) continue;
      const caret =
        state.in !== undefined
          ? (() => {
              const node = liveAnchor(state.in);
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
            color: findAgent(agentId)?.color ?? "var(--ui-acuc-agent)",
            dim:
              input.followed !== null && input.followed !== undefined && input.followed !== agentId,
          });
        }
      }
    }
    setLayout(next);
  };

  createEffect(
    () => ({
      blocks: props.blocks,
      tab: activeTab(),
      agents: agents(),
      comments: comments(),
      cursors: cursors(),
      suggestions: suggestions(),
      followed: followed(),
      height: props.height,
    }),
    (input) => {
      measure(input);
      if (!sheetEl || typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(() => measure(input));
      observer.observe(sheetEl);
      return () => observer.disconnect();
    },
  );

  const bind = (id: string) => (node: HTMLElement) => {
    blockNodes.set(id, node);
  };

  const renderBlockText = (block: CursorBlock): (JSX.Element | string)[] | string => {
    const edits = [...(editsByBlock().get(block.id) ?? [])].toSorted(
      (left, right) => left.at - right.at,
    );
    const text = block.text ?? "";
    if (!edits.length) return text;
    const pieces: (JSX.Element | string)[] = [];
    let cursor = 0;
    for (const edit of edits) {
      const from = Math.min(text.length, Math.max(cursor, edit.at));
      if (from > cursor) pieces.push(text.slice(cursor, from));
      const agent = agentOf(edit.agent);
      const color = agent?.color ?? "var(--ui-acuc-agent)";
      const label = `${agent?.name ?? "An agent"} suggests ${edit.remove ? "removing" : "adding"}: ${
        edit.insert ?? text.slice(edit.at, edit.at + (edit.remove ?? 0))
      }`;
      if (edit.remove) {
        pieces.push(
          <span
            ref={(node) => {
              anchorNodes.set(edit.id, node);
            }}
            class="ui-acuc__del"
            style={withVars({ "--ui-acuc-c": color })}
            role="button"
            tabindex={0}
            aria-label={label}
            aria-haspopup="dialog"
            data-open={openSuggestion() === edit.id ? "" : undefined}
            onClick={() => setOpenSuggestion(() => edit.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setOpenSuggestion(() => edit.id);
              }
            }}
          >
            {text.slice(edit.at, edit.at + (edit.remove ?? 0))}
          </span>,
        );
      }
      if ((edit.insert ?? "").length > 0) {
        pieces.push(
          <span
            ref={(node) => {
              anchorNodes.set(edit.id, node);
            }}
            class="ui-acuc__ins"
            style={withVars({ "--ui-acuc-c": color })}
            role="button"
            tabindex={0}
            aria-label={label}
            aria-haspopup="dialog"
            data-open={openSuggestion() === edit.id ? "" : undefined}
            onClick={() => setOpenSuggestion(() => edit.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setOpenSuggestion(() => edit.id);
              }
            }}
          >
            {edit.insert}
          </span>,
        );
      }
      cursor = Math.min(text.length, from + (edit.remove ?? 0));
    }
    if (cursor < text.length) pieces.push(text.slice(cursor));
    return pieces;
  };

  const renderImage = (block: CursorBlock) => {
    const holder = () => holders().get(block.id);
    const state = () => {
      const current = holder();
      return current ? cursors()[current] : null;
    };
    const held = () => Boolean(state()?.point);
    const width = () => (block.float ? `${Math.round((block.width ?? 0.5) * 100)}%` : "100%");
    return (
      <figure
        class="ui-acuc__figure"
        data-float={block.float}
        style={{ width: width() }}
        ref={bind(block.id)}
      >
        <div
          class="ui-acuc__img"
          data-held={held() ? "" : undefined}
          style={withVars({
            "aspect-ratio": String(block.ratio ?? 1.5),
            "--ui-acuc-c": agentOf(holder())?.color ?? "var(--ui-acuc-agent)",
          })}
        >
          <Show when={block.loading}>
            <span class="ui-acuc__shimmer" />
          </Show>
          <Show when={block.src}>{(src) => <img src={src()} alt={block.alt ?? ""} />}</Show>
          <Show when={held()}>
            <For each={HANDLES}>
              {(at) => <span class="ui-acuc__handle" data-at={at} aria-hidden="true" />}
            </For>
            <span class="ui-acuc__size">{`${Math.round((block.width ?? 0.5) * 100)}%`}</span>
          </Show>
        </div>
        <Show when={block.text}>
          {(caption) => <figcaption class="ui-acuc__caption">{caption()}</figcaption>}
        </Show>
      </figure>
    );
  };

  const renderTable = (block: CursorBlock) => {
    const rows = () => block.rows ?? [];
    const head = () => rows()[0] ?? [];
    const rest = () => rows().slice(1);
    return (
      <div class="ui-acuc__table-card" ref={bind(block.id)}>
        <table class="ui-acuc__table">
          <Show when={head().length}>
            <thead>
              <tr>
                <For each={head()} keyed={(cell) => cell.id}>
                  {(cell) => <th scope="col">{cell().text}</th>}
                </For>
              </tr>
            </thead>
          </Show>
          <tbody>
            <For each={rest()} keyed={(row) => row[0]?.id ?? row.map((cell) => cell.id).join("-")}>
              {(row) => (
                <tr>
                  <For each={row()} keyed={(cell) => cell.id}>
                    {(cell) => (
                      <td>
                        <Show when={cell().tone} fallback={cell().text}>
                          {(tone) => (
                            <span class="ui-acuc__pill" data-tone={tone()}>
                              {cell().text}
                            </span>
                          )}
                        </Show>
                      </td>
                    )}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
          <Show when={block.addRow}>
            <tfoot>
              <tr>
                <td colspan={Math.max(head().length, 1)} aria-label="Add row">
                  <span
                    class="ui-acuc__add"
                    data-block={`${block.id}:add`}
                    data-hover={
                      Object.values(cursors()).some((state) => state?.block === `${block.id}:add`)
                        ? ""
                        : undefined
                    }
                    data-pressed={
                      Object.values(cursors()).some(
                        (state) => state?.block === `${block.id}:add` && state.press,
                      )
                        ? ""
                        : undefined
                    }
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      aria-hidden="true"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    <span data-from="0">Add row</span>
                  </span>
                </td>
              </tr>
            </tfoot>
          </Show>
        </table>
      </div>
    );
  };

  const renderBlock = (block: CursorBlock) => {
    if (block.kind === "image") return renderImage(block);
    if (block.kind === "table") return renderTable(block);
    if (block.kind === "code")
      return (
        <pre class="ui-acuc__code">
          <code class="ui-acuc__block" ref={bind(block.id)}>
            {renderBlockText(block)}
          </code>
        </pre>
      );
    if (block.kind === "title")
      return (
        <h1 class="ui-acuc__block ui-acuc__block--title" ref={bind(block.id)}>
          {renderBlockText(block)}
        </h1>
      );
    if (block.kind === "heading")
      return (
        <h2 class="ui-acuc__block ui-acuc__block--heading" ref={bind(block.id)}>
          {renderBlockText(block)}
        </h2>
      );
    return (
      <p class="ui-acuc__block" ref={bind(block.id)}>
        {renderBlockText(block)}
      </p>
    );
  };

  const bodyGroups = createMemo(() => {
    const out: {
      key: string;
      kind: "list" | "block";
      blocks: CursorBlock[];
    }[] = [];
    let items: CursorBlock[] = [];
    const flushItems = () => {
      if (!items.length) return;
      const list = items;
      items = [];
      out.push({ key: `list-${list[0]?.id ?? "x"}`, kind: "list", blocks: list });
    };
    for (const block of props.blocks) {
      if (block.kind === "item") {
        items.push(block);
        continue;
      }
      flushItems();
      out.push({ key: block.id, kind: "block", blocks: [block] });
    }
    flushItems();
    return out;
  });

  const followedHere = (agentId: string): boolean => {
    const state = cursors()[agentId];
    return Boolean(state && state.block === activeTab());
  };

  const total = () => agents().reduce((sum, agent) => sum + (agent.cost ?? 0), 0);
  const openEdit = createMemo(
    () => suggestions().find((edit) => edit.id === openSuggestion()) ?? null,
  );

  let announced: Set<string> | null = null;
  createEffect(
    () => [suggestions(), comments(), agents()] as const,
    ([nextSuggestions, nextComments, nextAgents]) => {
      const ids = new Set([
        ...nextSuggestions.map((suggestion) => suggestion.id),
        ...nextComments.map((comment) => comment.id),
      ]);
      if (announced) {
        const nameOf = (id: string) => nextAgents.find((entry) => entry.id === id)?.name;
        const nextSuggestion = nextSuggestions.find((entry) => !announced?.has(entry.id));
        const nextComment = nextComments.find((entry) => !announced?.has(entry.id));
        if (nextSuggestion) {
          const name = nameOf(nextSuggestion.agent);
          if (name) {
            setLiveWord(
              () =>
                `${name} suggests a change${nextSuggestion.note ? `: ${nextSuggestion.note}` : ""}`,
            );
          }
        } else if (nextComment) {
          const name = nameOf(nextComment.agent);
          if (name) setLiveWord(() => `${name} is writing a comment`);
        }
      }
      announced = ids;
    },
  );

  const closeDrawer = () => {
    const id = openSuggestion();
    setOpenSuggestion(() => null);
    if (id) anchorNodes.get(id)?.focus();
  };

  return (
    <div
      class={cn("ui-acuc", props.className)}
      data-fade={props.height !== undefined ? "" : undefined}
      style={
        props.height === undefined
          ? undefined
          : withVars({ "--ui-acuc-height": `${props.height}px` })
      }
    >
      <Tabs
        unstyled
        class="ui-acuc__stage"
        value={activeTab() ?? null}
        onValueChange={(id: string | null) => {
          if (id === null) return;
          setOwnTab(() => id);
          props.onTabChange?.(id);
        }}
      >
        <Show when={props.tabs?.length}>
          <TabsList unstyled class="ui-acuc__tabs" aria-label="Documents">
            <For each={props.tabs ?? []} keyed={(entry) => entry.id}>
              {(entry) => (
                <TabsTrigger unstyled value={entry().id} class="ui-acuc__tab">
                  {entry().label}
                </TabsTrigger>
              )}
            </For>
          </TabsList>
        </Show>
        <div
          class="ui-acuc__sheet"
          ref={(element) => {
            sheetEl = element;
          }}
        >
          <div class="ui-acuc__paper" aria-hidden="true" />
          <div class="ui-acuc__bar">
            <span class="ui-acuc__doc" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path
                  d="M6 3h8l4 4v14H6z"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linejoin="round"
                />
                <path
                  d="M14 3v4h4"
                  stroke="currentColor"
                  stroke-width="1.6"
                  stroke-linejoin="round"
                />
              </svg>
            </span>
            <span class="ui-acuc__title">{props.title ?? "Untitled"}</span>
            <span class="ui-acuc__sum">
              {suggestions().length === 1
                ? "1 suggestion"
                : `${String(suggestions().length)} suggestions`}
              <span class="ui-acuc__spent" data-zero={total() <= 0 ? "" : undefined}>
                {renderCost(total())}
              </span>
            </span>
            <Show when={suggestions().length > 1 && props.onAcceptAll}>
              <Button
                unstyled
                type="button"
                class="ui-acuc__all"
                onClick={() => props.onAcceptAll?.()}
              >
                Accept all
              </Button>
            </Show>
            <span class="ui-acuc__people">
              <For each={agents()} keyed={(agent) => agent.id}>
                {(agent, index) => {
                  const state = () => cursors()[agent().id];
                  const cost = () => agent().cost ?? 0;
                  return (
                    <Button
                      unstyled
                      type="button"
                      class="ui-acuc__face"
                      aria-pressed={followed() === agent().id ? "true" : "false"}
                      aria-label={`${agent().name}, ${state()?.doing ?? "looking on"}`}
                      data-here={followedHere(agent().id) ? "" : undefined}
                      style={withVars({
                        "--ui-acuc-c": agent().color ?? "var(--ui-acuc-agent)",
                        "--ui-acuc-tint":
                          agent().tint ??
                          `color-mix(in srgb, ${agent().color ?? "var(--ui-acuc-agent)"} 16%, var(--ui-acuc-card))`,
                        "z-index": index() + 1,
                      })}
                      onClick={() => pick(followed() === agent().id ? null : agent().id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          pick(followed() === agent().id ? null : agent().id);
                        }
                      }}
                    >
                      <Show
                        when={agent().avatar}
                        fallback={
                          <span class="ui-acuc__face-initial">{agent().name.slice(0, 1)}</span>
                        }
                      >
                        {(avatar) => <span class="ui-acuc__face-mark">{avatar()}</span>}
                      </Show>
                      <span class="ui-acuc__face-tip" role="presentation">
                        <b>{agent().name}</b>
                        <span>
                          {cost() > 0
                            ? `${state()?.doing ?? "Looking on"} · ${renderCost(cost())}`
                            : (state()?.doing ?? "Looking on")}
                        </span>
                      </span>
                    </Button>
                  );
                }}
              </For>
              <Show when={agents().length > 4}>
                <span class="ui-acuc__face ui-acuc__face-more">
                  {`+${String(agents().length - 4)}`}
                </span>
              </Show>
            </span>
          </div>
          <div class="ui-acuc__text">
            {bodyGroups().map((group) =>
              group.kind === "list" ? (
                <ul class="ui-acuc__list">
                  {group.blocks.map((item) => (
                    <li class="ui-acuc__block ui-acuc__block--item" ref={bind(item.id)}>
                      {renderBlockText(item)}
                    </li>
                  ))}
                </ul>
              ) : (
                renderBlock(group.blocks[0]!)
              ),
            )}
          </div>
          <div class="ui-acuc__marks" aria-hidden="true">
            <For each={layout().marks} keyed={(mark) => mark.key}>
              {(mark) => (
                <span
                  class="ui-acuc__mark"
                  data-dim={mark().dim ? "" : undefined}
                  style={withVars({
                    left: `${String(mark().rect.x)}px`,
                    top: `${String(mark().rect.y)}px`,
                    width: `${String(mark().rect.w)}px`,
                    height: `${String(mark().rect.h)}px`,
                    "--ui-acuc-c": mark().color,
                  })}
                />
              )}
            </For>
          </div>
          <div class="ui-acuc__notes">
            <For each={comments()} keyed={(comment) => comment.id}>
              {(comment) => {
                const agent = () => agentOf(comment().agent);
                const spot = () => layout().pins[comment().id];
                const open = () => comment().open === true || openPin() === comment().id;
                onSettled(() => () => {
                  pinNodes.delete(comment().id);
                });
                return (
                  <span
                    class="ui-acuc__pin"
                    ref={(node) => {
                      pinNodes.set(comment().id, node);
                    }}
                    data-open={open() ? "" : undefined}
                    data-up={spot()?.up ? "" : undefined}
                    style={withVars({
                      left: `${String(spot()?.x ?? 0)}px`,
                      top: `${String(spot()?.y ?? 0)}px`,
                      "--ui-acuc-c": agent()?.color ?? "var(--ui-acuc-agent)",
                      "--ui-acuc-pin-x": "0px",
                    })}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setOpenPin(() => null);
                        setReply("");
                      }
                    }}
                  >
                    <span class="ui-acuc__pin-box">
                      <span class="ui-acuc__pin-mark" aria-hidden="true">
                        <Mark seed={comment().agent} />
                      </span>
                      <Button
                        unstyled
                        type="button"
                        class="ui-acuc__pin-hit"
                        aria-label={`${agent()?.name ?? "An agent"} commented: ${comment().text}`}
                        aria-expanded={open() ? "true" : "false"}
                        onClick={() => setOpenPin(open() && !comment().open ? null : comment().id)}
                      />
                      <span class="ui-acuc__pin-body">
                        <span class="ui-acuc__note-head">
                          <Mark seed={comment().agent} />
                          <b>{agent()?.name ?? "An agent"}</b>
                          <span>now</span>
                        </span>
                        <p class="ui-acuc__note-text">{comment().text}</p>
                        <Show when={props.onReply || props.onResolveComment}>
                          <span class="ui-acuc__pin-actions">
                            <Show when={props.onReply}>
                              <Input
                                unstyled
                                class="ui-acuc__reply"
                                placeholder="Reply…"
                                value={openPin() === comment().id ? reply() : ""}
                                onFocusIn={() => setOpenPin(() => comment().id)}
                                onInput={(event) => setReply(() => event.currentTarget.value)}
                                onKeyDown={(event) => {
                                  if (event.key !== "Enter") return;
                                  event.preventDefault();
                                  const text = reply().trim();
                                  if (!text) return;
                                  props.onReply?.(comment(), text);
                                  setReply("");
                                }}
                              />
                            </Show>
                            <Show when={props.onResolveComment}>
                              <Button
                                unstyled
                                type="button"
                                class="ui-acuc__resolve"
                                aria-label="Resolve comment"
                                onClick={() => props.onResolveComment?.(comment())}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                                  <path
                                    d="M5 13l4 4L19 7"
                                    stroke="currentColor"
                                    stroke-width="2.2"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                  />
                                </svg>
                              </Button>
                            </Show>
                          </span>
                        </Show>
                      </span>
                    </span>
                  </span>
                );
              }}
            </For>
          </div>
          <div class="ui-acuc__cursors" aria-hidden="true">
            <For each={agents()} keyed={(agent) => agent.id}>
              {(agent) => {
                const state = () => cursors()[agent().id];
                const spot = () => layout().cursors[agent().id];
                const dim = () =>
                  followed() !== null && followed() !== undefined && followed() !== agent().id;
                const color = () => agent().color ?? "var(--ui-acuc-agent)";
                return (
                  <Show when={state() && spot()}>
                    <span class="ui-acuc__cursor-in" style={withVars({ "--ui-acuc-c": color() })}>
                      <span
                        class="ui-acuc__cursor"
                        data-typing={state()?.typing ? "" : undefined}
                        data-free={state()?.point ? "" : undefined}
                        data-in-note={state()?.in ? "" : undefined}
                        data-dim={dim() ? "" : undefined}
                        style={withVars({
                          transform: `translate(${String(spot()?.x ?? 0)}px, ${String(spot()?.y ?? 0)}px)`,
                          "--ui-acuc-h": `${String(spot()?.h ?? 0)}px`,
                          "--ui-acuc-c": color(),
                          "z-index": dim() ? 1 : 2,
                        })}
                      >
                        <span class="ui-acuc__caret" />
                        <svg class="ui-acuc__arrow" viewBox="0 0 19 23" aria-hidden="true">
                          <path d="M2.2 1.4c-.9-.4-1.8.5-1.4 1.4l4.9 17.4c.4 1.4 2.3 1.5 2.9.2l2.4-5.3 5.8-1.4c1.4-.3 1.7-2.2.4-2.9z" />
                        </svg>
                        <span class="ui-acuc__flag">
                          <span class="ui-acuc__flag-row">
                            <span class="ui-acuc__flag-name">{agent().name}</span>
                            <span class="ui-acuc__flag-tags">
                              <Show when={(agent().cost ?? 0) > 0}>
                                <span class="ui-acuc__flag-tag">
                                  {renderCost(agent().cost ?? 0)}
                                </span>
                              </Show>
                            </span>
                          </span>
                          <Show
                            when={state()?.doing}
                            fallback={
                              <span class="ui-acuc__flag-doing">
                                <span />
                              </span>
                            }
                          >
                            {(doing) => (
                              <span class="ui-acuc__flag-doing" data-on="">
                                <span>{doing()}</span>
                              </span>
                            )}
                          </Show>
                        </span>
                      </span>
                    </span>
                  </Show>
                );
              }}
            </For>
          </div>
          <Show when={openEdit()} keyed>
            {(edit) => {
              let acceptEl: HTMLButtonElement | undefined;
              onSettled(() => {
                acceptEl?.focus();
              });
              return (
                <div
                  class="ui-acuc__pop"
                  role="dialog"
                  aria-label={`${agentOf(edit.agent)?.name ?? "An agent"} suggestion`}
                  style={{
                    left: `${String(layout().drawerPositions[edit.id]?.x ?? 0)}px`,
                    top: `${String(layout().drawerPositions[edit.id]?.y ?? 0)}px`,
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      closeDrawer();
                    }
                  }}
                >
                  <span class="ui-acuc__pop-head">
                    <span class="ui-acuc__pop-mark">
                      <Mark seed={edit.agent} />
                    </span>
                    <b>{agentOf(edit.agent)?.name ?? "An agent"}</b>
                    <span>{edit.remove ? "suggests a change" : "suggests adding"}</span>
                  </span>
                  <Show when={edit.note}>
                    {(note) => <p class="ui-acuc__pop-note">{note()}</p>}
                  </Show>
                  <span class="ui-acuc__pop-actions">
                    <Button
                      unstyled
                      type="button"
                      class="ui-acuc__btn"
                      onClick={() => {
                        props.onReject?.(edit);
                        setOpenSuggestion(() => null);
                      }}
                    >
                      Reject
                    </Button>
                    <Button
                      unstyled
                      type="button"
                      class="ui-acuc__btn ui-acuc__btn--primary"
                      ref={(element) => {
                        acceptEl = element;
                      }}
                      onClick={() => {
                        props.onAccept?.(edit);
                        setOpenSuggestion(() => null);
                      }}
                    >
                      Accept
                    </Button>
                  </span>
                </div>
              );
            }}
          </Show>
          <div class="ui-acuc__shade" aria-hidden="true">
            <span />
          </div>
        </div>
      </Tabs>
      <div class="ui-acuc__live" aria-live="polite">
        {liveWord()}
      </div>
    </div>
  );
}
