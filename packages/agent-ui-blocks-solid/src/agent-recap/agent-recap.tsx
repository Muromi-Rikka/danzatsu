/* oxlint-disable oxc/no-map-spread typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-recap/agent-recap.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type RecapKind = "needs" | "failed" | "done";

export interface RecapEvent {
  id: string;
  at: Date | string | number;
  kind: RecapKind;
  title: string;
  detail?: string;
  logo?: JSX.Element;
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

const SUMMARY_ORDER: RecapKind[] = ["done", "needs", "failed"];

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

function KindIcon(props: { kind: RecapKind }): JSX.Element {
  return (
    <>
      {props.kind === "done" ? (
        <svg
          class="ui-rcp__kind"
          data-kind="done"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="5.75" />
          <path d="m5.6 8.2 1.6 1.6 3.2-3.4" />
        </svg>
      ) : props.kind === "failed" ? (
        <svg
          class="ui-rcp__kind"
          data-kind="failed"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7.13 2.75a1 1 0 0 1 1.74 0l5.2 9.25a1 1 0 0 1-.87 1.5H2.8a1 1 0 0 1-.87-1.5z" />
          <path d="M8 6.5v2.75M8 11.25v.01" />
        </svg>
      ) : (
        <svg
          class="ui-rcp__kind"
          data-kind="needs"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="8" cy="5.25" r="2.5" />
          <path d="M3.25 13.25c.6-2.35 2.45-3.75 4.75-3.75s4.15 1.4 4.75 3.75" />
        </svg>
      )}
    </>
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

export function AgentRecap(props: AgentRecapProps): JSX.Element {
  const gradientId = createUniqueId();
  const [acting, setActing] = createSignal<Record<string, boolean>>({});
  const [acted, setActed] = createSignal<Record<string, string>>({});
  const [reverted, setReverted] = createSignal<string[]>([]);
  const [live, setLive] = createSignal("");
  const [hover, setHover] = createSignal<{ fraction: number; id: string | null } | null>(null);
  const [hotCard, setHotCard] = createSignal<string | null>(null);
  let pending: { id: string; target: "undo" | "primary" | "redo" } | null = null;

  const [clock] = createSignal(Date.now());
  const start = () => toMs(props.since) ?? clock() - 12 * 3_600_000;
  const end = () => toMs(props.until) ?? clock();
  const span = () => Math.max(1, end() - start());
  const limit = () => (props.limit === undefined ? 3 : props.limit);
  const replay = () => (props.replay === undefined ? 1800 : props.replay);
  const title = () => (props.title === undefined ? "While you were away" : props.title);

  const renderTime = createMemo(
    () => new Intl.DateTimeFormat(props.locale, { hour: "numeric", minute: "2-digit" }),
  );
  const time = (ms: number) => renderTime().format(ms);

  const placed = createMemo<Placed[]>(() => {
    const startMs = start();
    const spanMs = span();
    return props.events
      .map((event) => {
        const at = toMs(event.at);
        if (at === null) return null;
        const fraction = Math.min(1, Math.max(0, (at - startMs) / spanMs));
        return { event, at, x: fraction * 1000, weight: Math.max(1, event.count ?? 1) };
      })
      .filter((entry): entry is Placed => entry !== null)
      .toSorted((left, right) => left.at - right.at);
  });

  const chart = createMemo<Chart>(() => {
    const entries = placed();
    const startMs = start();
    const endMs = end();
    const spanMs = span();
    const maxWeight = entries.reduce((best, entry) => Math.max(best, entry.weight), 1);
    const peaks: Peak[] = entries.map((entry) => {
      let gap = Number.POSITIVE_INFINITY;
      for (const other of entries) {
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
    const step = spanMs > 36 * 3_600_000 ? 6 * 3_600_000 : 3_600_000;
    for (let tick = Math.ceil(startMs / step) * step; tick < endMs; tick += step) {
      vertical.push(((tick - startMs) / spanMs) * 1000);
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
  });

  const [progress, setProgress] = createSignal(
    untrack(() => prefersStill() || replay() <= 0) ? 1 : 0,
  );

  createEffect(
    () => [replay()] as const,
    ([replayMs]) => {
      if (untrack(progress) >= 1) return undefined;
      if (replayMs <= 0) {
        setProgress(() => 1);
        return undefined;
      }
      if (prefersStill()) {
        setProgress(() => 1);
        return undefined;
      }
      let frame = 0;
      const begin = performance.now();
      const step = (now: number) => {
        if (prefersStill()) {
          setProgress(() => 1);
          return;
        }
        const value = Math.min(1, Math.max(0, (now - begin) / replayMs));
        setProgress(() => value);
        if (value < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      return () => cancelAnimationFrame(frame);
    },
  );

  const reveal = () => progress() * 1000;

  const focusWhen =
    (id: string, target: "undo" | "primary" | "redo") => (node: HTMLButtonElement) => {
      if (!node) return;
      const wanted = pending;
      if (wanted && wanted.id === id && wanted.target === target) {
        pending = null;
        queueMicrotask(() => node.focus());
      }
    };

  const run = async (event: RecapEvent, action: RecapAction) => {
    if (!props.onAction) return;
    setActing((previous) => ({ ...previous, [event.id]: true }));
    try {
      await props.onAction(event, action);
      const label = action === "review" ? "Reviewed" : doneLabel(event);
      setActed((previous) => ({ ...previous, [event.id]: label }));
      setReverted((previous) => previous.filter((id) => id !== event.id));
      pending = { id: event.id, target: "undo" };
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
    pending = { id: event.id, target: event.kind === "done" ? "redo" : "primary" };
    setLive(`Undone: ${event.title}`);
    announce(`Undone: ${event.title}`);
    props.onUndo?.(event);
  };

  const redo = (event: RecapEvent) => {
    const label = doneLabel(event);
    setActed((previous) => ({ ...previous, [event.id]: label }));
    setReverted((previous) => previous.filter((id) => id !== event.id));
    setLive(`${label}: ${event.title}`);
    announce(`${label}: ${event.title}`);
    props.onRedo?.(event);
  };

  const onChartMove = (event: PointerEvent & { currentTarget: HTMLDivElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const fraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const at = fraction * 1000;
    let nearest: Placed | null = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const entry of placed()) {
      const delta = Math.abs(entry.x - at);
      if (delta < distance) {
        distance = delta;
        nearest = entry;
      }
    }
    const snap = (24 / box.width) * 1000;
    setHover({ fraction, id: nearest && distance <= snap ? nearest.event.id : null });
  };

  const tip = () => {
    const current = hover();
    return current?.id ? chart().dots.find((dot) => dot.id === current.id) : undefined;
  };

  const visibleDots = () => chart().dots.filter((dot) => dot.x <= reveal() + 1e-6);

  const counts = createMemo<Record<RecapKind, number>>(() => {
    const next: Record<RecapKind, number> = { needs: 0, failed: 0, done: 0 };
    for (const dot of visibleDots()) next[dot.kind] += 1;
    return next;
  });

  const laneEvents = (kind: RecapKind) => placed().filter((entry) => entry.event.kind === kind);

  return (
    <section
      class={cn("ui-rcp", props.className)}
      aria-label={title()}
      style={withVars({ "--ui-rcp-limit": limit() })}
    >
      <p class="ui-rcp__sr" aria-live="polite">
        {live()}
      </p>
      <header class="ui-rcp__head">
        <div>
          <h2 class="ui-rcp__title">{title()}</h2>
          <p class="ui-rcp__since">
            Since {time(start())}
            <span class="ui-rcp__pill">{spanLabel(end() - start())}</span>
          </p>
        </div>
        <ul class="ui-rcp__counts" aria-label="Summary">
          <For each={SUMMARY_ORDER}>
            {(kind) => (
              <li data-kind={kind}>
                <KindIcon kind={kind} />
                <b>{counts()[kind]}</b>
                {LANE_WORD[kind]}
              </li>
            )}
          </For>
        </ul>
      </header>

      <div
        class="ui-rcp__chart"
        aria-hidden="true"
        onPointerMove={onChartMove}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id={`${gradientId}-fade`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="var(--ui-rcp-area)" stop-opacity="1" />
              <stop offset="1" stop-color="var(--ui-rcp-area)" stop-opacity="0" />
            </linearGradient>
            <clipPath id={`${gradientId}-clip`}>
              <rect x="0" y="0" width={reveal()} height="100" />
            </clipPath>
          </defs>
          <g class="ui-rcp__grid">
            <For each={chart().grid.horizontal}>
              {(y) => <line x1="0" x2="1000" y1={y} y2={y} vector-effect="non-scaling-stroke" />}
            </For>
            <For each={chart().grid.vertical}>
              {(x) => <line x1={x} x2={x} y1="0" y2="100" vector-effect="non-scaling-stroke" />}
            </For>
          </g>
          <g clip-path={`url(#${gradientId}-clip)`}>
            <path class="ui-rcp__area" d={chart().area} fill={`url(#${gradientId}-fade)`} />
            <path class="ui-rcp__line" d={chart().line} />
          </g>
        </svg>
        <span class="ui-rcp__frame" />
        <For each={chart().dots}>
          {(dot) => (
            <span
              class="ui-rcp__dot"
              data-kind={dot.kind}
              data-on={dot.x <= reveal() + 1e-6 ? "true" : undefined}
              data-hot={hover()?.id === dot.id || hotCard() === dot.id ? "true" : undefined}
              style={{ left: `${dot.x / 10}%`, top: `${dot.y}%` }}
            />
          )}
        </For>
        <Show when={hover()}>
          {(current) => (
            <span class="ui-rcp__cursor" style={{ left: `${current().fraction * 100}%` }} />
          )}
        </Show>
        <Show when={tip()}>
          {(current) => (
            <span
              class="ui-rcp__tip"
              data-edge={current().x < 120 ? "start" : current().x > 880 ? "end" : undefined}
              style={{ left: `${current().x / 10}%`, top: `${current().y}%` }}
            >
              {placed().find((entry) => entry.event.id === current().id)?.event.title}
            </span>
          )}
        </Show>
      </div>

      <div class="ui-rcp__ends" aria-hidden="true">
        <span>{time(start())}</span>
        <span>{time(end())}</span>
      </div>

      <div class="ui-rcp__board">
        <For each={LANES}>
          {(kind) => {
            const all = () => laneEvents(kind);
            const shown = () => all().slice(0, Math.max(0, limit()));
            return (
              <div class="ui-rcp__lane" data-kind={kind}>
                <h3 class="ui-rcp__lane-head">
                  <span>
                    <KindIcon kind={kind} />
                    {LANE_NAME[kind]}
                  </span>
                  <span class="ui-rcp__lane-n">{all().length}</span>
                </h3>
                <ul class="ui-rcp__cards">
                  <Show when={shown().length === 0}>
                    <li class="ui-rcp__empty">{LANE_EMPTY[kind]}</li>
                  </Show>
                  <For each={shown()} keyed={(entry) => entry.event.id}>
                    {(entry) => {
                      const id = untrack(() => entry().event.id);
                      const event = () => entry().event;
                      const label = () => acted()[event().id];
                      const isReverted = () => reverted().includes(event().id);
                      const busy = () => Boolean(acting()[event().id]);
                      const state = () => (isReverted() ? "undone" : label() ? "resolved" : "open");
                      const hot = () => hotCard() === event().id || hover()?.id === event().id;
                      return (
                        <li
                          class="ui-rcp__card"
                          data-card-id={id}
                          data-kind={event().kind}
                          data-state={state()}
                          data-seen={progress() > 0 ? "true" : undefined}
                          data-hot={hot() ? "true" : undefined}
                          onPointerEnter={() => setHotCard(id)}
                          onPointerLeave={() =>
                            setHotCard((current) => (current === id ? null : current))
                          }
                          onFocusIn={() => setHotCard(id)}
                          onFocusOut={(focus) => {
                            if (!focus.currentTarget.contains(focus.relatedTarget as Node | null)) {
                              setHotCard((current) => (current === id ? null : current));
                            }
                          }}
                        >
                          <span class="ui-rcp__card-top">
                            <Show when={event().logo}>
                              <span class="ui-rcp__mark" aria-hidden="true">
                                {event().logo}
                              </span>
                            </Show>
                            <span class="ui-rcp__card-title" title={event().title}>
                              {event().title}
                            </span>
                          </span>
                          <span class="ui-rcp__card-meta">
                            <span class="ui-rcp__detail" title={event().detail}>
                              {event().detail ?? ""}
                            </span>
                            <Show when={event().count !== undefined}>
                              <span class="ui-rcp__tag">{event().count}</span>
                            </Show>
                            <time
                              class="ui-rcp__time"
                              datetime={new Date(toMs(event().at) ?? start()).toISOString()}
                            >
                              {time(toMs(event().at) ?? start())}
                            </time>
                          </span>
                          <span class="ui-rcp__card-foot">
                            <span class="ui-rcp__status">
                              <Show when={isReverted()}>
                                <span class="ui-rcp__state" data-off="true">
                                  Undone
                                </span>
                              </Show>
                              <Show when={!isReverted() && label()}>
                                <span class="ui-rcp__state">{label()}</span>
                              </Show>
                              <Show when={!isReverted() && !label() && event().kind === "done"}>
                                <span class="ui-rcp__state">Done</span>
                              </Show>
                            </span>
                            <Show when={isReverted()}>
                              <Show when={props.onRedo}>
                                <Button
                                  unstyled
                                  type="button"
                                  class="ui-rcp__btn"
                                  data-focus="redo"
                                  aria-label={`Redo: ${event().title}`}
                                  ref={focusWhen(id, "redo")}
                                  onClick={() => redo(event())}
                                >
                                  Redo
                                </Button>
                              </Show>
                            </Show>
                            <Show when={!isReverted()}>
                              <Show when={label() || event().kind === "done"}>
                                <Show when={props.onUndo}>
                                  <Button
                                    unstyled
                                    type="button"
                                    class="ui-rcp__btn"
                                    data-focus="undo"
                                    aria-label={`Undo: ${event().title}`}
                                    ref={focusWhen(id, "undo")}
                                    onClick={() => undo(event())}
                                  >
                                    Undo
                                  </Button>
                                </Show>
                              </Show>
                              <Show when={!label() && event().kind !== "done"}>
                                <Show when={event().kind === "needs" && props.onAction}>
                                  <Button
                                    unstyled
                                    type="button"
                                    class="ui-rcp__btn"
                                    aria-label={`Review: ${event().title}`}
                                    onClick={() => run(event(), "review")}
                                  >
                                    Review
                                  </Button>
                                </Show>
                                <Show
                                  when={
                                    (event().action !== undefined || event().kind === "failed") &&
                                    props.onAction
                                  }
                                >
                                  <Button
                                    unstyled
                                    type="button"
                                    class="ui-rcp__btn ui-rcp__btn--main"
                                    data-focus="main"
                                    aria-label={`${event().action ?? "Retry"}: ${event().title}`}
                                    aria-busy={busy() ? "true" : undefined}
                                    disabled={busy() || undefined}
                                    ref={focusWhen(id, "primary")}
                                    onClick={() => run(event(), "primary")}
                                  >
                                    <Show when={busy()}>
                                      <span class="ui-rcp__spin" aria-hidden="true" />
                                    </Show>
                                    <span class="ui-rcp__btn-label">
                                      {event().action ?? "Retry"}
                                    </span>
                                  </Button>
                                </Show>
                              </Show>
                            </Show>
                          </span>
                        </li>
                      );
                    }}
                  </For>
                </ul>
              </div>
            );
          }}
        </For>
      </div>
    </section>
  );
}
