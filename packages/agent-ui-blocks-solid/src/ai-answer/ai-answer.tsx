/* oxlint-disable unicorn/no-array-sort typescript/no-unnecessary-type-assertion */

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
import "@danzatsu/agent-ui-core/css/ai-answer/ai-answer.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface AnswerSource {
  name: string;
  title: string;
  href?: string;
  /** A rendered favicon; hidden when it fails to load */
  icon?: JSX.Element;
  /** Shown in the single-source popover */
  snippet?: string;
}

export type AnswerBlock = { kind: "p"; tokens: Token[] } | { kind: "ul"; items: Token[][] };

export interface AiAnswerProps {
  question?: string;
  sources: AnswerSource[];
  /** Markdown: **bold** spans and [1], [2, 3] citations */
  answer: string;
  streaming?: boolean;
  /** Set false to show the finished answer without the typing */
  animate?: boolean;
  /** Words per second while typing */
  speed?: number;
  followUps?: string[];
  onFollowUp?: (question: string) => void;
  onRegenerate?: () => void;
  onStop?: () => void;
  onFeedback?: (kind: "up" | "down", reason?: string) => void;
  feedbackReasons?: string[];
  onCopy?: (text: string) => void;
  framed?: boolean;
  className?: string;
}

interface CiteToken {
  i: number;
  kind: "cite";
  ids: number[];
}

interface WordToken {
  i: number;
  kind: "word";
  text: string;
  bold?: boolean;
}

type ParsedToken = WordToken | CiteToken;

export type Token = ParsedToken;

/** Parses **bold** words and [1], [2, 3] citations into a stream of indexed tokens.
    Token indices share one counter across the whole answer; merging stays per line. */
function makeTokenizer(): (line: string) => ParsedToken[] {
  let index = 0;
  return (line: string): ParsedToken[] => {
    const tokens: ParsedToken[] = [];
    const emit = (text: string): void => {
      const bold = text.startsWith("**");
      const parts = (bold ? text.slice(2, -2) : text).match(/\S+\s*|\s+/g) ?? [];
      for (const part of parts) {
        const last = tokens[tokens.length - 1];
        if (!part.trim()) {
          if (last?.kind === "word") last.text += part;
          continue;
        }
        tokens.push({ i: index++, kind: "word", text: part, bold });
      }
    };
    for (const piece of line.split(/(\*\*[^*]+\*\*|\[\d+(?:\s*,\s*\d+)*\])/)) {
      if (!piece) continue;
      const cite = piece.match(/^\[([\d,\s]+)\]$/);
      if (cite) {
        const ids = cite[1]!
          .split(",")
          .map((entry) => Number(entry) - 1)
          .filter((entry) => entry >= 0);
        if (!ids.length) continue;
        const last = tokens[tokens.length - 1];
        if (last?.kind === "cite") last.ids = [...new Set([...last.ids, ...ids])];
        else tokens.push({ i: index++, kind: "cite", ids });
        continue;
      }
      emit(piece);
    }
    return tokens;
  };
}

/** Markdown → the plain text Copy writes, with a numbered source list. */
export function answerToPlainText(answer: string, sources: AnswerSource[]): string {
  const stripped = answer
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(
      /\s*\[(\d+(?:\s*,\s*\d+)*)\]/g,
      (_match, ids: string) => ` [${ids.replace(/\s/g, "")}]`,
    )
    .trim();
  if (!sources.length) return stripped;
  return `${stripped}\n\nSources:\n${sources
    .map((source, at) => `[${at + 1}] ${source.title}${source.href ? ` – ${source.href}` : ""}`)
    .join("\n")}`;
}

function parseBlocks(answer: string): { blocks: AnswerBlock[]; total: number } {
  const blocks: AnswerBlock[] = [];
  const tokenize = makeTokenizer();
  for (const paragraph of answer.split(/\n\s*\n/)) {
    const lines = paragraph.split("\n").filter((line) => line.trim());
    if (!lines.length) continue;
    if (lines.every((line) => /^\s*[-*]\s/.test(line))) {
      blocks.push({
        kind: "ul",
        items: lines.map((line) => tokenize(line.replace(/^\s*[-*]\s/, ""))),
      });
    } else {
      const tokens = tokenize(lines.join(" "));
      blocks.push({ kind: "p", tokens });
    }
  }
  const total = blocks.reduce(
    (sum, block) => sum + (block.kind === "p" ? block.tokens : block.items.flat()).length,
    0,
  );
  return { blocks, total };
}

interface GlyphProps {
  d: string;
  solid?: boolean;
  className?: string;
}

function Glyph(props: GlyphProps): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      class={cn("ui-ansc__glyph", props.className)}
      data-solid={props.solid ? "true" : undefined}
      aria-hidden="true"
    >
      <path d={props.d} />
    </svg>
  );
}

const ICONS = {
  copy: "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z",
  check:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  redo: "M13 8a5 5 0 1 1-1.46-3.54M13 2.5v2.5h-2.5",
  thumb:
    "M4.5 7v6.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.5Zm1 6.5h5.95a1.5 1.5 0 0 0 1.47-1.2l.86-4.3A1.5 1.5 0 0 0 12.31 6.2H9.5l.42-2.08A1.4 1.4 0 0 0 7.3 3.1L5.5 6.8v6.7Z",
  chevron:
    "M10.85 7.65a.5.5 0 0 1 0 .7L7.2 12a.5.5 0 0 1-.7-.7L9.79 8 6.5 4.7a.5.5 0 1 1 .7-.7l3.65 3.65Z",
};

/** The sparkle mark in front of the phase label. */
function Mark(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" class="ui-ansc__mark" aria-hidden="true">
      <path
        class="ui-ansc__mark-big"
        d="M6.5 2.2c.2 0 .36.14.4.33.53 2.6 1.4 3.48 4 4.02a.4.4 0 0 1 0 .79c-2.6.53-3.47 1.4-4 4a.4.4 0 0 1-.8 0c-.53-2.6-1.4-3.47-4-4a.4.4 0 0 1 0-.79c2.6-.54 3.47-1.42 4-4.02a.4.4 0 0 1 .4-.33Z"
      />
      <path
        class="ui-ansc__mark-small"
        d="M12 9.6c.12 0 .22.08.25.2.28 1.3.72 1.75 2.03 2.03a.25.25 0 0 1 0 .49c-1.31.28-1.75.72-2.03 2.03a.25.25 0 0 1-.5 0c-.28-1.31-.72-1.75-2.03-2.03a.25.25 0 0 1 0-.49c1.31-.28 1.75-.73 2.03-2.03a.25.25 0 0 1 .25-.2Z"
      />
    </svg>
  );
}

const READING_MS = 700;
const STAGGER = 90;
const SHOWN_SOURCES = 3;
const numberFormat = new Intl.NumberFormat("en");

function secondsLabel(value: number): string {
  if (value < 60) return `${value}s`;
  const seconds = Math.round(value);
  if (seconds < 3600)
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}m`;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function hideFavicon(event: Event & { currentTarget: HTMLElement }): void {
  event.currentTarget.hidden = true;
}

type Phase = "reading" | "writing" | "done" | "stopped";

interface DrawerState {
  ids: number[];
  left: number;
  top: number;
  width: number;
}

interface ChipApi {
  open: (ids: number[], anchor: HTMLElement) => void;
  close: () => void;
  toggle: (ids: number[], anchor: HTMLElement) => void;
  dismiss: () => void;
}

interface BlockPieceProps {
  block: AnswerBlock;
  shown: number;
  caret: boolean;
  lit: string;
  drawerIds: number[] | null;
  drawerId: string;
  sources: AnswerSource[];
  chip: ChipApi;
}

function blockRange(block: AnswerBlock): [number, number] {
  const tokens = block.kind === "p" ? block.tokens : block.items.flat();
  return tokens.length
    ? [tokens[0]!.i, tokens[tokens.length - 1]!.i + 1]
    : [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
}

function BlockPiece(props: BlockPieceProps): JSX.Element {
  const litSet = (): Set<number> => new Set(props.lit ? props.lit.split(",").map(Number) : []);
  const caretHere = (token: ParsedToken): JSX.Element =>
    props.caret && token.i === props.shown - 1 ? (
      <span class="ui-ansc__caret" aria-hidden="true" />
    ) : null;
  const renderToken = (token: ParsedToken): JSX.Element => {
    if (token.kind === "word") {
      return (
        <span class="ui-ansc__w" data-bold={token.bold ? "true" : undefined}>
          {token.text}
          {caretHere(token)}
        </span>
      );
    }
    const first = props.sources[token.ids![0]!];
    const label = token.ids!.map((id) => props.sources[id]!.title).join(", ");
    return (
      <span class="ui-ansc__w">
        <Button
          unstyled
          type="button"
          class="ui-ansc__cite"
          title={label}
          data-lit={token.ids!.some((id) => litSet().has(id)) ? "true" : undefined}
          aria-label={`Source: ${label}`}
          aria-describedby={props.drawerIds === token.ids ? props.drawerId : undefined}
          onMouseEnter={(event) => props.chip.open(token.ids!, event.currentTarget)}
          onMouseLeave={() => props.chip.close()}
          onFocusIn={(event) => props.chip.open(token.ids!, event.currentTarget)}
          onFocusOut={() => props.chip.close()}
          onClick={(event) => props.chip.toggle(token.ids!, event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === "Escape") props.chip.dismiss();
          }}
        >
          <span class="ui-ansc__cite-name">{first!.name}</span>
          {token.ids!.length > 1 ? (
            <span class="ui-ansc__more">+{token.ids!.length - 1}</span>
          ) : null}
        </Button>
        {caretHere(token)}
      </span>
    );
  };
  return (
    <Show
      when={props.block.kind === "p" ? (props.block as { kind: "p"; tokens: Token[] }) : null}
      fallback={
        <ul>
          <For each={props.block.kind === "ul" ? props.block.items : []}>
            {(tokens) => (
              <Show when={tokens[0] && tokens[0].i < props.shown}>
                <li dir="auto">
                  <For each={tokens}>{(token) => renderToken(token)}</For>
                </li>
              </Show>
            )}
          </For>
        </ul>
      }
    >
      {(paragraph) => (
        <p dir="auto">
          <For each={paragraph().tokens}>{(token) => renderToken(token)}</For>
        </p>
      )}
    </Show>
  );
}

export function AiAnswer(props: AiAnswerProps): JSX.Element {
  const parsed = createMemo(() => parseBlocks(props.answer));
  const blocks = (): AnswerBlock[] => parsed().blocks;
  const total = (): number => parsed().total;
  const [round, setRound] = createSignal(0);
  const [phase, setPhase] = createSignal<Phase>("reading");
  const [shown, setShown] = createSignal(0);
  const [seconds, setSeconds] = createSignal(0);
  const [vote, setVote] = createSignal<"up" | "down" | null>(null);
  const [thanks, setThanks] = createSignal<string | null>(null);
  const [copied, setCopied] = createSignal(false);
  const [drawer, setDrawer] = createSignal<DrawerState | null>(null);
  const [hovered, setHovered] = createSignal<number[] | null>(null);
  let rootEl: HTMLDivElement | undefined;
  let bodyEl: HTMLDivElement | undefined;
  let innerEl: HTMLDivElement | undefined;
  let shownProgress = 0;
  let startedAt = 0;
  let lastAnswer: string | undefined;
  let drawerTimer = 0;
  const id = createUniqueId();

  const settled = (): boolean => phase() === "done" || phase() === "stopped";
  const frozen = (): boolean => {
    const animate = props.animate === undefined ? true : props.animate;
    return !animate || reducedMotion();
  };
  const pace = (): number => {
    const speed = props.speed === undefined ? 38 : props.speed;
    return Number.isFinite(speed) && speed > 0 ? speed : 38;
  };
  const followUps = (): string[] => props.followUps ?? [];
  const reasons = (): string[] =>
    props.feedbackReasons ?? ["Not accurate", "Wrong source", "Too long", "Out of date"];

  // A rewritten answer restarts the whole stream.
  createEffect(
    () => props.answer,
    (answer) => {
      if (lastAnswer !== undefined && !answer.startsWith(lastAnswer))
        setRound((value) => value + 1);
      lastAnswer = answer;
      return undefined;
    },
  );

  createEffect(
    () => round(),
    () => {
      const isFrozen = untrack(frozen);
      const count = untrack(() => props.sources.length);
      startedAt = performance.now();
      shownProgress = 0;
      setShown(() => 0);
      setVote(() => null);
      setThanks(() => null);
      setCopied(() => false);
      setDrawer(() => null);
      if (isFrozen) {
        shownProgress = Number.POSITIVE_INFINITY;
        setPhase(() => "writing");
        return undefined;
      }
      setPhase(() => "reading");
      const timer = window.setTimeout(
        () => setPhase(() => "writing"),
        count ? READING_MS + Math.min(count, 4) * STAGGER : 0,
      );
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => [phase(), total(), props.streaming === true, pace()] as const,
    ([current, count, isStreaming, wordsPerSecond]) => {
      if (current !== "writing") return undefined;
      let frame = 0;
      let now = performance.now();
      const tick = (time: number): void => {
        shownProgress = Math.min(count, shownProgress + ((time - now) / 1000) * wordsPerSecond);
        now = time;
        setShown(() => Math.floor(shownProgress));
        if (shownProgress >= count && !isStreaming) {
          setSeconds(() => Math.max(0.1, Math.round((performance.now() - startedAt) / 100) / 10));
          setPhase(() => "done");
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    },
  );

  onSettled(() => {
    const body = bodyEl;
    const inner = innerEl;
    if (!body || !inner) return undefined;
    const sync = (): void => {
      body.style.height = `${inner.offsetHeight}px`;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(inner);
    return () => observer.disconnect();
  });

  createEffect(
    () => copied(),
    (didCopy) => {
      if (!didCopy) return undefined;
      const timer = window.setTimeout(() => setCopied(() => false), 1800);
      return () => window.clearTimeout(timer);
    },
  );

  const openDrawer = (ids: number[], anchor: HTMLElement): void => {
    window.clearTimeout(drawerTimer);
    const root = rootEl;
    if (!root) return;
    const rootRect = root.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(300, rootRect.width - 16);
    const left = Math.max(
      8,
      Math.min(rootRect.width - width - 8, rect.left - rootRect.left + rect.width / 2 - width / 2),
    );
    setDrawer(() => ({ ids, left, top: rect.bottom - rootRect.top + 6, width }));
  };
  const closeDrawer = (): void => {
    window.clearTimeout(drawerTimer);
    drawerTimer = window.setTimeout(() => setDrawer(() => null), 140);
  };
  const chip: ChipApi = {
    open: (ids, anchor) => openDrawer(ids, anchor),
    close: () => closeDrawer(),
    // The React chip captured the drawer state from its first render, so a click always opened.
    toggle: (ids, anchor) => openDrawer(ids, anchor),
    dismiss: () => setDrawer(() => null),
  };

  const litSet = (): Set<number> => new Set(drawer() ? drawer()!.ids : (hovered() ?? []));
  const lit = (): string => [...litSet()].sort((a, b) => a - b).join(",");
  const wideLit = (): boolean => [...litSet()].some((entry) => entry >= SHOWN_SOURCES);
  const narrowLit = (): boolean => [...litSet()].some((entry) => entry >= 2);

  const copy = (): void => {
    const text = answerToPlainText(props.answer, props.sources);
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(() => true);
    props.onCopy?.(text);
  };
  const stop = (): void => {
    setSeconds(() => Math.max(0.1, Math.round((performance.now() - startedAt) / 100) / 10));
    setPhase(() => "stopped");
    props.onStop?.();
  };
  const regenerate = (): void => {
    setRound((value) => value + 1);
    props.onRegenerate?.();
  };
  const voteOn = (kind: "up" | "down"): void => {
    const next = vote() === kind ? null : kind;
    setVote(() => next);
    setThanks(() => null);
    if (next === "up") props.onFeedback?.("up");
  };

  const status = (): string =>
    copied()
      ? "Copied"
      : vote() === "up" || thanks()
        ? "Thanks for the feedback"
        : vote() === "down"
          ? "What went wrong?"
          : phase() === "stopped"
            ? "Stopped"
            : `Answered in ${secondsLabel(seconds())}`;
  const label = (): string =>
    phase() === "reading"
      ? `Reading ${numberFormat.format(props.sources.length)} ${props.sources.length === 1 ? "source" : "sources"}`
      : phase() === "writing"
        ? "Writing"
        : "Answer";

  const restAt = (element: HTMLElement, count: number): number[] => {
    const visibleCount =
      Number(getComputedStyle(element).getPropertyValue("--ui-ansc-shown")) || SHOWN_SOURCES;
    return Array.from({ length: Math.max(0, count - visibleCount) }, (_, at) => visibleCount + at);
  };

  const sourceContent = (source: AnswerSource, at: number): JSX.Element => (
    <>
      <span class="ui-ansc__site">
        {source.icon ? (
          <span class="ui-ansc__favicon" onError={hideFavicon}>
            {source.icon}
          </span>
        ) : null}
        <span class="ui-ansc__site-name" title={source.name}>
          {source.name}
        </span>
        <span class="ui-ansc__num">{at + 1}</span>
      </span>
      <span class="ui-ansc__title" dir="auto" title={source.title}>
        {source.title}
      </span>
    </>
  );

  return (
    <div
      ref={(element) => {
        rootEl = element;
      }}
      class={cn("ui-ansc", props.className)}
      data-phase={phase()}
      data-framed={props.framed ? "true" : undefined}
      onMouseLeave={() => setHovered(() => null)}
    >
      <div class="ui-ansc__card">
        <div
          ref={(element) => {
            bodyEl = element;
          }}
          class="ui-ansc__body"
        >
          <div
            ref={(element) => {
              innerEl = element;
            }}
            class="ui-ansc__inner"
          >
            {props.question ? (
              <h3 class="ui-ansc__question" dir="auto">
                {props.question}
              </h3>
            ) : null}
            <Show when={props.sources.length > 0}>
              <Show when={round() + 1} keyed>
                {(_reset) => (
                  <div
                    class="ui-ansc__sources"
                    aria-label="Sources"
                    role="list"
                    data-more={props.sources.length > SHOWN_SOURCES ? "true" : undefined}
                    data-more-narrow={props.sources.length > 2 ? "true" : undefined}
                  >
                    <For each={props.sources.slice(0, SHOWN_SOURCES)}>
                      {(source, at) => (
                        <div role="listitem" class="ui-ansc__source-wrap">
                          <Show
                            when={source.href}
                            fallback={
                              <div
                                class="ui-ansc__source"
                                data-lit={litSet().has(at()) ? "true" : undefined}
                                style={{
                                  "animation-delay": frozen() ? "0ms" : `${120 + at() * STAGGER}ms`,
                                }}
                                onMouseEnter={() => setHovered(() => [at()])}
                                onMouseLeave={() => setHovered(() => null)}
                              >
                                {sourceContent(source, at())}
                              </div>
                            }
                          >
                            <a
                              class="ui-ansc__source"
                              data-lit={litSet().has(at()) ? "true" : undefined}
                              style={{
                                "animation-delay": frozen() ? "0ms" : `${120 + at() * STAGGER}ms`,
                              }}
                              href={source.href}
                              target="_blank"
                              rel="noreferrer"
                              onMouseEnter={() => setHovered(() => [at()])}
                              onMouseLeave={() => setHovered(() => null)}
                            >
                              {sourceContent(source, at())}
                            </a>
                          </Show>
                        </div>
                      )}
                    </For>
                    <Show when={props.sources.length > 2}>
                      <div role="listitem" class="ui-ansc__source-wrap ui-ansc__rest-wrap">
                        <div
                          class="ui-ansc__source ui-ansc__rest"
                          data-lit={wideLit() ? "true" : undefined}
                          data-lit-narrow={narrowLit() ? "true" : undefined}
                          style={{ "animation-delay": frozen() ? "0ms" : "390ms" }}
                          onMouseEnter={(event) =>
                            setHovered(() => restAt(event.currentTarget, props.sources.length))
                          }
                          onMouseLeave={() => setHovered(() => null)}
                        >
                          <span class="ui-ansc__rest-count">
                            <span data-wide="true">
                              +{numberFormat.format(props.sources.length - SHOWN_SOURCES)}
                            </span>
                            <span data-narrow="true">
                              +{numberFormat.format(props.sources.length - SHOWN_SOURCES + 1)}
                            </span>
                          </span>
                          <span class="ui-ansc__rest-label">more</span>
                        </div>
                      </div>
                    </Show>
                  </div>
                )}
              </Show>
            </Show>
            <div class="ui-ansc__label">
              <Mark />
              <Show when={label()} keyed>
                {(text) => (
                  <span
                    class={
                      settled() ? "ui-ansc__label-text" : "ui-ansc__label-text ui-ansc__shimmer"
                    }
                    data-text={text}
                  >
                    {text}
                  </span>
                )}
              </Show>
            </div>
            <div class="ui-ansc__answer" aria-busy={settled() ? "false" : "true"}>
              <Show when={phase() === "writing" && shown() === 0}>
                <p>
                  <span class="ui-ansc__caret" aria-hidden="true" />
                </p>
              </Show>
              <Show when={phase() === "stopped" && shown() === 0}>
                <p class="ui-ansc__empty">Stopped before answering.</p>
              </Show>
              <For each={blocks()}>
                {(block) => {
                  const range = blockRange(block);
                  return (
                    <Show when={range[0] < shown()}>
                      <BlockPiece
                        block={block}
                        shown={Math.min(shown(), range[1])}
                        caret={phase() === "writing" && shown() <= range[1]}
                        lit={lit()}
                        drawerIds={drawer()?.ids ?? null}
                        drawerId={id}
                        sources={props.sources}
                        chip={chip}
                      />
                    </Show>
                  );
                }}
              </For>
            </div>
            <Show when={phase() === "done" && followUps().length > 0}>
              <div class="ui-ansc__follow">
                <span class="ui-ansc__follow-label">Related</span>
                <For each={followUps()}>
                  {(entry, at) => (
                    <Button
                      unstyled
                      type="button"
                      class="ui-ansc__follow-item"
                      style={{ "animation-delay": `${frozen() ? 0 : 80 + at() * 60}ms` }}
                      onClick={() => props.onFollowUp?.(entry)}
                    >
                      <span dir="auto">{entry}</span>
                      <Glyph d={ICONS.chevron} solid />
                    </Button>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </div>
        <div class="ui-ansc__foot">
          <Show
            when={settled()}
            fallback={
              <Button unstyled type="button" class="ui-ansc__stop" onClick={stop}>
                <span class="ui-ansc__stop-icon" aria-hidden="true" />
                Stop
              </Button>
            }
          >
            <div class="ui-ansc__actions">
              <Button
                unstyled
                type="button"
                class="ui-ansc__action"
                aria-label={copied() ? "Copied" : "Copy answer"}
                onClick={copy}
              >
                <Glyph
                  d={copied() ? ICONS.check : ICONS.copy}
                  solid
                  className={copied() ? "ui-ansc__ok" : undefined}
                />
              </Button>
              <Button
                unstyled
                type="button"
                class="ui-ansc__action ui-ansc__redo"
                aria-label="Regenerate"
                onClick={regenerate}
              >
                <Glyph d={ICONS.redo} />
              </Button>
              <Button
                unstyled
                type="button"
                class="ui-ansc__action"
                aria-label="Good answer"
                aria-pressed={vote() === "up" ? "true" : "false"}
                onClick={() => voteOn("up")}
              >
                <Glyph d={ICONS.thumb} solid />
              </Button>
              <Button
                unstyled
                type="button"
                class="ui-ansc__action ui-ansc__down"
                aria-label="Bad answer"
                aria-pressed={vote() === "down" ? "true" : "false"}
                onClick={() => voteOn("down")}
              >
                <Glyph d={ICONS.thumb} solid />
              </Button>
            </div>
          </Show>
          <Show when={settled()}>
            <Show when={status()} keyed>
              {(text) => (
                <span class="ui-ansc__status" aria-live="polite" title={text}>
                  {text.startsWith("Answered in ") ? (
                    <>
                      <span class="ui-ansc__status-lead">Answered in </span>
                      {text.slice(12)}
                    </>
                  ) : (
                    text
                  )}
                </span>
              )}
            </Show>
          </Show>
        </div>
        <div class="ui-ansc__reasons" data-open={vote() === "down" && !thanks() ? "" : undefined}>
          <div>
            <For each={reasons()}>
              {(reason) => (
                <Button
                  unstyled
                  dir="auto"
                  type="button"
                  tabindex={vote() === "down" && !thanks() ? 0 : -1}
                  onClick={() => {
                    setThanks(() => reason);
                    props.onFeedback?.("down", reason);
                  }}
                >
                  {reason}
                </Button>
              )}
            </For>
          </div>
        </div>
      </div>
      <Show when={drawer()}>
        {(state) => (
          <div
            id={id}
            role="tooltip"
            class="ui-ansc__pop"
            style={{
              left: `${state().left}px`,
              top: `${state().top}px`,
              width: `${state().width}px`,
            }}
            onMouseEnter={() => window.clearTimeout(drawerTimer)}
            onMouseLeave={() => closeDrawer()}
          >
            <For each={state().ids}>
              {(entry) => {
                const source = (): AnswerSource | undefined => props.sources[entry];
                return (
                  <Show when={source()}>
                    {(item) => (
                      <a
                        class="ui-ansc__pop-item"
                        href={item().href}
                        target="_blank"
                        rel="noreferrer"
                        tabindex={-1}
                      >
                        <span class="ui-ansc__site">
                          {item().icon ? (
                            <span class="ui-ansc__favicon" onError={hideFavicon}>
                              {item().icon}
                            </span>
                          ) : null}
                          <span class="ui-ansc__site-name">
                            {item().href
                              ? item()
                                  .href!.replace(/^https?:\/\/(www\.)?/, "")
                                  .split("/")[0]
                              : item().name}
                          </span>
                          <span class="ui-ansc__num">{entry + 1}</span>
                        </span>
                        <span class="ui-ansc__pop-title" dir="auto">
                          {item().title}
                        </span>
                        <Show when={item().snippet && state().ids.length === 1}>
                          <span class="ui-ansc__snippet" dir="auto">
                            {item().snippet}
                          </span>
                        </Show>
                      </a>
                    )}
                  </Show>
                );
              }}
            </For>
          </div>
        )}
      </Show>
    </div>
  );
}
