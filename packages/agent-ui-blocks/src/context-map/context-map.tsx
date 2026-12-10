"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/context-map/context-map.css";
import { Button } from "@danzatsu/agent-ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui/dropdown-menu";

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
  icon?: ReactNode;
}

export interface ContextBlock {
  id: string;
  label: string;
  kind: ContextBlockKind;
  tokens: number;
  detail?: string;
  icon?: ReactNode;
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
  icon?: ReactNode;
}

export interface ContextMapProps {
  blocks: ContextBlock[];
  limit: number;
  model?: string;
  modelIcon?: ReactNode;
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

function hideBroken(event: SyntheticEvent<HTMLElement>) {
  event.currentTarget.style.display = "none";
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

function RetainedIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="m2.5 6.3 2.3 2.2 4.7-5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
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
        strokeWidth="1.3"
        strokeLinecap="round"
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
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StatusSpinner() {
  return (
    <svg className="ui-cmpc__spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <line
          key={index}
          x1="8"
          y1="1.75"
          x2="8"
          y2="4.75"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity={1 - index * 0.11}
          transform={`rotate(${-index * 45} 8 8)`}
        />
      ))}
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

interface RollNode {
  k: string;
  node: ReactNode;
}

/** Cross-fades the previous content out, keyed by the value that changed. */
function Roll({ k, children }: { k: string; children: ReactNode }) {
  const [current, setCurrent] = useState<RollNode>({ k, node: children });
  const [out, setOut] = useState<RollNode | null>(null);
  if (current.k !== k) {
    setOut(current);
    setCurrent({ k, node: children });
  }
  useEffect(() => {
    if (!out) return undefined;
    const timer = window.setTimeout(() => setOut(null), 360);
    return () => window.clearTimeout(timer);
  }, [out]);
  return (
    <span className="ui-cmpc__roll">
      {out ? (
        <span className="ui-cmpc__roll-out" aria-hidden="true" key={`out-${out.k}`}>
          {out.node}
        </span>
      ) : null}
      <span className="ui-cmpc__roll-in" data-rolling={out ? "" : undefined} key={k}>
        {children}
      </span>
    </span>
  );
}

function fatesRow(compaction: ContextCompactionState | null | undefined, after: ContextBlock[]) {
  if (!compaction) {
    return (
      <div className="ui-cmpc__fates-row">
        <Roll k="none">
          <p className="ui-cmpc__fates ui-cmpc__fates--none">
            Not compacted yet – once it is, compare before and after here.
          </p>
        </Roll>
      </div>
    );
  }
  const tokens = (set: ContextBlock[]) =>
    set.reduce((sum, block) => sum + Math.max(0, block.tokens), 0);
  const pick = (fate: "kept" | "summarized" | "dropped") =>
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
  return (
    <div className="ui-cmpc__fates-row">
      <Roll k="done">
        <p className="ui-cmpc__fates">
          <b>
            {shortTokens(tokens(compaction.before))} → {shortTokens(tokens(after))}
          </b>
          <span className="ui-cmpc__fate" data-fate="kept">
            {retained.length} kept · {shortTokens(tokens(retained))}
          </span>
          {summarized.length > 0 ? (
            <span className="ui-cmpc__fate" data-fate="summarized">
              {summarized.length} summarized · {shortTokens(tokens(summarized))}
              {summary ? <> into {shortTokens(summary.tokens)}</> : null}
            </span>
          ) : null}
          {dropped.length > 0 ? (
            <span className="ui-cmpc__fate" data-fate="dropped">
              {dropped.length} dropped · {shortTokens(tokens(dropped))}
            </span>
          ) : null}
        </p>
      </Roll>
    </div>
  );
}

export function ContextMap({
  blocks,
  limit,
  model,
  modelIcon,
  agents = NO_AGENTS,
  agent,
  onAgentChange,
  compaction,
  view,
  onViewChange,
  status,
  onSelect,
  title = "Context",
  className,
}: ContextMapProps) {
  const titleId = useId();
  const list = (agents ?? []).filter(
    (entry, index, all) => entry && all.findIndex((other) => other?.id === entry.id) === index,
  );
  const current = list.find((entry) => entry.id === agent) ?? list[0];
  const shown = normalizeBlocks(blocks);
  const before = normalizeBlocks(compaction?.before ?? []);

  const [menu, setMenu] = useState(false);
  const [pinned, setPinned] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [measure, setMeasure] = useState({ w: 0, h: 0 });
  const [localSide, setLocalSide] = useState<"before" | "after">("after");

  const areaRef = useRef<HTMLDivElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pinned) return undefined;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setPinned(null);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [pinned]);

  useLayoutEffect(() => {
    const node = areaRef.current;
    if (!node) return;
    const read = () => {
      const rect = node.getBoundingClientRect();
      const w = node.clientWidth || rect.width;
      const h = node.clientHeight || rect.height;
      setMeasure((previous) => (previous.w === w && previous.h === h ? previous : { w, h }));
    };
    // eslint-disable-next-line react/set-state-in-effect -- measure once before paint
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const side = compaction ? (view ?? localSide) : "after";
  const changeSide = (next: "before" | "after") => {
    setLocalSide(next);
    onViewChange?.(next);
  };
  useEffect(() => {
    if (!compaction) return;
    // oxlint-disable-next-line react/set-state-in-effect -- a new compaction resets the comparison to after
    setLocalSide("after");
  }, [compaction]);

  const sides = side === "before" && compaction ? before : shown;
  const used = sides.reduce((sum, block) => sum + block.tokens, 0);
  const windowSize = current?.limit ?? limit;
  const limitValue = validLimit(windowSize) ? windowSize : Math.max(1, used);
  const free = Math.max(0, limitValue - used);
  const ratio = used / limitValue;
  const level = ratio >= 0.95 ? "full" : ratio >= 0.8 ? "high" : undefined;

  const blocksById = new Map(sides.map((block) => [block.id, block] as const));
  const beforeIds = new Set(before.map((block) => block.id));

  const placed = useMemo(() => {
    const entries: Array<{ id: string; block: ContextBlock | null; value: number }> = sides
      .filter((block) => block.tokens > 0)
      .map((block) => ({ id: block.id, block, value: block.tokens }));
    if (free > 0) entries.push({ id: FREE_ID, block: null, value: free });
    const boxes = new Map<string, Box>();
    if (measure.w > 0 && measure.h > 0 && entries.length > 0) {
      layout(entries, { x: GAP, y: GAP, w: measure.w - GAP * 2, h: measure.h - GAP * 2 }, boxes);
    }
    return entries.flatMap((entry) => {
      const box = boxes.get(entry.id);
      return box ? [{ ...entry, box }] : [];
    });
  }, [free, measure, sides]);

  const activeKey = hovered && hovered !== FREE_ID ? hovered : pinned;
  const activeBlock = activeKey ? (blocksById.get(activeKey) ?? null) : null;

  useLayoutEffect(() => {
    const tip = tipRef.current;
    const area = areaRef.current;
    const box = activeKey ? placed.find((entry) => entry.id === activeKey)?.box : undefined;
    if (!tip || !area || !box || !activeBlock) return;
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
  });

  const fateFor = (id: string): "kept" | "summarized" | "dropped" =>
    compaction?.summarized?.includes(id)
      ? "summarized"
      : compaction?.dropped?.includes(id)
        ? "dropped"
        : "kept";

  return (
    <div className={cn("ui-cmpc", className)}>
      <header className="ui-cmpc__bar">
        <span className="ui-cmpc__mark">
          <MarkIcon />
        </span>
        <span className="ui-cmpc__title" id={titleId} title={title}>
          {title}
        </span>
        <span className="ui-cmpc__pick">
          <DropdownMenu open={menu} onOpenChange={setMenu}>
            {current ? (
              <DropdownMenuTrigger unstyled asChild>
                <Button
                  unstyled
                  type="button"
                  className="ui-cmpc__who ui-cmpc__agent"
                  title={current.name}
                >
                  {current.icon ? (
                    <span className="ui-cmpc__logo" aria-hidden="true" onErrorCapture={hideBroken}>
                      {current.icon}
                    </span>
                  ) : null}
                  <span className="ui-cmpc__model">{current.name}</span>
                  {validLimit(current.limit) ? (
                    <span className="ui-cmpc__limit">{shortTokens(limitValue)}</span>
                  ) : null}
                  <svg className="ui-cmpc__chev" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="m3.5 4.75 2.5 2.5 2.5-2.5"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </Button>
              </DropdownMenuTrigger>
            ) : (
              (model || modelIcon) && (
                <span className="ui-cmpc__who" title={model}>
                  {modelIcon ? (
                    <span className="ui-cmpc__logo" aria-hidden="true" onErrorCapture={hideBroken}>
                      {modelIcon}
                    </span>
                  ) : null}
                  {model ? <span className="ui-cmpc__model">{model}</span> : null}
                  {validLimit(limit) ? (
                    <span className="ui-cmpc__limit">{shortTokens(limitValue)}</span>
                  ) : null}
                </span>
              )
            )}
            {current ? (
              <DropdownMenuContent unstyled className="ui-cmpc__menu" render={<span />}>
                <DropdownMenuRadioGroup
                  value={current.id}
                  onValueChange={(next) => {
                    if (next !== current.id) onAgentChange?.(next);
                  }}
                >
                  {list.map((candidate) => (
                    <DropdownMenuRadioItem
                      key={candidate.id}
                      unstyled
                      closeOnSelect
                      value={candidate.id}
                      className="ui-cmpc__option"
                      render={<Button unstyled type="button" />}
                    >
                      <span
                        className="ui-cmpc__logo"
                        aria-hidden="true"
                        onErrorCapture={hideBroken}
                      >
                        {candidate.icon}
                      </span>
                      <span
                        className="ui-cmpc__option-text"
                        title={[candidate.name, candidate.model].filter(Boolean).join(" · ")}
                      >
                        <span className="ui-cmpc__option-name">{candidate.name}</span>
                        {candidate.model ? (
                          <span className="ui-cmpc__option-model">{candidate.model}</span>
                        ) : null}
                      </span>
                      {validLimit(candidate.limit) ? (
                        <span className="ui-cmpc__limit">{shortTokens(candidate.limit)}</span>
                      ) : null}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            ) : null}
          </DropdownMenu>
        </span>
        {status ? (
          <span className="ui-cmpc__status" title={status} key={status}>
            <StatusSpinner />
            <span className="ui-cmpc__status-text">{status}</span>
          </span>
        ) : null}
        <span className="ui-cmpc__sum">
          {compaction ? (
            <span className="ui-cmpc__compare" role="group" aria-label="Compaction">
              {(["before", "after"] as const).map((entry) => (
                <Button
                  unstyled
                  key={entry}
                  type="button"
                  aria-pressed={side === entry}
                  onClick={() => changeSide(entry)}
                >
                  {entry === "before" ? "Before" : "After"}
                </Button>
              ))}
            </span>
          ) : null}
          <span>
            <b className="ui-cmpc__used">{shortTokens(used)}</b>
            {` / ${shortTokens(limitValue)}`}
          </span>
          <span className="ui-cmpc__pct" data-level={level}>
            {Math.round(ratio * 100)}%
          </span>
        </span>
      </header>

      <div
        ref={areaRef}
        className="ui-cmpc__area"
        role="list"
        aria-labelledby={titleId}
        onMouseLeave={() => setHovered(null)}
      >
        {placed.map((item) => {
          const isFree = item.id === FREE_ID;
          const block = item.block;
          const { box } = item;
          const name = box.w >= 54 && box.h >= 28;
          const tokens = name && box.h >= 44;
          const kind = tokens && box.w >= 120;
          const fate =
            isFree || !compaction
              ? undefined
              : side === "before"
                ? beforeIds.has(item.id)
                  ? fateFor(item.id)
                  : undefined
                : item.id === compaction.summary
                  ? "summary"
                  : undefined;
          const label = block
            ? `${block.label}, ${KIND_LABEL[block.kind]} – ${shortTokens(item.value)} tokens`
            : `Free – ${shortTokens(item.value)} tokens`;
          return (
            // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the capture renders the treemap tiles as list items; selection is a pointer gesture and the same blocks are reachable from the header's menu
            <div
              key={item.id}
              role="listitem"
              className="ui-cmpc__tile"
              data-kind={isFree ? "free" : block?.kind}
              data-fate={fate}
              data-dim={hovered && hovered !== item.id ? "" : undefined}
              aria-label={label}
              data-pinned={pinned === item.id ? "" : undefined}
              style={
                {
                  "--x": `${box.x}px`,
                  "--y": `${box.y}px`,
                  "--w": `${box.w}px`,
                  "--h": `${box.h}px`,
                } as TileStyle
              }
              onMouseEnter={() => setHovered(item.id)}
              onClick={() => {
                if (isFree) {
                  onSelect?.(null);
                  return;
                }
                setPinned((previous) => (previous === item.id ? null : item.id));
                onSelect?.(block ?? null);
              }}
            >
              {side === "before" &&
              block &&
              beforeIds.has(item.id) &&
              fateFor(item.id) === "summarized" &&
              box.w >= 40 &&
              box.h >= 28 ? (
                <span
                  className="ui-cmpc__badge"
                  title="Summarized – click for more"
                  aria-hidden="true"
                >
                  <FoldIcon />
                </span>
              ) : null}
              <span className="ui-cmpc__label" aria-hidden="true">
                <span className="ui-cmpc__name" data-show={name ? "" : undefined}>
                  {block?.icon && !isFree ? (
                    <span className="ui-cmpc__icon" onErrorCapture={hideBroken}>
                      {block.icon}
                    </span>
                  ) : null}
                  {isFree ? "Free" : block?.label}
                </span>
                <span className="ui-cmpc__tokens" data-show={tokens ? "" : undefined}>
                  {shortTokens(item.value)}
                  {block ? (
                    <span className="ui-cmpc__kind" data-show={kind ? "" : undefined}>
                      {" "}
                      {side === "before" && beforeIds.has(item.id) ? (
                        <Roll k={fateFor(item.id)}>
                          <span data-fate={fateFor(item.id)}>{FATE_LABEL[fateFor(item.id)]}</span>
                        </Roll>
                      ) : (
                        <Roll k="kind">· {KIND_LABEL[block.kind]}</Roll>
                      )}
                    </span>
                  ) : null}
                </span>
              </span>
            </div>
          );
        })}
      </div>

      {activeKey && activeBlock ? (
        <div ref={tipRef} className="ui-cmpc__tip" role="tooltip">
          <span className="ui-cmpc__tip-head">
            {activeBlock.icon ? (
              <span className="ui-cmpc__logo" aria-hidden="true" onErrorCapture={hideBroken}>
                {activeBlock.icon}
              </span>
            ) : (
              <span className="ui-cmpc__swatch" data-kind={activeBlock.kind} aria-hidden="true" />
            )}
            <span className="ui-cmpc__tip-name">{activeBlock.label}</span>
          </span>
          <span className="ui-cmpc__tip-meta">
            {KIND_LABEL[activeBlock.kind]} · {shortTokens(activeBlock.tokens)} tokens ·{" "}
            {(Math.round((activeBlock.tokens / limitValue) * 1000) / 10).toLocaleString("en-US")}%
          </span>
          {activeBlock.detail ? (
            <span className="ui-cmpc__tip-detail">{activeBlock.detail}</span>
          ) : null}
          {compaction && side === "before" && beforeIds.has(activeBlock.id) ? (
            <span className="ui-cmpc__tip-fate" data-fate={fateFor(activeBlock.id)}>
              {(() => {
                const Icon = FATE_ICON[fateFor(activeBlock.id)];
                return <Icon />;
              })()}
              {fateFor(activeBlock.id) === "summarized"
                ? "Folded into the summary"
                : fateFor(activeBlock.id) === "dropped"
                  ? "Dropped when it compacted"
                  : "Kept as it was"}
            </span>
          ) : null}
          {compaction && side === "after" && activeBlock.id === compaction.summary ? (
            <span className="ui-cmpc__tip-fate" data-fate="summary">
              <FoldIcon />
              {(() => {
                const folded = before.filter((entry) => compaction.summarized?.includes(entry.id));
                return `From ${folded.length.toLocaleString("en-US")} ${
                  folded.length === 1 ? "block" : "blocks"
                }, ${shortTokens(folded.reduce((sum, entry) => sum + entry.tokens, 0))} before`;
              })()}
            </span>
          ) : null}
          {Array.isArray(activeBlock.items) && activeBlock.items.length > 0 ? (
            <ul className="ui-cmpc__tip-items">
              {activeBlock.items.slice(0, activeBlock.items.length > 12 ? 11 : 12).map((entry) => (
                <li key={entry.label}>
                  {entry.icon ? (
                    <span className="ui-cmpc__logo" aria-hidden="true" onErrorCapture={hideBroken}>
                      {entry.icon}
                    </span>
                  ) : null}
                  <span className="ui-cmpc__tip-item">{entry.label}</span>
                </li>
              ))}
              {activeBlock.items.length > 12 ? (
                <li className="ui-cmpc__tip-more">
                  +{(activeBlock.items.length - 12 + 1).toLocaleString("en-US")} more
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {fatesRow(compaction ? { ...compaction, before } : compaction, shown)}
    </div>
  );
}
