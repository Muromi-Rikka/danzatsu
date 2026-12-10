/* oxlint-disable jsx-a11y/click-events-have-key-events */

import {
  For,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-steering/agent-steering.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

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
  "stroke-width": 1.4,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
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

function SparkIcon(): JSX.Element {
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

function StepIcon(props: { status: "done" | "active" | "pending" }): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16">
      {props.status === "done" && (
        <>
          <circle cx="8" cy="8" r="6.5" fill="currentColor" />
          <path
            d="m5.4 8.2 1.8 1.8 3.4-3.7"
            fill="none"
            stroke="#fff"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </>
      )}
      {props.status === "active" && (
        <>
          <circle
            cx="8"
            cy="8"
            r="5.8"
            fill="none"
            stroke="currentColor"
            stroke-opacity="0.2"
            stroke-width="1.6"
          />
          <path
            d="M8 2.2a5.8 5.8 0 0 1 5.8 5.8"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          />
        </>
      )}
      {props.status === "pending" && (
        <circle
          cx="8"
          cy="8"
          r="5.8"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-dasharray="2 2.2"
        />
      )}
    </svg>
  );
}

function PauseIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="4.2" y="3.4" width="2.6" height="9.2" rx="0.9" fill="currentColor" />
      <rect x="9.2" y="3.4" width="2.6" height="9.2" rx="0.9" fill="currentColor" />
    </svg>
  );
}

function PlayIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M5 3.6v8.8c0 .6.6.9 1.1.6l6.6-4.4a.7.7 0 0 0 0-1.2L6.1 3c-.5-.3-1.1 0-1.1.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

function SendIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function NowIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6.9 1 2.6 6.6h3l-.5 4.4 4.3-5.6h-3L6.9 1Z" fill="currentColor" />
    </svg>
  );
}

function CloseIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="m3.4 3.4 5.2 5.2M8.6 3.4 3.4 8.6" {...ICON_STROKE} />
    </svg>
  );
}

function NoteIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M3 2.4v3.4c0 .9.7 1.6 1.6 1.6h4.6M7.6 5.6l1.8 1.8-1.8 1.8"
        {...ICON_STROKE}
        stroke-width={1.2}
      />
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="m2.8 6.2 2 2 4.4-4.6" {...ICON_STROKE} stroke-width={1.5} />
    </svg>
  );
}

export function AgentSteering(props: AgentSteeringProps): JSX.Element {
  const status = (): SteerStatus => (props.status === undefined ? "running" : props.status);
  const steps = (): SteerStep[] => (props.steps === undefined ? NO_STEPS : props.steps);
  const queue = (): SteerNote[] => (props.queue === undefined ? NO_QUEUE : props.queue);
  const open = (): boolean => status() !== "done";
  const compose = (): boolean => (props.compose === undefined ? true : props.compose);
  const placeholder = (): string =>
    props.placeholder === undefined ? "Steer the agent…" : props.placeholder;

  const [text, setText] = useChange<string>(
    () => props.draft,
    "",
    (next) => props.onDraftChange?.(next),
  );
  const [announcement, setAnnouncement] = createSignal("");
  let field: HTMLTextAreaElement | undefined;
  let card: HTMLDivElement | undefined;
  const nodes = new Map<string, HTMLElement>();
  const id = createUniqueId();
  const fieldId = `${id}-field`;
  const hintId = `${id}-hint`;
  const fallbackStart = Date.now();
  /* Props are live getters, so a call like `startedAt={Date.now()}` must be
     read once at render time instead of re-evaluated on every render read. */
  const origin = createMemo(() =>
    props.startedAt === undefined ? fallbackStart : timestamp(props.startedAt),
  );
  untrack(origin);
  const now = useNow(
    () => status() === "running",
    () => undefined,
    100,
  );
  const [activeStarts, setActiveStarts] = createSignal<Record<string, number>>({});

  const trimmed = (): string => text().trim();
  const doneCount = (): number => steps().filter((step) => step.status === "done").length;
  const shortcut = shortcutKey();

  // Motion: a note taken into the plan glides from the queue (620ms),
  // sibling rows follow (480ms) and the card height animates instead of jumping.
  const signature = createMemo(() =>
    JSON.stringify([
      steps().map((step) => [
        step.id,
        step.status,
        step.title,
        (step.notes ?? []).map((note) => note.id),
      ]),
      queue().map((note) => note.id),
    ]),
  );
  let layout: { signature: string; from: Map<string, DOMRect>; height: number } | null = null;
  let resizeDone: (() => void) | null = null;

  onSettled(() => () => resizeDone?.());

  /** Ease the card from its old height to its new one so queue open/close never jumps. */
  function resizeCard(node: HTMLElement, from: number, to: number): void {
    resizeDone?.();
    node.style.transition = "none";
    node.style.height = `${from}px`;
    node.getBoundingClientRect();
    node.style.transition = `height 480ms ${EASE}`;
    node.style.height = `${to}px`;
    let timer = 0;
    function finish(): void {
      window.clearTimeout(timer);
      node.removeEventListener("transitionend", onEnd);
      node.style.transition = "";
      node.style.height = "";
      resizeDone = null;
    }
    function onEnd(event: TransitionEvent): void {
      if (event.target === node && event.propertyName === "height") finish();
    }
    node.addEventListener("transitionend", onEnd);
    timer = window.setTimeout(finish, 600);
    resizeDone = finish;
  }

  createEffect(
    () => [signature(), steps(), queue()] as const,
    ([sig, _items]) => {
      const from = new Map<string, DOMRect>();
      for (const [key, node] of nodes) from.set(key, node.getBoundingClientRect());
      const height = card?.offsetHeight ?? 0;
      const previous = layout;
      layout = { signature: sig, from, height };
      if (!previous || previous.signature === sig || prefersReducedMotion()) return;

      if (card && previous.height) {
        const natural = card.offsetHeight;
        if (Math.abs(natural - previous.height) > 1) resizeCard(card, previous.height, natural);
      }

      for (const [key, node] of nodes) {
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
    },
  );

  const seenPicked = untrack(
    () =>
      new Set(
        steps().flatMap((step) =>
          (step.notes ?? []).filter((note) => note.picked).map((note) => note.id),
        ),
      ),
  );
  createEffect(
    () => [steps(), props.agent] as const,
    ([items, agent]) => {
      for (const step of items) {
        for (const note of step.notes ?? []) {
          if (!note.picked || seenPicked.has(note.id)) continue;
          seenPicked.add(note.id);
          setAnnouncement(() => `${agent ?? "The agent"} picked up: ${note.text}`);
        }
      }
    },
  );

  createEffect(
    () => [steps()] as const,
    ([items]) => {
      const missing = items.filter(
        (step) => step.status === "active" && step.startedAt === undefined,
      );
      if (missing.length === 0) return;
      const at = Date.now();
      // Step transitions come from props, so their clocks are seeded here.
      setActiveStarts((current) => {
        const additions = missing.filter((step) => current[step.id] === undefined);
        if (additions.length === 0) return current;
        const next = { ...current };
        for (const step of additions) next[step.id] = at;
        return next;
      });
    },
  );

  createEffect(
    () => [text()] as const,
    () => {
      if (!field) return;
      field.style.height = "0px";
      field.style.height = `${Math.min(field.scrollHeight, 60)}px`;
    },
  );

  function stepStart(step: SteerStep): number {
    if (step.startedAt !== undefined) return timestamp(step.startedAt);
    return activeStarts()[step.id] ?? now();
  }

  function stepTime(step: SteerStep): string {
    const state = step.status ?? "pending";
    if (state === "done") return step.duration === undefined ? "" : formatStepSpan(step.duration);
    if (state === "active" && status() === "running")
      return formatStepSpan(now() - stepStart(step));
    return "";
  }

  function register(key: string): (node: HTMLElement | undefined) => void {
    return (node) => {
      if (node) nodes.set(key, node);
      else nodes.delete(key);
    };
  }

  function send(interrupt: boolean): void {
    const value = trimmed();
    if (!value || !open()) return;
    if (interrupt) props.onInterrupt?.(value);
    else props.onQueue?.(value);
    setAnnouncement(() =>
      interrupt ? `Interrupting: ${value}` : `Queued for the next step: ${value}`,
    );
    setText("");
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send(event.metaKey || event.ctrlKey);
      return;
    }
    if (event.key === "Escape" && trimmed()) {
      event.stopPropagation();
      setText("");
    }
  }

  return (
    <div class={cn("ui-stc", props.className)} data-status={status()}>
      <div
        class="ui-stc__card"
        ref={(node) => {
          card = node;
        }}
      >
        <header class="ui-stc__head">
          <span class="ui-stc__spark">
            <SparkIcon />
          </span>
          <div class="ui-stc__heading">
            <span class="ui-stc__title" dir="auto" title={props.title}>
              {props.title}
            </span>
            <span class="ui-stc__sub">
              {props.agent !== undefined && (
                <>
                  <span class="ui-stc__agent" title={props.agent}>
                    {props.agent}
                  </span>
                  {steps().length > 0 && (
                    <span class="ui-stc__dot" aria-hidden="true">
                      ·
                    </span>
                  )}
                </>
              )}
              {steps().length > 0 && (
                <span class="ui-stc__count">
                  {status() === "done"
                    ? `${formatCount(steps().length)} ${steps().length === 1 ? "step" : "steps"}`
                    : `Step ${formatCount(Math.min(doneCount() + 1, steps().length))} of ${formatCount(steps().length)}`}
                </span>
              )}
            </span>
          </div>
          <span class="ui-stc__state" data-status={status()}>
            <span class="ui-stc__pulse" aria-hidden="true" />
            {status() === "done"
              ? `Done in ${formatClock(now() - origin())}`
              : status() === "paused"
                ? "Paused"
                : `Running · ${formatClock(now() - origin())}`}
          </span>
          {status() === "running" && props.onPause && (
            <Button
              unstyled
              type="button"
              class="ui-stc__icon-btn"
              aria-label="Pause the run"
              title="Pause"
              onClick={() => props.onPause?.()}
            >
              <PauseIcon />
            </Button>
          )}
          {status() === "paused" && props.onResume && (
            <Button
              unstyled
              type="button"
              class="ui-stc__icon-btn"
              aria-label="Resume the run"
              title="Resume"
              onClick={() => props.onResume?.()}
            >
              <PlayIcon />
            </Button>
          )}
        </header>

        {steps().length > 0 && (
          <ol class="ui-stc__plan" aria-label="Plan">
            <For each={steps()} keyed={(step) => step.id}>
              {(step) => {
                const state = (): "done" | "active" | "pending" => step().status ?? "pending";
                let key = "";
                let node: HTMLElement | undefined;
                onSettled(() => () => {
                  if (node && key) nodes.delete(key);
                });
                return (
                  <li
                    ref={(element) => {
                      node = element;
                      key = `step:${step().id}`;
                      nodes.set(key, element);
                    }}
                    class="ui-stc__step"
                    data-status={state()}
                    data-faded={
                      props.highlight && !props.highlight.includes(step().id) ? "" : undefined
                    }
                    aria-current={state() === "active" ? "step" : undefined}
                  >
                    <div class="ui-stc__step-row">
                      <span class="ui-stc__step-icon" data-status={state()} aria-hidden="true">
                        <StepIcon status={state()} />
                      </span>
                      <span class="ui-stc__step-title" dir="auto" title={step().title}>
                        {step().title}
                      </span>
                      <span class="ui-stc__step-time">{stepTime(step())}</span>
                    </div>
                    <For each={step().notes ?? []} keyed={(note) => note.id}>
                      {(note) => {
                        let noteKey = "";
                        let noteNode: HTMLElement | undefined;
                        onSettled(() => () => {
                          if (noteNode && noteKey) nodes.delete(noteKey);
                        });
                        return (
                          <div
                            ref={(element) => {
                              noteNode = element;
                              noteKey = `note:${note().id}`;
                              nodes.set(noteKey, element);
                            }}
                            class="ui-stc__note"
                            data-picked={note().picked}
                          >
                            <NoteIcon />
                            <span class="ui-stc__note-text" dir="auto">
                              {note().text}
                            </span>
                            {note().picked !== undefined && (
                              <span class="ui-stc__note-tag">
                                <CheckIcon />
                                {note().picked === "now" ? "Interrupted" : "Picked up"}
                              </span>
                            )}
                          </div>
                        );
                      }}
                    </For>
                  </li>
                );
              }}
            </For>
          </ol>
        )}

        {queue().length > 0 && (
          <div class="ui-stc__queue" ref={register("queue:box")}>
            <div class="ui-stc__label">
              Queued for the next step <span>{formatCount(queue().length)}</span>
            </div>
            <ul class="ui-stc__queued">
              <For each={queue()} keyed={(note) => note.id}>
                {(note) => {
                  let key = "";
                  let node: HTMLElement | undefined;
                  onSettled(() => () => {
                    if (node && key) nodes.delete(key);
                  });
                  return (
                    <li
                      ref={(element) => {
                        node = element;
                        key = `queued:${note().id}`;
                        nodes.set(key, element);
                      }}
                      class="ui-stc__chip"
                    >
                      <span class="ui-stc__chip-text" dir="auto">
                        {note().text}
                      </span>
                      {props.onInterrupt && open() && (
                        <Button
                          unstyled
                          type="button"
                          class="ui-stc__chip-btn"
                          title={`Apply now (${shortcut}↵)`}
                          onClick={() => props.onInterrupt?.(note().text, note().id)}
                        >
                          <NowIcon />
                          Now
                        </Button>
                      )}
                      {props.onRemove && (
                        <Button
                          unstyled
                          type="button"
                          class="ui-stc__chip-x"
                          aria-label={`Remove “${note().text}”`}
                          onClick={() => props.onRemove?.(note().id)}
                        >
                          <CloseIcon />
                        </Button>
                      )}
                    </li>
                  );
                }}
              </For>
            </ul>
          </div>
        )}

        {compose() && (
          <div
            class="ui-stc__compose"
            ref={register("compose:box")}
            data-disabled={open() ? undefined : ""}
          >
            {/* the wrapped textarea is the keyboard target */}
            <div
              class="ui-stc__field"
              onClick={(event) => {
                if (!(event.target instanceof Element && event.target.closest("button"))) {
                  field?.focus({ preventScroll: true });
                }
              }}
            >
              <Textarea
                unstyled
                ref={(node) => {
                  field = node;
                }}
                id={fieldId}
                rows={1}
                value={text()}
                disabled={!open()}
                placeholder={open() ? placeholder() : "The run has finished"}
                aria-label="Steer the agent"
                dir="auto"
                aria-describedby={hintId}
                onInput={(event) => setText(event.currentTarget.value)}
                onKeyDown={(event) => onKeyDown(event)}
              />
              <Button
                unstyled
                type="button"
                class="ui-stc__send"
                aria-label="Queue for the next step"
                disabled={!trimmed() || !open()}
                onClick={() => send(false)}
              >
                <SendIcon />
              </Button>
            </div>
            <div class="ui-stc__hint" id={hintId}>
              {open() ? (
                <>
                  <span>
                    <kbd>↵</kbd> next step
                  </span>
                  {props.onInterrupt && (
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
      <span class="ui-stc__sr" aria-live="polite">
        {announcement()}
      </span>
    </div>
  );
}
