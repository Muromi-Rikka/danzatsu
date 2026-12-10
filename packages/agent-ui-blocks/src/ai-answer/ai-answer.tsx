"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/ai-answer/ai-answer.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface AnswerSource {
  name: string;
  title: string;
  href?: string;
  /** A rendered favicon; hidden when it fails to load */
  icon?: ReactNode;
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

function Glyph({ d, solid, className }: GlyphProps): ReactNode {
  return (
    <svg
      viewBox="0 0 16 16"
      className={cn("ui-ansc__glyph", className)}
      data-solid={solid || undefined}
      aria-hidden="true"
    >
      <path d={d} />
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
function Mark(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" className="ui-ansc__mark" aria-hidden="true">
      <path
        className="ui-ansc__mark-big"
        d="M6.5 2.2c.2 0 .36.14.4.33.53 2.6 1.4 3.48 4 4.02a.4.4 0 0 1 0 .79c-2.6.53-3.47 1.4-4 4a.4.4 0 0 1-.8 0c-.53-2.6-1.4-3.47-4-4a.4.4 0 0 1 0-.79c2.6-.54 3.47-1.42 4-4.02a.4.4 0 0 1 .4-.33Z"
      />
      <path
        className="ui-ansc__mark-small"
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

function hideFavicon(event: React.SyntheticEvent<HTMLElement>): void {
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

const BlockPiece = memo(function BlockPiece({
  block,
  shown,
  caret,
  lit,
  drawerIds,
  drawerId,
  sources,
  chip,
}: BlockPieceProps): ReactNode {
  const litSet = new Set(lit ? lit.split(",").map(Number) : []);
  const render = (tokens: ParsedToken[]): ReactNode =>
    tokens.map((token) => {
      if (token.i >= shown) return null;
      const caretHere =
        caret && token.i === shown - 1 ? (
          <span className="ui-ansc__caret" aria-hidden="true" />
        ) : null;
      if (token.kind === "word") {
        return (
          <span className="ui-ansc__w" data-bold={token.bold || undefined} key={token.i}>
            {token.text}
            {caretHere}
          </span>
        );
      }
      const first = sources[token.ids![0]!];
      const label = token.ids!.map((id) => sources[id]!.title).join(", ");
      return (
        <span className="ui-ansc__w" key={token.i}>
          <Button
            unstyled
            type="button"
            className="ui-ansc__cite"
            title={label}
            data-lit={token.ids!.some((id) => litSet.has(id)) || undefined}
            aria-label={`Source: ${label}`}
            aria-describedby={drawerIds === token.ids ? drawerId : undefined}
            onMouseEnter={(event) => chip.open(token.ids!, event.currentTarget)}
            onMouseLeave={chip.close}
            onFocus={(event) => chip.open(token.ids!, event.currentTarget)}
            onBlur={chip.close}
            onClick={(event) => chip.toggle(token.ids!, event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key === "Escape") chip.dismiss();
            }}
          >
            <span className="ui-ansc__cite-name">{first!.name}</span>
            {token.ids!.length > 1 ? (
              <span className="ui-ansc__more">+{token.ids!.length - 1}</span>
            ) : null}
          </Button>
          {caretHere}
        </span>
      );
    });
  if (block.kind === "p") {
    return <p dir="auto">{render(block.tokens)}</p>;
  }
  return (
    <ul>
      {block.items.map((tokens, at) =>
        tokens[0] && tokens[0].i < shown ? (
          <li dir="auto" key={at}>
            {render(tokens)}
          </li>
        ) : null,
      )}
    </ul>
  );
});

export function AiAnswer({
  question,
  sources,
  answer,
  streaming = false,
  animate = true,
  speed = 38,
  followUps = [],
  onFollowUp,
  onRegenerate,
  onStop,
  onFeedback,
  feedbackReasons = ["Not accurate", "Wrong source", "Too long", "Out of date"],
  onCopy,
  framed = false,
  className,
}: AiAnswerProps): ReactNode {
  const { blocks, total } = useMemo(() => parseBlocks(answer), [answer]);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>("reading");
  const [shown, setShown] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [thanks, setThanks] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [hovered, setHovered] = useState<number[] | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef(0);
  const startedAt = useRef(0);
  const lastAnswer = useRef(answer);
  const drawerTimer = useRef(0);
  const id = useId();

  const settled = phase === "done" || phase === "stopped";
  const frozen = !animate || reducedMotion();
  const pace = Number.isFinite(speed) && speed > 0 ? speed : 38;

  // A rewritten answer restarts the whole stream.
  useEffect(() => {
    if (!answer.startsWith(lastAnswer.current)) setRound((value) => value + 1);
    lastAnswer.current = answer;
  }, [answer]);

  useEffect(() => {
    startedAt.current = performance.now();
    shownRef.current = 0;
    setShown(0);
    setVote(null);
    setThanks(null);
    setCopied(false);
    setDrawer(null);
    if (frozen) {
      shownRef.current = Number.POSITIVE_INFINITY;
      setPhase("writing");
      return undefined;
    }
    setPhase("reading");
    const timer = window.setTimeout(
      () => setPhase("writing"),
      sources.length ? READING_MS + Math.min(sources.length, 4) * STAGGER : 0,
    );
    return () => window.clearTimeout(timer);
  }, [round]);

  useEffect(() => {
    if (phase !== "writing") return undefined;
    let frame = 0;
    let now = performance.now();
    const tick = (time: number): void => {
      shownRef.current = Math.min(total, shownRef.current + ((time - now) / 1000) * pace);
      now = time;
      setShown(Math.floor(shownRef.current));
      if (shownRef.current >= total && !streaming) {
        setSeconds(Math.max(0.1, Math.round((performance.now() - startedAt.current) / 100) / 10));
        setPhase("done");
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, total, streaming, pace]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const inner = innerRef.current;
    if (!body || !inner) return;
    const sync = (): void => {
      body.style.height = `${inner.offsetHeight}px`;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const openDrawer = (ids: number[], anchor: HTMLElement): void => {
    window.clearTimeout(drawerTimer.current);
    const root = rootRef.current;
    if (!root) return;
    const rootRect = root.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(300, rootRect.width - 16);
    const left = Math.max(
      8,
      Math.min(rootRect.width - width - 8, rect.left - rootRect.left + rect.width / 2 - width / 2),
    );
    setDrawer({ ids, left, top: rect.bottom - rootRect.top + 6, width });
  };
  const closeDrawer = (): void => {
    window.clearTimeout(drawerTimer.current);
    drawerTimer.current = window.setTimeout(() => setDrawer(null), 140);
  };
  const chip = useMemo<ChipApi>(
    () => ({
      open: (ids, anchor) => openDrawer(ids, anchor),
      close: () => closeDrawer(),
      toggle: (ids, anchor) => (drawer?.ids === ids ? setDrawer(null) : openDrawer(ids, anchor)),
      dismiss: () => setDrawer(null),
    }),
    [],
  );

  const litSet = new Set(drawer ? drawer.ids : (hovered ?? []));
  const lit = [...litSet].sort((a, b) => a - b).join(",");
  const wideLit = [...litSet].some((entry) => entry >= SHOWN_SOURCES);
  const narrowLit = [...litSet].some((entry) => entry >= 2);

  const copy = (): void => {
    const text = answerToPlainText(answer, sources);
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    onCopy?.(text);
  };
  const stop = (): void => {
    setSeconds(Math.max(0.1, Math.round((performance.now() - startedAt.current) / 100) / 10));
    setPhase("stopped");
    onStop?.();
  };
  const regenerate = (): void => {
    setRound((value) => value + 1);
    onRegenerate?.();
  };
  const voteOn = (kind: "up" | "down"): void => {
    const next = vote === kind ? null : kind;
    setVote(next);
    setThanks(null);
    if (next === "up") onFeedback?.("up");
  };

  const status = copied
    ? "Copied"
    : vote === "up" || thanks
      ? "Thanks for the feedback"
      : vote === "down"
        ? "What went wrong?"
        : phase === "stopped"
          ? "Stopped"
          : `Answered in ${secondsLabel(seconds)}`;
  const label =
    phase === "reading"
      ? `Reading ${numberFormat.format(sources.length)} ${sources.length === 1 ? "source" : "sources"}`
      : phase === "writing"
        ? "Writing"
        : "Answer";

  const restAt = (element: HTMLElement, count: number): number[] => {
    const visibleCount =
      Number(getComputedStyle(element).getPropertyValue("--ui-ansc-shown")) || SHOWN_SOURCES;
    return Array.from({ length: Math.max(0, count - visibleCount) }, (_, at) => visibleCount + at);
  };

  return (
    <div
      ref={rootRef}
      className={cn("ui-ansc", className)}
      data-phase={phase}
      data-framed={framed || undefined}
      onMouseLeave={() => setHovered(null)}
    >
      <div className="ui-ansc__card">
        <div ref={bodyRef} className="ui-ansc__body">
          <div ref={innerRef} className="ui-ansc__inner">
            {question ? (
              <h3 className="ui-ansc__question" dir="auto">
                {question}
              </h3>
            ) : null}
            {sources.length > 0 ? (
              <div
                className="ui-ansc__sources"
                aria-label="Sources"
                role="list"
                data-more={sources.length > SHOWN_SOURCES || undefined}
                data-more-narrow={sources.length > 2 || undefined}
                key={`s${round}`}
              >
                {sources.slice(0, SHOWN_SOURCES).map((source, at) => {
                  const content = (
                    <>
                      <span className="ui-ansc__site">
                        {source.icon ? (
                          <span className="ui-ansc__favicon" onErrorCapture={hideFavicon}>
                            {source.icon}
                          </span>
                        ) : null}
                        <span className="ui-ansc__site-name" title={source.name}>
                          {source.name}
                        </span>
                        <span className="ui-ansc__num">{at + 1}</span>
                      </span>
                      <span className="ui-ansc__title" dir="auto" title={source.title}>
                        {source.title}
                      </span>
                    </>
                  );
                  const props = {
                    className: "ui-ansc__source",
                    "data-lit": litSet.has(at) || undefined,
                    style: {
                      animationDelay: frozen ? "0ms" : `${120 + at * STAGGER}ms`,
                    } as React.CSSProperties,
                    onMouseEnter: () => setHovered([at]),
                    onMouseLeave: () => setHovered(null),
                  };
                  return (
                    <div role="listitem" className="ui-ansc__source-wrap" key={at}>
                      {source.href ? (
                        <a {...props} href={source.href} target="_blank" rel="noreferrer">
                          {content}
                        </a>
                      ) : (
                        <div {...props}>{content}</div>
                      )}
                    </div>
                  );
                })}
                {sources.length > 2 ? (
                  <div role="listitem" className="ui-ansc__source-wrap ui-ansc__rest-wrap">
                    <div
                      className="ui-ansc__source ui-ansc__rest"
                      data-lit={wideLit || undefined}
                      data-lit-narrow={narrowLit || undefined}
                      style={{ animationDelay: frozen ? "0ms" : "390ms" } as React.CSSProperties}
                      onMouseEnter={(event) =>
                        setHovered(restAt(event.currentTarget, sources.length))
                      }
                      onMouseLeave={() => setHovered(null)}
                    >
                      <span className="ui-ansc__rest-count">
                        <span data-wide>
                          +{numberFormat.format(sources.length - SHOWN_SOURCES)}
                        </span>
                        <span data-narrow>
                          +{numberFormat.format(sources.length - SHOWN_SOURCES + 1)}
                        </span>
                      </span>
                      <span className="ui-ansc__rest-label">more</span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="ui-ansc__label">
              <Mark />
              <span
                className={settled ? "ui-ansc__label-text" : "ui-ansc__label-text ui-ansc__shimmer"}
                data-text={label}
                key={label}
              >
                {label}
              </span>
            </div>
            <div className="ui-ansc__answer" aria-busy={!settled}>
              {phase === "writing" && shown === 0 ? (
                <p>
                  <span className="ui-ansc__caret" aria-hidden="true" />
                </p>
              ) : null}
              {phase === "stopped" && shown === 0 ? (
                <p className="ui-ansc__empty">Stopped before answering.</p>
              ) : null}
              {blocks.map((block, at) => {
                const [from, to] = blockRange(block);
                if (from >= shown) return null;
                return (
                  <BlockPiece
                    block={block}
                    shown={Math.min(shown, to)}
                    caret={phase === "writing" && shown <= to}
                    lit={lit}
                    drawerIds={drawer?.ids ?? null}
                    drawerId={id}
                    sources={sources}
                    chip={chip}
                    key={`${round}-${at}`}
                  />
                );
              })}
            </div>
            {phase === "done" && followUps.length > 0 ? (
              <div className="ui-ansc__follow">
                <span className="ui-ansc__follow-label">Related</span>
                {followUps.map((entry, at) => (
                  <Button
                    unstyled
                    type="button"
                    className="ui-ansc__follow-item"
                    style={{ animationDelay: `${frozen ? 0 : 80 + at * 60}ms` }}
                    onClick={() => onFollowUp?.(entry)}
                    key={at}
                  >
                    <span dir="auto">{entry}</span>
                    <Glyph d={ICONS.chevron} solid />
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="ui-ansc__foot">
          {settled ? (
            <div className="ui-ansc__actions" key="actions">
              <Button
                unstyled
                type="button"
                className="ui-ansc__action"
                aria-label={copied ? "Copied" : "Copy answer"}
                onClick={copy}
              >
                <Glyph
                  d={copied ? ICONS.check : ICONS.copy}
                  solid
                  className={copied ? "ui-ansc__ok" : undefined}
                />
              </Button>
              <Button
                unstyled
                type="button"
                className="ui-ansc__action ui-ansc__redo"
                aria-label="Regenerate"
                onClick={regenerate}
              >
                <Glyph d={ICONS.redo} />
              </Button>
              <Button
                unstyled
                type="button"
                className="ui-ansc__action"
                aria-label="Good answer"
                aria-pressed={vote === "up"}
                onClick={() => voteOn("up")}
              >
                <Glyph d={ICONS.thumb} solid />
              </Button>
              <Button
                unstyled
                type="button"
                className="ui-ansc__action ui-ansc__down"
                aria-label="Bad answer"
                aria-pressed={vote === "down"}
                onClick={() => voteOn("down")}
              >
                <Glyph d={ICONS.thumb} solid />
              </Button>
            </div>
          ) : (
            <Button unstyled type="button" className="ui-ansc__stop" onClick={stop} key="stop">
              <span className="ui-ansc__stop-icon" aria-hidden="true" />
              Stop
            </Button>
          )}
          {settled ? (
            <span className="ui-ansc__status" aria-live="polite" title={status} key={status}>
              {status.startsWith("Answered in ") ? (
                <>
                  <span className="ui-ansc__status-lead">Answered in </span>
                  {status.slice(12)}
                </>
              ) : (
                status
              )}
            </span>
          ) : null}
        </div>
        <div className="ui-ansc__reasons" data-open={vote === "down" && !thanks ? "" : undefined}>
          <div>
            {feedbackReasons.map((reason, at) => (
              <Button
                unstyled
                dir="auto"
                type="button"
                tabIndex={vote === "down" && !thanks ? 0 : -1}
                onClick={() => {
                  setThanks(reason);
                  onFeedback?.("down", reason);
                }}
                key={at}
              >
                {reason}
              </Button>
            ))}
          </div>
        </div>
      </div>
      {drawer ? (
        <div
          id={id}
          role="tooltip"
          className="ui-ansc__pop"
          style={{ left: drawer.left, top: drawer.top, width: drawer.width }}
          onMouseEnter={() => window.clearTimeout(drawerTimer.current)}
          onMouseLeave={closeDrawer}
        >
          {drawer.ids.map((entry) => {
            const source = sources[entry];
            if (!source) return null;
            return (
              <a
                className="ui-ansc__pop-item"
                href={source.href}
                target="_blank"
                rel="noreferrer"
                tabIndex={-1}
                key={entry}
              >
                <span className="ui-ansc__site">
                  {source.icon ? (
                    <span className="ui-ansc__favicon" onErrorCapture={hideFavicon}>
                      {source.icon}
                    </span>
                  ) : null}
                  <span className="ui-ansc__site-name">
                    {source.href
                      ? source.href.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]
                      : source.name}
                  </span>
                  <span className="ui-ansc__num">{entry + 1}</span>
                </span>
                <span className="ui-ansc__pop-title" dir="auto">
                  {source.title}
                </span>
                {source.snippet && drawer.ids.length === 1 ? (
                  <span className="ui-ansc__snippet" dir="auto">
                    {source.snippet}
                  </span>
                ) : null}
              </a>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
