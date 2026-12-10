"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-steering/agent-steering.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Textarea } from "@danzatsu/agent-ui/textarea";

export type SteerStatus = "running" | "paused" | "done";

export type SteerPick = "next" | "now";

export interface SteerNote {
  id: string;
  text: string;
  picked?: SteerPick;
}

export interface SteerStep {
  id: string;
  title: string;
  status?: "done" | "active" | "pending";
  duration?: number;
  startedAt?: number;
  notes?: SteerNote[];
}

export interface AgentSteeringProps {
  title?: string;
  agent?: string;
  steps?: SteerStep[];
  queue?: SteerNote[];
  status?: SteerStatus;
  startedAt?: number | Date;
  onQueue?: (text: string) => void;
  onInterrupt?: (text: string, queuedId?: string) => void;
  onRemove?: (id: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  draft?: string;
  onDraftChange?: (text: string) => void;
  placeholder?: string;
  /** Steps to keep in focus; every other step fades. */
  highlight?: string[];
  /** Set to false to hide the note field, e.g. when the page shows its own composer. */
  compose?: boolean;
  className?: string;
}

const NO_STEPS: SteerStep[] = [];
const NO_QUEUE: SteerNote[] = [];

const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

const ICON_STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function timestamp(value: number | Date): number {
  return typeof value === "number" ? value : value.getTime();
}

/** The header clock floors seconds. */
function formatClock(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** The step span keeps tenths for everything under a minute. */
function formatStepSpan(ms: number): string {
  if (!Number.isFinite(ms)) return "";
  if (ms < 60_000) return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
  return formatClock(ms);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function shortcutKey(): string {
  if (typeof navigator === "undefined") return "Ctrl";
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";
}

function SparkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      />
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function StepIcon({ status }: { status: "done" | "active" | "pending" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16">
      {status === "done" && (
        <>
          <circle cx="8" cy="8" r="6.5" fill="currentColor" />
          <path
            d="m5.4 8.2 1.8 1.8 3.4-3.7"
            fill="none"
            stroke="#fff"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {status === "active" && (
        <>
          <circle
            cx="8"
            cy="8"
            r="5.8"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth="1.6"
          />
          <path
            d="M8 2.2a5.8 5.8 0 0 1 5.8 5.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
      {status === "pending" && (
        <circle
          cx="8"
          cy="8"
          r="5.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="2 2.2"
        />
      )}
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="4.2" y="3.4" width="2.6" height="9.2" rx="0.9" fill="currentColor" />
      <rect x="9.2" y="3.4" width="2.6" height="9.2" rx="0.9" fill="currentColor" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M5 3.6v8.8c0 .6.6.9 1.1.6l6.6-4.4a.7.7 0 0 0 0-1.2L6.1 3c-.5-.3-1.1 0-1.1.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NowIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6.9 1 2.6 6.6h3l-.5 4.4 4.3-5.6h-3L6.9 1Z" fill="currentColor" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="m3.4 3.4 5.2 5.2M8.6 3.4 3.4 8.6" {...ICON_STROKE} />
    </svg>
  );
}

function NoteIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M3 2.4v3.4c0 .9.7 1.6 1.6 1.6h4.6M7.6 5.6l1.8 1.8-1.8 1.8"
        {...ICON_STROKE}
        strokeWidth={1.2}
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="m2.8 6.2 2 2 4.4-4.6" {...ICON_STROKE} strokeWidth={1.5} />
    </svg>
  );
}

export function AgentSteering({
  title,
  agent,
  steps = NO_STEPS,
  queue = NO_QUEUE,
  status = "running",
  startedAt,
  onQueue,
  onInterrupt,
  onRemove,
  onPause,
  onResume,
  draft,
  onDraftChange,
  placeholder = "Steer the agent…",
  highlight,
  compose = true,
  className,
}: AgentSteeringProps) {
  const [text, setText] = useChange<string>(draft, "", onDraftChange);
  const [announcement, setAnnouncement] = useState("");
  const field = useRef<HTMLTextAreaElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const id = useId();
  const fieldId = `${id}-field`;
  const hintId = `${id}-hint`;
  const now = useNow(status === "running", undefined, 100);
  const open = status !== "done";
  const [fallbackStart] = useState(() => Date.now());
  const origin = startedAt === undefined ? fallbackStart : timestamp(startedAt);
  const [activeStarts, setActiveStarts] = useState<Record<string, number>>({});

  const trimmed = text.trim();
  const doneCount = steps.filter((step) => step.status === "done").length;
  const shortcut = shortcutKey();

  // Motion: a note taken into the plan glides from the queue (620ms),
  // sibling rows follow (480ms) and the card height animates instead of jumping.
  const signature = JSON.stringify([
    steps.map((step) => [step.id, step.status, step.title, (step.notes ?? []).map((n) => n.id)]),
    queue.map((note) => note.id),
  ]);
  const layout = useRef<{ signature: string; from: Map<string, DOMRect>; height: number } | null>(
    null,
  );
  const resizeDone = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      resizeDone.current?.();
    },
    [],
  );

  /** Ease the card from its old height to its new one so queue open/close never jumps. */
  function resizeCard(node: HTMLElement, from: number, to: number) {
    resizeDone.current?.();
    node.style.transition = "none";
    node.style.height = `${from}px`;
    node.getBoundingClientRect();
    node.style.transition = `height 480ms ${EASE}`;
    node.style.height = `${to}px`;
    let timer = 0;
    function finish() {
      window.clearTimeout(timer);
      node.removeEventListener("transitionend", onEnd);
      node.style.transition = "";
      node.style.height = "";
      resizeDone.current = null;
    }
    function onEnd(event: TransitionEvent) {
      if (event.target === node && event.propertyName === "height") finish();
    }
    node.addEventListener("transitionend", onEnd);
    timer = window.setTimeout(finish, 600);
    resizeDone.current = finish;
  }

  useLayoutEffect(() => {
    const from = new Map<string, DOMRect>();
    for (const [key, node] of nodes.current) from.set(key, node.getBoundingClientRect());
    const height = card.current?.offsetHeight ?? 0;
    const previous = layout.current;
    layout.current = { signature, from, height };
    if (!previous || previous.signature === signature || prefersReducedMotion()) return;

    const cardNode = card.current;
    if (cardNode && previous.height) {
      const natural = cardNode.offsetHeight;
      if (Math.abs(natural - previous.height) > 1) resizeCard(cardNode, previous.height, natural);
    }

    for (const [key, node] of nodes.current) {
      const noteId = key.slice(key.indexOf(":") + 1);
      const prior =
        previous.from.get(key) ??
        (key.startsWith("note:") ? previous.from.get(`queued:${noteId}`) : undefined);
      const current = node.getBoundingClientRect();
      if (typeof node.animate !== "function") continue;
      if (prior === undefined) {
        node.animate(
          [
            { opacity: 0, transform: "translateY(6px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 360, easing: EASE },
        );
        continue;
      }
      const dx = prior.left - current.left;
      const dy = prior.top - current.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const fresh = !previous.from.has(key);
      node.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, zIndex: "2" },
          { transform: "none", zIndex: "2" },
        ],
        { duration: fresh ? 620 : 480, easing: EASE },
      );
      if (fresh) node.setAttribute("data-landed", "");
    }
  });

  const seenPicked = useRef(
    new Set(
      steps.flatMap((step) =>
        (step.notes ?? []).filter((note) => note.picked).map((note) => note.id),
      ),
    ),
  );
  useEffect(() => {
    for (const step of steps) {
      for (const note of step.notes ?? []) {
        if (!note.picked || seenPicked.current.has(note.id)) continue;
        seenPicked.current.add(note.id);
        setAnnouncement(`${agent ?? "The agent"} picked up: ${note.text}`);
      }
    }
  }, [steps, agent]);

  useEffect(() => {
    const missing = steps.filter(
      (step) => step.status === "active" && step.startedAt === undefined,
    );
    if (missing.length === 0) return;
    const at = Date.now();
    // eslint-disable-next-line react/set-state-in-effect -- step transitions come from props, so their clocks are seeded here
    setActiveStarts((current) => {
      const additions = missing.filter((step) => current[step.id] === undefined);
      if (additions.length === 0) return current;
      const next = { ...current };
      for (const step of additions) next[step.id] = at;
      return next;
    });
  }, [steps]);

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 60)}px`;
    // The height comes from the DOM; the draft only decides when to re-measure.
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [text]);

  function stepStart(step: SteerStep): number {
    if (step.startedAt !== undefined) return timestamp(step.startedAt);
    return activeStarts[step.id] ?? now;
  }

  function stepTime(step: SteerStep): string {
    const state = step.status ?? "pending";
    if (state === "done") return step.duration === undefined ? "" : formatStepSpan(step.duration);
    if (state === "active" && status === "running") return formatStepSpan(now - stepStart(step));
    return "";
  }

  function setNode(key: string) {
    return (node: HTMLElement | null) => {
      if (node) nodes.current.set(key, node);
      else nodes.current.delete(key);
    };
  }

  function send(interrupt: boolean) {
    if (!trimmed || !open) return;
    if (interrupt) onInterrupt?.(trimmed);
    else onQueue?.(trimmed);
    setAnnouncement(
      interrupt ? `Interrupting: ${trimmed}` : `Queued for the next step: ${trimmed}`,
    );
    setText("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(event.metaKey || event.ctrlKey);
      return;
    }
    if (event.key === "Escape" && trimmed) {
      event.stopPropagation();
      setText("");
    }
  }

  const clock = formatClock(now - origin);
  const stateText =
    status === "done" ? `Done in ${clock}` : status === "paused" ? "Paused" : `Running · ${clock}`;
  const countText =
    status === "done"
      ? `${formatCount(steps.length)} ${steps.length === 1 ? "step" : "steps"}`
      : `Step ${formatCount(Math.min(doneCount + 1, steps.length))} of ${formatCount(steps.length)}`;

  return (
    <div className={cn("ui-stc", className)} data-status={status}>
      <div className="ui-stc__card" ref={card}>
        <header className="ui-stc__head">
          <span className="ui-stc__spark">
            <SparkIcon />
          </span>
          <div className="ui-stc__heading">
            <span className="ui-stc__title" dir="auto" title={title}>
              {title}
            </span>
            <span className="ui-stc__sub">
              {agent !== undefined && (
                <>
                  <span className="ui-stc__agent" title={agent}>
                    {agent}
                  </span>
                  {steps.length > 0 && (
                    <span className="ui-stc__dot" aria-hidden="true">
                      ·
                    </span>
                  )}
                </>
              )}
              {steps.length > 0 && <span className="ui-stc__count">{countText}</span>}
            </span>
          </div>
          <span className="ui-stc__state" data-status={status}>
            <span className="ui-stc__pulse" aria-hidden="true" />
            {stateText}
          </span>
          {status === "running" && onPause && (
            <Button
              unstyled
              type="button"
              className="ui-stc__icon-btn"
              aria-label="Pause the run"
              title="Pause"
              onClick={onPause}
            >
              <PauseIcon />
            </Button>
          )}
          {status === "paused" && onResume && (
            <Button
              unstyled
              type="button"
              className="ui-stc__icon-btn"
              aria-label="Resume the run"
              title="Resume"
              onClick={onResume}
            >
              <PlayIcon />
            </Button>
          )}
        </header>

        {steps.length > 0 && (
          <ol className="ui-stc__plan" aria-label="Plan">
            {steps.map((step) => {
              const state = step.status ?? "pending";
              return (
                <li
                  key={step.id}
                  ref={setNode(`step:${step.id}`)}
                  className="ui-stc__step"
                  data-status={state}
                  data-faded={highlight && !highlight.includes(step.id) ? "" : undefined}
                  aria-current={state === "active" ? "step" : undefined}
                >
                  <div className="ui-stc__step-row">
                    <span className="ui-stc__step-icon" data-status={state} aria-hidden="true">
                      <StepIcon status={state} />
                    </span>
                    <span className="ui-stc__step-title" dir="auto" title={step.title}>
                      {step.title}
                    </span>
                    <span className="ui-stc__step-time">{stepTime(step)}</span>
                  </div>
                  {(step.notes ?? []).map((note) => (
                    <div
                      key={note.id}
                      ref={setNode(`note:${note.id}`)}
                      className="ui-stc__note"
                      data-picked={note.picked}
                    >
                      <NoteIcon />
                      <span className="ui-stc__note-text" dir="auto">
                        {note.text}
                      </span>
                      {note.picked !== undefined && (
                        <span className="ui-stc__note-tag">
                          <CheckIcon />
                          {note.picked === "now" ? "Interrupted" : "Picked up"}
                        </span>
                      )}
                    </div>
                  ))}
                </li>
              );
            })}
          </ol>
        )}

        {queue.length > 0 && (
          <div className="ui-stc__queue" ref={setNode("queue:box")}>
            <div className="ui-stc__label">
              Queued for the next step <span>{formatCount(queue.length)}</span>
            </div>
            <ul className="ui-stc__queued">
              {queue.map((note) => (
                <li key={note.id} ref={setNode(`queued:${note.id}`)} className="ui-stc__chip">
                  <span className="ui-stc__chip-text" dir="auto">
                    {note.text}
                  </span>
                  {onInterrupt && open && (
                    <Button
                      unstyled
                      type="button"
                      className="ui-stc__chip-btn"
                      title={`Apply now (${shortcut}↵)`}
                      onClick={() => onInterrupt(note.text, note.id)}
                    >
                      <NowIcon />
                      Now
                    </Button>
                  )}
                  {onRemove && (
                    <Button
                      unstyled
                      type="button"
                      className="ui-stc__chip-x"
                      aria-label={`Remove “${note.text}”`}
                      onClick={() => onRemove(note.id)}
                    >
                      <CloseIcon />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {compose && (
          <div
            className="ui-stc__compose"
            ref={setNode("compose:box")}
            data-disabled={open ? undefined : ""}
          >
            {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events -- the wrapped textarea is the keyboard target */}
            <div
              className="ui-stc__field"
              onClick={(event) => {
                if (!(event.target instanceof Element && event.target.closest("button"))) {
                  field.current?.focus({ preventScroll: true });
                }
              }}
            >
              <Textarea
                unstyled
                ref={field}
                id={fieldId}
                rows={1}
                value={text}
                disabled={!open}
                placeholder={open ? placeholder : "The run has finished"}
                aria-label="Steer the agent"
                dir="auto"
                aria-describedby={hintId}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={onKeyDown}
              />
              <Button
                unstyled
                type="button"
                className="ui-stc__send"
                aria-label="Queue for the next step"
                disabled={!trimmed || !open}
                onClick={() => send(false)}
              >
                <SendIcon />
              </Button>
            </div>
            <div className="ui-stc__hint" id={hintId}>
              {open ? (
                <>
                  <span>
                    <kbd>↵</kbd> next step
                  </span>
                  {onInterrupt && (
                    <span>
                      <kbd>{shortcut}</kbd>
                      <kbd>↵</kbd> interrupt now
                    </span>
                  )}
                </>
              ) : (
                <span>Notes still in the queue were not used</span>
              )}
            </div>
          </div>
        )}
      </div>
      <span className="ui-stc__sr" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
