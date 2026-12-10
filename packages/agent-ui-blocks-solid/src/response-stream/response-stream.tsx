import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  type Accessor,
} from "solid-js";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/response-stream/response-stream.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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

function Icon(props: { d: string; size?: number }) {
  const size = (): number => (props.size === undefined ? 16 : props.size);
  return (
    <svg
      width={size()}
      height={size()}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={props.d} />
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

function PixelMark(props: { id: string; color?: string; busy: boolean }) {
  const cells = createMemo(() => cellsOf(props.id));
  return (
    <span
      class="ui-rstrc__mark"
      data-busy={props.busy ? "true" : undefined}
      style={props.color ? withVars({ "--ui-rstrc-mark": props.color }) : undefined}
      aria-hidden="true"
    >
      <For each={cells()} keyed={false}>
        {(cell, index) => (
          <i
            data-on={cell() ? "" : undefined}
            style={{ "animation-delay": `${PIXEL_DELAYS[index]}ms` }}
          />
        )}
      </For>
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

export function ResponseStream(props: ResponseStreamProps) {
  const [leaving, setLeaving] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  const [showAllSteer, setShowAllSteer] = createSignal(false);
  const [announcement, setAnnouncement] = createSignal("");
  let announced = 0;
  const timers: number[] = [];

  const escToStop = (): boolean => (props.escToStop === undefined ? true : props.escToStop);
  const steer = (): ResponseSteer[] => (props.steer === undefined ? NO_STEER : props.steer);
  const bends = (): ResponseBend[] => (props.bends === undefined ? NO_BENDS : props.bends);
  const agent = (): { id: string; name: string; color?: string } =>
    props.agent === undefined ? DEFAULT_AGENT : props.agent;

  onSettled(() => () => {
    for (const timer of timers) window.clearTimeout(timer);
  });

  createEffect(
    () => [escToStop(), props.status, props.onStop] as const,
    ([esc, status, stop]) => {
      if (!esc || status !== "streaming") return undefined;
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
        stop?.();
      }
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    },
  );

  createEffect(
    () => props.status,
    (status) => {
      if (status !== "stopped") setLeaving(false);
    },
  );

  const shown = (): string => trimToWords(props.text, props.status);
  const busy = (): boolean => props.status === "streaming";

  const layout = createMemo(() => {
    const visibleText = shown();
    // Bends snap forward to the next word boundary, dedupe equal offsets, then split the text.
    const placed: PlacedBend[] = [];
    for (const bend of bends()) {
      if (!Number.isFinite(bend.at) || bend.at <= 0 || bend.at >= visibleText.length) continue;
      let at = Math.round(bend.at);
      while (at < visibleText.length && !/\s/.test(visibleText[at - 1] ?? "")) at += 1;
      if (at >= visibleText.length) continue;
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
        text: visibleText.slice(from, bend.at),
        bend: groups.length > 0 ? placed[groups.length - 1] : undefined,
        blocks: [],
      });
      from = bend.at;
    }
    groups.push({
      start: from,
      text: visibleText.slice(from),
      bend: placed.length > 0 ? placed[placed.length - 1] : undefined,
      blocks: [],
    });

    let counter = 0;
    for (const group of groups) {
      const parsed = parseBlocks(group.text, counter);
      group.blocks = parsed.blocks;
      counter = parsed.next;
    }
    return { groups, total: counter };
  });

  createEffect(
    () => [shown(), props.status] as const,
    ([visibleText, status]) => {
      if (visibleText.length < announced) announced = 0;
      const fresh = visibleText.slice(announced);
      const stops = status === "streaming" ? [...fresh.matchAll(/[.!?…:](?=\s)/g)] : [];
      const cut =
        status === "streaming"
          ? stops.length > 0
            ? (stops[stops.length - 1]!.index ?? -1)
            : -1
          : fresh.length - 1;
      if (cut < 0) return;
      const sentence = fresh.slice(0, cut + 1).trim();
      announced += cut + 1;
      if (!sentence) return;
      setAnnouncement(sentence.length > 400 ? `${sentence.slice(0, 400)}…` : sentence);
    },
  );

  const firstQueued = (): string | undefined => steer().find((chip) => chip.kind === "queued")?.id;
  const chips = (): ResponseSteer[] => (showAllSteer() ? steer() : steer().slice(0, 3));
  const statusLine = (): string =>
    props.status === "stopped"
      ? "Answer stopped"
      : props.status === "failed"
        ? `Answer failed${props.error ? ` – ${props.error}` : ""}`
        : props.status === "done"
          ? "Answer finished"
          : "Writing an answer";

  function later(run: () => void, ms: number) {
    timers.push(window.setTimeout(run, ms));
  }

  function dismiss() {
    if (leaving()) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setLeaving(true);
    later(() => props.onDismiss?.(), reduced ? 0 : 260);
  }

  function copy() {
    try {
      void navigator.clipboard?.writeText(shown());
    } catch {
      // Clipboard access can be blocked; the callback still gets the text.
    }
    props.onCopy?.(shown());
    setCopied(true);
    later(() => setCopied(false), 1_400);
  }

  const caret = () => (busy() ? <span class="ui-rstrc__caret" aria-hidden="true" /> : null);

  function renderBlock(block: Accessor<Block>, last: Accessor<boolean>) {
    if (block().kind === "code") {
      const code = () => block() as Extract<Block, { kind: "code" }>;
      return (
        <pre class="ui-rstrc__code" data-new={code().n >= layout().total - FRESH ? "" : undefined}>
          {code().lang ? <span class="ui-rstrc__lang">{code().lang}</span> : null}
          <code>{code().code}</code>
          {last() ? caret() : null}
        </pre>
      );
    }
    // The split between plain and fresh words follows the newest token count.
    const words = () => (block() as Extract<Block, { kind: "text" }>).words;
    const parts = () => {
      const list = words();
      const fresh = list.findIndex((word) => word.n >= layout().total - FRESH);
      return {
        old: fresh === -1 ? list : list.slice(0, fresh),
        recent: fresh === -1 ? [] : list.slice(fresh),
      };
    };
    return (
      <p class="ui-rstrc__p" dir="auto">
        {parts()
          .old.map((word) => word.w)
          .join("")}
        <For each={parts().recent} keyed={(word) => word.n}>
          {(word) => <span class="ui-rstrc__w">{word().w}</span>}
        </For>
        {last() ? caret() : null}
      </p>
    );
  }

  const metaText = (): string => {
    const value = props.meta;
    if (!value) return "";
    return [
      value.ms !== undefined && Number.isFinite(value.ms) ? duration(Math.max(0, value.ms)) : null,
      value.tokens !== undefined && Number.isFinite(value.tokens)
        ? tokens(Math.max(0, value.tokens))
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <article
      class={cn("ui-rstrc", props.className)}
      data-status={props.status}
      data-leaving={leaving() ? "true" : undefined}
      aria-label={`${agent().name || "Assistant"} answer`}
      aria-busy={busy() ? "true" : undefined}
    >
      <Show when={steer().length > 0}>
        <ul class="ui-rstrc__chips" aria-label="Sent while it writes">
          <For each={chips()}>
            {(chip) => (
              <li class="ui-rstrc__chip" data-kind={chip.kind}>
                <span class="ui-rstrc__chip-icon">
                  <Icon d={chip.kind === "steer" ? ICONS.steer : ICONS.clock} size={14} />
                </span>
                <span
                  class="ui-rstrc__badge"
                  data-tone={chip.kind === "steer" ? "blue" : undefined}
                >
                  {chip.kind === "steer" ? "Steer" : chip.id === firstQueued() ? "Next" : "Queued"}
                </span>
                <span class="ui-rstrc__chip-text" title={chip.text} dir="auto">
                  {chip.text}
                </span>
                <Show when={props.onRemoveSteer}>
                  <Button
                    unstyled
                    type="button"
                    class="ui-rstrc__x"
                    aria-label={`Remove “${chip.text.slice(0, 60)}”`}
                    onClick={() => props.onRemoveSteer?.(chip.id)}
                  >
                    <Icon d={ICONS.close} size={12} />
                  </Button>
                </Show>
              </li>
            )}
          </For>
          <Show when={steer().length > 3}>
            <li>
              <Button
                unstyled
                type="button"
                class="ui-rstrc__more"
                aria-expanded={showAllSteer() ? "true" : "false"}
                onClick={() => setShowAllSteer((value) => !value)}
              >
                {showAllSteer() ? "Show less" : `+ ${steer().length - 3} more`}
              </Button>
            </li>
          </Show>
        </ul>
      </Show>

      <header class="ui-rstrc__head">
        <PixelMark
          id={agent().id || agent().name || "assistant"}
          color={agent().color}
          busy={busy()}
        />
        <span class="ui-rstrc__name" title={agent().name} dir="auto">
          {agent().name || "Assistant"}
        </span>
        <span class="ui-rstrc__state">{busy() ? "Writing" : ""}</span>
      </header>

      <div class="ui-rstrc__body">
        {layout().total === 0 ? (
          <p class="ui-rstrc__p ui-rstrc__p--empty">
            <span class="ui-rstrc__wait">{busy() ? "Thinking" : "No answer yet"}</span>
            {caret()}
          </p>
        ) : (
          <For each={layout().groups} keyed={(group) => group.start}>
            {(group, groupIndex) => (
              <>
                {groupIndex() > 0 ? (
                  <div
                    class="ui-rstrc__bend"
                    role="separator"
                    aria-label={
                      group().bend?.text
                        ? `Changed course: ${group().bend?.text}`
                        : "Changed course"
                    }
                  >
                    <Icon d={ICONS.steer} size={12} />
                    <span title={group().bend?.text}>
                      {group().bend?.text ? `Steered · ${group().bend?.text}` : "Steered"}
                    </span>
                  </div>
                ) : null}
                <For
                  each={group().blocks}
                  keyed={(block) => (block.kind === "code" ? block.n : (block.words[0]?.n ?? -1))}
                >
                  {(block, blockIndex) =>
                    renderBlock(
                      block,
                      () =>
                        groupIndex() === layout().groups.length - 1 &&
                        blockIndex() === group().blocks.length - 1,
                    )
                  }
                </For>
              </>
            )}
          </For>
        )}
        {props.status === "failed" ? (
          <p class="ui-rstrc__fail" dir="auto">
            {props.error || "Something went wrong"}
          </p>
        ) : null}
        {props.status === "stopped" ? (
          <div class="ui-rstrc__cut" aria-hidden="true">
            <span>Stopped</span>
          </div>
        ) : null}
      </div>

      <footer class="ui-rstrc__foot">
        <Show when={busy()}>
          <Button unstyled type="button" class="ui-rstrc__btn" onClick={() => props.onStop?.()}>
            <Icon d={ICONS.stop} size={14} />
            Stop
            {escToStop() ? <kbd class="ui-rstrc__kbd">Esc</kbd> : null}
          </Button>
        </Show>
        <Show when={props.status === "stopped"}>
          <Button
            unstyled
            type="button"
            class="ui-rstrc__btn ui-rstrc__btn--primary"
            onClick={() => props.onContinue?.()}
          >
            <Icon d={ICONS.play} size={14} />
            Continue
          </Button>
          <Button unstyled type="button" class="ui-rstrc__btn" onClick={dismiss}>
            <Icon d={ICONS.close} size={14} />
            Dismiss
          </Button>
        </Show>
        <Show when={props.status === "failed"}>
          <span class="ui-rstrc__badge" data-tone="red">
            <Icon d={ICONS.alert} size={12} />
            Failed
          </span>
          <Button
            unstyled
            type="button"
            class="ui-rstrc__btn ui-rstrc__btn--primary"
            onClick={() => props.onRetry?.()}
          >
            <Icon d={ICONS.retry} size={14} />
            Retry
          </Button>
        </Show>
        <Show when={props.status === "done"}>
          <Button
            unstyled
            type="button"
            class="ui-rstrc__icon"
            aria-label={copied() ? "Copied" : "Copy answer"}
            title={copied() ? "Copied" : "Copy"}
            data-done={copied() ? "true" : undefined}
            onClick={copy}
          >
            <Icon d={copied() ? ICONS.check : ICONS.copy} />
          </Button>
          <Show when={props.onRegenerate}>
            <Button
              unstyled
              type="button"
              class="ui-rstrc__icon"
              aria-label="Regenerate answer"
              title="Regenerate"
              onClick={() => props.onRegenerate?.()}
            >
              <Icon d={ICONS.retry} />
            </Button>
          </Show>
          <Show
            when={props.meta && (props.meta.ms !== undefined || props.meta.tokens !== undefined)}
          >
            <span class="ui-rstrc__meta">{metaText()}</span>
          </Show>
        </Show>
      </footer>

      <span class="ui-rstrc__sr" aria-live="polite">
        {announcement()}
      </span>
      <span class="ui-rstrc__sr" role="status">
        {statusLine()}
      </span>
    </article>
  );
}
