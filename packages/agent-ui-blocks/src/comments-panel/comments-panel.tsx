"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/comments-panel/comments-panel.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui/popover";

export interface CommentAuthor {
  name: string;
  /** An image URL; falls back to initials when missing or broken */
  avatar?: string;
}

export interface PanelComment {
  id: string;
  author: CommentAuthor;
  createdAt: number;
  text: string;
}

export type EditRunState = "idle" | "running" | "done";

export interface CommentsPanelProps {
  comments: PanelComment[];
  currentUser: CommentAuthor;
  title?: string;
  /** Runs an /edit comment; defaults to a short fake run */
  onRunEdit?: (comment: PanelComment) => Promise<unknown> | void;
  onAdd?: (comment: PanelComment) => void;
  onClose?: () => void;
  className?: string;
}

const ICONS = {
  close: "M4.5 4.5l7 7M11.5 4.5l-7 7",
  sort: "M2.5 4.5h11M4.5 8h7M6.5 11.5h3",
  check: "m3.5 8.5 3 3 6-7",
  resolve: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM5.5 8.2l1.7 1.7 3.3-3.8",
  checkSolid:
    "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z",
  play: "M5 3.6a.8.8 0 0 1 1.2-.7l6.3 3.9a1.4 1.4 0 0 1 0 2.4l-6.3 3.9a.8.8 0 0 1-1.2-.7V3.6Z",
  up: "M8 12.5v-9M4 7.5l4-4 4 4",
};

const TAB_LABELS = { all: "All", questions: "Questions", edits: "Edits" } as const;
type Filter = keyof typeof TAB_LABELS;

const numberFormat = new Intl.NumberFormat("en");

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

const isEdit = (comment: PanelComment): boolean => /^\/edit\b\s*\S/i.test(comment.text.trim());
const isQuestion = (comment: PanelComment): boolean =>
  !isEdit(comment) && comment.text.trim().endsWith("?");

/** Freezes the morph wrapper to the list's height so filtering doesn't jump. */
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

function Glyph({
  d,
  solid,
  className,
}: {
  d: string;
  solid?: boolean;
  className?: string;
}): ReactNode {
  return (
    <svg
      viewBox="0 0 16 16"
      className={cn("ui-cpc__glyph", className)}
      data-solid={solid || undefined}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function Avatar({ author }: { author: CommentAuthor }): ReactNode {
  const [failed, setFailed] = useState(false);
  const initials = author.name
    .trim()
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  if (author.avatar && !failed) {
    return (
      <img
        className="ui-cpc__avatar"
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
    <span className="ui-cpc__avatar ui-cpc__avatar--initials" aria-hidden="true">
      {initials}
    </span>
  );
}

export function CommentsPanel({
  comments,
  currentUser,
  title = "Comments",
  onRunEdit,
  onAdd,
  onClose,
  className,
}: CommentsPanelProps): ReactNode {
  const [list, setList] = useState(comments);
  const [filter, setFilter] = useState<Filter>("all");
  const [newestFirst, setNewestFirst] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [runs, setRuns] = useState<Record<string, EditRunState>>({});
  const [resolved, setResolved] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const listRef = useRef<HTMLUListElement>(null);
  const morphRef = useMorphHeight(listRef);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const open = list.filter((comment) => !resolved.has(comment.id));
  const pendingEdits = open.filter(
    (comment) => isEdit(comment) && runs[comment.id] !== "done",
  ).length;
  const counts = {
    all: open.length,
    questions: open.filter(isQuestion).length,
    edits: pendingEdits,
  };

  const visible = useMemo(
    () =>
      [
        ...list.filter(
          (comment) =>
            filter === "all" || (filter === "questions" ? isQuestion(comment) : isEdit(comment)),
        ),
      ].sort((left, right) => (+right.createdAt - +left.createdAt) * (newestFirst ? 1 : -1)),
    [list, filter, newestFirst],
  );

  const runEdit = async (comment: PanelComment): Promise<void> => {
    setRuns((current) => ({ ...current, [comment.id]: "running" }));
    try {
      await (onRunEdit ? onRunEdit(comment) : new Promise((resolve) => setTimeout(resolve, 1100)));
      setRuns((current) => ({ ...current, [comment.id]: "done" }));
    } catch {
      setRuns((current) => ({ ...current, [comment.id]: "idle" }));
    }
  };

  const add = (): void => {
    const text = draft.trim();
    if (!text) return;
    const comment: PanelComment = {
      id: `c-${Date.now()}`,
      author: currentUser,
      createdAt: Date.now(),
      text,
    };
    setList((current) => [comment, ...current]);
    setDraft("");
    setFilter("all");
    setNewestFirst(true);
    setNow(Date.now());
    onAdd?.(comment);
    requestAnimationFrame(() => listRef.current?.scrollTo({ top: 0, behavior: "smooth" }));
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    add();
  };

  const toggleResolve = (id: string): void => {
    setResolved((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section className={cn("ui-cpc", className)} aria-label={title}>
      <header className="ui-cpc__head">
        <h3 className="ui-cpc__title" title={title} dir="auto">
          {title}
        </h3>
        {onClose ? (
          <Button
            unstyled
            type="button"
            className="ui-cpc__icon-btn"
            aria-label={`Close ${title.toLowerCase()}`}
            onClick={onClose}
          >
            <Glyph d={ICONS.close} />
          </Button>
        ) : null}
      </header>
      <div className="ui-cpc__bar">
        <div className="ui-cpc__tabs" role="tablist" aria-label="Filter comments">
          {(["all", "questions", "edits"] as Filter[]).map((key) => (
            <Button
              unstyled
              type="button"
              role="tab"
              aria-selected={filter === key}
              className="ui-cpc__tab"
              onClick={() => setFilter(key)}
              key={key}
            >
              {TAB_LABELS[key]}
              {key === "edits" && counts.edits > 0 ? (
                <span className="ui-cpc__count" key={counts.edits}>
                  {numberFormat.format(counts.edits)}
                </span>
              ) : null}
            </Button>
          ))}
        </div>
        <div className="ui-cpc__sort">
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <Button
                unstyled
                type="button"
                className="ui-cpc__icon-btn"
                aria-label="Sort comments"
                aria-haspopup="menu"
              >
                <Glyph d={ICONS.sort} />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              unstyled
              inline
              render={<div />}
              className="ui-cpc__menu"
              role="menu"
              initialFocus=".ui-cpc__menu-item[aria-checked='true']"
            >
              {[
                { label: "Newest first", value: true },
                { label: "Oldest first", value: false },
              ].map((option) => (
                <Button
                  unstyled
                  type="button"
                  role="menuitemradio"
                  aria-checked={newestFirst === option.value}
                  className="ui-cpc__menu-item"
                  onClick={() => {
                    setNewestFirst(option.value);
                    setMenuOpen(false);
                  }}
                  key={option.label}
                >
                  {option.label}
                  {newestFirst === option.value ? (
                    <Glyph d={ICONS.check} className="ui-cpc__menu-check" />
                  ) : null}
                </Button>
              ))}
            </PopoverContent>
          </Popover>
        </div>
      </div>
      <div className="ui-cpc__morph" ref={morphRef}>
        <ul className="ui-cpc__list" ref={listRef} aria-live="polite">
          {visible.length === 0 ? (
            <li className="ui-cpc__empty">
              {filter === "questions"
                ? "No open questions."
                : filter === "edits"
                  ? "No edits to run."
                  : "No comments yet."}
            </li>
          ) : null}
          {visible.map((comment) => {
            const edit = isEdit(comment);
            const run = runs[comment.id] ?? "idle";
            const done = resolved.has(comment.id);
            return (
              <li className="ui-cpc__item" data-resolved={done || undefined} key={comment.id}>
                <div className="ui-cpc__meta">
                  <Avatar author={comment.author} />
                  <span className="ui-cpc__name" title={comment.author.name} dir="auto">
                    {comment.author.name}
                  </span>
                  <time
                    className="ui-cpc__time"
                    dateTime={new Date(comment.createdAt).toISOString()}
                  >
                    {relativeTime(+comment.createdAt, now)}
                  </time>
                  <Button
                    unstyled
                    type="button"
                    className="ui-cpc__resolve"
                    aria-pressed={done}
                    aria-label={done ? "Reopen comment" : "Resolve comment"}
                    title={done ? "Reopen" : "Resolve"}
                    onClick={() => toggleResolve(comment.id)}
                  >
                    <Glyph d={ICONS.resolve} />
                  </Button>
                </div>
                <p className="ui-cpc__text" dir="auto">
                  {edit ? (
                    <Fragment>
                      <span className="ui-cpc__command">/Edit</span>{" "}
                      {comment.text.trim().replace(/^\/edit\s*/i, "")}
                    </Fragment>
                  ) : (
                    comment.text
                  )}
                </p>
                {edit && !done ? (
                  <div className="ui-cpc__actions">
                    {run === "done" ? (
                      <Fragment>
                        <span className="ui-cpc__done" role="status">
                          <Glyph d={ICONS.checkSolid} solid />
                          Edit applied
                        </span>
                        <Button
                          unstyled
                          type="button"
                          className="ui-cpc__link"
                          onClick={() =>
                            setRuns((current) => ({ ...current, [comment.id]: "idle" }))
                          }
                        >
                          Undo
                        </Button>
                      </Fragment>
                    ) : (
                      <Button
                        unstyled
                        type="button"
                        className="ui-cpc__btn"
                        disabled={run === "running"}
                        onClick={() => void runEdit(comment)}
                      >
                        {run === "running" ? (
                          <Fragment>
                            <span className="ui-cpc__spinner" aria-hidden="true" />
                            <span className="ui-cpc__shimmer" data-text="Running…">
                              Running…
                            </span>
                          </Fragment>
                        ) : (
                          <Fragment>
                            <Glyph d={ICONS.play} solid />
                            Run edit
                          </Fragment>
                        )}
                      </Button>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      <form className="ui-cpc__composer" onSubmit={submit}>
        <Avatar author={currentUser} />
        <Input
          unstyled
          className="ui-cpc__input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a comment or /edit…"
          aria-label="Add a comment"
        />
        <Button
          unstyled
          type="submit"
          className="ui-cpc__send"
          aria-label="Send comment"
          disabled={!draft.trim()}
        >
          <Glyph d={ICONS.up} />
        </Button>
      </form>
    </section>
  );
}
