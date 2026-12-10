"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/comment-thread/comment-thread.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";

export interface ThreadAuthor {
  name: string;
  /** A rendered avatar node, an image URL, or nothing for initials */
  avatar?: ReactNode | string;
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
function useMorphHeight(target: RefObject<HTMLElement | null>): RefObject<HTMLDivElement | null> {
  const morph = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const wrapper = morph.current;
    const inner = target.current;
    if (!wrapper || !inner) return;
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
  }, [target]);
  return morph;
}

function Glyph({ d }: { d: string }): ReactNode {
  return (
    <svg viewBox="0 0 16 16" className="ui-ctc__glyph" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Avatar({ author }: { author: ThreadAuthor }): ReactNode {
  const [failed, setFailed] = useState(false);
  if (author.avatar && typeof author.avatar !== "string") {
    return <span className="ui-ctc__avatar">{author.avatar}</span>;
  }
  if (typeof author.avatar === "string" && !failed) {
    return (
      <img
        className="ui-ctc__avatar"
        src={author.avatar}
        alt=""
        width={20}
        height={20}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className="ui-ctc__avatar ui-ctc__avatar--initials" aria-hidden="true">
      {initialsOf(author.name)}
    </span>
  );
}

/** The round gradient mark the demo uses as an avatar node. */
export function AssistantAvatar(): ReactNode {
  const id = useId();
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
          <stop offset="0" stopColor="#5b9dff" />
          <stop offset="0.5" stopColor="#2f6bff" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="12" fill={`url(#${id}-fill)`} />
    </svg>
  );
}

export function CommentThread({
  title = "Comment",
  messages,
  currentUser,
  assistant,
  onReply,
  onClose,
  className,
}: CommentThreadProps): ReactNode {
  const [list, setList] = useState(messages);
  const [delayed] = useState(
    () =>
      new Set(messages.filter((message) => message.author.assistant).map((message) => message.id)),
  );
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);
  const morphRef = useMorphHeight(scrollRef);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [list.length, thinking]);

  const lockScroll = (locked: boolean): void => {
    const scroll = scrollRef.current;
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
    const text = draft.trim();
    if (!text || thinking) return;
    setDraft("");
    setNow(Date.now());
    lockScroll(true);
    setList((current) => [
      ...current,
      { id: `m-${Date.now()}`, author: currentUser, createdAt: Date.now(), text },
    ]);
    const reply = onReply?.(text);
    if (reply) {
      setThinking(true);
      try {
        const message = await reply;
        if (message) setList((current) => [...current, { ...message, createdAt: Date.now() }]);
      } finally {
        setThinking(false);
        setNow(Date.now());
      }
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void send();
  };

  return (
    <section className={cn("ui-ctc", className)} aria-label={title}>
      <header className="ui-ctc__head">
        <h3 className="ui-ctc__title" title={title} dir="auto">
          {title}
        </h3>
        <span className="ui-ctc__count">
          {`${numberFormat.format(list.length)} ${list.length === 1 ? "message" : "messages"}`}
        </span>
        {onClose ? (
          <Button
            unstyled
            type="button"
            className="ui-ctc__icon-btn"
            aria-label="Close comment"
            onClick={onClose}
          >
            <Glyph d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
          </Button>
        ) : null}
      </header>
      <div className="ui-ctc__morph" ref={morphRef}>
        <div className="ui-ctc__scroll" ref={scrollRef} aria-live="polite">
          {list.map((message) => {
            const expanded = open.has(message.id);
            const isEdit = /^\/edit\b/i.test(message.text.trim());
            return (
              <article
                className="ui-ctc__msg"
                data-delayed={delayed.has(message.id) || undefined}
                key={message.id}
              >
                <div className="ui-ctc__meta">
                  <Avatar author={message.author} />
                  <span className="ui-ctc__name" title={message.author.name} dir="auto">
                    {message.author.name}
                  </span>
                  <time
                    className="ui-ctc__time"
                    dateTime={new Date(message.createdAt).toISOString()}
                  >
                    {relativeTime(+message.createdAt, now)}
                  </time>
                </div>
                {message.text ? (
                  <p className="ui-ctc__text" dir="auto">
                    {isEdit ? (
                      <Fragment>
                        <span className="ui-ctc__command">/edit</span>{" "}
                        {message.text.trim().replace(/^\/edit\s*/i, "")}
                      </Fragment>
                    ) : (
                      message.text
                    )}
                  </p>
                ) : null}
                {message.status ? (
                  <div className="ui-ctc__status">
                    <Button
                      unstyled
                      type="button"
                      className="ui-ctc__status-btn"
                      aria-expanded={expanded}
                      disabled={!message.details?.length}
                      onClick={() => toggleDetails(message.id)}
                    >
                      <svg viewBox="0 0 16 16" className="ui-ctc__check" aria-hidden="true">
                        <path d="M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z" />
                      </svg>
                      <span className="ui-ctc__status-text" title={message.status} dir="auto">
                        {message.status}
                      </span>
                      {!!message.details?.length ? (
                        <span className="ui-ctc__chevron">
                          <Glyph d="m5 6.5 3 3 3-3" />
                        </span>
                      ) : null}
                    </Button>
                    {!!message.details?.length ? (
                      <div
                        className="ui-ctc__details"
                        data-open={expanded || undefined}
                        inert={!expanded}
                      >
                        <ul>
                          {message.details.map((detail, index) => (
                            <li
                              dir="auto"
                              style={{ "--i": index } as React.CSSProperties}
                              key={index}
                            >
                              {detail}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
          {thinking && assistant ? (
            <article className="ui-ctc__msg" aria-label={`${assistant.name} is thinking`}>
              <div className="ui-ctc__meta">
                <Avatar author={assistant} />
                <span className="ui-ctc__name">{assistant.name}</span>
              </div>
              <p className="ui-ctc__text">
                <span className="ui-ctc__thinking" data-text="Thinking…">
                  Thinking…
                </span>
              </p>
            </article>
          ) : null}
        </div>
      </div>
      <form className="ui-ctc__composer" onSubmit={submit}>
        <Input
          unstyled
          className="ui-ctc__input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={assistant ? `Reply, or ask @${assistant.name}…` : "Add comment…"}
          aria-label="Reply"
        />
        <Button
          unstyled
          type="submit"
          className="ui-ctc__send"
          aria-label="Send reply"
          disabled={!draft.trim() || thinking}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 12.5v-9M4.25 7.25 8 3.5l3.75 3.75" />
          </svg>
        </Button>
      </form>
    </section>
  );
}
