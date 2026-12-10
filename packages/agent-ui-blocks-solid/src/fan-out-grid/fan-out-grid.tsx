import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/fan-out-grid/fan-out-grid.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type FanoutStatus = "queued" | "running" | "retrying" | "done" | "failed";

export interface FanoutTask {
  id: string;
  label: string;
  status: FanoutStatus;
  worker?: string;
  start?: number;
  end?: number;
  cost?: number;
  attempts?: number;
  result?: string;
  error?: string;
}

export interface FanoutGridProps {
  tasks: FanoutTask[];
  job?: string;
  workers?: number;
  now?: number;
  onRetry?: (ids: string[]) => void;
  onSelect?: (task: FanoutTask | null) => void;
  renderCost?: (amount: number) => string;
  title?: string;
  icon?: JSX.Element;
  className?: string;
}

const STATUS_WORD: Record<FanoutStatus, string> = {
  queued: "Queued",
  running: "Running",
  retrying: "Retrying",
  done: "Done",
  failed: "Failed",
};

const LEGEND: FanoutStatus[] = ["done", "running", "retrying", "failed"];

const CELL_CAP = 240;

/** A finite number, or undefined for anything else (bad data stays out of the sums). */
function finite(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

/** Dollars, with the small-change steps the grid uses. */
function dollars(amount: number): string {
  if (!Number.isFinite(amount)) return "$0";
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 100) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

/** A task's span: milliseconds under a second, tenths under ten, then minutes. */
function span(ms: number): string {
  const value = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (value < 1000) return `${Math.round(value)}ms`;
  const seconds = value / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(Math.round(seconds) / 60);
  const rest = Math.round(seconds) % 60;
  if (minutes < 60) return `${minutes}m ${String(rest).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

const count = (value: number): string => value.toLocaleString("en-US");

/** Default mark: one cell fanning out to a column of workers. */
function FanoutMark(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="3" cy="8" r="1.9" fill="currentColor" />
      <rect x="10.2" y="1.6" width="3.6" height="3.6" rx="1" fill="currentColor" opacity="0.9" />
      <rect x="10.2" y="6.2" width="3.6" height="3.6" rx="1" fill="currentColor" opacity="0.6" />
      <rect x="10.2" y="10.8" width="3.6" height="3.6" rx="1" fill="currentColor" opacity="0.3" />
      <path
        d="M4.9 8H7c.6 0 .9-.3 1-.9l.4-2.4c.1-.6.4-.9 1-.9h.6M4.9 8h5.1M4.9 8H7c.6 0 .9.3 1 .9l.4 2.4c.1.6.4.9 1 .9h.6"
        stroke="currentColor"
        stroke-width="1.1"
        stroke-linecap="round"
      />
    </svg>
  );
}

/** Retry icon — Hugeicons Free (MIT). */
function RetryIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

export function FanoutGrid(props: FanoutGridProps): JSX.Element {
  let panelEl: HTMLDivElement | undefined;
  let tipEl: HTMLDivElement | undefined;
  const cells: Array<HTMLElement | undefined> = [];
  const tipId = `${createUniqueId()}-tip`;

  const [hovered, setHovered] = createSignal<number | null>(null);
  const [focused, setFocused] = createSignal<number | null>(null);
  const [pinned, setPinned] = createSignal<string | null>(null);
  const [filter, setFilter] = createSignal<FanoutStatus | null>(null);

  const tasks = createMemo<FanoutTask[]>(() => (Array.isArray(props.tasks) ? props.tasks : []));

  const counts = createMemo<Record<FanoutStatus, number>>(() => {
    const next: Record<FanoutStatus, number> = {
      queued: 0,
      running: 0,
      retrying: 0,
      done: 0,
      failed: 0,
    };
    for (const task of tasks()) next[task.status] += 1;
    return next;
  });

  const total = (): number => tasks().length;
  const settled = (): number => counts().done + counts().failed;
  const finished = (): boolean => total() > 0 && settled() === total();
  const cost = (): number => tasks().reduce((sum, task) => sum + (finite(task.cost) ?? 0), 0);

  const durations = (): number[] => {
    const values: number[] = [];
    for (const task of tasks()) {
      if (task.status !== "done") continue;
      const start = finite(task.start);
      const end = finite(task.end);
      if (start === undefined || end === undefined) continue;
      values.push(end - start);
    }
    return values;
  };
  const average = (): number => {
    const values = durations();
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  };
  const remaining = (): number => total() - settled();
  const lanes = (): number =>
    Math.max(1, finite(props.workers) ?? counts().running + counts().retrying);
  const left = (): number | null => {
    const values = durations();
    return values.length >= 3 && remaining() > 0 ? (average() * remaining()) / lanes() : null;
  };

  const clock = (): number =>
    finished()
      ? tasks().reduce((latest, task) => Math.max(latest, finite(task.end) ?? 0), 0)
      : (finite(props.now ?? 0) ?? 0);

  const pinnedIndex = (): number =>
    pinned() === null ? -1 : tasks().findIndex((task) => task.id === pinned());
  const active = (): number | null => {
    const index = pinnedIndex();
    return index >= 0 ? index : (hovered() ?? focused());
  };
  const activeTask = (): FanoutTask | null => {
    const index = active();
    return index === null || index < 0 ? null : (tasks()[index] ?? null);
  };

  const renderCost = (amount: number): string =>
    props.renderCost === undefined ? dollars(amount) : props.renderCost(amount);

  function placeTip(): void {
    const tip = tipEl;
    const panel = panelEl;
    const index = active();
    if (index === null || index < 0 || !tip || !panel) return;
    const cell = cells[index];
    if (!cell) return;
    const panelRect = panel.getBoundingClientRect();
    const scale = panel.offsetWidth ? panelRect.width / panel.offsetWidth : 1;
    const cellRect = cell.getBoundingClientRect();
    const center = (cellRect.left + cellRect.width / 2 - panelRect.left) / scale;
    const top = (cellRect.top - panelRect.top) / scale;
    const bottom = (cellRect.bottom - panelRect.top) / scale;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const below = top - height - 10 < 4;
    const x = Math.max(8, Math.min(center - width / 2, panel.offsetWidth - width - 8));
    tip.style.left = `${x}px`;
    tip.style.top = `${below ? bottom + 10 : top - height - 10}px`;
    tip.style.setProperty("--x", `${center - x}px`);
    tip.dataset.side = below ? "below" : "above";
  }

  createEffect(
    () => activeTask(),
    (task) => {
      if (task === null) return undefined;
      placeTip();
      return undefined;
    },
  );

  onSettled(() => {
    const panel = panelEl;
    if (!panel || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => placeTip());
    observer.observe(panel);
    return () => observer.disconnect();
  });

  const pick = (index: number | null): void => {
    const task = index === null ? undefined : tasks()[index];
    const next = task && task.id !== pinned() ? task.id : null;
    setPinned(() => next);
    props.onSelect?.(next !== null && task ? task : null);
  };

  function columns(): number {
    const first = cells[0];
    if (!first) return 1;
    const top = first.offsetTop;
    let run = 0;
    for (const cell of cells) {
      if (!cell || cell.offsetTop !== top) break;
      run += 1;
    }
    return Math.max(1, run);
  }

  const onGridKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const size = total();
    if (size === 0) return;
    const current = focused() ?? 0;
    const byColumn = columns();
    const steps: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: byColumn,
      ArrowUp: -byColumn,
      Home: -current,
      End: size - 1 - current,
    };
    if (event.key in steps) {
      event.preventDefault();
      setPinned(() => null);
      setFocused(() => Math.max(0, Math.min(size - 1, current + (steps[event.key] ?? 0))));
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(current);
      return;
    }
    if (event.key === "Escape") {
      setPinned(() => null);
      setFocused(() => null);
      props.onSelect?.(null);
    }
  };

  const step = (): number => {
    const size = total();
    return size ? Math.floor((settled() / size) * 10) : 0;
  };
  const live = (): string =>
    finished()
      ? `Finished: ${count(counts().done)} done, ${count(counts().failed)} failed, ${renderCost(cost())}.`
      : `${count(counts().done)} of ${count(total())} done${counts().failed ? `, ${count(counts().failed)} failed` : ""}.`;

  const tipStart = (): number | undefined => {
    const task = activeTask();
    return task ? finite(task.start) : undefined;
  };
  const tipTook = (): string | undefined => {
    const task = activeTask();
    const start = tipStart();
    return task && start !== undefined
      ? span((finite(task.end) ?? Math.max(finite(props.now ?? 0) ?? 0, start)) - start)
      : undefined;
  };
  const tipCost = (): string | undefined => {
    const task = activeTask();
    const value = task ? finite(task.cost) : undefined;
    return task && value !== undefined ? renderCost(value) : undefined;
  };
  const tipAttempts = (): string | undefined => {
    const task = activeTask();
    const attempts = task ? (finite(task.attempts) ?? 1) : 0;
    return task && attempts > 1 ? `${count(finite(task.attempts) ?? 0)} attempts` : undefined;
  };

  return (
    <div class={cn("ui-fogc", props.className)}>
      <header class="ui-fogc__bar">
        <span class="ui-fogc__mark">{props.icon ?? <FanoutMark />}</span>
        <span class="ui-fogc__title" title={props.title === undefined ? "Fan-out" : props.title}>
          {props.title === undefined ? "Fan-out" : props.title}
        </span>
        <Show when={props.job}>
          {(job) => (
            <span class="ui-fogc__job" dir="auto" title={job()}>
              {job()}
            </span>
          )}
        </Show>
        <span class="ui-fogc__sum">
          <span>
            <b>{count(counts().done)}</b> / {count(total())}
          </span>
          <span>
            <b>{renderCost(cost())}</b>
          </span>
          <span class="ui-fogc__time" data-done={finished() ? "" : undefined}>
            {finished()
              ? `Finished in ${span(clock())}`
              : left() === null
                ? `${span(clock())} so far`
                : `~${span(left() ?? 0)} left`}
          </span>
        </span>
      </header>
      <div
        class="ui-fogc__panel"
        ref={(element) => {
          panelEl = element;
        }}
      >
        <div
          class="ui-fogc__grid"
          role="group"
          aria-label={`${count(total())} tasks – arrow keys move, Enter keeps the details`}
          aria-describedby={activeTask() ? tipId : undefined}
          tabindex={0}
          onKeyDown={onGridKeyDown}
          onMouseLeave={() => setHovered(() => null)}
          onFocusOut={() => setFocused(() => null)}
        >
          <For each={tasks()} keyed={(task) => task.id}>
            {(task, index) => (
              <span
                class="ui-fogc__cell"
                data-status={task().status}
                data-dim={filter() !== null && filter() !== task().status ? "" : undefined}
                data-on={active() === index() ? "" : undefined}
                data-pinned={pinned() === task().id ? "" : undefined}
                style={withVars({ "--i": index(), "--d": Math.min(index(), CELL_CAP) })}
                ref={(node) => {
                  cells[index()] = node;
                }}
                onMouseEnter={() => setHovered(() => index())}
                onClick={() => pick(index())}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  pick(index());
                }}
              />
            )}
          </For>
        </div>
        <div class="ui-fogc__foot">
          <div class="ui-fogc__legend" role="group" aria-label="Show only">
            <For each={LEGEND}>
              {(status) => (
                <Button
                  unstyled
                  type="button"
                  class="ui-fogc__key"
                  data-status={status}
                  aria-pressed={filter() === status ? "true" : "false"}
                  data-off={filter() !== null && filter() !== status ? "" : undefined}
                  data-zero={counts()[status] === 0 && status !== "done" ? "" : undefined}
                  onClick={() => setFilter(() => (filter() === status ? null : status))}
                >
                  <span class="ui-fogc__swatch" aria-hidden="true" />
                  <span class="ui-fogc__n">{count(counts()[status])}</span>{" "}
                  {STATUS_WORD[status].toLowerCase()}
                </Button>
              )}
            </For>
          </div>
          {props.onRetry && counts().failed > 0 ? (
            <Button
              unstyled
              type="button"
              class="ui-fogc__retry"
              onClick={() =>
                props.onRetry?.(
                  tasks()
                    .filter((task) => task.status === "failed")
                    .map((task) => task.id),
                )
              }
            >
              <RetryIcon />
              Retry failed
            </Button>
          ) : null}
        </div>
        <Show when={activeTask()}>
          {(task) => (
            <div
              ref={(element) => {
                tipEl = element;
              }}
              id={tipId}
              role="tooltip"
              class="ui-fogc__tip"
              data-status={task().status}
            >
              <span class="ui-fogc__tip-head">
                <span class="ui-fogc__tip-label" dir="auto">
                  {task().label}
                </span>
                <span class="ui-fogc__pill" data-status={task().status}>
                  {STATUS_WORD[task().status]}
                </span>
              </span>
              <span class="ui-fogc__tip-meta">
                {[task().worker, tipTook(), tipCost(), tipAttempts()].filter(Boolean).join(" · ") ||
                  "Waiting for a worker"}
              </span>
              <Show
                when={
                  task().error && (task().status === "failed" || task().status === "retrying")
                    ? task().error
                    : undefined
                }
              >
                {(error) => (
                  <span class="ui-fogc__tip-error" dir="auto">
                    {error()}
                  </span>
                )}
              </Show>
              <Show when={task().result && task().status === "done" ? task().result : undefined}>
                {(result) => (
                  <span class="ui-fogc__tip-result" dir="auto">
                    {result()}
                  </span>
                )}
              </Show>
            </div>
          )}
        </Show>
      </div>
      <div class="ui-fogc__sr" aria-live="polite" aria-atomic="true" data-step={step()}>
        {live()}
      </div>
    </div>
  );
}
