"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-cursors/agent-cursors.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";
import { Tabs, TabsList, TabsTrigger } from "@danzatsu/agent-ui/tabs";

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
  avatar?: ReactNode;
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

function Mark({ seed }: { seed: string }) {
  const bits = bitsOf(seed);
  return (
    <svg viewBox="0 0 3 3" aria-hidden="true">
      {bits.map((on, index) =>
        on ? (
          <rect
            // Positional list whose rows never reorder.
            // eslint-disable-next-line react/no-array-index-key
            key={index}
            x={(index % 3) + 0.12}
            y={Math.floor(index / 3) + 0.12}
            width={0.76}
            height={0.76}
            rx={0.18}
            fill="currentColor"
          />
        ) : null,
      )}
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

export function AgentCursors({
  agents,
  blocks,
  cursors = NO_CURSORS,
  comments = NO_COMMENTS,
  onResolveComment,
  onReply,
  height,
  tabs,
  tab,
  onTabChange,
  renderCost = dollars,
  suggestions = NO_SUGGESTIONS,
  onAccept,
  onReject,
  onAcceptAll,
  following,
  onFollowingChange,
  title = "Untitled",
  className,
}: AgentCursorsProps) {
  const uid = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const blockNodes = useRef(new Map<string, HTMLElement>());
  const anchorNodes = useRef(new Map<string, HTMLElement>());
  const pinNodes = useRef(new Map<string, HTMLElement>());
  const [ownTab, setOwnTab] = useState(tabs?.[0]?.id);
  const [ownFollow, setOwnFollow] = useState<string | null>(null);
  const [openSuggestion, setOpenSuggestion] = useState<string | null>(null);
  const [openPin, setOpenPin] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [layout, setLayout] = useState<Layout>(EMPTY_LAYOUT);
  const activeTab = tab ?? ownTab;
  const followed = following === undefined ? ownFollow : following;

  const agentOf = useCallback(
    (id: string | undefined): CursorAgent | undefined =>
      id === undefined ? undefined : agents.find((entry) => entry.id === id),
    [agents],
  );

  const pick = (id: string | null): void => {
    if (following === undefined) setOwnFollow(id);
    onFollowingChange?.(id);
  };

  const editsByBlock = new Map<string, CursorSuggestion[]>();
  for (const edit of suggestions) {
    const list = editsByBlock.get(edit.block);
    if (list) list.push(edit);
    else editsByBlock.set(edit.block, [edit]);
  }

  const holders = new Map<string, string>();
  for (const [agentId, state] of Object.entries(cursors)) {
    if (state?.point) holders.set(state.point, agentId);
  }

  const measure = useCallback(() => {
    const sheet = sheetRef.current;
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

    for (const suggestion of suggestions) {
      const node = anchorNodes.current.get(suggestion.id);
      if (!node) continue;
      const box = node.getBoundingClientRect();
      const rect = rebase({ x: box.left, y: box.top, w: box.width, h: box.height });
      next.drawerPositions[suggestion.id] = {
        x: Math.max(4, Math.min(rect.x, origin.width - DRAWER_WIDTH - 4)),
        y: rect.y + Math.max(18, rect.h) + 10,
      };
    }

    for (const comment of comments) {
      const block = blockNodes.current.get(comment.block);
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
        up: y + (comment.open ? PIN_WIDTH : 30) - 12 > 320 + (height ?? 0) / 2 && y < 180,
      };
    }

    for (const [agentId, state] of Object.entries(cursors)) {
      if (!state) continue;
      const block = blockNodes.current.get(state.block);
      if (!block) continue;
      const caret =
        state.in !== undefined
          ? (() => {
              const node = anchorNodes.current.get(state.in);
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
            dim: followed !== null && followed !== undefined && followed !== agentId,
          });
        }
      }
    }
    setLayout(next);
  }, [agentOf, comments, cursors, followed, height, suggestions, uid]);

  useLayoutEffect(() => {
    measure();
    // Re-measure when the document or the open tab swaps under the same sheet.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [measure, blocks, activeTab]);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measure());
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [measure]);

  const renderBlockText = (block: CursorBlock) => {
    const edits = [...(editsByBlock.get(block.id) ?? [])].toSorted(
      (left, right) => left.at - right.at,
    );
    const text = block.text ?? "";
    if (!edits.length) return text;
    const pieces: ReactNode[] = [];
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
            key={`del-${edit.id}`}
            ref={(node) => {
              if (node) anchorNodes.current.set(edit.id, node);
            }}
            className="ui-acuc__del"
            style={withVars({ "--ui-acuc-c": color })}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-haspopup="dialog"
            data-open={openSuggestion === edit.id ? "" : undefined}
            onClick={() => setOpenSuggestion(edit.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setOpenSuggestion(edit.id);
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
            key={`ins-${edit.id}`}
            ref={(node) => {
              if (node) anchorNodes.current.set(edit.id, node);
            }}
            className="ui-acuc__ins"
            style={withVars({ "--ui-acuc-c": color })}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-haspopup="dialog"
            data-open={openSuggestion === edit.id ? "" : undefined}
            onClick={() => setOpenSuggestion(edit.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setOpenSuggestion(edit.id);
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

  const bind = (id: string) => (node: HTMLElement | null) => {
    if (node) blockNodes.current.set(id, node);
    else blockNodes.current.delete(id);
  };

  const renderImage = (block: CursorBlock) => {
    const holder = holders.get(block.id);
    const state = holder ? cursors[holder] : null;
    const held = Boolean(state?.point);
    const width = block.float ? `${Math.round((block.width ?? 0.5) * 100)}%` : "100%";
    return (
      <figure
        key={block.id}
        className="ui-acuc__figure"
        data-float={block.float}
        style={{ width }}
        ref={bind(block.id)}
      >
        <div
          className="ui-acuc__img"
          data-held={held ? "" : undefined}
          style={withVars({
            aspectRatio: String(block.ratio ?? 1.5),
            "--ui-acuc-c": agentOf(holder)?.color ?? "var(--ui-acuc-agent)",
          })}
        >
          {block.loading ? <span className="ui-acuc__shimmer" /> : null}
          {block.src ? <img src={block.src} alt={block.alt ?? ""} /> : null}
          {held ? (
            <>
              {(["tl", "tr", "bl", "br"] as const).map((at) => (
                <span key={at} className="ui-acuc__handle" data-at={at} aria-hidden="true" />
              ))}
              <span className="ui-acuc__size">{`${Math.round((block.width ?? 0.5) * 100)}%`}</span>
            </>
          ) : null}
        </div>
        {block.text ? <figcaption className="ui-acuc__caption">{block.text}</figcaption> : null}
      </figure>
    );
  };

  const renderTable = (block: CursorBlock) => {
    const rows = block.rows ?? [];
    const [head = [], ...rest] = rows;
    return (
      <div key={block.id} className="ui-acuc__table-card" ref={bind(block.id)}>
        <table className="ui-acuc__table">
          {head.length ? (
            <thead>
              <tr>
                {head.map((cell) => (
                  <th key={cell.id} scope="col">
                    {cell.text}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {rest.map((row) => (
              <tr key={row[0]?.id ?? row.map((cell) => cell.id).join("-")}>
                {row.map((cell) => (
                  <td key={cell.id}>
                    {cell.tone ? (
                      <span className="ui-acuc__pill" data-tone={cell.tone}>
                        {cell.text}
                      </span>
                    ) : (
                      cell.text
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {block.addRow ? (
            <tfoot>
              <tr>
                <td colSpan={Math.max(head.length, 1)} aria-label="Add row">
                  <span
                    className="ui-acuc__add"
                    data-block={`${block.id}:add`}
                    data-hover={
                      Object.values(cursors).some((state) => state?.block === `${block.id}:add`)
                        ? ""
                        : undefined
                    }
                    data-pressed={
                      Object.values(cursors).some(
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
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                    <span data-from="0">Add row</span>
                  </span>
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    );
  };

  const renderBlock = (block: CursorBlock) => {
    if (block.kind === "image") return renderImage(block);
    if (block.kind === "table") return renderTable(block);
    if (block.kind === "code")
      return (
        <pre key={block.id} className="ui-acuc__code">
          <code className="ui-acuc__block" ref={bind(block.id)}>
            {renderBlockText(block)}
          </code>
        </pre>
      );
    if (block.kind === "title")
      return (
        <h1 key={block.id} className="ui-acuc__block ui-acuc__block--title" ref={bind(block.id)}>
          {renderBlockText(block)}
        </h1>
      );
    if (block.kind === "heading")
      return (
        <h2 key={block.id} className="ui-acuc__block ui-acuc__block--heading" ref={bind(block.id)}>
          {renderBlockText(block)}
        </h2>
      );
    return (
      <p key={block.id} className="ui-acuc__block" ref={bind(block.id)}>
        {renderBlockText(block)}
      </p>
    );
  };

  const renderBody = () => {
    const out: ReactNode[] = [];
    let items: CursorBlock[] = [];
    const flush = (): void => {
      if (!items.length) return;
      const list = items;
      items = [];
      out.push(
        <ul key={`list-${list[0]?.id ?? "x"}`} className="ui-acuc__list">
          {list.map((item) => (
            <li key={item.id} className="ui-acuc__block ui-acuc__block--item" ref={bind(item.id)}>
              {renderBlockText(item)}
            </li>
          ))}
        </ul>,
      );
    };
    for (const block of blocks) {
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
    const state = cursors[agentId];
    return Boolean(state && state.block === activeTab);
  };

  const total = agents.reduce((sum, agent) => sum + (agent.cost ?? 0), 0);
  const openEdit = suggestions.find((edit) => edit.id === openSuggestion) ?? null;
  const [liveWord, setLiveWord] = useState("");
  const announced = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set([
      ...suggestions.map((suggestion) => suggestion.id),
      ...comments.map((comment) => comment.id),
    ]);
    if (announced.current) {
      const nextSuggestion = suggestions.find((entry) => !announced.current?.has(entry.id));
      const nextComment = comments.find((entry) => !announced.current?.has(entry.id));
      if (nextSuggestion) {
        const name = agentOf(nextSuggestion.agent)?.name;
        if (name) {
          // eslint-disable-next-line react/set-state-in-effect -- announces only newly arrived edits
          setLiveWord(
            `${name} suggests a change${nextSuggestion.note ? `: ${nextSuggestion.note}` : ""}`,
          );
        }
      } else if (nextComment) {
        const name = agentOf(nextComment.agent)?.name;
        if (name) {
          // eslint-disable-next-line react/set-state-in-effect -- announces only newly arrived edits
          setLiveWord(`${name} is writing a comment`);
        }
      }
    }
    announced.current = ids;
  }, [agentOf, comments, suggestions]);

  const closeDrawer = (): void => {
    const id = openSuggestion;
    setOpenSuggestion(null);
    if (id) anchorNodes.current.get(id)?.focus();
  };

  const pinKeyDown = (_comment: CursorComment) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      setOpenPin(null);
      setReply("");
    }
  };

  return (
    <div
      className={cn("ui-acuc", className)}
      data-fade={height !== undefined ? "" : undefined}
      style={height === undefined ? undefined : withVars({ "--ui-acuc-height": `${height}px` })}
    >
      <Tabs
        unstyled
        value={activeTab ?? null}
        onValueChange={(id) => {
          if (id === null) return;
          setOwnTab(id);
          onTabChange?.(id);
        }}
        render={<div className="ui-acuc__stage" />}
      >
        {tabs?.length ? (
          <TabsList unstyled className="ui-acuc__tabs" aria-label="Documents">
            {tabs.map((entry) => (
              <TabsTrigger unstyled key={entry.id} value={entry.id} className="ui-acuc__tab">
                {entry.label}
              </TabsTrigger>
            ))}
          </TabsList>
        ) : null}
        <div className="ui-acuc__sheet" ref={sheetRef}>
          <div className="ui-acuc__paper" aria-hidden="true" />
          <div className="ui-acuc__bar">
            <span className="ui-acuc__doc" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path
                  d="M6 3h8l4 4v14H6z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M14 3v4h4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="ui-acuc__title">{title}</span>
            <span className="ui-acuc__sum">
              {suggestions.length === 1
                ? "1 suggestion"
                : `${String(suggestions.length)} suggestions`}
              <span className="ui-acuc__spent" data-zero={total <= 0 ? "" : undefined}>
                {renderCost(total)}
              </span>
            </span>
            {suggestions.length > 1 && onAcceptAll ? (
              <Button unstyled type="button" className="ui-acuc__all" onClick={() => onAcceptAll()}>
                Accept all
              </Button>
            ) : null}
            <span className="ui-acuc__people">
              {agents.map((agent, index) => {
                const here = followedHere(agent.id);
                const state = cursors[agent.id];
                const cost = agent.cost ?? 0;
                return (
                  <Button
                    unstyled
                    key={agent.id}
                    type="button"
                    className="ui-acuc__face"
                    aria-pressed={followed === agent.id}
                    aria-label={`${agent.name}, ${state?.doing ?? "looking on"}`}
                    data-here={here ? "" : undefined}
                    style={withVars({
                      "--ui-acuc-c": agent.color ?? "var(--ui-acuc-agent)",
                      "--ui-acuc-tint":
                        agent.tint ??
                        `color-mix(in srgb, ${agent.color ?? "var(--ui-acuc-agent)"} 16%, var(--ui-acuc-card))`,
                      zIndex: index + 1,
                    })}
                    onClick={() => pick(followed === agent.id ? null : agent.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        pick(followed === agent.id ? null : agent.id);
                      }
                    }}
                  >
                    {agent.avatar ? (
                      <span className="ui-acuc__face-mark">{agent.avatar}</span>
                    ) : (
                      <span className="ui-acuc__face-initial">{agent.name.slice(0, 1)}</span>
                    )}
                    <span className="ui-acuc__face-tip" role="presentation">
                      <b>{agent.name}</b>
                      <span>
                        {cost > 0
                          ? `${state?.doing ?? "Looking on"} · ${renderCost(cost)}`
                          : (state?.doing ?? "Looking on")}
                      </span>
                    </span>
                  </Button>
                );
              })}
              {agents.length > 4 ? (
                <span className="ui-acuc__face ui-acuc__face-more">{`+${String(agents.length - 4)}`}</span>
              ) : null}
            </span>
          </div>
          <div className="ui-acuc__text">{renderBody()}</div>
          <div className="ui-acuc__marks" aria-hidden="true">
            {layout.marks.map((mark) => (
              <span
                key={mark.key}
                className="ui-acuc__mark"
                data-dim={mark.dim ? "" : undefined}
                style={withVars({
                  left: `${String(mark.rect.x)}px`,
                  top: `${String(mark.rect.y)}px`,
                  width: `${String(mark.rect.w)}px`,
                  height: `${String(mark.rect.h)}px`,
                  "--ui-acuc-c": mark.color,
                })}
              />
            ))}
          </div>
          <div className="ui-acuc__notes">
            {comments.map((comment) => {
              const agent = agentOf(comment.agent);
              const spot = layout.pins[comment.id];
              const open = comment.open === true || openPin === comment.id;
              return (
                <span
                  key={comment.id}
                  className="ui-acuc__pin"
                  ref={(node) => {
                    if (node) pinNodes.current.set(comment.id, node);
                  }}
                  data-open={open ? "" : undefined}
                  data-up={spot?.up ? "" : undefined}
                  style={withVars({
                    left: `${String(spot?.x ?? 0)}px`,
                    top: `${String(spot?.y ?? 0)}px`,
                    "--ui-acuc-c": agent?.color ?? "var(--ui-acuc-agent)",
                    "--ui-acuc-pin-x": "0px",
                  })}
                  onKeyDown={pinKeyDown(comment)}
                >
                  <span className="ui-acuc__pin-box">
                    <span className="ui-acuc__pin-mark" aria-hidden="true">
                      <Mark seed={comment.agent} />
                    </span>
                    <Button
                      unstyled
                      type="button"
                      className="ui-acuc__pin-hit"
                      aria-label={`${agent?.name ?? "An agent"} commented: ${comment.text}`}
                      aria-expanded={open}
                      onClick={() => setOpenPin(open && !comment.open ? null : comment.id)}
                    />
                    <span className="ui-acuc__pin-body">
                      <span className="ui-acuc__note-head">
                        <Mark seed={comment.agent} />
                        <b>{agent?.name ?? "An agent"}</b>
                        <span>now</span>
                      </span>
                      <p className="ui-acuc__note-text">{comment.text}</p>
                      {onReply || onResolveComment ? (
                        <span className="ui-acuc__pin-actions">
                          {onReply ? (
                            <Input
                              unstyled
                              className="ui-acuc__reply"
                              placeholder="Reply…"
                              value={openPin === comment.id ? reply : ""}
                              onFocus={() => setOpenPin(comment.id)}
                              onChange={(event) => setReply(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key !== "Enter") return;
                                event.preventDefault();
                                const text = reply.trim();
                                if (!text) return;
                                onReply(comment, text);
                                setReply("");
                              }}
                            />
                          ) : null}
                          {onResolveComment ? (
                            <Button
                              unstyled
                              type="button"
                              className="ui-acuc__resolve"
                              aria-label="Resolve comment"
                              onClick={() => onResolveComment(comment)}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                                <path
                                  d="M5 13l4 4L19 7"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </Button>
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </span>
              );
            })}
          </div>
          <div className="ui-acuc__cursors" aria-hidden="true">
            {agents.map((agent) => {
              const state = cursors[agent.id];
              if (!state) return null;
              const spot = layout.cursors[agent.id];
              if (!spot) return null;
              const dim = followed !== null && followed !== undefined && followed !== agent.id;
              const color = agent.color ?? "var(--ui-acuc-agent)";
              return (
                <span
                  key={agent.id}
                  className="ui-acuc__cursor-in"
                  style={withVars({ "--ui-acuc-c": color })}
                >
                  <span
                    className="ui-acuc__cursor"
                    data-typing={state.typing ? "" : undefined}
                    data-free={state.point ? "" : undefined}
                    data-in-note={state.in ? "" : undefined}
                    data-dim={dim ? "" : undefined}
                    style={withVars({
                      transform: `translate(${String(spot.x)}px, ${String(spot.y)}px)`,
                      "--ui-acuc-h": `${String(spot.h)}px`,
                      "--ui-acuc-c": color,
                      zIndex: dim ? 1 : 2,
                    })}
                  >
                    <span className="ui-acuc__caret" />
                    <svg className="ui-acuc__arrow" viewBox="0 0 19 23" aria-hidden="true">
                      <path d="M2.2 1.4c-.9-.4-1.8.5-1.4 1.4l4.9 17.4c.4 1.4 2.3 1.5 2.9.2l2.4-5.3 5.8-1.4c1.4-.3 1.7-2.2.4-2.9z" />
                    </svg>
                    <span className="ui-acuc__flag">
                      <span className="ui-acuc__flag-row">
                        <span className="ui-acuc__flag-name">{agent.name}</span>
                        <span className="ui-acuc__flag-tags">
                          {(agent.cost ?? 0) > 0 ? (
                            <span className="ui-acuc__flag-tag">{renderCost(agent.cost ?? 0)}</span>
                          ) : null}
                        </span>
                      </span>
                      {state.doing ? (
                        <span className="ui-acuc__flag-doing" data-on="">
                          <span>{state.doing}</span>
                        </span>
                      ) : (
                        <span className="ui-acuc__flag-doing">
                          <span />
                        </span>
                      )}
                    </span>
                  </span>
                </span>
              );
            })}
          </div>
          {openEdit ? (
            <div
              className="ui-acuc__pop"
              role="dialog"
              aria-label={`${agentOf(openEdit.agent)?.name ?? "An agent"} suggestion`}
              style={{
                left: `${String(layout.drawerPositions[openEdit.id]?.x ?? 0)}px`,
                top: `${String(layout.drawerPositions[openEdit.id]?.y ?? 0)}px`,
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeDrawer();
                }
              }}
            >
              <span className="ui-acuc__pop-head">
                <span className="ui-acuc__pop-mark">
                  <Mark seed={openEdit.agent} />
                </span>
                <b>{agentOf(openEdit.agent)?.name ?? "An agent"}</b>
                <span>{openEdit.remove ? "suggests a change" : "suggests adding"}</span>
              </span>
              {openEdit.note ? <p className="ui-acuc__pop-note">{openEdit.note}</p> : null}
              <span className="ui-acuc__pop-actions">
                <Button
                  unstyled
                  type="button"
                  className="ui-acuc__btn"
                  onClick={() => {
                    onReject?.(openEdit);
                    setOpenSuggestion(null);
                  }}
                >
                  Reject
                </Button>
                <Button
                  unstyled
                  type="button"
                  className="ui-acuc__btn ui-acuc__btn--primary"
                  autoFocus
                  onClick={() => {
                    onAccept?.(openEdit);
                    setOpenSuggestion(null);
                  }}
                >
                  Accept
                </Button>
              </span>
            </div>
          ) : null}
          <div className="ui-acuc__shade" aria-hidden="true">
            <span />
          </div>
        </div>
      </Tabs>
      <div className="ui-acuc__live" aria-live="polite">
        {liveWord}
      </div>
    </div>
  );
}
