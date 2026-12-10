import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/context-window/context-window.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  modelIcon?: JSX.Element;
  onRemoveItem?: (partId: string, itemId: string) => void;
  onCompact?: (partId: string) => void | Promise<void>;
  action?: { label: string; onClick: () => void };
  warnAt?: number;
  cells?: number;
  columns?: number;
  className?: string;
}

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
function useAnimatedMap(
  target: () => Record<string, number>,
  duration: number,
): Accessor<Record<string, number>> {
  const [shown, setShown] = createSignal<Record<string, number>>(untrack(() => target()));
  let latest = untrack(() => target());
  const key = createMemo(() => JSON.stringify(target()));
  createEffect(
    () => [key(), duration] as const,
    ([keyValue]) => {
      const parsed: unknown = JSON.parse(keyValue);
      if (!isTokenMap(parsed)) return undefined;
      const next = parsed;
      const from = { ...latest };
      if (prefersReducedMotion() || Object.keys(next).every((id) => from[id] === next[id])) {
        latest = next;
        setShown(() => next);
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
        latest = merged;
        setShown(() => merged);
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    },
  );
  return shown;
}

type Tone = "ok" | "warn" | "full";

interface SwapNode {
  id: string;
  tone?: Tone;
  node: JSX.Element;
}

/** Cross-fades one caption for the next, keyed by id (percent changes do not roll). */
function SwapText(props: { id: string; tone?: Tone; children?: JSX.Element }): JSX.Element {
  const [out, setOut] = createSignal<SwapNode | null>(null);
  let lastId = untrack(() => props.id);
  let lastTone = untrack(() => props.tone);
  let lastNode = untrack(() => props.children);
  createEffect(
    () => [props.id, props.tone, props.children] as const,
    ([id, tone, node]) => {
      if (lastId === id) {
        lastNode = node;
        return undefined;
      }
      setOut({ id: lastId, tone: lastTone, node: lastNode });
      lastId = id;
      lastTone = tone;
      lastNode = node;
      return undefined;
    },
  );
  createEffect(
    () => out(),
    (value) => {
      if (!value) return undefined;
      const timer = window.setTimeout(() => setOut(null), 260);
      return () => window.clearTimeout(timer);
    },
  );
  return (
    <span class="ui-cwc__swap">
      <Show when={out()}>
        {(item) => (
          <span class="ui-cwc__swap-item" data-out="" data-tone={item().tone} aria-hidden="true">
            {item().node}
          </span>
        )}
      </Show>
      <span class="ui-cwc__swap-item" data-tone={props.tone}>
        {props.children}
      </span>
    </span>
  );
}

export function ContextWindow(props: ContextWindowProps): JSX.Element {
  const autoId = createUniqueId();
  const titleId = `${autoId}-title`;
  let mounted = true;
  const [removed, setRemoved] = createSignal<Record<string, boolean>>({});
  const [shrunk, setShrunk] = createSignal<Record<string, number>>({});
  const [leavingItems, setLeavingItems] = createSignal<Record<string, boolean>>({});
  const [busy, setBusy] = createSignal<string | null>(null);
  const [expanded, setExpanded] = createSignal<string | null>(null);
  const [hot, setHot] = createSignal<string | null>(null);
  const [note, setNote] = createSignal<{ id: number; amount: number } | null>(null);
  const [leaver, setLeaver] = createSignal<{ id: string; leaving: boolean } | null>(null);
  const [pending, setPending] = createSignal<{ id: string; before: number } | null>(null);

  onSettled(() => () => {
    mounted = false;
  });

  createEffect(
    () => leaver(),
    (current) => {
      if (!current) return undefined;
      const timer = window.setTimeout(
        () => setLeaver(current.leaving ? null : { ...current, leaving: true }),
        current.leaving ? 420 : 1500,
      );
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => note(),
    (current) => {
      if (!current) return undefined;
      const timer = window.setTimeout(() => setNote(null), 3200);
      return () => window.clearTimeout(timer);
    },
  );

  const itemized = createMemo(() => {
    const disabled = props.onRemoveItem === undefined;
    const gone = removed();
    const map: Record<string, ContextItem[] | undefined> = {};
    for (const part of props.parts) {
      map[part.id] = part.items?.filter((item) => !disabled || !gone[itemKey(part.id, item.id)]);
    }
    return map;
  });

  const sized = createMemo(() => {
    const compactable = props.onCompact !== undefined;
    const shrunkMap = shrunk();
    return props.parts.map((part, index) => {
      const partItems = itemized()[part.id];
      const own = partItems
        ? partItems.reduce((sum, item) => sum + item.tokens, 0)
        : (part.tokens ?? 0);
      const shrunkTo = shrunkMap[part.id];
      const tokens = shrunkTo !== undefined && !compactable ? Math.min(own, shrunkTo) : own;
      return {
        part,
        index,
        own,
        items: partItems,
        tokens,
        color: part.color ?? COLORS[index % COLORS.length] ?? COLORS[0],
      };
    });
  });

  const used = createMemo(() => sized().reduce((sum, entry) => sum + entry.tokens, 0));
  const limitValue = createMemo(() => Math.max(0, Number.isFinite(props.limit) ? props.limit : 0));
  const ratio = createMemo(() => (limitValue() > 0 ? used() / limitValue() : 0));
  const warnAt = () => (props.warnAt === undefined ? 0.8 : props.warnAt);
  const level = createMemo<Tone>(() =>
    ratio() >= 0.95 ? "full" : ratio() >= warnAt() ? "warn" : "ok",
  );
  const left = createMemo(() => Math.max(0, limitValue() - used()));

  const cells = () => (props.cells === undefined ? 216 : props.cells);
  const columns = () => (props.columns === undefined ? 36 : props.columns);
  const title = () => (props.title === undefined ? "Context window" : props.title);

  const field = createMemo(() => {
    const sizeCells = cells();
    const cap = limitValue();
    const entries = sized();
    const slots: Array<{ part: number | null; key: string }> = Array.from(
      { length: sizeCells },
      (_, slot) => ({ part: null, key: `slot-${slot}` }),
    );
    let before = 0;
    let cursor = 0;
    if (cap > 0) {
      entries.forEach((entry, index) => {
        before += entry.tokens;
        const end = Math.min(
          sizeCells,
          Math.max(entry.tokens > 0 ? cursor + 1 : cursor, Math.round(before / (cap / sizeCells))),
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

  const hotEntry = () => {
    const id = hot();
    return id ? (sized().find((entry) => entry.part.id === id) ?? null) : null;
  };

  const isCompacted = (entry: { part: ContextPart; tokens: number }) => {
    const limitTokens = shrunk()[entry.part.id];
    return limitTokens !== undefined && entry.tokens <= limitTokens;
  };

  const pendingTokens = () => {
    const current = pending();
    return current ? (sized().find((entry) => entry.part.id === current.id)?.tokens ?? 0) : 0;
  };

  createEffect(
    () => [pending(), pendingTokens()] as const,
    ([current, tokens]) => {
      if (!current || tokens >= current.before) return undefined;
      setShrunk((previous) => ({ ...previous, [current.id]: tokens }));
      setNote({ id: Date.now(), amount: current.before - tokens });
      setPending(null);
      return undefined;
    },
  );

  const compact = async (part: ContextPart) => {
    if (busy()) return;
    setBusy(part.id);
    const before = sized().find((entry) => entry.part.id === part.id)?.tokens ?? 0;
    await Promise.all([
      Promise.resolve(props.onCompact?.(part.id)).catch(() => {}),
      delay(prefersReducedMotion() ? 0 : 1300),
    ]);
    if (!mounted) return;
    setBusy(null);
    setShrunk((previous) => ({ ...previous, [part.id]: before }));
    setLeaver({ id: part.id, leaving: false });
    if (props.onCompact) {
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
    if (!mounted) return;
    setLeavingItems((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    if (props.onRemoveItem) props.onRemoveItem(partId, itemId);
    else setRemoved((previous) => ({ ...previous, [key]: true }));
  };

  const toggle = (partId: string) => setExpanded((current) => (current === partId ? null : partId));

  const figure = useAnimatedMap(
    () => ({
      "#used": used(),
      "#figure": hotEntry() ? hotEntry()!.tokens : used(),
      ...Object.fromEntries(sized().map((entry) => [entry.part.id, entry.tokens])),
    }),
    640,
  );

  const caption = createMemo<{ node: JSX.Element; id: string; tone: Tone | undefined }>(() => {
    const current = hotEntry();
    const saved = note();
    const tone = level();
    if (busy()) {
      return {
        node: (
          <span class="ui-cwc__shimmer" data-text="Compacting…">
            Compacting…
          </span>
        ),
        id: "busy",
        tone: undefined,
      };
    }
    if (current) {
      const share = current.tokens / limitValue();
      return {
        node: (
          <>
            <b dir="auto">{current.part.label}</b>
            <span>
              {" · "}
              {limitValue() > 0 ? (share * 100).toFixed(share < 0.1 ? 0 : 1) : 0}% of the window
            </span>
          </>
        ),
        id: `hot-${current.part.id}`,
        tone: undefined,
      };
    }
    if (saved) {
      return {
        node: (
          <>
            {"Saved "}
            <b>{tokenShort(saved.amount)}</b>
            {" tokens"}
          </>
        ),
        id: `saved-${saved.id}`,
        tone: "ok",
      };
    }
    if (tone !== "ok") {
      return {
        node:
          tone === "full"
            ? used() > limitValue()
              ? `${tokenShort(used() - limitValue())} over the limit`
              : "Window is full"
            : `${tokenShort(left())} left`,
        id: tone,
        tone,
      };
    }
    return { node: `${tokenShort(left())} free`, id: "rest", tone: undefined };
  });

  return (
    <div
      class={cn("ui-cwc", props.className)}
      role="group"
      aria-labelledby={titleId}
      data-level={level()}
      onPointerLeave={() => setHot(null)}
    >
      <div class="ui-cwc__card">
        <div class="ui-cwc__head">
          <span id={titleId} class="ui-cwc__title" title={title()} dir="auto">
            {title()}
          </span>
          <Show when={props.model}>
            {(model) => (
              <span class="ui-cwc__model" title={model()}>
                <Show when={props.modelIcon}>
                  <span class="ui-cwc__model-icon">{props.modelIcon}</span>
                </Show>
                <span>{model()}</span>
              </span>
            )}
          </Show>
        </div>
        <div class="ui-cwc__figure">
          <span class="ui-cwc__big" aria-hidden="true">
            {tokenFigure(figure()["#figure"] ?? used())}
          </span>
          <span class="ui-cwc__of" aria-hidden="true">
            <SwapText id={hotEntry() ? hotEntry()!.part.id : "total"}>
              {hotEntry() ? hotEntry()!.part.label : `of ${tokenShort(limitValue())} tokens`}
            </SwapText>
          </span>
          <span class="ui-cwc__pill" aria-hidden="true">
            {limitValue() > 0
              ? `${Math.round(((figure()["#used"] ?? used()) / limitValue()) * 100)}%`
              : "0%"}
          </span>
          <span class="ui-cwc__sr">
            {`${tokenShort(used())} of ${tokenShort(limitValue())} tokens used, `}
            {`${Math.round(ratio() * 100)} percent`}
          </span>
        </div>
        <div
          class="ui-cwc__field"
          aria-hidden="true"
          data-hot={hot() ? "" : undefined}
          style={withVars({
            "--ui-cwc-cols": columns(),
            "--ui-cwc-cols-narrow": narrowColumns(columns()),
          })}
        >
          <For each={field()}>
            {(cell, index) => (
              <span
                class="ui-cwc__cell"
                data-free={cell.part === null ? "" : undefined}
                data-on={
                  cell.part !== null && hot() === sized()[cell.part]?.part.id ? "" : undefined
                }
                data-busy={
                  cell.part !== null && busy() === sized()[cell.part]?.part.id ? "" : undefined
                }
                style={
                  cell.part === null
                    ? { "--i": index() }
                    : {
                        "--i": index(),
                        "--ui-cwc-color": sized()[cell.part]?.color,
                      }
                }
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") {
                    const at = cell.part;
                    setHot(at === null ? null : (sized()[at]?.part.id ?? null));
                  }
                }}
              />
            )}
          </For>
        </div>
        <ul class="ui-cwc__parts">
          <For each={sized()} keyed={(entry) => entry.part.id}>
            {(entry) => {
              const part = () => entry().part;
              const partItems = () => entry().items;
              const tokens = () => entry().tokens;
              const color = () => entry().color;
              const foldId = `${autoId}-${untrack(() => entry().part.id)}`;
              const isOpen = () => expanded() === part().id;
              const compacted = () => isCompacted(entry());
              const showCompact = () =>
                Boolean(part().compact) &&
                !part().locked &&
                (!compacted() || leaver()?.id === part().id);
              const label = (
                <span class="ui-cwc__label" title={part().label}>
                  <span class="ui-cwc__label-text" dir="auto">
                    {part().label}
                  </span>
                  <Show when={part().items}>
                    <span class="ui-cwc__open" data-open={isOpen() ? "" : undefined}>
                      <svg
                        class="ui-cwc__chevron"
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="m5 6.75 3 3 3-3"
                          stroke="currentColor"
                          stroke-width="1.1"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </span>
                  </Show>
                </span>
              );
              return (
                <li
                  class="ui-cwc__part"
                  data-hot={hot() === part().id ? "" : undefined}
                  data-dim={hot() && hot() !== part().id ? "" : undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setHot(part().id);
                  }}
                >
                  <div class="ui-cwc__row">
                    <Show
                      when={part().items}
                      fallback={
                        <div class="ui-cwc__main">
                          <span
                            class="ui-cwc__swatch"
                            style={{ background: color() }}
                            aria-hidden="true"
                          />
                          {label}
                          <Show when={showCompact()}>
                            <Button
                              unstyled
                              type="button"
                              class="ui-cwc__compact"
                              aria-label={
                                compacted()
                                  ? `${part().label} is compacted`
                                  : `Compact ${part().label}`
                              }
                              data-busy={busy() === part().id ? "" : undefined}
                              data-done={compacted() ? "" : undefined}
                              data-leaving={
                                leaver()?.id === part().id && leaver()!.leaving ? "" : undefined
                              }
                              disabled={Boolean(busy()) || tokens() === 0 || compacted()}
                              onClick={() => void compact(part())}
                            >
                              <span class="ui-cwc__compact-icon">
                                {busy() === part().id ? (
                                  <span class="ui-cwc__spinner" />
                                ) : compacted() ? (
                                  <CheckIcon />
                                ) : (
                                  <CompactIcon />
                                )}
                              </span>
                              <span class="ui-cwc__compact-text">
                                {compacted() ? "Compacted" : "Compact"}
                              </span>
                            </Button>
                          </Show>
                          <span class="ui-cwc__value" title={`${tokenCount(tokens())} tokens`}>
                            {tokenFigure(figure()[part().id] ?? tokens())}
                          </span>
                        </div>
                      }
                    >
                      <Button
                        unstyled
                        type="button"
                        class="ui-cwc__main"
                        aria-expanded={isOpen() ? "true" : "false"}
                        aria-controls={foldId}
                        onClick={() => toggle(part().id)}
                        onFocusIn={() => setHot(part().id)}
                        onFocusOut={() => setHot(null)}
                      >
                        <span
                          class="ui-cwc__swatch"
                          style={{ background: color() }}
                          aria-hidden="true"
                        />
                        {label}
                        <Show when={showCompact()}>
                          <Button
                            unstyled
                            type="button"
                            class="ui-cwc__compact"
                            aria-label={
                              compacted()
                                ? `${part().label} is compacted`
                                : `Compact ${part().label}`
                            }
                            data-busy={busy() === part().id ? "" : undefined}
                            data-done={compacted() ? "" : undefined}
                            data-leaving={
                              leaver()?.id === part().id && leaver()!.leaving ? "" : undefined
                            }
                            disabled={Boolean(busy()) || tokens() === 0 || compacted()}
                            onClick={() => void compact(part())}
                          >
                            <span class="ui-cwc__compact-icon">
                              {busy() === part().id ? (
                                <span class="ui-cwc__spinner" />
                              ) : compacted() ? (
                                <CheckIcon />
                              ) : (
                                <CompactIcon />
                              )}
                            </span>
                            <span class="ui-cwc__compact-text">
                              {compacted() ? "Compacted" : "Compact"}
                            </span>
                          </Button>
                        </Show>
                        <span class="ui-cwc__value" title={`${tokenCount(tokens())} tokens`}>
                          {tokenFigure(figure()[part().id] ?? tokens())}
                        </span>
                      </Button>
                    </Show>
                  </div>
                  <Show when={part().items}>
                    <div
                      id={foldId}
                      class="ui-cwc__fold"
                      data-open={isOpen() ? "" : undefined}
                      inert={isOpen() ? undefined : true}
                    >
                      <div class="ui-cwc__clip">
                        <ul class="ui-cwc__items">
                          <Show when={partItems()?.length === 0}>
                            <li class="ui-cwc__empty">Nothing attached</li>
                          </Show>
                          <For each={partItems() ?? []} keyed={(item) => item.id}>
                            {(item) => (
                              <li
                                class="ui-cwc__fold ui-cwc__fold--item"
                                data-open={
                                  leavingItems()[itemKey(part().id, item().id)] ? undefined : ""
                                }
                              >
                                <div class="ui-cwc__clip">
                                  <div class="ui-cwc__item">
                                    <span
                                      class="ui-cwc__item-label"
                                      title={item().label}
                                      dir="auto"
                                    >
                                      {item().label}
                                    </span>
                                    <span
                                      class="ui-cwc__item-value"
                                      title={`${tokenCount(item().tokens)} tokens`}
                                    >
                                      {tokenFigure(item().tokens)}
                                    </span>
                                    <Button
                                      unstyled
                                      type="button"
                                      class="ui-cwc__remove"
                                      aria-label={`Remove ${item().label}`}
                                      onClick={() => void remove(part().id, item().id)}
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
                                          stroke-width="1.1"
                                          stroke-linecap="round"
                                          stroke-linejoin="round"
                                        />
                                      </svg>
                                    </Button>
                                  </div>
                                </div>
                              </li>
                            )}
                          </For>
                        </ul>
                      </div>
                    </div>
                  </Show>
                </li>
              );
            }}
          </For>
        </ul>
      </div>
      <div class="ui-cwc__foot">
        <span class="ui-cwc__caption" aria-live="polite">
          <SwapText id={caption().id} tone={caption().tone}>
            {caption().node}
          </SwapText>
        </span>
        <Show when={props.action}>
          {(action) => (
            <Button
              unstyled
              type="button"
              class="ui-cwc__action"
              title={action().label}
              onClick={() => action().onClick()}
            >
              <span class="ui-cwc__action-label">{action().label}</span>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3.5 8h9M9 4.5 12.5 8 9 11.5"
                  stroke="currentColor"
                  stroke-width="1.1"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </Button>
          )}
        </Show>
      </div>
    </div>
  );
}

function narrowColumns(columns: number): number {
  return Math.max(8, Math.round((columns * 2) / 3));
}

function CompactIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M6 1.5v3m0 0L4.6 3.1M6 4.5l1.4-1.4M6 10.5v-3m0 0L4.6 8.9M6 7.5l1.4 1.4M2 6h8"
        stroke="currentColor"
        stroke-width="1.1"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.25 5 8.75l4.5-5.5"
        stroke="currentColor"
        stroke-width="1.1"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}
