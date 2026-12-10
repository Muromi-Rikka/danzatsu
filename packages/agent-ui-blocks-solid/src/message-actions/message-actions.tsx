/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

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
import "@danzatsu/agent-ui-core/css/message-actions/message-actions.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";

export type MessageActionKey = "copy" | "regenerate" | "feedback" | "speak";
export type FeedbackKind = "up" | "down";

export interface MessageActionsProps {
  /** The message text – copied to the clipboard by Copy and used to time Read aloud */
  text?: string;
  /** Which actions to show, in this order */
  actions?: MessageActionKey[];
  /** All versions of the message, or just how many there are */
  versions?: number | string[];
  /** Controlled version, 0-based */
  version?: number;
  /** Starting version when uncontrolled */
  defaultVersion?: number;
  onVersionChange?: (index: number) => void;
  onCopy?: (text?: string) => void;
  onRegenerate?: () => void;
  /** Keeps the arrow spinning while a new version is written */
  regenerating?: boolean;
  onFeedback?: (kind: "up" | "down" | null, reason?: string) => void;
  /** Quick reasons in the feedback row; "Other" unfolds a text field */
  reasons?: string[];
  onSpeak?: (playing: boolean) => void;
  /** Controlled playing state – tie it to your speech player */
  speaking?: boolean;
  /** How long an uncontrolled read aloud plays, in ms */
  speakDuration?: number;
  /** Faded until the message (an ancestor with data-ui-message) is hovered or focused */
  quiet?: boolean;
  /** Accessible name of the bar */
  label?: string;
  className?: string;
}

export interface MessageTextProps {
  version: number;
  children: JSX.Element;
  className?: string;
}

const DEFAULT_ACTIONS: MessageActionKey[] = ["copy", "regenerate", "feedback", "speak"];
const DEFAULT_REASONS = ["Not accurate", "Too long", "Didn't follow instructions", "Other"];

const GLYPHS = {
  copy: "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z",
  check:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  tick: "M3.5 8.5 6.5 11.5 12.5 4.5",
  redo: "M13 8a5 5 0 1 1-1.46-3.54M13 2.5v2.5h-2.5",
  thumb:
    "M4.5 7v6.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.5Zm1 6.5h5.95a1.5 1.5 0 0 0 1.47-1.2l.86-4.3A1.5 1.5 0 0 0 12.31 6.2H9.5l.42-2.08A1.4 1.4 0 0 0 7.3 3.1L5.5 6.8v6.7Z",
  next: "M10.85 7.65a.5.5 0 0 1 0 .7L7.2 12a.5.5 0 0 1-.7-.7L9.79 8 6.5 4.7a.5.5 0 1 1 .7-.7l3.65 3.65Z",
  close: "m4.5 4.5 7 7m0-7-7 7",
};

function clampIndex(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface SwapProps {
  id: string;
  children: JSX.Element;
  class?: string;
}

/** Crossfading text: the old node blurs out while the new one is keyed in. */
function Swap(props: SwapProps): JSX.Element {
  const [out, setOut] = createSignal<{ id: string; node: JSX.Element } | null>(null);
  let last = untrack(() => ({ id: props.id, node: props.children }));

  createEffect(
    () => [props.id, props.children] as const,
    ([id, node]) => {
      if (id === last.id) {
        last = { id, node };
        return undefined;
      }
      const previous = last;
      last = { id, node };
      setOut(() => previous);
      return undefined;
    },
  );

  createEffect(
    () => out(),
    (current) => {
      if (!current) return undefined;
      const timer = window.setTimeout(() => setOut(() => null), 300);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <span class={cn("ui-mac__swap", props["class"])}>
      <Show when={out()} keyed>
        {(previous) => (
          <span class="ui-mac__swap-item" data-out="" aria-hidden="true">
            {previous.node}
          </span>
        )}
      </Show>
      <Show when={props.id} keyed>
        {(_current) => <span class="ui-mac__swap-item">{props.children}</span>}
      </Show>
    </span>
  );
}

/** The message text, crossfaded between versions while its height eases along. */
export function MessageText(props: MessageTextProps): JSX.Element {
  let inner: HTMLDivElement | undefined;
  const [height, setHeight] = createSignal<number | undefined>(undefined);

  onSettled(() => {
    const element = inner;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  });

  return (
    <div
      class={cn("ui-mac-text", props.className)}
      style={{ height: height() === undefined ? undefined : `${height()}px` }}
    >
      <div
        ref={(element) => {
          inner = element;
        }}
        class="ui-mac-text__inner"
        dir="auto"
      >
        <Swap id={String(props.version)} class="ui-mac-text__swap">
          {props.children}
        </Swap>
      </div>
    </div>
  );
}

function Glyph(props: { d: string; solid?: boolean }): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      class="ui-mac__glyph"
      data-solid={props.solid ? "true" : undefined}
      aria-hidden="true"
    >
      <path d={props.d} />
    </svg>
  );
}

function SpeakerIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" class="ui-mac__glyph" aria-hidden="true">
      <path
        class="ui-mac__fill"
        d="M7.4 3.2a.6.6 0 0 1 1 .46v8.68a.6.6 0 0 1-1 .46L4.6 10.5H3A1.5 1.5 0 0 1 1.5 9V7A1.5 1.5 0 0 1 3 5.5h1.6l2.8-2.3Z"
      />
      <path d="M10.6 6.2a2.6 2.6 0 0 1 0 3.6M12.4 4.4a5.2 5.2 0 0 1 0 7.2" />
    </svg>
  );
}

interface ItemProps {
  keyName: string;
  tip: string;
  labelText: string;
  pressed?: boolean;
  expanded?: boolean;
  controls?: string;
  flash?: boolean;
  onClick: () => void;
  refEl?: (element: HTMLButtonElement) => void;
  extra?: Record<string, string | undefined>;
  children: JSX.Element;
}

function Item(props: ItemProps): JSX.Element {
  return (
    <span class="ui-mac__item" data-flash={props.flash ? "" : undefined}>
      <Button
        unstyled
        ref={(element) => props.refEl?.(element)}
        type="button"
        class={`ui-mac__btn ui-mac__btn--${props.keyName}`}
        aria-label={props.labelText}
        aria-pressed={props.pressed === undefined ? undefined : props.pressed ? "true" : "false"}
        aria-expanded={props.expanded === undefined ? undefined : props.expanded ? "true" : "false"}
        aria-controls={props.controls}
        onClick={() => props.onClick()}
        {...props.extra}
      >
        {props.children}
      </Button>
      <span class="ui-mac__tip" aria-hidden="true">
        <Swap id={props.tip}>{props.tip}</Swap>
      </span>
    </span>
  );
}

export function MessageActions(props: MessageActionsProps): JSX.Element {
  const id = createUniqueId();
  const keys = createMemo((): MessageActionKey[] => {
    const list = Array.isArray(props.actions)
      ? [...new Set(props.actions)].filter((key) => DEFAULT_ACTIONS.includes(key))
      : DEFAULT_ACTIONS;
    return list as MessageActionKey[];
  });
  const count = createMemo(() => {
    const raw =
      typeof props.versions === "number"
        ? props.versions
        : Array.isArray(props.versions)
          ? props.versions.length
          : 1;
    return Math.max(1, clampIndex(raw, 1));
  });
  const [internal, setInternal] = createSignal(
    untrack(() =>
      Math.min(count() - 1, Math.max(0, clampIndex(props.defaultVersion, count() - 1))),
    ),
  );
  const [known, setKnown] = createSignal(untrack(count));
  const [vote, setVote] = createSignal<"up" | "down" | null>(null);
  const [open, setOpen] = createSignal(false);
  const [reason, setReason] = createSignal<string | null>(null);
  const [other, setOther] = createSignal("");
  const [sent, setSent] = createSignal(false);
  const [announce, setAnnounce] = createSignal("");
  const [copiedAt, setCopiedAt] = createSignal(0);
  const [spins, setSpins] = createSignal(0);
  const [playingSelf, setPlayingSelf] = createSignal(false);

  // A version added while uncontrolled jumps the switcher to it and drops the vote.
  createEffect(
    () => [count(), known()] as const,
    ([next, previous]) => {
      if (next === previous) return undefined;
      if (next > previous) {
        setInternal(() => next - 1);
        setVote(() => null);
        setOpen(() => false);
      }
      setKnown(() => next);
      return undefined;
    },
  );

  const current = (): number =>
    Math.min(count() - 1, Math.max(0, clampIndex(props.version, internal())));
  const reasons = (): string[] => props.reasons ?? DEFAULT_REASONS;
  const quiet = (): boolean => (props.quiet === undefined ? true : props.quiet);
  const regenerating = (): boolean =>
    props.regenerating === undefined ? false : props.regenerating;
  const playing = (): boolean => props.speaking ?? playingSelf();

  const say = (message: string): void => {
    setAnnounce((value) => (value === message ? `${message} ` : message));
  };

  createEffect(
    () => copiedAt(),
    (at) => {
      if (!at) return undefined;
      const timer = window.setTimeout(() => setCopiedAt(() => 0), 1600);
      return () => window.clearTimeout(timer);
    },
  );

  const copy = (): void => {
    try {
      if (props.text !== undefined) navigator.clipboard?.writeText(props.text).catch(() => {});
    } catch {
      // clipboard unavailable
    }
    props.onCopy?.(props.text);
    setCopiedAt(Date.now());
    say("Copied");
  };

  const regenerate = (): void => {
    setSpins((value) => value + 1);
    props.onRegenerate?.();
    say("Regenerating");
  };

  const good = (): void => {
    if (vote() === "up") {
      setVote(() => null);
      props.onFeedback?.(null);
      return;
    }
    setVote(() => "up");
    setOpen(() => false);
    props.onFeedback?.("up");
    say("Marked as good response");
  };

  const bad = (): void => {
    if (vote() === "down") {
      setVote(() => null);
      setOpen(() => false);
      props.onFeedback?.(null);
      return;
    }
    setVote(() => "down");
    setOpen(() => true);
    setSent(() => false);
    setReason(() => null);
    setOther(() => "");
    props.onFeedback?.("down");
    say("Marked as bad response. Tell us what went wrong below");
  };

  const send = (): void => {
    const picked = reason();
    if (!picked || sent()) return;
    props.onFeedback?.("down", picked === "Other" ? other().trim() || "Other" : picked);
    setSent(() => true);
    say("Thanks for the feedback");
  };

  createEffect(
    () => sent(),
    (isSent) => {
      if (!isSent) return undefined;
      const timer = window.setTimeout(() => setOpen(() => false), reducedMotion() ? 1200 : 1500);
      return () => window.clearTimeout(timer);
    },
  );

  let downButton: HTMLButtonElement | undefined;
  const closeFeedback = (): void => {
    setOpen(() => false);
    downButton?.focus();
  };

  const words = createMemo(() => (props.text ? props.text.trim().split(/\s+/).length : 0));
  const duration = createMemo(() =>
    props.speakDuration !== undefined && props.speakDuration > 0
      ? props.speakDuration
      : Math.max(2600, words() * 380),
  );

  createEffect(
    () => [playingSelf(), props.speaking, duration(), props.onSpeak] as const,
    ([self, speaking, ms, onSpeak]) => {
      if (speaking !== undefined || !self) return undefined;
      const timer = window.setTimeout(() => {
        setPlayingSelf(() => false);
        onSpeak?.(false);
        say("Finished reading");
      }, ms);
      return () => window.clearTimeout(timer);
    },
  );

  const toggleSpeak = (): void => {
    const next = !playing();
    if (props.speaking === undefined) setPlayingSelf(() => next);
    props.onSpeak?.(next);
    say(next ? "Reading aloud" : "Stopped reading");
  };

  const active = (): boolean => !!copiedAt() || open() || playing() || regenerating();

  const pick = (index: number): void => {
    const next = Math.min(count() - 1, Math.max(0, index));
    if (next === current()) return;
    if (props.version === undefined) setInternal(() => next);
    props.onVersionChange?.(next);
    say(`Version ${formatCount(next + 1)} of ${formatCount(count())}`);
  };

  const switcher = (
    <span class="ui-mac__versions" data-open={count() > 1 ? "" : undefined} inert={count() < 2}>
      <span class="ui-mac__versions-clip" role="group" aria-label="Versions">
        <Button
          unstyled
          type="button"
          class="ui-mac__step"
          data-dir="prev"
          aria-label="Previous version"
          disabled={current() === 0}
          onClick={() => pick(current() - 1)}
        >
          <Glyph d={GLYPHS.next} solid />
        </Button>
        <span
          class="ui-mac__count"
          aria-label={`Version ${formatCount(current() + 1)} of ${formatCount(count())}`}
        >
          <Swap id={String(current())} class="ui-mac__count-now">
            {formatCount(current() + 1)}
          </Swap>
          <span aria-hidden="true">/</span>
          <Swap id={String(count())}>{formatCount(count())}</Swap>
        </span>
        <Button
          unstyled
          type="button"
          class="ui-mac__step"
          data-dir="next"
          aria-label="Next version"
          disabled={current() >= count() - 1}
          onClick={() => pick(current() + 1)}
        >
          <Glyph d={GLYPHS.next} solid />
        </Button>
      </span>
    </span>
  );

  return (
    <div
      class={cn("ui-mac", props.className)}
      data-quiet={quiet() ? "" : undefined}
      data-active={active() ? "" : undefined}
    >
      <div class="ui-mac__bar" role="group" aria-label={props.label ?? "Message actions"}>
        <For each={keys()}>
          {(key) => {
            if (key === "copy") {
              return (
                <Item
                  keyName="copy"
                  tip={copiedAt() ? "Copied" : "Copy"}
                  labelText={copiedAt() ? "Copied" : "Copy message"}
                  onClick={copy}
                  flash={!!copiedAt()}
                  extra={{ "data-done": copiedAt() ? "" : undefined }}
                >
                  <span class="ui-mac__icon ui-mac__morph">
                    <span class="ui-mac__layer" data-on={copiedAt() ? undefined : ""}>
                      <Glyph d={GLYPHS.copy} solid />
                    </span>
                    <span
                      class="ui-mac__layer ui-mac__layer--check"
                      data-on={copiedAt() ? "" : undefined}
                    >
                      <Glyph d={GLYPHS.check} solid />
                    </span>
                  </span>
                </Item>
              );
            }
            if (key === "regenerate") {
              return (
                <span class="ui-mac__regen">
                  <Item
                    keyName="regenerate"
                    tip={regenerating() ? "Writing…" : "Regenerate"}
                    labelText="Regenerate response"
                    onClick={regenerate}
                    extra={{ "data-busy": regenerating() ? "" : undefined }}
                  >
                    <span class="ui-mac__icon">
                      <span class="ui-mac__spin" data-spin={spins() ? "" : undefined}>
                        <Glyph d={GLYPHS.redo} />
                      </span>
                    </span>
                  </Item>
                  {switcher}
                </span>
              );
            }
            if (key === "feedback") {
              return (
                <>
                  <Item
                    keyName="up"
                    tip={vote() === "up" ? "Thanks!" : "Good response"}
                    labelText="Good response"
                    pressed={vote() === "up"}
                    onClick={good}
                  >
                    <span class="ui-mac__icon ui-mac__thumb">
                      <Glyph d={GLYPHS.thumb} solid />
                    </span>
                  </Item>
                  <Item
                    keyName="down"
                    tip="Bad response"
                    labelText="Bad response"
                    pressed={vote() === "down"}
                    expanded={open()}
                    controls={`${id}-feedback`}
                    onClick={bad}
                    refEl={(element) => {
                      downButton = element;
                    }}
                  >
                    <span class="ui-mac__icon ui-mac__thumb">
                      <Glyph d={GLYPHS.thumb} solid />
                    </span>
                  </Item>
                </>
              );
            }
            return (
              <Item
                keyName="speak"
                tip={playing() ? "Stop" : "Read aloud"}
                labelText={playing() ? "Stop reading" : "Read aloud"}
                pressed={playing()}
                onClick={toggleSpeak}
              >
                <span class="ui-mac__icon ui-mac__morph">
                  <span class="ui-mac__layer" data-on={playing() ? undefined : ""}>
                    <SpeakerIcon />
                  </span>
                  <span class="ui-mac__layer ui-mac__eq" data-on={playing() ? "" : undefined}>
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                </span>
              </Item>
            );
          }}
        </For>
      </div>
      {keys().includes("feedback") ? (
        <div
          id={`${id}-feedback`}
          class="ui-mac__fold"
          data-open={open() ? "" : undefined}
          inert={!open()}
        >
          <div class="ui-mac__clip">
            <div
              class="ui-mac__panel"
              role="group"
              aria-labelledby={`${id}-ask`}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  closeFeedback();
                }
              }}
            >
              <div class="ui-mac__panel-head">
                <span id={`${id}-ask`} class="ui-mac__ask">
                  What went wrong?
                </span>
                <Button
                  unstyled
                  type="button"
                  class="ui-mac__close"
                  aria-label="Close feedback"
                  onClick={closeFeedback}
                >
                  <Glyph d={GLYPHS.close} />
                </Button>
              </div>
              <div class="ui-mac__chips">
                <For each={reasons()}>
                  {(entry) => (
                    <Button
                      unstyled
                      type="button"
                      class="ui-mac__chip"
                      aria-pressed={reason() === entry ? "true" : "false"}
                      disabled={sent()}
                      onClick={() => setReason(() => (reason() === entry ? null : entry))}
                      title={entry}
                      dir="auto"
                    >
                      {entry}
                    </Button>
                  )}
                </For>
                <Button
                  unstyled
                  type="button"
                  class="ui-mac__send"
                  data-sent={sent() ? "" : undefined}
                  disabled={!reason()}
                  aria-disabled={sent() ? "true" : undefined}
                  onClick={send}
                >
                  <Swap id={sent() ? "sent" : "send"}>
                    {sent() ? (
                      <>
                        <Glyph d={GLYPHS.tick} />
                        Thanks!
                      </>
                    ) : (
                      "Send"
                    )}
                  </Swap>
                </Button>
              </div>
              {reasons().includes("Other") ? (
                <div
                  class="ui-mac__fold"
                  data-open={reason() === "Other" && !sent() ? "" : undefined}
                  inert={reason() !== "Other" || sent()}
                >
                  <div class="ui-mac__clip">
                    <Input
                      unstyled
                      class="ui-mac__input"
                      value={other()}
                      placeholder="Tell us more (optional)"
                      dir="auto"
                      aria-label="What went wrong, in your words"
                      onInput={(event) => setOther(() => event.currentTarget.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") send();
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      <span class="ui-mac__sr" aria-live="polite">
        {announce()}
      </span>
    </div>
  );
}
