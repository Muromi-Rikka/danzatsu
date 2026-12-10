"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/response-stream/response-stream.css";
import { Button } from "@danzatsu/agent-ui/button";

export type ResponseStatus = "streaming" | "stopped" | "failed" | "done";

export interface ResponseSteer {
  id: string;
  text: string;
  kind: "steer" | "queued";
}

export interface ResponseBend {
  at: number;
  text?: string;
}

export interface ResponseStreamProps {
  text: string;
  status: ResponseStatus;
  error?: string;
  steer?: ResponseSteer[];
  bends?: ResponseBend[];
  agent?: { id: string; name: string; color?: string };
  meta?: { tokens?: number; ms?: number };
  onStop?: () => void;
  onContinue?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  onRemoveSteer?: (id: string) => void;
  onCopy?: (text: string) => void;
  onRegenerate?: () => void;
  escToStop?: boolean;
  className?: string;
}

const NO_STEER: ResponseSteer[] = [];
const NO_BENDS: ResponseBend[] = [];
const DEFAULT_AGENT = { id: "assistant", name: "Assistant" };
const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const PIXEL_SLOTS = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
/** How many newest tokens keep the entry blur; older ones are plain text. */
const FRESH = 48;

const ICONS = {
  stop: "M5 9.5c0-2.12 0-3.18.66-3.84C6.32 5 7.38 5 9.5 5h5c2.12 0 3.18 0 3.84.66.66.66.66 1.72.66 3.84v5c0 2.12 0 3.18-.66 3.84-.66.66-1.72.66-3.84.66h-5c-2.12 0-3.18 0-3.84-.66C5 17.68 5 16.62 5 14.5v-5Z",
  play: "M18.89 12.85c-.35 1.34-2.02 2.29-5.36 4.19-3.23 1.83-4.84 2.75-6.14 2.38a3.2 3.2 0 0 1-1.42-.84C5 17.62 5 15.75 5 12s0-5.62.97-6.58a3.2 3.2 0 0 1 1.42-.84c1.3-.37 2.91.55 6.14 2.38 3.34 1.9 5.01 2.85 5.36 4.19.15.55.15 1.15 0 1.7Z",
  retry: "M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5",
  close: "M18 6 6 18M6 6l12 12",
  copy: "M9 15c0-2.83 0-4.24.88-5.12C10.76 9 12.17 9 15 9h1c2.83 0 4.24 0 5.12.88.88.88.88 2.3.88 5.12v1c0 2.83 0 4.24-.88 5.12-.88.88-2.3.88-5.12.88h-1c-2.83 0-4.24 0-5.12-.88C9 20.24 9 18.83 9 16v-1ZM17 9c0-2.96-.04-4.49-.9-5.53a3.5 3.5 0 0 0-.47-.47C14.52 2 12.85 2 9.5 2c-3.29 0-5 .03-6.03.97a3.5 3.5 0 0 0-.47.47C2 4.52 2 6.17 2 9.5c0 3.35 0 5.02.91 6.13.14.17.3.33.47.47.98.81 2.62.89 5.62.9",
  check: "M5 14.5s1.5 0 3.5 3.5c0 0 5.56-9.17 10.5-11",
  steer: "M4 20v-5a6 6 0 0 1 6-6h10m0 0-4-4m4 4-4 4",
  clock: "M12 8v4l2 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  alert: "M12 8v5m0 3.5v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
};

function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/** The agent's nine-cell mark, drawn from its id from a stable hash. */
function cellsOf(id: string): number[] {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }
  for (let round = 0; round < 64; round += 1) {
    const bits = (hash >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((cell) => {
      const first = (bits >> (cell * 2)) & 1;
      return [first, (bits >> (cell * 2 + 1)) & 1, first];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function PixelMark({ id, color, busy }: { id: string; color?: string; busy: boolean }) {
  return (
    <span
      className="ui-rstrc__mark"
      data-busy={busy || undefined}
      style={color ? withVars({ "--ui-rstrc-mark": color }) : undefined}
      aria-hidden="true"
    >
      {cellsOf(id).map((cell, index) => (
        <i
          key={PIXEL_SLOTS[index]}
          data-on={cell ? "" : undefined}
          style={{ animationDelay: `${PIXEL_DELAYS[index]}ms` }}
        />
      ))}
    </span>
  );
}

/** A trailing half word waits until it is whole; a stopped or failed answer cuts it too. */
function trimToWords(text: string, status: ResponseStatus): string {
  if (status === "done" || !text || /\s$/.test(text)) return text;
  const at = text.search(/\S+$/);
  if (at <= 0) return status === "streaming" ? "" : text;
  return text.slice(0, at);
}

function duration(ms: number): string {
  if (ms >= 60_000) return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1_000)}s`;
  return `${(ms / 1_000).toFixed(ms < 10_000 ? 1 : 0)}s`;
}

const tokenFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function tokens(count: number): string {
  return `${(count >= 10_000 ? compactFormat : tokenFormat).format(count)} tokens`;
}

interface Word {
  w: string;
  n: number;
}

type Block =
  | { kind: "code"; lang: string; code: string; n: number }
  | { kind: "text"; words: Word[] };

/** Fenced code becomes a block; every other run of text becomes one paragraph of words. */
function parseBlocks(text: string, start: number): { blocks: Block[]; next: number } {
  const blocks: Block[] = [];
  let n = start;
  for (const chunk of text.split(/(```[^\n]*\n?[\s\S]*?(?:```|$))/g)) {
    if (!chunk) continue;
    if (chunk.startsWith("```")) {
      const fence = /^```([^\n]*)\n?([\s\S]*?)(```)?$/.exec(chunk);
      if (fence) {
        blocks.push({
          kind: "code",
          lang: fence[1]!.trim(),
          code: fence[2]!.replace(/\n$/, ""),
          n: n++,
        });
        continue;
      }
    }
    const words = (
      chunk
        .replace(/^\n+/, "")
        .replace(/\n+(?=[ \t]*$)/, "")
        .match(/\s*\S+\s*/g) ?? []
    ).map((w) => ({ w, n: n++ }));
    if (words.length > 0) blocks.push({ kind: "text", words });
  }
  return { blocks, next: n };
}

interface PlacedBend {
  at: number;
  text?: string;
}

interface Group {
  start: number;
  text: string;
  bend?: PlacedBend;
  blocks: Block[];
}

export function ResponseStream({
  text,
  status,
  error,
  steer = NO_STEER,
  bends = NO_BENDS,
  agent = DEFAULT_AGENT,
  meta,
  onStop,
  onContinue,
  onRetry,
  onDismiss,
  onRemoveSteer,
  onCopy,
  onRegenerate,
  escToStop = true,
  className,
}: ResponseStreamProps) {
  const [leaving, setLeaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showAllSteer, setShowAllSteer] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const announced = useRef(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const bag = timers.current;
    return () => {
      for (const timer of bag) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!escToStop || status !== "streaming") return undefined;
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      onStop?.();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [escToStop, status, onStop]);

  useEffect(() => {
    if (status !== "stopped") {
      // eslint-disable-next-line react/set-state-in-effect -- the fade clears once the answer moves on
      setLeaving(false);
    }
  }, [status]);

  const shown = trimToWords(text, status);
  const busy = status === "streaming";

  // Bends snap forward to the next word boundary, dedupe equal offsets, then split the text.
  const placed: PlacedBend[] = [];
  for (const bend of bends) {
    if (!Number.isFinite(bend.at) || bend.at <= 0 || bend.at >= shown.length) continue;
    let at = Math.round(bend.at);
    while (at < shown.length && !/\s/.test(shown[at - 1] ?? "")) at += 1;
    if (at >= shown.length) continue;
    let duplicate = false;
    for (const other of placed) if (other.at === at) duplicate = true;
    if (duplicate) continue;
    placed.push(bend.text === undefined ? { at } : { at, text: bend.text });
  }
  placed.sort((a, b) => a.at - b.at);

  const groups: Group[] = [];
  let from = 0;
  for (const bend of placed) {
    groups.push({
      start: from,
      text: shown.slice(from, bend.at),
      bend: groups.length > 0 ? placed[groups.length - 1] : undefined,
      blocks: [],
    });
    from = bend.at;
  }
  groups.push({
    start: from,
    text: shown.slice(from),
    bend: placed.length > 0 ? placed[placed.length - 1] : undefined,
    blocks: [],
  });

  let counter = 0;
  for (const group of groups) {
    const parsed = parseBlocks(group.text, counter);
    group.blocks = parsed.blocks;
    counter = parsed.next;
  }
  const total = counter;

  useEffect(() => {
    if (shown.length < announced.current) announced.current = 0;
    const fresh = shown.slice(announced.current);
    const stops = status === "streaming" ? [...fresh.matchAll(/[.!?…:](?=\s)/g)] : [];
    const cut =
      status === "streaming"
        ? stops.length > 0
          ? (stops[stops.length - 1]!.index ?? -1)
          : -1
        : fresh.length - 1;
    if (cut < 0) return;
    const sentence = fresh.slice(0, cut + 1).trim();
    announced.current += cut + 1;
    if (!sentence) return;
    // eslint-disable-next-line react/set-state-in-effect -- the live region mirrors new whole sentences
    setAnnouncement(sentence.length > 400 ? `${sentence.slice(0, 400)}…` : sentence);
  }, [shown, status, setAnnouncement, announced]);

  const firstQueued = steer.find((chip) => chip.kind === "queued")?.id;
  const chips = showAllSteer ? steer : steer.slice(0, 3);
  const statusLine =
    status === "stopped"
      ? "Answer stopped"
      : status === "failed"
        ? `Answer failed${error ? ` – ${error}` : ""}`
        : status === "done"
          ? "Answer finished"
          : "Writing an answer";

  function later(run: () => void, ms: number) {
    timers.current.push(window.setTimeout(run, ms));
  }

  function dismiss() {
    if (leaving) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setLeaving(true);
    later(() => onDismiss?.(), reduced ? 0 : 260);
  }

  function copy() {
    try {
      void navigator.clipboard?.writeText(shown);
    } catch {
      // Clipboard access can be blocked; the callback still gets the text.
    }
    onCopy?.(shown);
    setCopied(true);
    later(() => setCopied(false), 1_400);
  }

  const caret = busy ? <span className="ui-rstrc__caret" aria-hidden="true" /> : null;

  function renderBlock(block: Block, last: boolean) {
    if (block.kind === "code") {
      return (
        <pre
          className="ui-rstrc__code"
          data-new={block.n >= total - FRESH ? "" : undefined}
          key={`c${block.n}`}
        >
          {block.lang ? <span className="ui-rstrc__lang">{block.lang}</span> : null}
          <code>{block.code}</code>
          {last ? caret : null}
        </pre>
      );
    }
    const fresh = block.words.findIndex((word) => word.n >= total - FRESH);
    const old = fresh === -1 ? block.words : block.words.slice(0, fresh);
    const recent = fresh === -1 ? [] : block.words.slice(fresh);
    return (
      <p className="ui-rstrc__p" dir="auto" key={`t${block.words[0]!.n}`}>
        {old.map((word) => word.w).join("")}
        {recent.map((word) => (
          <span className="ui-rstrc__w" key={word.n}>
            {word.w}
          </span>
        ))}
        {last ? caret : null}
      </p>
    );
  }

  return (
    <article
      className={cn("ui-rstrc", className)}
      data-status={status}
      data-leaving={leaving || undefined}
      aria-label={`${agent.name || "Assistant"} answer`}
      aria-busy={busy || undefined}
    >
      {steer.length > 0 && (
        <ul className="ui-rstrc__chips" aria-label="Sent while it writes">
          {chips.map((chip) => (
            <li className="ui-rstrc__chip" data-kind={chip.kind} key={chip.id}>
              <span className="ui-rstrc__chip-icon">
                <Icon d={chip.kind === "steer" ? ICONS.steer : ICONS.clock} size={14} />
              </span>
              <span
                className="ui-rstrc__badge"
                data-tone={chip.kind === "steer" ? "blue" : undefined}
              >
                {chip.kind === "steer" ? "Steer" : chip.id === firstQueued ? "Next" : "Queued"}
              </span>
              <span className="ui-rstrc__chip-text" title={chip.text} dir="auto">
                {chip.text}
              </span>
              {onRemoveSteer && (
                <Button
                  unstyled
                  type="button"
                  className="ui-rstrc__x"
                  aria-label={`Remove “${chip.text.slice(0, 60)}”`}
                  onClick={() => onRemoveSteer(chip.id)}
                >
                  <Icon d={ICONS.close} size={12} />
                </Button>
              )}
            </li>
          ))}
          {steer.length > 3 && (
            <li>
              <Button
                unstyled
                type="button"
                className="ui-rstrc__more"
                aria-expanded={showAllSteer}
                onClick={() => setShowAllSteer((value) => !value)}
              >
                {showAllSteer ? "Show less" : `+ ${steer.length - 3} more`}
              </Button>
            </li>
          )}
        </ul>
      )}

      <header className="ui-rstrc__head">
        <PixelMark id={agent.id || agent.name || "assistant"} color={agent.color} busy={busy} />
        <span className="ui-rstrc__name" title={agent.name} dir="auto">
          {agent.name || "Assistant"}
        </span>
        <span className="ui-rstrc__state">{busy ? "Writing" : ""}</span>
      </header>

      <div className="ui-rstrc__body">
        {total === 0 ? (
          <p className="ui-rstrc__p ui-rstrc__p--empty">
            <span className="ui-rstrc__wait">{busy ? "Thinking" : "No answer yet"}</span>
            {caret}
          </p>
        ) : (
          groups.map((group, groupIndex) => (
            <Fragment key={`g${group.start}`}>
              {groupIndex > 0 && (
                <div
                  className="ui-rstrc__bend"
                  role="separator"
                  aria-label={
                    group.bend?.text ? `Changed course: ${group.bend.text}` : "Changed course"
                  }
                >
                  <Icon d={ICONS.steer} size={12} />
                  <span title={group.bend?.text}>
                    {group.bend?.text ? `Steered · ${group.bend.text}` : "Steered"}
                  </span>
                </div>
              )}
              {group.blocks.map((block, blockIndex) =>
                renderBlock(
                  block,
                  groupIndex === groups.length - 1 && blockIndex === group.blocks.length - 1,
                ),
              )}
            </Fragment>
          ))
        )}
        {status === "failed" && (
          <p className="ui-rstrc__fail" dir="auto">
            {error || "Something went wrong"}
          </p>
        )}
        {status === "stopped" && (
          <div className="ui-rstrc__cut" aria-hidden="true">
            <span>Stopped</span>
          </div>
        )}
      </div>

      <footer className="ui-rstrc__foot">
        {busy && (
          <Button unstyled type="button" className="ui-rstrc__btn" onClick={onStop}>
            <Icon d={ICONS.stop} size={14} />
            Stop
            {escToStop && <kbd className="ui-rstrc__kbd">Esc</kbd>}
          </Button>
        )}
        {status === "stopped" && (
          <>
            <Button
              unstyled
              type="button"
              className="ui-rstrc__btn ui-rstrc__btn--primary"
              onClick={onContinue}
            >
              <Icon d={ICONS.play} size={14} />
              Continue
            </Button>
            <Button unstyled type="button" className="ui-rstrc__btn" onClick={dismiss}>
              <Icon d={ICONS.close} size={14} />
              Dismiss
            </Button>
          </>
        )}
        {status === "failed" && (
          <>
            <span className="ui-rstrc__badge" data-tone="red">
              <Icon d={ICONS.alert} size={12} />
              Failed
            </span>
            <Button
              unstyled
              type="button"
              className="ui-rstrc__btn ui-rstrc__btn--primary"
              onClick={onRetry}
            >
              <Icon d={ICONS.retry} size={14} />
              Retry
            </Button>
          </>
        )}
        {status === "done" && (
          <>
            <Button
              unstyled
              type="button"
              className="ui-rstrc__icon"
              aria-label={copied ? "Copied" : "Copy answer"}
              title={copied ? "Copied" : "Copy"}
              data-done={copied || undefined}
              onClick={copy}
            >
              <Icon d={copied ? ICONS.check : ICONS.copy} />
            </Button>
            {onRegenerate && (
              <Button
                unstyled
                type="button"
                className="ui-rstrc__icon"
                aria-label="Regenerate answer"
                title="Regenerate"
                onClick={onRegenerate}
              >
                <Icon d={ICONS.retry} />
              </Button>
            )}
            {meta && (meta.ms !== undefined || meta.tokens !== undefined) && (
              <span className="ui-rstrc__meta">
                {[
                  meta.ms !== undefined && Number.isFinite(meta.ms)
                    ? duration(Math.max(0, meta.ms))
                    : null,
                  meta.tokens !== undefined && Number.isFinite(meta.tokens)
                    ? tokens(Math.max(0, meta.tokens))
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </>
        )}
      </footer>

      <span className="ui-rstrc__sr" aria-live="polite">
        {announcement}
      </span>
      <span className="ui-rstrc__sr" role="status">
        {statusLine}
      </span>
    </article>
  );
}
