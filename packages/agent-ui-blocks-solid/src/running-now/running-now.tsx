import { For, Show, createEffect, createMemo, createSignal, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/running-now/running-now.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui-solid/popover";

export type RunningTaskState = "running" | "paused" | "needs-you" | "done";

export interface RunningTask {
  id: string;
  title: string;
  step: string;
  done: number;
  total: number;
  state: RunningTaskState;
}

export interface RunningNowLabels {
  title: string;
  running: string;
  attention: string;
  attentionOne: string;
  attentionBadge: string;
  paused: string;
  pausedCount: string;
  done: string;
  pause: string;
  resume: string;
  open: string;
  openAll: string;
  empty: string;
  idle: string;
}

export interface RunningNowProps {
  tasks?: RunningTask[];
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  onOpen?: (id: string) => void;
  onOpenAll?: () => void;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  labels?: Partial<RunningNowLabels>;
  className?: string;
  /** Drops the root `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
}

const DEFAULT_LABELS: RunningNowLabels = {
  title: "Background tasks",
  running: "running",
  attention: "need you",
  attentionOne: "needs you",
  attentionBadge: "Needs you",
  paused: "paused",
  pausedCount: "paused",
  done: "done",
  pause: "Pause",
  resume: "Resume",
  open: "Open",
  openAll: "Open Tasks",
  empty: "No background tasks",
  idle: "No tasks running",
};

const NO_TASKS: RunningTask[] = [];

/* The pie's circumference, r = 2 in the 14 × 14 mark. */
const PIE = 2 * Math.PI * 2;
const SWAP_MS = 340;

function ringColor(task: RunningTask): string {
  if (task.state === "paused") return "var(--ui-rnc-muted)";
  if (task.state === "done") return "var(--ui-rnc-blue)";
  if (task.state === "needs-you") return "var(--ui-rnc-amber)";
  const share = task.total > 0 ? Math.min(1, task.done / task.total) : 0;
  if (share >= 0.75) return "var(--ui-rnc-teal)";
  if (share >= 0.34) return "var(--ui-rnc-amber)";
  return "var(--ui-rnc-orange)";
}

function ringFill(task: RunningTask): string {
  const share = task.total > 0 ? Math.min(1, task.done / task.total) : 0;
  return `${(share * PIE).toFixed(5)}, ${PIE.toFixed(5)}`;
}

function RowMark(props: { task: RunningTask }): JSX.Element {
  return (
    <svg
      class="ui-rnc__mark"
      viewBox="0 0 14 14"
      width="14"
      height="14"
      aria-hidden="true"
      style={{ color: ringColor(props.task) }}
    >
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.5" />
      <circle
        class="ui-rnc__pie"
        cx="7"
        cy="7"
        r="2"
        fill="none"
        stroke="currentColor"
        stroke-width="4"
        transform="rotate(-90 7 7)"
        style={{ "stroke-dasharray": ringFill(props.task) }}
      />
    </svg>
  );
}

function Chevron(props: { className?: string }): JSX.Element {
  return (
    <svg
      class={props.className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18" />
    </svg>
  );
}

function PauseGlyph(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7C4 5.59 4 4.88 4.44 4.44C4.88 4 5.59 4 7 4C8.41 4 9.12 4 9.56 4.44C10 4.88 10 5.59 10 7V17C10 18.41 10 19.12 9.56 19.56C9.12 20 8.41 20 7 20C5.59 20 4.88 20 4.44 19.56C4 19.12 4 18.41 4 17V7Z" />
      <path d="M14 7C14 5.59 14 4.88 14.44 4.44C14.88 4 15.59 4 17 4C18.41 4 19.12 4 19.56 4.44C20 4.88 20 5.59 20 7V17C20 18.41 20 19.12 19.56 19.56C19.12 20 18.41 20 17 20C15.59 20 14.88 20 14.44 19.56C14 19.12 14 18.41 14 17V7Z" />
    </svg>
  );
}

function ResumeGlyph(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M18.89 12.85C18.54 14.19 16.87 15.14 13.53 17.04C10.3 18.87 8.68 19.79 7.38 19.42C6.84 19.27 6.35 18.98 5.96 18.58C5 17.61 5 15.74 5 12C5 8.26 5 6.39 5.96 5.42C6.35 5.02 6.84 4.73 7.38 4.58C8.68 4.21 10.3 5.13 13.53 6.96C16.87 8.86 18.54 9.81 18.89 11.15C19.04 11.71 19.04 12.29 18.89 12.85Z" />
    </svg>
  );
}

function DoneGlyph(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
    </svg>
  );
}

function TasksGlyph(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M13.5 2H8.5C7.67 2 7 2.67 7 3.5C7 4.33 7.67 5 8.5 5H13.5C14.33 5 15 4.33 15 3.5C15 2.67 14.33 2 13.5 2Z" />
      <path d="M7 15H10.43M7 11H15" />
      <path d="M19 13.5V9.48C19 6.65 19 5.24 18.12 4.36C17.48 3.72 16.55 3.55 15 3.5M12 22L9 22C6.17 22 4.76 22 3.88 21.12C3 20.24 3 18.83 3 16L3 9.48C3 6.65 3 5.24 3.88 4.36C4.52 3.72 5.44 3.55 7 3.5" />
      <path d="M14 20C14 20 15 20 16 22C16 22 18.17 17 21 16" />
    </svg>
  );
}

/*
 * Text that crossfades in place: the old line slides up and out while the new
 * one rises in, driven by the author CSS's ui-rnc-swap-in / ui-rnc-swap-out.
 */
function SwapText(props: {
  value: string;
  wrapper: string;
  item?: string;
  title?: string;
}): JSX.Element {
  const [current, setCurrent] = createSignal(untrack(() => props.value));
  const [leaving, setLeaving] = createSignal<string | null>(null);
  const [fresh, setFresh] = createSignal(false);

  /* The swap starts as soon as a new value arrives, before paint. */
  createEffect(
    () => [props.value, current()] as const,
    ([value, shown]) => {
      if (value === shown) return;
      setLeaving(() => shown);
      setCurrent(() => value);
      setFresh(() => true);
    },
  );

  createEffect(
    () => [leaving()] as const,
    ([out]) => {
      if (out === null) return undefined;
      const timer = window.setTimeout(() => {
        setLeaving(() => null);
        setFresh(() => false);
      }, SWAP_MS);
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <span class={props.wrapper}>
      {leaving() !== null && (
        <span
          class={props.item}
          data-out=""
          dir="auto"
          title={props.title === undefined ? undefined : (leaving() ?? undefined)}
        >
          {leaving()}
        </span>
      )}
      <span
        class={props.item}
        data-fresh={fresh() ? "" : undefined}
        dir="auto"
        title={props.title === undefined ? undefined : current()}
      >
        {current()}
      </span>
    </span>
  );
}

export function RunningNow(props: RunningNowProps): JSX.Element {
  const tasks = (): RunningTask[] => (props.tasks === undefined ? NO_TASKS : props.tasks);
  const text = createMemo<RunningNowLabels>(() => ({
    ...DEFAULT_LABELS,
    ...props.labels,
  }));
  const align = (): "start" | "end" => (props.align === undefined ? "end" : props.align);
  const [isOpen, setOpen] = useChange<boolean>(
    () => props.open,
    untrack(() => (props.defaultOpen === undefined ? false : props.defaultOpen)),
    (next) => props.onOpenChange?.(next),
  );
  let root: HTMLDivElement | undefined;
  let focusedId: string | null = null;
  let focusedIndex = 0;
  const announced = new Map<string, RunningTaskState>();

  const [announcement, setAnnouncement] = createSignal("");

  const counts = createMemo(() => {
    const items = tasks();
    return {
      running: items.filter((task) => task.state === "running").length,
      paused: items.filter((task) => task.state === "paused").length,
      needs: items.filter((task) => task.state === "needs-you").length,
    };
  });

  const parts = createMemo<string[]>(() => {
    const { running, needs, paused } = counts();
    const words = text();
    return [
      running > 0 ? `${running} ${words.running}` : "",
      needs > 0 ? `${needs} ${needs === 1 ? words.attentionOne : words.attention}` : "",
      paused > 0 ? `${paused} ${words.pausedCount}` : "",
    ].filter(Boolean);
  });

  const summary = (): string => (parts().length > 0 ? parts().join(", ") : text().idle);
  const both = (): boolean => counts().running > 0 && counts().needs > 0;
  const long = (): boolean => tasks().some((task) => task.done >= 1000 || task.total >= 1000);

  function focusRow(index: number): void {
    const list = [...(root?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
    if (list.length === 0) return;
    list[(index + list.length) % list.length]?.focus();
  }

  function openList(index: number): void {
    setOpen(true);
    requestAnimationFrame(() => focusRow(index));
  }

  /* Focus never drops to the page: when the focused task leaves the list, land on its neighbour. */
  createEffect(
    () => [tasks(), isOpen()] as const,
    ([items, open]) => {
      if (!open) return;
      const id = focusedId;
      if (id === null) return;
      if (items.some((task) => task.id === id)) return;
      const list = [...(root?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
      if (list.length === 0) return;
      focusedId = items[Math.min(focusedIndex, list.length - 1)]?.id ?? null;
      list[Math.min(focusedIndex, list.length - 1)]?.focus();
    },
  );

  createEffect(
    () => [tasks(), text()] as const,
    ([items, words]) => {
      const messages: string[] = [];
      for (const task of items) {
        const before = announced.get(task.id);
        if (before !== undefined && before !== task.state) {
          if (task.state === "needs-you") messages.push(`${task.title} ${words.attentionOne}`);
          if (task.state === "done") messages.push(`${task.title} ${words.done}`);
        }
      }
      const next = new Map<string, RunningTaskState>();
      for (const task of items) next.set(task.id, task.state);
      announced.clear();
      for (const [key, value] of next) announced.set(key, value);
      if (messages.length === 0) return;
      setAnnouncement(() => messages.join(". "));
    },
  );

  function onRootKey(event: KeyboardEvent): void {
    if (!isOpen()) return;
    const list = [...(root?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
    const active = document.activeElement;
    const index = active instanceof HTMLButtonElement ? list.indexOf(active) : -1;
    if (index === -1) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusRow(index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusRow(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusRow(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusRow(-1);
    }
  }

  function onTriggerKey(event: KeyboardEvent): void {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList(event.key === "ArrowDown" ? 0 : -1);
    }
  }

  function rowAction(task: RunningTask): JSX.Element {
    const words = text();
    if (task.state === "running") {
      return (
        <Button
          unstyled
          type="button"
          class="ui-rnc__btn"
          aria-label={`${words.pause} ${task.title}`}
          title={words.pause}
          onClick={() => props.onPause?.(task.id)}
        >
          <PauseGlyph />
        </Button>
      );
    }
    if (task.state === "paused") {
      return (
        <Button
          unstyled
          type="button"
          class="ui-rnc__btn"
          aria-label={`${words.resume} ${task.title}`}
          title={words.resume}
          onClick={() => props.onResume?.(task.id)}
        >
          <ResumeGlyph />
        </Button>
      );
    }
    if (task.state === "needs-you") {
      return (
        <Button
          unstyled
          type="button"
          class="ui-rnc__btn ui-rnc__btn--text"
          aria-label={`${words.open} ${task.title} – ${words.attentionBadge.toLowerCase()}`}
          onClick={() => props.onOpen?.(task.id)}
        >
          {words.open}
        </Button>
      );
    }
    return (
      <span class="ui-rnc__btn" aria-hidden="true">
        <DoneGlyph />
      </span>
    );
  }

  function rowState(task: RunningTask): string {
    if (task.state === "needs-you") return text().attentionBadge;
    if (task.state === "paused" || task.state === "done") {
      return task.state.charAt(0).toUpperCase() + task.state.slice(1);
    }
    return text().running;
  }

  return (
    <Popover open={isOpen()} onOpenChange={(next) => setOpen(next)}>
      <div
        ref={(node) => {
          root = node;
        }}
        class={props.unstyled ? props.className : cn("ui-rnc", props.className)}
        data-align={align()}
        data-open={isOpen() ? "" : undefined}
        data-both={both() ? "" : undefined}
        data-long={long() ? "" : undefined}
        onKeyDown={(event) => onRootKey(event)}
      >
        <p class="ui-rnc__sr" aria-live="polite">
          {announcement()}
        </p>

        <PopoverContent
          unstyled
          inline
          keepMounted
          initialFocus={() => root?.querySelector<HTMLElement>(".ui-rnc__main") ?? null}
          class="ui-rnc__panel"
          role="dialog"
          aria-label={text().title}
          tabindex={-1}
        >
          <div class="ui-rnc__head">
            <span class="ui-rnc__label">{text().title}</span>
            <span class="ui-rnc__count">{tasks().length}</span>
          </div>
          <div class="ui-rnc__body">
            <Show
              when={tasks().length === 0}
              fallback={
                <ul class="ui-rnc__list">
                  <For each={tasks()} keyed={(task) => task.id}>
                    {(task, index) => (
                      <li class="ui-rnc__row" data-state={task().state} data-id={task().id}>
                        <Button
                          unstyled
                          type="button"
                          class="ui-rnc__main"
                          aria-label={`${task().title} – ${rowState(task())}. ${task().step}. ${task().done} of ${task().total} steps`}
                          onFocus={() => {
                            focusedId = task().id;
                            focusedIndex = index();
                          }}
                          onClick={() => props.onOpen?.(task().id)}
                        >
                          <RowMark task={task()} />
                          <span class="ui-rnc__text">
                            <span class="ui-rnc__title" dir="auto" title={task().title}>
                              {task().title}
                            </span>
                            <SwapText
                              value={task().step}
                              wrapper="ui-rnc__swap ui-rnc__step"
                              title={task().step}
                            />
                          </span>
                          {task().state === "needs-you" ? (
                            <span class="ui-rnc__badge">{text().attentionBadge}</span>
                          ) : (
                            <span class="ui-rnc__steps">
                              {task().done}/{task().total}
                            </span>
                          )}
                        </Button>
                        <span class="ui-rnc__act">{rowAction(task())}</span>
                      </li>
                    )}
                  </For>
                </ul>
              }
            >
              <p class="ui-rnc__empty">{text().empty}</p>
            </Show>
          </div>
          {props.onOpenAll && (
            <div class="ui-rnc__foot">
              <Button
                unstyled
                type="button"
                class="ui-rnc__all"
                onClick={() => props.onOpenAll?.()}
              >
                <TasksGlyph />
                <span>{text().openAll}</span>
                <Chevron className="ui-rnc__chev" />
              </Button>
            </div>
          )}
        </PopoverContent>

        <PopoverTrigger
          render={(triggerProps) => (
            <Button
              unstyled
              {...triggerProps}
              type="button"
              class="ui-rnc__trigger"
              aria-label={`${text().title}: ${summary()}`}
              onKeyDown={(event) => onTriggerKey(event)}
            >
              {counts().running > 0 && (
                <span class="ui-rnc__part">
                  <span
                    class="ui-rnc__ring"
                    data-idle={counts().running === 0 ? "" : undefined}
                    aria-hidden="true"
                  />
                  <SwapText
                    value={String(counts().running)}
                    wrapper="ui-rnc__swap"
                    item="ui-rnc__n"
                  />
                  <span class="ui-rnc__word">{text().running}</span>
                </span>
              )}
              {counts().running > 0 && counts().needs > 0 && (
                <span class="ui-rnc__sep" aria-hidden="true">
                  ·
                </span>
              )}
              {counts().needs > 0 && (
                <span class="ui-rnc__part">
                  <span class="ui-rnc__dot" aria-hidden="true" />
                  <SwapText
                    value={String(counts().needs)}
                    wrapper="ui-rnc__swap"
                    item="ui-rnc__n"
                  />
                  <span class="ui-rnc__word">
                    {counts().needs === 1 ? text().attentionOne : text().attention}
                  </span>
                </span>
              )}
              {counts().running === 0 && counts().needs === 0 && counts().paused > 0 && (
                <span class="ui-rnc__part">
                  <SwapText
                    value={String(counts().paused)}
                    wrapper="ui-rnc__swap"
                    item="ui-rnc__n"
                  />
                  <span class="ui-rnc__word">{text().pausedCount}</span>
                </span>
              )}
              {parts().length === 0 && <span class="ui-rnc__word">{text().idle}</span>}
              <Chevron className="ui-rnc__chev" />
            </Button>
          )}
        />
      </div>
    </Popover>
  );
}
