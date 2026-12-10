"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/running-now/running-now.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@danzatsu/agent-ui/popover";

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

function RowMark({ task }: { task: RunningTask }) {
  return (
    <svg
      className="ui-rnc__mark"
      viewBox="0 0 14 14"
      width="14"
      height="14"
      aria-hidden="true"
      style={{ color: ringColor(task) }}
    >
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5"></circle>
      <circle
        className="ui-rnc__pie"
        cx="7"
        cy="7"
        r="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        transform="rotate(-90 7 7)"
        style={{ strokeDasharray: ringFill(task) }}
      ></circle>
    </svg>
  );
}

function Chevron({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18"></path>
    </svg>
  );
}

function PauseGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7C4 5.59 4 4.88 4.44 4.44C4.88 4 5.59 4 7 4C8.41 4 9.12 4 9.56 4.44C10 4.88 10 5.59 10 7V17C10 18.41 10 19.12 9.56 19.56C9.12 20 8.41 20 7 20C5.59 20 4.88 20 4.44 19.56C4 19.12 4 18.41 4 17V7Z"></path>
      <path d="M14 7C14 5.59 14 4.88 14.44 4.44C14.88 4 15.59 4 17 4C18.41 4 19.12 4 19.56 4.44C20 4.88 20 5.59 20 7V17C20 18.41 20 19.12 19.56 19.56C19.12 20 18.41 20 17 20C15.59 20 14.88 20 14.44 19.56C14 19.12 14 18.41 14 17V7Z"></path>
    </svg>
  );
}

function ResumeGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18.89 12.85C18.54 14.19 16.87 15.14 13.53 17.04C10.3 18.87 8.68 19.79 7.38 19.42C6.84 19.27 6.35 18.98 5.96 18.58C5 17.61 5 15.74 5 12C5 8.26 5 6.39 5.96 5.42C6.35 5.02 6.84 4.73 7.38 4.58C8.68 4.21 10.3 5.13 13.53 6.96C16.87 8.86 18.54 9.81 18.89 11.15C19.04 11.71 19.04 12.29 18.89 12.85Z"></path>
    </svg>
  );
}

function DoneGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5"></path>
    </svg>
  );
}

function TasksGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13.5 2H8.5C7.67 2 7 2.67 7 3.5C7 4.33 7.67 5 8.5 5H13.5C14.33 5 15 4.33 15 3.5C15 2.67 14.33 2 13.5 2Z"></path>
      <path d="M7 15H10.43M7 11H15"></path>
      <path d="M19 13.5V9.48C19 6.65 19 5.24 18.12 4.36C17.48 3.72 16.55 3.55 15 3.5M12 22L9 22C6.17 22 4.76 22 3.88 21.12C3 20.24 3 18.83 3 16L3 9.48C3 6.65 3 5.24 3.88 4.36C4.52 3.72 5.44 3.55 7 3.5"></path>
      <path d="M14 20C14 20 15 20 16 22C16 22 18.17 17 21 16"></path>
    </svg>
  );
}

/*
 * Text that crossfades in place: the old line slides up and out while the new
 * one rises in, driven by the author CSS's ui-rnc-swap-in / ui-rnc-swap-out.
 */
function SwapText({
  value,
  wrapper,
  item,
  title,
}: {
  value: string;
  wrapper: string;
  item?: string;
  title?: string;
}) {
  const [current, setCurrent] = useState(value);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);

  /* The swap starts as soon as a new value arrives — adjust during render rather than after paint. */
  if (value !== current) {
    setLeaving(current);
    setCurrent(value);
    setFresh(true);
  }

  useEffect(() => {
    if (leaving === null) return undefined;
    const timer = window.setTimeout(() => {
      setLeaving(null);
      setFresh(false);
    }, SWAP_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  return (
    <span className={wrapper}>
      {leaving !== null && (
        <span
          className={item}
          data-out=""
          dir="auto"
          title={title === undefined ? undefined : leaving}
        >
          {leaving}
        </span>
      )}
      <span
        className={item}
        data-fresh={fresh ? "" : undefined}
        dir="auto"
        title={title === undefined ? undefined : current}
      >
        {current}
      </span>
    </span>
  );
}

export function RunningNow({
  tasks = NO_TASKS,
  onPause,
  onResume,
  onOpen,
  onOpenAll,
  defaultOpen = false,
  open,
  onOpenChange,
  align = "end",
  labels,
  className,
  unstyled = false,
}: RunningNowProps) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const [isOpen, setOpen] = useChange<boolean>(open, defaultOpen, onOpenChange);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusedId = useRef<string | null>(null);
  const focusedIndex = useRef(0);

  const running = tasks.filter((task) => task.state === "running").length;
  const paused = tasks.filter((task) => task.state === "paused").length;
  const needs = tasks.filter((task) => task.state === "needs-you").length;

  const parts = [
    running > 0 ? `${running} ${text.running}` : "",
    needs > 0 ? `${needs} ${needs === 1 ? text.attentionOne : text.attention}` : "",
    paused > 0 ? `${paused} ${text.pausedCount}` : "",
  ].filter(Boolean);

  const summary = parts.length > 0 ? parts.join(", ") : text.idle;
  const both = running > 0 && needs > 0;
  const long = tasks.some((task) => task.done >= 1000 || task.total >= 1000);

  function focusRow(index: number) {
    const list = [...(root.current?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
    if (list.length === 0) return;
    list[(index + list.length) % list.length]?.focus();
  }

  function openList(index: number) {
    setOpen(true);
    requestAnimationFrame(() => focusRow(index));
  }

  /* Focus never drops to the page: when the focused task leaves the list, land on its neighbour. */
  useEffect(() => {
    if (!isOpen) return;
    const id = focusedId.current;
    if (id === null) return;
    if (tasks.some((task) => task.id === id)) return;
    const list = [...(root.current?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
    if (list.length === 0) return;
    focusedId.current = tasks[Math.min(focusedIndex.current, list.length - 1)]?.id ?? null;
    list[Math.min(focusedIndex.current, list.length - 1)]?.focus();
  }, [tasks, isOpen]);

  const announced = useRef(new Map<string, RunningTaskState>());
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    const messages: string[] = [];
    for (const task of tasks) {
      const before = announced.current.get(task.id);
      if (before !== undefined && before !== task.state) {
        if (task.state === "needs-you") messages.push(`${task.title} ${text.attentionOne}`);
        if (task.state === "done") messages.push(`${task.title} ${text.done}`);
      }
    }
    announced.current = new Map(tasks.map((task) => [task.id, task.state]));
    if (messages.length === 0) return undefined;
    // oxlint-disable-next-line react/set-state-in-effect -- the live region has to carry the settled message from the commit that changed the tasks
    setAnnouncement(messages.join(". "));
    return undefined;
  }, [tasks, text.attentionOne, text.done]);

  function onRootKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!isOpen) return;
    const list = [...(root.current?.querySelectorAll<HTMLButtonElement>(".ui-rnc__main") ?? [])];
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

  function onTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList(event.key === "ArrowDown" ? 0 : -1);
    }
  }

  function rowAction(task: RunningTask): ReactNode {
    if (task.state === "running") {
      return (
        <Button
          unstyled
          type="button"
          className="ui-rnc__btn"
          aria-label={`${text.pause} ${task.title}`}
          title={text.pause}
          onClick={() => onPause?.(task.id)}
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
          className="ui-rnc__btn"
          aria-label={`${text.resume} ${task.title}`}
          title={text.resume}
          onClick={() => onResume?.(task.id)}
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
          className="ui-rnc__btn ui-rnc__btn--text"
          aria-label={`${text.open} ${task.title} – ${text.attentionBadge.toLowerCase()}`}
          onClick={() => onOpen?.(task.id)}
        >
          {text.open}
        </Button>
      );
    }
    return (
      <span className="ui-rnc__btn" aria-hidden="true">
        <DoneGlyph />
      </span>
    );
  }

  function rowState(task: RunningTask): string {
    if (task.state === "needs-you") return text.attentionBadge;
    if (task.state === "paused" || task.state === "done") {
      return task.state.charAt(0).toUpperCase() + task.state.slice(1);
    }
    return text.running;
  }

  return (
    <Popover open={isOpen} onOpenChange={(next) => setOpen(next)}>
      <div
        ref={root}
        className={unstyled ? className : cn("ui-rnc", className)}
        data-align={align}
        data-open={isOpen ? "" : undefined}
        data-both={both ? "" : undefined}
        data-long={long ? "" : undefined}
        onKeyDown={onRootKey}
      >
        <p className="ui-rnc__sr" aria-live="polite">
          {announcement}
        </p>

        <PopoverContent
          unstyled
          inline
          keepMounted
          initialFocus={() => root.current?.querySelector<HTMLElement>(".ui-rnc__main") ?? null}
          className="ui-rnc__panel"
          role="dialog"
          aria-label={text.title}
          tabIndex={-1}
        >
          <div className="ui-rnc__head">
            <span className="ui-rnc__label">{text.title}</span>
            <span className="ui-rnc__count">{tasks.length}</span>
          </div>
          <div className="ui-rnc__body">
            {tasks.length === 0 ? (
              <p className="ui-rnc__empty">{text.empty}</p>
            ) : (
              <ul className="ui-rnc__list">
                {tasks.map((task, index) => (
                  <li
                    key={task.id}
                    className="ui-rnc__row"
                    data-state={task.state}
                    data-id={task.id}
                  >
                    <Button
                      unstyled
                      type="button"
                      className="ui-rnc__main"
                      aria-label={`${task.title} – ${rowState(task)}. ${task.step}. ${task.done} of ${task.total} steps`}
                      onFocus={() => {
                        focusedId.current = task.id;
                        focusedIndex.current = index;
                      }}
                      onClick={() => onOpen?.(task.id)}
                    >
                      <RowMark task={task} />
                      <span className="ui-rnc__text">
                        <span className="ui-rnc__title" dir="auto" title={task.title}>
                          {task.title}
                        </span>
                        <SwapText
                          value={task.step}
                          wrapper="ui-rnc__swap ui-rnc__step"
                          title={task.step}
                        />
                      </span>
                      {task.state === "needs-you" ? (
                        <span className="ui-rnc__badge">{text.attentionBadge}</span>
                      ) : (
                        <span className="ui-rnc__steps">
                          {task.done}/{task.total}
                        </span>
                      )}
                    </Button>
                    <span className="ui-rnc__act">{rowAction(task)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {onOpenAll && (
            <div className="ui-rnc__foot">
              <Button unstyled type="button" className="ui-rnc__all" onClick={onOpenAll}>
                <TasksGlyph />
                <span>{text.openAll}</span>
                <Chevron className="ui-rnc__chev" />
              </Button>
            </div>
          )}
        </PopoverContent>

        <PopoverTrigger asChild unstyled>
          <Button
            unstyled
            ref={trigger}
            type="button"
            className="ui-rnc__trigger"
            aria-label={`${text.title}: ${summary}`}
            onKeyDown={onTriggerKey}
          >
            {running > 0 && (
              <span className="ui-rnc__part">
                <span
                  className="ui-rnc__ring"
                  data-idle={running === 0 ? "" : undefined}
                  aria-hidden="true"
                ></span>
                <SwapText value={String(running)} wrapper="ui-rnc__swap" item="ui-rnc__n" />
                <span className="ui-rnc__word">{text.running}</span>
              </span>
            )}
            {running > 0 && needs > 0 && (
              <span className="ui-rnc__sep" aria-hidden="true">
                ·
              </span>
            )}
            {needs > 0 && (
              <span className="ui-rnc__part">
                <span className="ui-rnc__dot" aria-hidden="true"></span>
                <SwapText value={String(needs)} wrapper="ui-rnc__swap" item="ui-rnc__n" />
                <span className="ui-rnc__word">
                  {needs === 1 ? text.attentionOne : text.attention}
                </span>
              </span>
            )}
            {running === 0 && needs === 0 && paused > 0 && (
              <span className="ui-rnc__part">
                <SwapText value={String(paused)} wrapper="ui-rnc__swap" item="ui-rnc__n" />
                <span className="ui-rnc__word">{text.pausedCount}</span>
              </span>
            )}
            {parts.length === 0 && <span className="ui-rnc__word">{text.idle}</span>}
            <Chevron className="ui-rnc__chev" />
          </Button>
        </PopoverTrigger>
      </div>
    </Popover>
  );
}
