import {
  For,
  Show,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  useContext,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/tool-call-card/tool-call-card.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type ToolCallStatus = "running" | "success" | "error";

export interface ToolCallCardProps {
  name: string;
  status: ToolCallStatus;
  summary?: JSX.Element;
  icon?: JSX.Element;
  args?: unknown;
  result?: unknown;
  error?: string;
  startedAt?: number;
  duration?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  openOnError?: boolean;
  onRetry?: () => void;
  maxCodeHeight?: number;
  className?: string;
}

export interface ToolCallGroupProps {
  children: JSX.Element;
  label?: string;
  runningLabel?: string;
  duration?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

const OPEN_MAX = 640;

/** 0.4s, 12.3s, 2m 05s – the live timer shows tenths below a minute. */
function formatElapsed(ms: number, live: boolean): string {
  if (!live && ms < 1000) return `${Math.max(1, Math.round(ms))}ms`;
  if (ms < 60_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)}s`;
  return formatDuration(ms);
}

/** Live ms while running, the final value after. accumulate adds up several running stretches. */
function useStopwatch(
  running: () => boolean,
  startedAt: () => number | undefined,
  accumulate = false,
): () => number | null {
  let start: number | null = null;
  let base = 0;
  const [ms, setMs] = createSignal<number | null>(null);

  createEffect(
    () => [running(), startedAt(), accumulate] as const,
    ([live, since]) => {
      if (!live) {
        if (start !== null) {
          base += Date.now() - start;
          start = null;
          setMs(() => base);
        }
        return undefined;
      }
      if (!accumulate) base = 0;
      start = since ?? Date.now();
      const tick = () => setMs(() => base + Date.now() - (start ?? Date.now()));
      tick();
      const timer = window.setInterval(tick, 100);
      return () => window.clearInterval(timer);
    },
  );

  return ms;
}

function toText(value: unknown): { text: string; json: boolean } {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return { text: JSON.stringify(JSON.parse(trimmed), null, 2), json: true };
      } catch {
        // not JSON – shown as plain text
      }
    }
    return { text: value, json: false };
  }
  try {
    const text = JSON.stringify(value, null, 2);
    return text === undefined ? { text: String(value), json: false } : { text, json: true };
  } catch {
    return { text: String(value), json: false };
  }
}

const TOKEN =
  /("(?:[^"\\]|\\.)*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

/** Strings (keys when followed by a colon), literals and numbers – everything else stays punctuation. */
function highlight(text: string): JSX.Element {
  const out: JSX.ArrayElement = [];
  const re = new RegExp(TOKEN.source, "g");
  let last = 0;
  let match = re.exec(text);
  while (match) {
    if (match.index > last) out.push(text.slice(last, match.index));
    if (match[1] && match[2]) {
      out.push(<span class="ui-tclc__t-key">{match[1]}</span>, match[2]);
    } else {
      const kind = match[1] ? "str" : /^[tfn]/.test(match[0]) ? "lit" : "num";
      out.push(<span class={`ui-tclc__t-${kind}`}>{match[0]}</span>);
    }
    last = match.index + match[0].length;
    match = re.exec(text);
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and non-secure contexts
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    area.remove();
    return ok;
  }
}

/** A card announces itself to the group it sits in; a standalone card has no registrar. */
const ToolGroupContext = createContext<((props: ToolCallCardProps) => () => void) | null>(null);

function CopyButton(props: { text: string; label: string }): JSX.Element {
  const [copied, setCopied] = createSignal(false);

  createEffect(
    () => [copied()] as const,
    ([wasCopied]) => {
      if (!wasCopied) return undefined;
      const timer = window.setTimeout(() => setCopied(() => false), 1400);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <Button
      unstyled
      type="button"
      class="ui-tclc__copy"
      data-copied={copied() ? "" : undefined}
      aria-label={copied() ? "Copied" : `Copy ${props.label}`}
      title={copied() ? "Copied" : `Copy ${props.label}`}
      onClick={() => {
        void (async () => {
          const ok = await copyText(props.text);
          if (ok) setCopied(() => true);
        })();
      }}
    >
      <svg class="ui-tclc__copy-icon" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="2" />
        <path d="M10.5 3.75v-.25A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h.25" />
      </svg>
      <svg class="ui-tclc__copy-done" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength={1} />
      </svg>
    </Button>
  );
}

function CodeSection(props: { label: string; value: unknown; cap: number }): JSX.Element {
  const text = createMemo(() => toText(props.value));
  const [full, setFull] = createSignal(false);
  const [height, setHeight] = createSignal(0);
  let pre: HTMLPreElement | undefined;

  // The natural height of the block decides whether it needs the cap and how far "Show all" opens.
  // Watching the content element keeps the height current when the text itself changes.
  onSettled(() => {
    const element = pre;
    const inner = element?.firstElementChild;
    if (!element || !inner) return undefined;
    const measure = () => setHeight(() => element.scrollHeight);
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  });

  const capped = () => height() > props.cap + 24;
  const maxHeight = (): string | undefined => {
    if (!capped()) return undefined;
    return `${full() ? Math.min(height(), OPEN_MAX) : props.cap}px`;
  };

  return (
    <div class="ui-tclc__section">
      <div class="ui-tclc__section-head">
        <span class="ui-tclc__label">{props.label}</span>
        <CopyButton text={text().text} label={props.label.toLowerCase()} />
      </div>
      <pre
        ref={(node) => {
          pre = node;
        }}
        class="ui-tclc__code"
        data-capped={capped() && !full() ? "true" : undefined}
        data-scroll={capped() && full() && height() > OPEN_MAX ? "true" : undefined}
        // Open, a very long block stops at a few screens and scrolls inside
        style={{ "max-height": maxHeight() }}
      >
        <code>{text().json ? highlight(text().text) : text().text}</code>
      </pre>
      {capped() ? (
        <Button
          unstyled
          type="button"
          class="ui-tclc__more"
          aria-expanded={full() ? "true" : "false"}
          onClick={() => setFull((current) => !current)}
        >
          {full() ? "Show less" : "Show all"}
        </Button>
      ) : null}
    </div>
  );
}

function WrenchIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M10.2 2.4a3.5 3.5 0 0 0-4.3 4.6L2.6 10.3a1.4 1.4 0 0 0 2 2L7.9 9a3.5 3.5 0 0 0 4.6-4.3l-2 2-1.6-.4-.4-1.6 1.7-2.3Z" />
    </svg>
  );
}

function Chevron(): JSX.Element {
  return (
    <svg class="ui-tclc__chevron" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3.5 5.25 6 7.75l2.5-2.5" />
    </svg>
  );
}

function Spinner(): JSX.Element {
  return (
    <svg class="ui-tclc__spinner" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 2a6 6 0 0 1 6 6" />
    </svg>
  );
}

function OkIcon(): JSX.Element {
  return (
    <svg class="ui-tclc__ok" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7" />
      <path d="M5.1 8.2 7.1 10.1 10.9 6" pathLength={1} />
    </svg>
  );
}

function ErrorIcon(props: { class?: string }): JSX.Element {
  return (
    <svg class={props.class ?? "ui-tclc__err"} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7" />
      <path d="M8 4.9v3.5M8 10.9v.1" />
    </svg>
  );
}

function RetryIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.75 8a5.25 5.25 0 1 0 1.6-3.77" />
      <path d="M2.5 2.5v2.75h2.75" />
    </svg>
  );
}

export function ToolCallCard(props: ToolCallCardProps): JSX.Element {
  const id = createUniqueId();
  const register = useContext(ToolGroupContext);
  const openOnError = (): boolean => (props.openOnError === undefined ? true : props.openOnError);
  const auto = untrack(() => props.open === undefined && openOnError() && props.status === "error");
  const [openState, setOpenState] = createSignal(
    untrack(() => (props.defaultOpen === undefined ? false : props.defaultOpen) || auto),
  );
  const open = (): boolean => (props.open === undefined ? openState() : props.open);
  const setOpen = (next: boolean): void => {
    if (props.open === undefined) setOpenState(() => next);
    props.onOpenChange?.(next);
  };

  // Open on failure, close again on the next run – only while nobody toggled it by hand
  let prevStatus = untrack(() => props.status);
  const [autoOpened, setAutoOpened] = createSignal(auto);
  createEffect(
    () => [props.status, props.open, openOnError(), openState(), autoOpened()] as const,
    ([status, controlled, opensOnError, shown, openedByUs]) => {
      if (status === prevStatus) return undefined;
      const previous = prevStatus;
      prevStatus = status;
      if (controlled === undefined && opensOnError) {
        if (status === "error" && !shown) {
          setOpenState(() => true);
          setAutoOpened(() => true);
        } else if (previous === "error" && openedByUs) {
          setOpenState(() => false);
          setAutoOpened(() => false);
        }
      }
      return undefined;
    },
  );

  onSettled(() => {
    if (!register) return undefined;
    return register(props);
  });

  const measured = useStopwatch(
    () => props.status === "running",
    () => props.startedAt,
  );
  const ms = (): number | null =>
    props.status === "running" ? (measured() ?? 0) : (props.duration ?? measured());

  const announce = createMemo(() => {
    const name = props.name;
    return props.status === "running"
      ? `${name} running`
      : props.status === "success"
        ? `${name} finished`
        : `${name} failed${props.error ? `: ${props.error}` : ""}`;
  });

  const maxCodeHeight = (): number =>
    props.maxCodeHeight === undefined ? 220 : props.maxCodeHeight;

  return (
    <div
      class={cn("ui-tclc", props.className)}
      data-status={props.status}
      data-open={open() ? "true" : undefined}
    >
      <span class="ui-tclc-sr" role="status" aria-live="polite">
        {announce()}
      </span>

      <Button
        unstyled
        type="button"
        class="ui-tclc__head"
        aria-expanded={open() ? "true" : "false"}
        aria-controls={`${id}-body`}
        onClick={() => {
          setAutoOpened(() => false);
          setOpen(!open());
        }}
      >
        <span class="ui-tclc__icon" aria-hidden="true">
          {props.icon ?? <WrenchIcon />}
        </span>
        <span class="ui-tclc__main">
          <code class="ui-tclc__name" title={props.name}>
            {props.name}
          </code>
          {props.summary != null ? (
            <span
              class="ui-tclc__summary"
              dir="auto"
              title={typeof props.summary === "string" ? props.summary : undefined}
            >
              {props.summary}
            </span>
          ) : null}
        </span>
        <Show when={props.status} keyed>
          {(status) => (
            <span class="ui-tclc__status">
              {status === "running" ? <Spinner /> : null}
              {status === "success" ? <OkIcon /> : null}
              {status === "error" ? <ErrorIcon /> : null}
              <span class="ui-tclc__time">
                {status === "error"
                  ? "Failed"
                  : ms() != null
                    ? formatElapsed(ms() ?? 0, status === "running")
                    : null}
              </span>
            </span>
          )}
        </Show>
        <Chevron />
      </Button>

      <div class="ui-tclc__body" id={`${id}-body`} inert={!open()}>
        <div class="ui-tclc__clip">
          <div class="ui-tclc__sections">
            {props.status === "error" ? (
              <div class="ui-tclc__error">
                <ErrorIcon />
                <p class="ui-tclc__error-text" dir="auto">
                  {props.error ?? "The tool call failed."}
                </p>
                {props.onRetry ? (
                  <Button
                    unstyled
                    type="button"
                    class="ui-tclc__retry"
                    onClick={() => props.onRetry?.()}
                  >
                    <RetryIcon />
                    Retry
                  </Button>
                ) : null}
              </div>
            ) : null}
            {props.args !== undefined ? (
              <CodeSection label="Arguments" value={props.args} cap={maxCodeHeight()} />
            ) : null}
            {props.result !== undefined ? (
              <CodeSection label="Result" value={props.result} cap={maxCodeHeight()} />
            ) : props.status === "running" ? (
              <div class="ui-tclc__section">
                <div class="ui-tclc__section-head">
                  <span class="ui-tclc__label">Result</span>
                </div>
                <p class="ui-tclc__pending">Waiting for result…</p>
              </div>
            ) : null}
            {props.args === undefined &&
            props.result === undefined &&
            props.status === "success" ? (
              <p class="ui-tclc__pending">No arguments or result.</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ToolCallGroup(props: ToolCallGroupProps): JSX.Element {
  const id = createUniqueId();
  const [expanded, setExpanded] = useChange(
    () => props.open,
    props.defaultOpen === undefined ? false : props.defaultOpen,
    (next) => props.onOpenChange?.(next),
  );
  const [members, setMembers] = createSignal<ToolCallCardProps[]>([]);

  const register = (card: ToolCallCardProps): (() => void) => {
    setMembers((current) => (current.includes(card) ? current : [...current, card]));
    return () => {
      setMembers((current) => current.filter((entry) => entry !== card));
    };
  };

  const calls = () => members();
  const running = () => calls().some((call) => call.status === "running");
  const failed = () => calls().filter((call) => call.status === "error").length;

  // Counts from the earliest running card so the group never shows less than its cards
  const since = createMemo(() => {
    let earliest: number | undefined;
    for (const call of calls()) {
      if (call.status === "running" && call.startedAt != null) {
        if (earliest === undefined || call.startedAt < earliest) earliest = call.startedAt;
      }
    }
    return earliest;
  });
  const measured = useStopwatch(running, () => since(), true);
  const sum = createMemo(() => {
    const list = calls();
    if (list.length === 0 || !list.every((call) => call.duration != null)) return null;
    return list.reduce((total, call) => total + (call.duration ?? 0), 0);
  });
  const ms = (): number | null =>
    running() ? measured() : (props.duration ?? sum() ?? measured());

  const count = () => {
    const length = calls().length;
    return `Used ${formatCount(length)} ${length === 1 ? "tool" : "tools"}`;
  };
  const runningLabel = (): string => props.runningLabel ?? "Using tools…";
  const title = (): string => (running() ? runningLabel() : (props.label ?? count()));
  const icons = createMemo(() => calls().slice(-3));

  return (
    <div
      class={cn("ui-tclc-group", props.className)}
      data-running={running() ? "true" : undefined}
      data-open={expanded() ? "true" : undefined}
    >
      <span class="ui-tclc-sr" role="status" aria-live="polite">
        {running() ? runningLabel() : `${count()}${failed() ? `, ${failed()} failed` : ""}`}
      </span>

      <Button
        unstyled
        type="button"
        class="ui-tclc-group__head"
        aria-expanded={expanded() ? "true" : "false"}
        aria-controls={`${id}-list`}
        onClick={() => setExpanded(!expanded())}
      >
        <span class="ui-tclc-group__stack" aria-hidden="true">
          <For each={icons()}>
            {(card) => <span class="ui-tclc__icon">{card.icon ?? <WrenchIcon />}</span>}
          </For>
        </span>
        <Show when={running() ? "busy" : "done"} keyed>
          {(_state) => (
            <span class="ui-tclc-group__title">
              <span
                class={running() ? "ui-tclc-group__label ui-tclc__shine" : "ui-tclc-group__label"}
                data-text={title()}
              >
                {title()}
              </span>
              {!running() && failed() > 0 ? (
                <span class="ui-tclc-group__failed">{`· ${failed()} failed`}</span>
              ) : null}
              {ms() != null ? (
                <span class="ui-tclc-group__time">{`· ${formatElapsed(ms() ?? 0, running())}`}</span>
              ) : null}
            </span>
          )}
        </Show>
        <Chevron />
      </Button>

      <div class="ui-tclc__body" id={`${id}-list`} inert={!expanded()}>
        <div class="ui-tclc__clip">
          <ToolGroupContext value={register}>
            <div class="ui-tclc-group__list">{props.children}</div>
          </ToolGroupContext>
        </div>
      </div>
    </div>
  );
}
