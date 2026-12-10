"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/fan-out-grid/fan-out-grid.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  icon?: ReactNode;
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
function FanoutMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="3" cy="8" r="1.9" fill="currentColor" />
      <rect x="10.2" y="1.6" width="3.6" height="3.6" rx="1" fill="currentColor" opacity="0.9" />
      <rect x="10.2" y="6.2" width="3.6" height="3.6" rx="1" fill="currentColor" opacity="0.6" />
      <rect x="10.2" y="10.8" width="3.6" height="3.6" rx="1" fill="currentColor" opacity="0.3" />
      <path
        d="M4.9 8H7c.6 0 .9-.3 1-.9l.4-2.4c.1-.6.4-.9 1-.9h.6M4.9 8h5.1M4.9 8H7c.6 0 .9.3 1 .9l.4 2.4c.1.6.4.9 1 .9h.6"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Retry icon — Hugeicons Free (MIT). */
function RetryIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function FanoutGrid({
  tasks,
  job,
  workers,
  now = 0,
  onRetry,
  onSelect,
  renderCost = dollars,
  title = "Fan-out",
  icon,
  className,
}: FanoutGridProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const cells = useRef<Array<HTMLElement | null>>([]);
  const tipId = `${useId()}-tip`;

  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [filter, setFilter] = useState<FanoutStatus | null>(null);

  const counts: Record<FanoutStatus, number> = {
    queued: 0,
    running: 0,
    retrying: 0,
    done: 0,
    failed: 0,
  };
  for (const task of tasks) counts[task.status] += 1;

  const total = tasks.length;
  const settled = counts.done + counts.failed;
  const finished = total > 0 && settled === total;
  const cost = tasks.reduce((sum, task) => sum + (finite(task.cost) ?? 0), 0);

  const durations: number[] = [];
  for (const task of tasks) {
    if (task.status !== "done") continue;
    const start = finite(task.start);
    const end = finite(task.end);
    if (start === undefined || end === undefined) continue;
    durations.push(end - start);
  }
  const average = durations.length
    ? durations.reduce((sum, value) => sum + value, 0) / durations.length
    : 0;
  const remaining = total - settled;
  const lanes = Math.max(1, finite(workers) ?? counts.running + counts.retrying);
  const left = durations.length >= 3 && remaining > 0 ? (average * remaining) / lanes : null;

  const clock = finished
    ? tasks.reduce((latest, task) => Math.max(latest, finite(task.end) ?? 0), 0)
    : (finite(now) ?? 0);

  const pinnedIndex = pinned === null ? -1 : tasks.findIndex((task) => task.id === pinned);
  const active = pinnedIndex >= 0 ? pinnedIndex : (hovered ?? focused);
  const activeTask = active === null || active < 0 ? null : (tasks[active] ?? null);

  const placeTip = useCallback(() => {
    const tip = tipRef.current;
    const panel = panelRef.current;
    if (active === null || active < 0 || !tip || !panel) return;
    const cell = cells.current[active];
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
  }, [active]);

  useLayoutEffect(() => {
    if (activeTask === null) return;
    placeTip();
  }, [activeTask, placeTip]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => placeTip());
    observer.observe(panel);
    return () => observer.disconnect();
  }, [placeTip]);

  const pick = (index: number | null): void => {
    const task = index === null ? undefined : tasks[index];
    const next = task && task.id !== pinned ? task.id : null;
    setPinned(next);
    onSelect?.(next !== null && task ? task : null);
  };

  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });
  const onPick = useCallback((index: number) => pickRef.current(index), []);

  const register = useCallback((index: number, node: HTMLElement | null) => {
    cells.current[index] = node;
  }, []);

  const columns = (): number => {
    const first = cells.current[0];
    if (!first) return 1;
    const top = first.offsetTop;
    let run = 0;
    for (const cell of cells.current) {
      if (!cell || cell.offsetTop !== top) break;
      run += 1;
    }
    return Math.max(1, run);
  };

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (total === 0) return;
    const current = focused ?? 0;
    const byColumn = columns();
    const step: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: byColumn,
      ArrowUp: -byColumn,
      Home: -current,
      End: total - 1 - current,
    };
    if (event.key in step) {
      event.preventDefault();
      setPinned(null);
      setFocused(Math.max(0, Math.min(total - 1, current + (step[event.key] ?? 0))));
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pickRef.current(current);
      return;
    }
    if (event.key === "Escape") {
      setPinned(null);
      setFocused(null);
      onSelect?.(null);
    }
  };

  const step = total ? Math.floor((settled / total) * 10) : 0;
  const live = finished
    ? `Finished: ${count(counts.done)} done, ${count(counts.failed)} failed, ${renderCost(cost)}.`
    : `${count(counts.done)} of ${count(total)} done${counts.failed ? `, ${count(counts.failed)} failed` : ""}.`;

  const tipStart = activeTask ? finite(activeTask.start) : undefined;
  const tipTook =
    activeTask && tipStart !== undefined
      ? span((finite(activeTask.end) ?? Math.max(finite(now) ?? 0, tipStart)) - tipStart)
      : undefined;
  const tipCost =
    activeTask && finite(activeTask.cost) !== undefined
      ? renderCost(finite(activeTask.cost) ?? 0)
      : undefined;
  const tipAttempts =
    activeTask && (finite(activeTask.attempts) ?? 1) > 1
      ? `${count(finite(activeTask.attempts) ?? 0)} attempts`
      : undefined;

  return (
    <div className={cn("ui-fogc", className)}>
      <header className="ui-fogc__bar">
        <span className="ui-fogc__mark">{icon ?? <FanoutMark />}</span>
        <span className="ui-fogc__title" title={title}>
          {title}
        </span>
        {job ? (
          <span className="ui-fogc__job" dir="auto" title={job}>
            {job}
          </span>
        ) : null}
        <span className="ui-fogc__sum">
          <span>
            <b>{count(counts.done)}</b> / {count(total)}
          </span>
          <span>
            <b>{renderCost(cost)}</b>
          </span>
          <span className="ui-fogc__time" data-done={finished ? "" : undefined}>
            {finished
              ? `Finished in ${span(clock)}`
              : left === null
                ? `${span(clock)} so far`
                : `~${span(left)} left`}
          </span>
        </span>
      </header>
      <div className="ui-fogc__panel" ref={panelRef}>
        <div
          className="ui-fogc__grid"
          ref={gridRef}
          role="group"
          aria-label={`${count(total)} tasks – arrow keys move, Enter keeps the details`}
          aria-describedby={activeTask ? tipId : undefined}
          tabIndex={0}
          onKeyDown={onGridKeyDown}
          onMouseLeave={() => setHovered(null)}
          onBlur={() => setFocused(null)}
        >
          {tasks.map((task, index) => (
            <span
              key={task.id}
              className="ui-fogc__cell"
              data-status={task.status}
              data-dim={filter !== null && filter !== task.status ? "" : undefined}
              data-on={active === index ? "" : undefined}
              data-pinned={pinned === task.id ? "" : undefined}
              style={withVars({ "--i": index, "--d": Math.min(index, CELL_CAP) })}
              ref={(node) => register(index, node)}
              onMouseEnter={() => setHovered(index)}
              onClick={() => onPick(index)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onPick(index);
              }}
            />
          ))}
        </div>
        <div className="ui-fogc__foot">
          <div className="ui-fogc__legend" role="group" aria-label="Show only">
            {LEGEND.map((status) => (
              <Button
                unstyled
                key={status}
                type="button"
                className="ui-fogc__key"
                data-status={status}
                aria-pressed={filter === status}
                data-off={filter !== null && filter !== status ? "" : undefined}
                data-zero={counts[status] === 0 && status !== "done" ? "" : undefined}
                onClick={() => setFilter(filter === status ? null : status)}
              >
                <span className="ui-fogc__swatch" aria-hidden="true" />
                <span className="ui-fogc__n">{count(counts[status])}</span>{" "}
                {STATUS_WORD[status].toLowerCase()}
              </Button>
            ))}
          </div>
          {onRetry && counts.failed > 0 ? (
            <Button
              unstyled
              type="button"
              className="ui-fogc__retry"
              onClick={() =>
                onRetry(tasks.filter((task) => task.status === "failed").map((task) => task.id))
              }
            >
              <RetryIcon />
              Retry failed
            </Button>
          ) : null}
        </div>
        {activeTask ? (
          <div
            ref={tipRef}
            id={tipId}
            role="tooltip"
            className="ui-fogc__tip"
            data-status={activeTask.status}
          >
            <span className="ui-fogc__tip-head">
              <span className="ui-fogc__tip-label" dir="auto">
                {activeTask.label}
              </span>
              <span className="ui-fogc__pill" data-status={activeTask.status}>
                {STATUS_WORD[activeTask.status]}
              </span>
            </span>
            <span className="ui-fogc__tip-meta">
              {[activeTask.worker, tipTook, tipCost, tipAttempts].filter(Boolean).join(" · ") ||
                "Waiting for a worker"}
            </span>
            {activeTask.error &&
            (activeTask.status === "failed" || activeTask.status === "retrying") ? (
              <span className="ui-fogc__tip-error" dir="auto">
                {activeTask.error}
              </span>
            ) : null}
            {activeTask.result && activeTask.status === "done" ? (
              <span className="ui-fogc__tip-result" dir="auto">
                {activeTask.result}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="ui-fogc__sr" aria-live="polite" aria-atomic="true" data-step={step}>
        {live}
      </div>
    </div>
  );
}
