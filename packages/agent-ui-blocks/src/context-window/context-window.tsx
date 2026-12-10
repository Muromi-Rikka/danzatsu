"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/context-window/context-window.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  modelIcon?: ReactNode;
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
function useAnimatedMap(target: Record<string, number>, duration: number): Record<string, number> {
  const [shown, setShown] = useState(target);
  const latest = useRef(target);
  const key = JSON.stringify(target);
  useEffect(() => {
    const parsed: unknown = JSON.parse(key);
    if (!isTokenMap(parsed)) return undefined;
    const next = parsed;
    const from = { ...latest.current };
    if (prefersReducedMotion() || Object.keys(next).every((id) => from[id] === next[id])) {
      latest.current = next;
      // eslint-disable-next-line react/set-state-in-effect
      setShown(next);
      return undefined;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 4;
      const merged: Record<string, number> = {};
      for (const id in next) {
        const wanted = next[id] ?? 0;
        const base = from[id] ?? wanted;
        merged[id] = base + (wanted - base) * eased;
      }
      latest.current = merged;
      setShown(merged);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, duration]);
  return shown;
}

type Tone = "ok" | "warn" | "full";

interface SwapNode {
  id: string;
  tone?: Tone;
  node: ReactNode;
}

/** Cross-fades one caption for the next, keyed by id (percent changes do not roll). */
function SwapText({ id, tone, children }: { id: string; tone?: Tone; children: ReactNode }) {
  const [current, setCurrent] = useState<SwapNode>({ id, tone, node: children });
  const [out, setOut] = useState<SwapNode | null>(null);
  if (current.id !== id) {
    setOut(current);
    setCurrent({ id, tone, node: children });
  } else if (current.node !== children || current.tone !== tone) {
    // The next fade-out must start from the caption on screen now, not the one
    // that was captured when this id first appeared.
    setCurrent({ id, tone, node: children });
  }
  useEffect(() => {
    if (!out) return undefined;
    const timer = window.setTimeout(() => setOut(null), 260);
    return () => window.clearTimeout(timer);
  }, [out]);
  return (
    <span className="ui-cwc__swap">
      {out ? (
        <span
          className="ui-cwc__swap-item"
          data-out=""
          data-tone={out.tone}
          aria-hidden="true"
          key={`out-${out.id}`}
        >
          {out.node}
        </span>
      ) : null}
      <span className="ui-cwc__swap-item" key={id} data-tone={tone}>
        {children}
      </span>
    </span>
  );
}

export function ContextWindow({
  parts,
  limit,
  title = "Context window",
  model,
  modelIcon,
  onRemoveItem,
  onCompact,
  action,
  warnAt = 0.8,
  cells = 216,
  columns = 36,
  className,
}: ContextWindowProps) {
  const autoId = useId();
  const titleId = `${autoId}-title`;
  const mounted = useRef(true);
  const [removed, setRemoved] = useState<Record<string, boolean>>({});
  const [shrunk, setShrunk] = useState<Record<string, number>>({});
  const [leavingItems, setLeavingItems] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: number; amount: number } | null>(null);
  const [leaver, setLeaver] = useState<{ id: string; leaving: boolean } | null>(null);
  const [pending, setPending] = useState<{ id: string; before: number } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!leaver) return undefined;
    const timer = window.setTimeout(
      () => setLeaver(leaver.leaving ? null : { ...leaver, leaving: true }),
      leaver.leaving ? 420 : 1500,
    );
    return () => window.clearTimeout(timer);
  }, [leaver]);

  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(null), 3200);
    return () => window.clearTimeout(timer);
  }, [note]);

  const itemized = useMemo(
    () =>
      Object.fromEntries(
        parts.map((part) => [
          part.id,
          part.items?.filter((item) => onRemoveItem || !removed[itemKey(part.id, item.id)]),
        ]),
      ),
    [onRemoveItem, parts, removed],
  );

  const sized = parts.map((part, index) => {
    const partItems = itemized[part.id];
    const own = partItems
      ? partItems.reduce((sum, item) => sum + item.tokens, 0)
      : (part.tokens ?? 0);
    const shrunkTo = shrunk[part.id];
    const tokens = shrunkTo !== undefined && !onCompact ? Math.min(own, shrunkTo) : own;
    return {
      part,
      index,
      own,
      items: itemized[part.id],
      tokens,
      color: part.color ?? COLORS[index % COLORS.length] ?? COLORS[0],
    };
  });

  const used = sized.reduce((sum, entry) => sum + entry.tokens, 0);
  const limitValue = Math.max(0, Number.isFinite(limit) ? limit : 0);
  const ratio = limitValue > 0 ? used / limitValue : 0;
  const level: "ok" | Tone = ratio >= 0.95 ? "full" : ratio >= warnAt ? "warn" : "ok";
  const left = Math.max(0, limitValue - used);

  const field = useMemo(() => {
    const slots: Array<{ part: number | null; key: string }> = Array.from(
      { length: cells },
      (_, slot) => ({ part: null, key: `slot-${slot}` }),
    );
    let before = 0;
    let cursor = 0;
    if (limitValue > 0) {
      sized.forEach((entry, index) => {
        before += entry.tokens;
        const end = Math.min(
          cells,
          Math.max(
            entry.tokens > 0 ? cursor + 1 : cursor,
            Math.round(before / (limitValue / cells)),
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
  }, [cells, limitValue, sized]);

  const hotEntry = hot ? (sized.find((entry) => entry.part.id === hot) ?? null) : null;
  const isCompacted = (entry: (typeof sized)[number]) => {
    const limitTokens = shrunk[entry.part.id];
    return limitTokens !== undefined && entry.tokens <= limitTokens;
  };

  const pendingTokens = pending
    ? (sized.find((entry) => entry.part.id === pending.id)?.tokens ?? 0)
    : 0;
  useEffect(() => {
    if (!pending || pendingTokens >= pending.before) return;
    // eslint-disable-next-line react/set-state-in-effect
    setShrunk((previous) => ({ ...previous, [pending.id]: pendingTokens }));
    // eslint-disable-next-line react/set-state-in-effect
    setNote({ id: Date.now(), amount: pending.before - pendingTokens });
    setPending(null);
  }, [pending, pendingTokens]);

  const compact = async (part: ContextPart) => {
    if (busy) return;
    setBusy(part.id);
    const before = sized.find((entry) => entry.part.id === part.id)?.tokens ?? 0;
    await Promise.all([
      Promise.resolve(onCompact?.(part.id)).catch(() => {}),
      delay(prefersReducedMotion() ? 0 : 1300),
    ]);
    if (!mounted.current) return;
    setBusy(null);
    setShrunk((previous) => ({ ...previous, [part.id]: before }));
    setLeaver({ id: part.id, leaving: false });
    if (onCompact) {
      setPending({ id: part.id, before });
      return;
    }
    const share = typeof part.compact === "number" ? part.compact : 0.3;
    const shrunkTokens = Math.round(before * share);
    setShrunk((previous) => ({ ...previous, [part.id]: shrunkTokens }));
    setNote({ id: Date.now(), amount: before - shrunkTokens });
  };

  const remove = async (partId: string, itemId: string) => {
    const key = itemKey(partId, itemId);
    setLeavingItems((previous) => ({ ...previous, [key]: true }));
    if (!prefersReducedMotion()) {
      await delay(240);
    }
    if (!mounted.current) return;
    setLeavingItems((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    if (onRemoveItem) onRemoveItem(partId, itemId);
    else setRemoved((previous) => ({ ...previous, [key]: true }));
  };

  const toggle = (partId: string) => setExpanded((current) => (current === partId ? null : partId));

  const figure = useAnimatedMap(
    {
      "#used": used,
      "#figure": hotEntry ? hotEntry.tokens : used,
      ...Object.fromEntries(sized.map((entry) => [entry.part.id, entry.tokens])),
    },
    640,
  );

  let caption: ReactNode;
  let captionId = "rest";
  let captionTone: Tone | undefined;
  if (busy) {
    caption = (
      <span className="ui-cwc__shimmer" data-text="Compacting…">
        Compacting…
      </span>
    );
    captionId = "busy";
  } else if (hotEntry) {
    const share = hotEntry.tokens / limitValue;
    caption = (
      <>
        <b dir="auto">{hotEntry.part.label}</b>
        <span>
          {" · "}
          {limitValue > 0 ? (share * 100).toFixed(share < 0.1 ? 0 : 1) : 0}% of the window
        </span>
      </>
    );
    captionId = `hot-${hotEntry.part.id}`;
  } else if (note) {
    caption = (
      <>
        {"Saved "}
        <b>{tokenShort(note.amount)}</b>
        {" tokens"}
      </>
    );
    captionId = `saved-${note.id}`;
    captionTone = "ok";
  } else if (level !== "ok") {
    caption =
      level === "full"
        ? used > limitValue
          ? `${tokenShort(used - limitValue)} over the limit`
          : "Window is full"
        : `${tokenShort(left)} left`;
    captionId = level;
    captionTone = level;
  } else {
    caption = `${tokenShort(left)} free`;
  }

  return (
    <div
      className={cn("ui-cwc", className)}
      role="group"
      aria-labelledby={titleId}
      data-level={level}
      onPointerLeave={() => setHot(null)}
    >
      <div className="ui-cwc__card">
        <div className="ui-cwc__head">
          <span id={titleId} className="ui-cwc__title" title={title} dir="auto">
            {title}
          </span>
          {model ? (
            <span className="ui-cwc__model" title={model}>
              {modelIcon ? <span className="ui-cwc__model-icon">{modelIcon}</span> : null}
              <span>{model}</span>
            </span>
          ) : null}
        </div>
        <div className="ui-cwc__figure">
          <span className="ui-cwc__big" aria-hidden="true">
            {tokenFigure(figure["#figure"] ?? used)}
          </span>
          <span className="ui-cwc__of" aria-hidden="true">
            <SwapText id={hotEntry ? hotEntry.part.id : "total"}>
              {hotEntry ? hotEntry.part.label : `of ${tokenShort(limitValue)} tokens`}
            </SwapText>
          </span>
          <span className="ui-cwc__pill" aria-hidden="true">
            {limitValue > 0
              ? `${Math.round(((figure["#used"] ?? used) / limitValue) * 100)}%`
              : "0%"}
          </span>
          <span className="ui-cwc__sr">
            {`${tokenShort(used)} of ${tokenShort(limitValue)} tokens used, `}
            {`${Math.round(ratio * 100)} percent`}
          </span>
        </div>
        <div
          className="ui-cwc__field"
          aria-hidden="true"
          data-hot={hot ? "" : undefined}
          style={
            { "--ui-cwc-cols": columns, "--ui-cwc-cols-narrow": narrowColumns(columns) } as Vars
          }
        >
          {field.map((cell, index) => {
            const item = cell.part === null ? null : sized[cell.part];
            const style: Vars = { "--i": index };
            if (item) style["--ui-cwc-color"] = item.color;
            return (
              <span
                key={cell.key}
                className="ui-cwc__cell"
                data-free={item ? undefined : ""}
                data-on={item && hot === item.part.id ? "" : undefined}
                data-busy={item && busy === item.part.id ? "" : undefined}
                style={style}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setHot(item ? item.part.id : null);
                }}
              />
            );
          })}
        </div>
        <ul className="ui-cwc__parts">
          {sized.map((entry) => {
            const { part, items: partItems, tokens, color } = entry;
            const foldId = `${autoId}-${part.id}`;
            const isOpen = expanded === part.id;
            const compacted = isCompacted(entry);
            const showCompact =
              Boolean(part.compact) && !part.locked && (!compacted || leaver?.id === part.id);
            const label = (
              <span className="ui-cwc__label" title={part.label}>
                <span className="ui-cwc__label-text" dir="auto">
                  {part.label}
                </span>
                {part.items ? (
                  <span className="ui-cwc__open" data-open={isOpen ? "" : undefined}>
                    <svg
                      className="ui-cwc__chevron"
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="m5 6.75 3 3 3-3"
                        stroke="currentColor"
                        strokeWidth="1.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                ) : null}
              </span>
            );
            const compactButton = showCompact ? (
              <Button
                unstyled
                type="button"
                className="ui-cwc__compact"
                aria-label={compacted ? `${part.label} is compacted` : `Compact ${part.label}`}
                data-busy={busy === part.id ? "" : undefined}
                data-done={compacted ? "" : undefined}
                data-leaving={leaver?.id === part.id && leaver.leaving ? "" : undefined}
                disabled={Boolean(busy) || tokens === 0 || compacted}
                onClick={() => void compact(part)}
              >
                <span className="ui-cwc__compact-icon">
                  {busy === part.id ? (
                    <span className="ui-cwc__spinner" />
                  ) : compacted ? (
                    <CheckIcon />
                  ) : (
                    <CompactIcon />
                  )}
                </span>
                <span className="ui-cwc__compact-text">{compacted ? "Compacted" : "Compact"}</span>
              </Button>
            ) : null;
            return (
              <li
                key={part.id}
                className="ui-cwc__part"
                data-hot={hot === part.id ? "" : undefined}
                data-dim={hot && hot !== part.id ? "" : undefined}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setHot(part.id);
                }}
              >
                <div className="ui-cwc__row">
                  {part.items ? (
                    <Button
                      unstyled
                      type="button"
                      className="ui-cwc__main"
                      aria-expanded={isOpen}
                      aria-controls={foldId}
                      onClick={() => toggle(part.id)}
                      onFocus={() => setHot(part.id)}
                      onBlur={() => setHot(null)}
                    >
                      <span
                        className="ui-cwc__swatch"
                        style={{ background: color }}
                        aria-hidden="true"
                      />
                      {label}
                      {compactButton}
                      <span className="ui-cwc__value" title={`${tokenCount(tokens)} tokens`}>
                        {tokenFigure(figure[part.id] ?? tokens)}
                      </span>
                    </Button>
                  ) : (
                    <div className="ui-cwc__main">
                      <span
                        className="ui-cwc__swatch"
                        style={{ background: color }}
                        aria-hidden="true"
                      />
                      {label}
                      {compactButton}
                      <span className="ui-cwc__value" title={`${tokenCount(tokens)} tokens`}>
                        {tokenFigure(figure[part.id] ?? tokens)}
                      </span>
                    </div>
                  )}
                </div>
                {part.items ? (
                  <div
                    id={foldId}
                    className="ui-cwc__fold"
                    data-open={isOpen ? "" : undefined}
                    inert={!isOpen}
                  >
                    <div className="ui-cwc__clip">
                      <ul className="ui-cwc__items">
                        {(partItems ?? []).length === 0 ? (
                          <li className="ui-cwc__empty">Nothing attached</li>
                        ) : (
                          (partItems ?? []).map((item) => (
                            <li
                              key={item.id}
                              className="ui-cwc__fold ui-cwc__fold--item"
                              data-open={leavingItems[itemKey(part.id, item.id)] ? undefined : ""}
                            >
                              <div className="ui-cwc__clip">
                                <div className="ui-cwc__item">
                                  <span
                                    className="ui-cwc__item-label"
                                    title={item.label}
                                    dir="auto"
                                  >
                                    {item.label}
                                  </span>
                                  <span
                                    className="ui-cwc__item-value"
                                    title={`${tokenCount(item.tokens)} tokens`}
                                  >
                                    {tokenFigure(item.tokens)}
                                  </span>
                                  <Button
                                    unstyled
                                    type="button"
                                    className="ui-cwc__remove"
                                    aria-label={`Remove ${item.label}`}
                                    onClick={() => void remove(part.id, item.id)}
                                  >
                                    <svg
                                      width="16"
                                      height="16"
                                      viewBox="0 0 16 16"
                                      fill="none"
                                      aria-hidden="true"
                                    >
                                      <path
                                        d="m5 5 6 6m0-6-6 6"
                                        stroke="currentColor"
                                        strokeWidth="1.1"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                  </Button>
                                </div>
                              </div>
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="ui-cwc__foot">
        <span className="ui-cwc__caption" aria-live="polite">
          <SwapText id={captionId} tone={captionTone}>
            {caption}
          </SwapText>
        </span>
        {action ? (
          <Button
            unstyled
            type="button"
            className="ui-cwc__action"
            title={action.label}
            onClick={action.onClick}
          >
            <span className="ui-cwc__action-label">{action.label}</span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3.5 8h9M9 4.5 12.5 8 9 11.5"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function narrowColumns(columns: number): number {
  return Math.max(8, Math.round((columns * 2) / 3));
}

function CompactIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M6 1.5v3m0 0L4.6 3.1M6 4.5l1.4-1.4M6 10.5v-3m0 0L4.6 8.9M6 7.5l1.4 1.4M2 6h8"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.25 5 8.75l4.5-5.5"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
