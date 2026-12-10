/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/comment-thread/comment-thread.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";

export interface ThreadAuthor {
  name: string;
  /** A rendered avatar node, an image URL, or nothing for initials */
  avatar?: JSX.Element | string;
  /** Assistant authors get the delayed first reply and the thinking indicator */
  assistant?: boolean;
}

export interface ThreadMessage {
  id: string;
  author: ThreadAuthor;
  createdAt: number;
  text: string;
  /** A one-line result under the message, with the details list folded under it */
  status?: string;
  details?: string[];
}

export interface CommentThreadProps {
  title?: string;
  messages: ThreadMessage[];
  currentUser: ThreadAuthor;
  assistant?: ThreadAuthor;
  /** Called with the reply text; resolve with the assistant's message to append it */
  onReply?: (text: string) => ThreadMessage | void | Promise<ThreadMessage | void>;
  onClose?: () => void;
  className?: string;
}

const numberFormat = new Intl.NumberFormat("en");

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word).find((char) => /[\p{L}\p{N}]/u.test(char)))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function relativeTime(from: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - from) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.round(days / 30)}mo ago`;
  return `${Math.round(days / 365)}y ago`;
}

/** Freezes the morph wrapper to the conversation's height so a new reply doesn't jump. */
function useMorphHeight(target: () => HTMLElement | undefined): (element: HTMLDivElement) => void {
  let morph: HTMLDivElement | undefined;
  onSettled(() => {
    const wrapper = morph;
    const inner = target();
    if (!wrapper || !inner) return undefined;
    const sync = (): void => {
      wrapper.style.height = `${inner.offsetHeight}px`;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(inner);
    const frame = requestAnimationFrame(() => wrapper.setAttribute("data-smooth", ""));
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });
  return (element) => {
    morph = element;
  };
}

function Glyph(props: { d: string }): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" class="ui-ctc__glyph" aria-hidden="true">
      <path d={props.d} />
    </svg>
  );
}

function Avatar(props: { author: ThreadAuthor }): JSX.Element {
  const [failed, setFailed] = createSignal(false);
  return (
    <>
      {props.author.avatar && typeof props.author.avatar !== "string" ? (
        <span class="ui-ctc__avatar">{props.author.avatar}</span>
      ) : typeof props.author.avatar === "string" && !failed() ? (
        <img
          class="ui-ctc__avatar"
          src={props.author.avatar}
          alt=""
          width={20}
          height={20}
          loading="lazy"
          onError={() => setFailed(() => true)}
        />
      ) : (
        <span class="ui-ctc__avatar ui-ctc__avatar--initials" aria-hidden="true">
          {initialsOf(props.author.name)}
        </span>
      )}
    </>
  );
}

/** The round gradient mark the demo uses as an avatar node. */
export function AssistantAvatar(): JSX.Element {
  const id = createUniqueId();
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <defs>
        <linearGradient
          id={`${id}-fill`}
          x1="3"
          y1="3"
          x2="21"
          y2="21"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stop-color="#5b9dff" />
          <stop offset="0.5" stop-color="#2f6bff" />
          <stop offset="1" stop-color="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="12" fill={`url(#${id}-fill)`} />
    </svg>
  );
}

export function CommentThread(props: CommentThreadProps): JSX.Element {
  const [list, setList] = createSignal<ThreadMessage[]>(untrack(() => props.messages));
  const [delayed] = createSignal(
    untrack(
      () =>
        new Set(
          props.messages.filter((message) => message.author.assistant).map((message) => message.id),
        ),
    ),
  );
  const [open, setOpen] = createSignal<Set<string>>(new Set());
  const [draft, setDraft] = createSignal("");
  const [thinking, setThinking] = createSignal(false);
  const [now, setNow] = createSignal(Date.now());
  let scroll: HTMLDivElement | undefined;
  const morph = useMorphHeight(() => scroll ?? undefined);
  const title = (): string => props.title ?? "Comment";

  onSettled(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  });

  createEffect(
    () => [list().length, thinking()] as const,
    () => {
      const element = scroll;
      element?.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
      return undefined;
    },
  );

  const lockScroll = (locked: boolean): void => {
    if (scroll) scroll.style.maxHeight = locked ? `${scroll.offsetHeight}px` : "";
  };

  const toggleDetails = (id: string): void => {
    lockScroll(false);
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const send = async (): Promise<void> => {
    const text = draft().trim();
    if (!text || thinking()) return;
    setDraft(() => "");
    setNow(Date.now());
    lockScroll(true);
    setList((current) => [
      ...current,
      { id: `m-${Date.now()}`, author: props.currentUser, createdAt: Date.now(), text },
    ]);
    const reply = props.onReply?.(text);
    if (reply) {
      setThinking(() => true);
      try {
        const message = await reply;
        if (message) {
          setList((current) => [...current, { ...message, createdAt: Date.now() }]);
        }
      } finally {
        setThinking(() => false);
        setNow(Date.now());
      }
    }
  };

  return (
    <section class={cn("ui-ctc", props.className)} aria-label={title()}>
      <header class="ui-ctc__head">
        <h3 class="ui-ctc__title" title={title()} dir="auto">
          {title()}
        </h3>
        <span class="ui-ctc__count">
          {`${numberFormat.format(list().length)} ${list().length === 1 ? "message" : "messages"}`}
        </span>
        {props.onClose ? (
          <Button
            unstyled
            type="button"
            class="ui-ctc__icon-btn"
            aria-label="Close comment"
            onClick={() => props.onClose?.()}
          >
            <Glyph d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
          </Button>
        ) : null}
      </header>
      <div class="ui-ctc__morph" ref={morph}>
        <div
          class="ui-ctc__scroll"
          ref={(element) => {
            scroll = element;
          }}
          aria-live="polite"
        >
          <For each={list()} keyed={(message) => message.id}>
            {(message) => {
              const expanded = (): boolean => open().has(message().id);
              const isEdit = (): boolean => /^\/edit\b/i.test(message().text.trim());
              return (
                <article
                  class="ui-ctc__msg"
                  data-delayed={delayed().has(message().id) ? "true" : undefined}
                >
                  <div class="ui-ctc__meta">
                    <Avatar author={message().author} />
                    <span class="ui-ctc__name" title={message().author.name} dir="auto">
                      {message().author.name}
                    </span>
                    <time
                      class="ui-ctc__time"
                      datetime={new Date(message().createdAt).toISOString()}
                    >
                      {relativeTime(+message().createdAt, now())}
                    </time>
                  </div>
                  {message().text ? (
                    <p class="ui-ctc__text" dir="auto">
                      {isEdit() ? (
                        <>
                          <span class="ui-ctc__command">/edit</span>{" "}
                          {message()
                            .text.trim()
                            .replace(/^\/edit\s*/i, "")}
                        </>
                      ) : (
                        message().text
                      )}
                    </p>
                  ) : null}
                  {message().status ? (
                    <div class="ui-ctc__status">
                      <Button
                        unstyled
                        type="button"
                        class="ui-ctc__status-btn"
                        aria-expanded={expanded() ? "true" : "false"}
                        disabled={!message().details?.length}
                        onClick={() => toggleDetails(message().id)}
                      >
                        <svg viewBox="0 0 16 16" class="ui-ctc__check" aria-hidden="true">
                          <path d="M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z" />
                        </svg>
                        <span class="ui-ctc__status-text" title={message().status} dir="auto">
                          {message().status}
                        </span>
                        {message().details?.length ? (
                          <span class="ui-ctc__chevron">
                            <Glyph d="m5 6.5 3 3 3-3" />
                          </span>
                        ) : null}
                      </Button>
                      {message().details?.length ? (
                        <div
                          class="ui-ctc__details"
                          data-open={expanded() ? "true" : undefined}
                          inert={!expanded()}
                        >
                          <ul>
                            <For each={message().details}>
                              {(detail, index) => (
                                <li dir="auto" style={{ "--i": index() }}>
                                  {detail}
                                </li>
                              )}
                            </For>
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            }}
          </For>
          <Show when={thinking() && props.assistant}>
            {(_busy) => (
              <article class="ui-ctc__msg" aria-label={`${props.assistant?.name} is thinking`}>
                <div class="ui-ctc__meta">
                  <Avatar author={props.assistant as ThreadAuthor} />
                  <span class="ui-ctc__name">{props.assistant?.name}</span>
                </div>
                <p class="ui-ctc__text">
                  <span class="ui-ctc__thinking" data-text="Thinking…">
                    Thinking…
                  </span>
                </p>
              </article>
            )}
          </Show>
        </div>
      </div>
      <form
        class="ui-ctc__composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <Input
          unstyled
          class="ui-ctc__input"
          value={draft()}
          onInput={(event) => setDraft(() => event.currentTarget.value)}
          placeholder={props.assistant ? `Reply, or ask @${props.assistant.name}…` : "Add comment…"}
          aria-label="Reply"
        />
        <Button
          unstyled
          type="submit"
          class="ui-ctc__send"
          aria-label="Send reply"
          disabled={!draft().trim() || thinking()}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 12.5v-9M4.25 7.25 8 3.5l3.75 3.75" />
          </svg>
        </Button>
      </form>
    </section>
  );
}
