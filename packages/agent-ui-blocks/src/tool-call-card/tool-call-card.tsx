"use client";

import {
  Children,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  useId,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/tool-call-card/tool-call-card.css";
import { Button } from "@danzatsu/agent-ui/button";

export type ToolCallStatus = "running" | "success" | "error";

export interface ToolCallCardProps {
  name: string;
  status: ToolCallStatus;
  summary?: ReactNode;
  icon?: ReactNode;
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
  children: ReactNode;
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
function useStopwatch(running: boolean, startedAt?: number, accumulate = false): number | null {
  const start = useRef<number | null>(null);
  const base = useRef(0);
  const [ms, setMs] = useState<number | null>(null);

  useEffect(() => {
    if (!running) {
      if (start.current !== null) {
        base.current += Date.now() - start.current;
        start.current = null;
        setMs(base.current);
      }
      return undefined;
    }
    if (!accumulate) base.current = 0;
    start.current = startedAt ?? Date.now();
    const tick = () => setMs(base.current + Date.now() - (start.current ?? Date.now()));
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [running, startedAt, accumulate]);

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
function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = new RegExp(TOKEN.source, "g");
  let last = 0;
  let match = re.exec(text);
  while (match) {
    if (match.index > last) out.push(text.slice(last, match.index));
    if (match[1] && match[2]) {
      out.push(
        <span key={match.index} className="ui-tclc__t-key">
          {match[1]}
        </span>,
        match[2],
      );
    } else {
      const kind = match[1] ? "str" : /^[tfn]/.test(match[0]) ? "lit" : "num";
      out.push(
        <span key={match.index} className={`ui-tclc__t-${kind}`}>
          {match[0]}
        </span>,
      );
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

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <Button
      unstyled
      type="button"
      className="ui-tclc__copy"
      data-copied={copied ? "" : undefined}
      aria-label={copied ? "Copied" : `Copy ${label}`}
      title={copied ? "Copied" : `Copy ${label}`}
      onClick={() => {
        void (async () => {
          const ok = await copyText(text);
          if (ok) setCopied(true);
        })();
      }}
    >
      <svg className="ui-tclc__copy-icon" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="2" />
        <path d="M10.5 3.75v-.25A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h.25" />
      </svg>
      <svg className="ui-tclc__copy-done" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength={1} />
      </svg>
    </Button>
  );
}

function CodeSection({ label, value, cap }: { label: string; value: unknown; cap: number }) {
  const { text, json } = toText(value);
  const pre = useRef<HTMLPreElement>(null);
  const [full, setFull] = useState(false);
  const [height, setHeight] = useState(0);

  // The natural height of the block decides whether it needs the cap and how far "Show all" opens.
  // Watching the content element keeps the height current when the text itself changes.
  useLayoutEffect(() => {
    const element = pre.current;
    const inner = element?.firstElementChild;
    if (!element || !inner) return undefined;
    const measure = () => setHeight(element.scrollHeight);
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  const capped = height > cap + 24;

  return (
    <div className="ui-tclc__section">
      <div className="ui-tclc__section-head">
        <span className="ui-tclc__label">{label}</span>
        <CopyButton text={text} label={label.toLowerCase()} />
      </div>
      <pre
        ref={pre}
        className="ui-tclc__code"
        data-capped={capped && !full ? "true" : undefined}
        data-scroll={capped && full && height > OPEN_MAX ? "true" : undefined}
        // Open, a very long block stops at a few screens and scrolls inside
        style={capped ? { maxHeight: full ? Math.min(height, OPEN_MAX) : cap } : undefined}
      >
        <code>{json ? highlight(text) : text}</code>
      </pre>
      {capped && (
        <Button
          unstyled
          type="button"
          className="ui-tclc__more"
          aria-expanded={full}
          onClick={() => setFull(!full)}
        >
          {full ? "Show less" : "Show all"}
        </Button>
      )}
    </div>
  );
}

function WrenchIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M10.2 2.4a3.5 3.5 0 0 0-4.3 4.6L2.6 10.3a1.4 1.4 0 0 0 2 2L7.9 9a3.5 3.5 0 0 0 4.6-4.3l-2 2-1.6-.4-.4-1.6 1.7-2.3Z" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg className="ui-tclc__chevron" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3.5 5.25 6 7.75l2.5-2.5" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg className="ui-tclc__spinner" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 2a6 6 0 0 1 6 6" />
    </svg>
  );
}

function OkIcon() {
  return (
    <svg className="ui-tclc__ok" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7" />
      <path d="M5.1 8.2 7.1 10.1 10.9 6" pathLength={1} />
    </svg>
  );
}

function ErrorIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? "ui-tclc__err"} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7" />
      <path d="M8 4.9v3.5M8 10.9v.1" />
    </svg>
  );
}

function RetryIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.75 8a5.25 5.25 0 1 0 1.6-3.77" />
      <path d="M2.5 2.5v2.75h2.75" />
    </svg>
  );
}

export function ToolCallCard({
  name,
  status,
  summary,
  icon,
  args,
  result,
  error,
  startedAt,
  duration,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  openOnError = true,
  onRetry,
  maxCodeHeight = 220,
  className,
}: ToolCallCardProps) {
  const id = useId();
  const auto = openProp === undefined && openOnError && status === "error";
  const [openState, setOpenState] = useState(defaultOpen || auto);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next);
    onOpenChange?.(next);
  };

  // Open on failure, close again on the next run – only while nobody toggled it by hand
  const [prevStatus, setPrevStatus] = useState(status);
  const [autoOpened, setAutoOpened] = useState(auto);
  if (status !== prevStatus) {
    setPrevStatus(status);
    if (openProp === undefined && openOnError) {
      if (status === "error" && !openState) {
        setOpenState(true);
        setAutoOpened(true);
      } else if (prevStatus === "error" && autoOpened) {
        setOpenState(false);
        setAutoOpened(false);
      }
    }
  }

  const measured = useStopwatch(status === "running", startedAt);
  const ms = status === "running" ? (measured ?? 0) : (duration ?? measured);

  const announce =
    status === "running"
      ? `${name} running`
      : status === "success"
        ? `${name} finished`
        : `${name} failed${error ? `: ${error}` : ""}`;

  return (
    <div
      className={cn("ui-tclc", className)}
      data-status={status}
      data-open={open ? "true" : undefined}
    >
      <span className="ui-tclc-sr" role="status" aria-live="polite">
        {announce}
      </span>

      <Button
        unstyled
        type="button"
        className="ui-tclc__head"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => {
          setAutoOpened(false);
          setOpen(!open);
        }}
      >
        <span className="ui-tclc__icon" aria-hidden="true">
          {icon ?? <WrenchIcon />}
        </span>
        <span className="ui-tclc__main">
          <code className="ui-tclc__name" title={name}>
            {name}
          </code>
          {summary != null && (
            <span
              className="ui-tclc__summary"
              dir="auto"
              title={typeof summary === "string" ? summary : undefined}
            >
              {summary}
            </span>
          )}
        </span>
        <span className="ui-tclc__status" key={status}>
          {status === "running" && <Spinner />}
          {status === "success" && <OkIcon />}
          {status === "error" && <ErrorIcon />}
          <span className="ui-tclc__time">
            {status === "error"
              ? "Failed"
              : ms != null
                ? formatElapsed(ms, status === "running")
                : null}
          </span>
        </span>
        <Chevron />
      </Button>

      <div className="ui-tclc__body" id={`${id}-body`} inert={!open}>
        <div className="ui-tclc__clip">
          <div className="ui-tclc__sections">
            {status === "error" && (
              <div className="ui-tclc__error">
                <ErrorIcon />
                <p className="ui-tclc__error-text" dir="auto">
                  {error ?? "The tool call failed."}
                </p>
                {onRetry && (
                  <Button unstyled type="button" className="ui-tclc__retry" onClick={onRetry}>
                    <RetryIcon />
                    Retry
                  </Button>
                )}
              </div>
            )}
            {args !== undefined && (
              <CodeSection label="Arguments" value={args} cap={maxCodeHeight} />
            )}
            {result !== undefined ? (
              <CodeSection label="Result" value={result} cap={maxCodeHeight} />
            ) : status === "running" ? (
              <div className="ui-tclc__section">
                <div className="ui-tclc__section-head">
                  <span className="ui-tclc__label">Result</span>
                </div>
                <p className="ui-tclc__pending">Waiting for result…</p>
              </div>
            ) : null}
            {args === undefined && result === undefined && status === "success" && (
              <p className="ui-tclc__pending">No arguments or result.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ToolCallGroup({
  children,
  label,
  runningLabel = "Using tools…",
  duration,
  defaultOpen = false,
  open,
  onOpenChange,
  className,
}: ToolCallGroupProps) {
  const id = useId();
  const [expanded, setExpanded] = useChange<boolean>(open, defaultOpen, onOpenChange);

  // Read the cards' props to summarise them in the header
  const cards = Children.toArray(children).filter(
    (child): child is ReactElement<Partial<ToolCallCardProps>> =>
      isValidElement<Partial<ToolCallCardProps>>(child),
  );
  const calls = cards.map((card) => card.props);
  const running = calls.some((call) => call.status === "running");
  const failed = calls.filter((call) => call.status === "error").length;

  // Counts from the earliest running card so the group never shows less than its cards
  const since = calls.reduce<number | undefined>(
    (min, call) =>
      call.status === "running" && call.startedAt != null && (min == null || call.startedAt < min)
        ? call.startedAt
        : min,
    undefined,
  );
  const measured = useStopwatch(running, since, true);
  const sum =
    calls.length > 0 && calls.every((call) => call.duration != null)
      ? calls.reduce((total, call) => total + (call.duration ?? 0), 0)
      : null;
  const ms = running ? measured : (duration ?? sum ?? measured);

  const count = `Used ${formatCount(calls.length)} ${calls.length === 1 ? "tool" : "tools"}`;
  const title = running ? runningLabel : (label ?? count);
  const icons = cards.slice(-3);

  return (
    <div
      className={cn("ui-tclc-group", className)}
      data-running={running ? "true" : undefined}
      data-open={expanded ? "true" : undefined}
    >
      <span className="ui-tclc-sr" role="status" aria-live="polite">
        {running ? runningLabel : `${count}${failed ? `, ${failed} failed` : ""}`}
      </span>

      <Button
        unstyled
        type="button"
        className="ui-tclc-group__head"
        aria-expanded={expanded}
        aria-controls={`${id}-list`}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="ui-tclc-group__stack" aria-hidden="true">
          {icons.map((card) => (
            <span className="ui-tclc__icon" key={card.key}>
              {card.props.icon ?? <WrenchIcon />}
            </span>
          ))}
        </span>
        <span className="ui-tclc-group__title" key={running ? "busy" : "done"}>
          <span
            className={running ? "ui-tclc-group__label ui-tclc__shine" : "ui-tclc-group__label"}
            data-text={title}
          >
            {title}
          </span>
          {!running && failed > 0 && (
            <span className="ui-tclc-group__failed">{`· ${failed} failed`}</span>
          )}
          {ms != null && (
            <span className="ui-tclc-group__time">{`· ${formatElapsed(ms, running)}`}</span>
          )}
        </span>
        <Chevron />
      </Button>

      <div className="ui-tclc__body" id={`${id}-list`} inert={!expanded}>
        <div className="ui-tclc__clip">
          <div className="ui-tclc-group__list">{children}</div>
        </div>
      </div>
    </div>
  );
}
