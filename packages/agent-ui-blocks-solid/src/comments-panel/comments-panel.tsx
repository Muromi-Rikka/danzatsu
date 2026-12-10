/* oxlint-disable jsx-a11y/control-has-associated-label unicorn/no-array-sort unicorn/no-useless-spread typescript/no-unsafe-type-assertion typescript/no-unnecessary-type-conversion -- the run-edit button's label is its conditional text, matching the React package */

import { For, Show, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/comments-panel/comments-panel.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui-solid/popover";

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

const TAB_KEYS: Filter[] = ["all", "questions", "edits"];

const SORT_OPTIONS: Array<{ label: string; value: boolean }> = [
  { label: "Newest first", value: true },
  { label: "Oldest first", value: false },
];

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

/** The short fake run a panel does without an onRunEdit handler. */
function fakeRun(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, 1100);
  return promise;
}

/** Freezes the morph wrapper to the list's height so filtering doesn't jump. */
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

function Glyph(props: { d: string; solid?: boolean; className?: string }): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      class={cn("ui-cpc__glyph", props.className)}
      data-solid={props.solid ? "true" : undefined}
      aria-hidden="true"
    >
      <path d={props.d} />
    </svg>
  );
}

function Avatar(props: { author: CommentAuthor }): JSX.Element {
  const [failed, setFailed] = createSignal(false);
  const initials = (): string =>
    props.author.name
      .trim()
      .split(/\s+/)
      .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  return (
    <Show
      when={props.author.avatar && !failed()}
      fallback={
        <span class="ui-cpc__avatar ui-cpc__avatar--initials" aria-hidden="true">
          {initials()}
        </span>
      }
    >
      <img
        class="ui-cpc__avatar"
        src={props.author.avatar}
        alt=""
        width={20}
        height={20}
        loading="lazy"
        onError={() => setFailed(() => true)}
      />
    </Show>
  );
}

export function CommentsPanel(props: CommentsPanelProps): JSX.Element {
  const [list, setList] = createSignal<PanelComment[]>(untrack(() => props.comments));
  const [filter, setFilter] = createSignal<Filter>("all");
  const [newestFirst, setNewestFirst] = createSignal(true);
  const [menuOpen, setMenuOpen] = createSignal(false);
  const [runs, setRuns] = createSignal<Record<string, EditRunState>>({});
  const [resolved, setResolved] = createSignal<Set<string>>(new Set());
  const [draft, setDraft] = createSignal("");
  const [now, setNow] = createSignal(Date.now());
  let listEl: HTMLUListElement | undefined;
  const morph = useMorphHeight(() => listEl);
  const title = (): string => props.title ?? "Comments";

  onSettled(() => {
    const timer = window.setInterval(() => setNow(() => Date.now()), 30000);
    return () => window.clearInterval(timer);
  });

  const open = (): PanelComment[] => list().filter((comment) => !resolved().has(comment.id));
  const pendingEdits = (): number =>
    open().filter((comment) => isEdit(comment) && runs()[comment.id] !== "done").length;
  const counts = (): Record<Filter, number> => ({
    all: open().length,
    questions: open().filter(isQuestion).length,
    edits: pendingEdits(),
  });

  const visible = createMemo(() =>
    [
      ...list().filter(
        (comment) =>
          filter() === "all" || (filter() === "questions" ? isQuestion(comment) : isEdit(comment)),
      ),
    ].sort((left, right) => (+right.createdAt - +left.createdAt) * (newestFirst() ? 1 : -1)),
  );

  const runEdit = async (comment: PanelComment): Promise<void> => {
    setRuns((current) => ({ ...current, [comment.id]: "running" }));
    try {
      const pending = props.onRunEdit ? props.onRunEdit(comment) : fakeRun();
      await pending;
      setRuns((current) => ({ ...current, [comment.id]: "done" }));
    } catch {
      setRuns((current) => ({ ...current, [comment.id]: "idle" }));
    }
  };

  const add = (): void => {
    const text = draft().trim();
    if (!text) return;
    const comment: PanelComment = {
      id: `c-${Date.now()}`,
      author: props.currentUser,
      createdAt: Date.now(),
      text,
    };
    setList((current) => [comment, ...current]);
    setDraft(() => "");
    setFilter(() => "all");
    setNewestFirst(() => true);
    setNow(() => Date.now());
    props.onAdd?.(comment);
    requestAnimationFrame(() => listEl?.scrollTo({ top: 0, behavior: "smooth" }));
  };

  const submit = (event: SubmitEvent & { currentTarget: HTMLFormElement }): void => {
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
    <section class={cn("ui-cpc", props.className)} aria-label={title()}>
      <header class="ui-cpc__head">
        <h3 class="ui-cpc__title" title={title()} dir="auto">
          {title()}
        </h3>
        <Show when={props.onClose}>
          <Button
            unstyled
            type="button"
            class="ui-cpc__icon-btn"
            aria-label={`Close ${title().toLowerCase()}`}
            onClick={() => props.onClose?.()}
          >
            <Glyph d={ICONS.close} />
          </Button>
        </Show>
      </header>
      <div class="ui-cpc__bar">
        <div class="ui-cpc__tabs" role="tablist" aria-label="Filter comments">
          <For each={TAB_KEYS}>
            {(key) => (
              <Button
                unstyled
                type="button"
                role="tab"
                aria-selected={filter() === key ? "true" : "false"}
                class="ui-cpc__tab"
                onClick={() => setFilter(() => key)}
              >
                {TAB_LABELS[key]}
                <Show when={key === "edits" && counts().edits > 0}>
                  <Show when={counts().edits} keyed>
                    {(count) => <span class="ui-cpc__count">{numberFormat.format(count)}</span>}
                  </Show>
                </Show>
              </Button>
            )}
          </For>
        </div>
        <div class="ui-cpc__sort">
          <Popover open={menuOpen()} onOpenChange={(open) => setMenuOpen(() => open)}>
            <PopoverTrigger
              render={(triggerProps) => (
                <Button
                  {...triggerProps}
                  unstyled
                  type="button"
                  class={cn(triggerProps.class, "ui-cpc__icon-btn")}
                  aria-label="Sort comments"
                  aria-haspopup="menu"
                >
                  <Glyph d={ICONS.sort} />
                </Button>
              )}
            />
            <PopoverContent
              unstyled
              inline
              class="ui-cpc__menu"
              role="menu"
              initialFocus=".ui-cpc__menu-item[aria-checked='true']"
            >
              <For each={SORT_OPTIONS}>
                {(option) => (
                  <Button
                    unstyled
                    type="button"
                    role="menuitemradio"
                    aria-checked={newestFirst() === option.value ? "true" : "false"}
                    class="ui-cpc__menu-item"
                    onClick={() => {
                      setNewestFirst(() => option.value);
                      setMenuOpen(() => false);
                    }}
                  >
                    {option.label}
                    <Show when={newestFirst() === option.value}>
                      <Glyph d={ICONS.check} className="ui-cpc__menu-check" />
                    </Show>
                  </Button>
                )}
              </For>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      <div class="ui-cpc__morph" ref={morph}>
        <ul
          class="ui-cpc__list"
          ref={(element) => {
            listEl = element;
          }}
          aria-live="polite"
        >
          <Show when={visible().length === 0}>
            <li class="ui-cpc__empty">
              {filter() === "questions"
                ? "No open questions."
                : filter() === "edits"
                  ? "No edits to run."
                  : "No comments yet."}
            </li>
          </Show>
          <For each={visible()} keyed={(comment) => comment.id}>
            {(comment) => {
              const edit = (): boolean => isEdit(comment());
              const run = (): EditRunState => runs()[comment().id] ?? "idle";
              const done = (): boolean => resolved().has(comment().id);
              return (
                <li class="ui-cpc__item" data-resolved={done() ? "true" : undefined}>
                  <div class="ui-cpc__meta">
                    <Avatar author={comment().author} />
                    <span class="ui-cpc__name" title={comment().author.name} dir="auto">
                      {comment().author.name}
                    </span>
                    <time
                      class="ui-cpc__time"
                      datetime={new Date(comment().createdAt).toISOString()}
                    >
                      {relativeTime(+comment().createdAt, now())}
                    </time>
                    <Button
                      unstyled
                      type="button"
                      class="ui-cpc__resolve"
                      aria-pressed={done() ? "true" : "false"}
                      aria-label={done() ? "Reopen comment" : "Resolve comment"}
                      title={done() ? "Reopen" : "Resolve"}
                      onClick={() => toggleResolve(comment().id)}
                    >
                      <Glyph d={ICONS.resolve} />
                    </Button>
                  </div>
                  <p class="ui-cpc__text" dir="auto">
                    {edit() ? (
                      <>
                        <span class="ui-cpc__command">/Edit</span>{" "}
                        {comment()
                          .text.trim()
                          .replace(/^\/edit\s*/i, "")}
                      </>
                    ) : (
                      comment().text
                    )}
                  </p>
                  <Show when={edit() && !done()}>
                    <div class="ui-cpc__actions">
                      <Show
                        when={run() === "done"}
                        fallback={
                          <Button
                            unstyled
                            type="button"
                            class="ui-cpc__btn"
                            disabled={run() === "running"}
                            onClick={() => void runEdit(comment())}
                          >
                            <Show
                              when={run() === "running"}
                              fallback={
                                <>
                                  <Glyph d={ICONS.play} solid />
                                  Run edit
                                </>
                              }
                            >
                              <span class="ui-cpc__spinner" aria-hidden="true" />
                              <span class="ui-cpc__shimmer" data-text="Running…">
                                Running…
                              </span>
                            </Show>
                          </Button>
                        }
                      >
                        <span class="ui-cpc__done" role="status">
                          <Glyph d={ICONS.checkSolid} solid />
                          Edit applied
                        </span>
                        <Button
                          unstyled
                          type="button"
                          class="ui-cpc__link"
                          onClick={() =>
                            setRuns((current) => ({ ...current, [comment().id]: "idle" }))
                          }
                        >
                          Undo
                        </Button>
                      </Show>
                    </div>
                  </Show>
                </li>
              );
            }}
          </For>
        </ul>
      </div>
      <form class="ui-cpc__composer" onSubmit={submit}>
        <Avatar author={props.currentUser} />
        <Input
          unstyled
          class="ui-cpc__input"
          value={draft()}
          onInput={(event) => setDraft(() => event.currentTarget.value)}
          placeholder="Add a comment or /edit…"
          aria-label="Add a comment"
        />
        <Button
          unstyled
          type="submit"
          class="ui-cpc__send"
          aria-label="Send comment"
          disabled={!draft().trim()}
        >
          <Glyph d={ICONS.up} />
        </Button>
      </form>
    </section>
  );
}
