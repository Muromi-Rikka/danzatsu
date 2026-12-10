"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-recap/agent-recap.css";
import { Button } from "@danzatsu/agent-ui/button";

export type RecapKind = "needs" | "failed" | "done";

export interface RecapEvent {
  id: string;
  at: Date | string | number;
  kind: RecapKind;
  title: string;
  detail?: string;
  logo?: ReactNode;
  count?: number;
  action?: string;
  doneLabel?: string;
}

export type RecapAction = "primary" | "review";

export interface AgentRecapProps {
  events: RecapEvent[];
  since?: Date | string | number;
  until?: Date | string | number;
  onAction?: (event: RecapEvent, action: RecapAction) => void | Promise<void>;
  onUndo?: (event: RecapEvent) => void;
  onRedo?: (event: RecapEvent) => void;
  limit?: number;
  replay?: number;
  title?: string;
  locale?: string;
  className?: string;
}

const LANES: RecapKind[] = ["needs", "failed", "done"];

const LANE_NAME: Record<RecapKind, string> = {
  needs: "Needs you",
  failed: "Failed",
  done: "Done",
};

const LANE_WORD: Record<RecapKind, string> = {
  needs: "need you",
  failed: "failed",
  done: "done",
};

const LANE_EMPTY: Record<RecapKind, string> = {
  needs: "Nothing needs you.",
  failed: "Nothing failed.",
  done: "Nothing finished.",
};

const SAMPLES = 120;
const CHART_FLOOR = 95.68;

function toMs(value: Date | string | number | undefined): number | null {
  if (value === undefined) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function prefersStill(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.dataset.motion === "off") return true;
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function spanLabel(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

function KindIcon({ kind }: { kind: RecapKind }) {
  if (kind === "done") {
    return (
      <svg
        className="ui-rcp__kind"
        data-kind="done"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="5.75" />
        <path d="m5.6 8.2 1.6 1.6 3.2-3.4" />
      </svg>
    );
  }
  if (kind === "failed") {
    return (
      <svg
        className="ui-rcp__kind"
        data-kind="failed"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M7.13 2.75a1 1 0 0 1 1.74 0l5.2 9.25a1 1 0 0 1-.87 1.5H2.8a1 1 0 0 1-.87-1.5z" />
        <path d="M8 6.5v2.75M8 11.25v.01" />
      </svg>
    );
  }
  return (
    <svg
      className="ui-rcp__kind"
      data-kind="needs"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="5.25" r="2.5" />
      <path d="M3.25 13.25c.6-2.35 2.45-3.75 4.75-3.75s4.15 1.4 4.75 3.75" />
    </svg>
  );
}

interface Placed {
  event: RecapEvent;
  at: number;
  x: number;
  weight: number;
}

interface Peak extends Placed {
  y: number;
  sigma: number;
}

interface Chart {
  line: string;
  area: string;
  dots: Array<{ id: string; kind: RecapKind; x: number; y: number }>;
  grid: { horizontal: number[]; vertical: number[] };
}

function doneLabel(event: RecapEvent): string {
  return event.doneLabel ?? (event.kind === "failed" ? "Retried" : "Done");
}

export function AgentRecap({
  events,
  since,
  until,
  onAction,
  onUndo,
  onRedo,
  limit = 3,
  replay = 1800,
  title = "While you were away",
  locale,
  className,
}: AgentRecapProps) {
  const gradientId = useId();
  const [acting, setActing] = useState<Record<string, boolean>>({});
  const [acted, setActed] = useState<Record<string, string>>({});
  const [reverted, setReverted] = useState<string[]>([]);
  const [live, setLive] = useState("");
  const [hover, setHover] = useState<{ fraction: number; id: string | null } | null>(null);
  const [hotCard, setHotCard] = useState<string | null>(null);
  const pending = useRef<{ id: string; target: "undo" | "primary" | "redo" } | null>(null);

  const [clock] = useState(() => Date.now());
  const start = toMs(since) ?? clock - 12 * 3_600_000;
  const end = toMs(until) ?? clock;
  const span = Math.max(1, end - start);

  const renderTime = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }),
    [locale],
  );
  const time = (ms: number) => renderTime.format(ms);

  const placed = useMemo<Placed[]>(() => {
    return events
      .map((event) => {
        const at = toMs(event.at);
        if (at === null) return null;
        const fraction = Math.min(1, Math.max(0, (at - start) / span));
        return { event, at, x: fraction * 1000, weight: Math.max(1, event.count ?? 1) };
      })
      .filter((entry): entry is Placed => entry !== null)
      .toSorted((left, right) => left.at - right.at);
  }, [events, span, start]);

  const chart = useMemo<Chart>(() => {
    const maxWeight = placed.reduce((best, entry) => Math.max(best, entry.weight), 1);
    const peaks: Peak[] = placed.map((entry) => {
      let gap = Number.POSITIVE_INFINITY;
      for (const other of placed) {
        if (other !== entry) gap = Math.min(gap, Math.abs(other.x - entry.x));
      }
      const sigma = Math.max(14, Math.min(40, (Number.isFinite(gap) ? gap : 120) * 0.4));
      const y = 34.8 - 21.3 * Math.pow(entry.weight / maxWeight, 0.62);
      return { ...entry, y, sigma };
    });
    const sampleY = (x: number) => {
      let y = CHART_FLOOR;
      for (const peak of peaks) {
        const next =
          CHART_FLOOR - (CHART_FLOOR - peak.y) * Math.exp(-(((x - peak.x) / peak.sigma) ** 2));
        if (next < y) y = next;
      }
      return Math.min(100, Math.max(0, y));
    };
    const points = Array.from({ length: SAMPLES + 1 }, (_, index) => {
      const x = (index * 1000) / SAMPLES;
      return { x, y: sampleY(x) };
    });
    const round = (value: number) => Number(value.toFixed(2));
    const point = (index: number) =>
      points[Math.min(points.length - 1, Math.max(0, index))] ?? { x: 0, y: CHART_FLOOR };
    const first = point(0);
    let line = `M ${round(first.x)} ${round(first.y)}`;
    for (let index = 1; index < points.length; index += 1) {
      const p0 = point(index - 2);
      const p1 = point(index - 1);
      const p2 = point(index);
      const p3 = point(index + 1);
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      line += ` C ${round(c1x)} ${round(c1y)}, ${round(c2x)} ${round(c2y)}, ${round(p2.x)} ${round(p2.y)}`;
    }
    const vertical: number[] = [];
    const step = span > 36 * 3_600_000 ? 6 * 3_600_000 : 3_600_000;
    for (let tick = Math.ceil(start / step) * step; tick < end; tick += step) {
      vertical.push(((tick - start) / span) * 1000);
    }
    return {
      line,
      area: `${line} L 1000 100 L 0 100 Z`,
      dots: peaks.map((peak) => ({
        id: peak.event.id,
        kind: peak.event.kind,
        x: peak.x,
        y: sampleY(peak.x),
      })),
      grid: { horizontal: [25, 50, 75], vertical },
    };
  }, [placed, span, start, end]);

  const [progress, setProgress] = useState(() => (prefersStill() || replay <= 0 ? 1 : 0));

  useEffect(() => {
    if (progress >= 1) return;
    let frame = 0;
    const begin = performance.now();
    const step = (now: number) => {
      if (prefersStill()) {
        setProgress(1);
        return;
      }
      const value = Math.min(1, Math.max(0, (now - begin) / replay));
      setProgress(value);
      if (value < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // The replay animation reads no render values beyond `replay`; it drives its own clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies
  }, [replay]);

  const reveal = progress * 1000;

  const focusWhen =
    (id: string, target: "undo" | "primary" | "redo") => (node: HTMLButtonElement | null) => {
      if (!node) return;
      const wanted = pending.current;
      if (wanted && wanted.id === id && wanted.target === target) {
        pending.current = null;
        node.focus();
      }
    };

  const run = async (event: RecapEvent, action: RecapAction) => {
    if (!onAction) return;
    setActing((previous) => ({ ...previous, [event.id]: true }));
    try {
      await onAction(event, action);
      const label = action === "review" ? "Reviewed" : doneLabel(event);
      setActed((previous) => ({ ...previous, [event.id]: label }));
      setReverted((previous) => previous.filter((id) => id !== event.id));
      pending.current = { id: event.id, target: "undo" };
      setLive(`${label}: ${event.title}`);
      announce(`${label}: ${event.title}`);
    } catch {
      setLive(`${event.title} did not go through.`);
      announce(`${event.title} did not go through.`);
    } finally {
      setActing((previous) => {
        const next = { ...previous };
        delete next[event.id];
        return next;
      });
    }
  };

  const undo = (event: RecapEvent) => {
    setActed((previous) => {
      const next = { ...previous };
      delete next[event.id];
      return next;
    });
    setReverted((previous) => [...previous, event.id]);
    pending.current = { id: event.id, target: event.kind === "done" ? "redo" : "primary" };
    setLive(`Undone: ${event.title}`);
    announce(`Undone: ${event.title}`);
    onUndo?.(event);
  };

  const redo = (event: RecapEvent) => {
    const label = doneLabel(event);
    setActed((previous) => ({ ...previous, [event.id]: label }));
    setReverted((previous) => previous.filter((id) => id !== event.id));
    setLive(`${label}: ${event.title}`);
    announce(`${label}: ${event.title}`);
    onRedo?.(event);
  };

  const onChartMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const at = fraction * 1000;
    let nearest: Placed | null = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const entry of placed) {
      const delta = Math.abs(entry.x - at);
      if (delta < distance) {
        distance = delta;
        nearest = entry;
      }
    }
    const snap = (24 / box.width) * 1000;
    setHover({ fraction, id: nearest && distance <= snap ? nearest.event.id : null });
  };

  const tip = hover?.id ? chart.dots.find((dot) => dot.id === hover.id) : undefined;
  const visibleDots = chart.dots.filter((dot) => dot.x <= reveal + 1e-6);

  const counts: Record<RecapKind, number> = { needs: 0, failed: 0, done: 0 };
  for (const dot of visibleDots) counts[dot.kind] += 1;

  const laneEvents = (kind: RecapKind) => placed.filter((entry) => entry.event.kind === kind);

  return (
    <section
      className={cn("ui-rcp", className)}
      aria-label={title}
      style={withVars({ "--ui-rcp-limit": limit })}
    >
      <p className="ui-rcp__sr" aria-live="polite">
        {live}
      </p>
      <header className="ui-rcp__head">
        <div>
          <h2 className="ui-rcp__title">{title}</h2>
          <p className="ui-rcp__since">
            Since {time(start)}
            <span className="ui-rcp__pill">{spanLabel(end - start)}</span>
          </p>
        </div>
        <ul className="ui-rcp__counts" aria-label="Summary">
          {(["done", "needs", "failed"] as RecapKind[]).map((kind) => (
            <li key={kind} data-kind={kind}>
              <KindIcon kind={kind} />
              <b>{counts[kind]}</b>
              {LANE_WORD[kind]}
            </li>
          ))}
        </ul>
      </header>

      <div
        className="ui-rcp__chart"
        aria-hidden="true"
        onPointerMove={onChartMove}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id={`${gradientId}-fade`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--ui-rcp-area)" stopOpacity="1" />
              <stop offset="1" stopColor="var(--ui-rcp-area)" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${gradientId}-clip`}>
              <rect x="0" y="0" width={reveal} height="100" />
            </clipPath>
          </defs>
          <g className="ui-rcp__grid">
            {chart.grid.horizontal.map((y) => (
              <line
                key={`h-${y}`}
                x1="0"
                x2="1000"
                y1={y}
                y2={y}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {chart.grid.vertical.map((x) => (
              <line
                key={`v-${x}`}
                x1={x}
                x2={x}
                y1="0"
                y2="100"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
          <g clipPath={`url(#${gradientId}-clip)`}>
            <path className="ui-rcp__area" d={chart.area} fill={`url(#${gradientId}-fade)`} />
            <path className="ui-rcp__line" d={chart.line} />
          </g>
        </svg>
        <span className="ui-rcp__frame" />
        {chart.dots.map((dot) => (
          <span
            className="ui-rcp__dot"
            key={dot.id}
            data-kind={dot.kind}
            data-on={dot.x <= reveal + 1e-6 ? "true" : undefined}
            data-hot={hover?.id === dot.id || hotCard === dot.id ? "true" : undefined}
            style={{ left: `${dot.x / 10}%`, top: `${dot.y}%` }}
          />
        ))}
        {hover ? (
          <span className="ui-rcp__cursor" style={{ left: `${hover.fraction * 100}%` }} />
        ) : null}
        {tip ? (
          <span
            className="ui-rcp__tip"
            data-edge={tip.x < 120 ? "start" : tip.x > 880 ? "end" : undefined}
            style={{ left: `${tip.x / 10}%`, top: `${tip.y}%` }}
          >
            {placed.find((entry) => entry.event.id === tip.id)?.event.title}
          </span>
        ) : null}
      </div>

      <div className="ui-rcp__ends" aria-hidden="true">
        <span>{time(start)}</span>
        <span>{time(end)}</span>
      </div>

      <div className="ui-rcp__board">
        {LANES.map((kind) => {
          const all = laneEvents(kind);
          const shown = all.slice(0, Math.max(0, limit));
          return (
            <div className="ui-rcp__lane" key={kind} data-kind={kind}>
              <h3 className="ui-rcp__lane-head">
                <span>
                  <KindIcon kind={kind} />
                  {LANE_NAME[kind]}
                </span>
                <span className="ui-rcp__lane-n">{all.length}</span>
              </h3>
              <ul className="ui-rcp__cards">
                {shown.length === 0 ? <li className="ui-rcp__empty">{LANE_EMPTY[kind]}</li> : null}
                {shown.map(({ event }) => {
                  const label = acted[event.id];
                  const isReverted = reverted.includes(event.id);
                  const busy = Boolean(acting[event.id]);
                  const state = isReverted ? "undone" : label ? "resolved" : "open";
                  const hot = hotCard === event.id || hover?.id === event.id;
                  return (
                    <li
                      className="ui-rcp__card"
                      key={event.id}
                      data-card-id={event.id}
                      data-kind={event.kind}
                      data-state={state}
                      data-seen={progress > 0 ? "true" : undefined}
                      data-hot={hot ? "true" : undefined}
                      onPointerEnter={() => setHotCard(event.id)}
                      onPointerLeave={() =>
                        setHotCard((current) => (current === event.id ? null : current))
                      }
                      onFocus={() => setHotCard(event.id)}
                      onBlur={(focus) => {
                        if (!focus.currentTarget.contains(focus.relatedTarget)) {
                          setHotCard((current) => (current === event.id ? null : current));
                        }
                      }}
                    >
                      <span className="ui-rcp__card-top">
                        {event.logo ? (
                          <span className="ui-rcp__mark" aria-hidden="true">
                            {event.logo}
                          </span>
                        ) : null}
                        <span className="ui-rcp__card-title" title={event.title}>
                          {event.title}
                        </span>
                      </span>
                      <span className="ui-rcp__card-meta">
                        <span className="ui-rcp__detail" title={event.detail}>
                          {event.detail ?? ""}
                        </span>
                        {event.count !== undefined ? (
                          <span className="ui-rcp__tag">{event.count}</span>
                        ) : null}
                        <time
                          className="ui-rcp__time"
                          dateTime={new Date(toMs(event.at) ?? start).toISOString()}
                        >
                          {time(toMs(event.at) ?? start)}
                        </time>
                      </span>
                      <span className="ui-rcp__card-foot">
                        <span className="ui-rcp__status">
                          {isReverted ? (
                            <span className="ui-rcp__state" data-off="true">
                              Undone
                            </span>
                          ) : label ? (
                            <span className="ui-rcp__state">{label}</span>
                          ) : event.kind === "done" ? (
                            <span className="ui-rcp__state">Done</span>
                          ) : null}
                        </span>
                        {isReverted ? (
                          onRedo ? (
                            <Button
                              unstyled
                              type="button"
                              className="ui-rcp__btn"
                              data-focus="redo"
                              aria-label={`Redo: ${event.title}`}
                              ref={focusWhen(event.id, "redo")}
                              onClick={() => redo(event)}
                            >
                              Redo
                            </Button>
                          ) : null
                        ) : label || event.kind === "done" ? (
                          onUndo ? (
                            <Button
                              unstyled
                              type="button"
                              className="ui-rcp__btn"
                              data-focus="undo"
                              aria-label={`Undo: ${event.title}`}
                              ref={focusWhen(event.id, "undo")}
                              onClick={() => undo(event)}
                            >
                              Undo
                            </Button>
                          ) : null
                        ) : (
                          <>
                            {event.kind === "needs" && onAction ? (
                              <Button
                                unstyled
                                type="button"
                                className="ui-rcp__btn"
                                aria-label={`Review: ${event.title}`}
                                onClick={() => run(event, "review")}
                              >
                                Review
                              </Button>
                            ) : null}
                            {(event.action !== undefined || event.kind === "failed") && onAction ? (
                              <Button
                                unstyled
                                type="button"
                                className="ui-rcp__btn ui-rcp__btn--main"
                                data-focus="main"
                                aria-label={`${event.action ?? "Retry"}: ${event.title}`}
                                aria-busy={busy || undefined}
                                disabled={busy || undefined}
                                ref={focusWhen(event.id, "primary")}
                                onClick={() => run(event, "primary")}
                              >
                                {busy ? <span className="ui-rcp__spin" aria-hidden="true" /> : null}
                                <span className="ui-rcp__btn-label">{event.action ?? "Retry"}</span>
                              </Button>
                            ) : null}
                          </>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
