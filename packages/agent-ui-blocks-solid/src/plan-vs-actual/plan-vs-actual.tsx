/* oxlint-disable oxc/no-map-spread */

import {
  For,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/plan-vs-actual/plan-vs-actual.css";

export interface PlanStep {
  id: string;
  title: string;
  plan: number;
  deps?: string[];
  start?: number;
  end?: number;
  icon?: JSX.Element;
  /** Spend so far of the step, in USD – a focused row shows it and the header sums it. */
  cost?: number;
  /** Spend the step was planned at, in USD – summed into the header's planned budget. */
  planCost?: number;
}

export interface PlanVsActualProps {
  steps: PlanStep[];
  now?: number;
  task?: string;
  renderTime?: (ms: number) => string;
  renderCost?: (usd: number) => string;
  title?: string;
  className?: string;
}

type Vars = JSX.CSSProperties & Record<`--${string}`, string | number>;

type RowStatus = "running" | "waiting" | "done";
type Result = "on" | "late" | "early";

interface Placed {
  step: PlanStep;
  index: number;
  planStart: number;
  planEnd: number;
  start: number;
  end: number;
  status: RowStatus;
}

interface Link {
  key: string;
  from: number;
  to: number;
  a0: number;
  a1: number;
  b0: number;
}

const NO_DEPS: string[] = [];

/** A difference under this reads as on plan, and a row shows its drift once past it. */
const TOLERANCE = 1500;
/** Planned starts step by this many milliseconds when the axis needs a coarser grid. */
const GRID = [
  30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000, 7_200_000, 10_800_000,
  21_600_000, 43_200_000, 86_400_000, 172_800_000, 604_800_000,
];
/** Width of one character of a bar's tag, in px. */
const GLYPH = 7;
/** Milliseconds a gliding value takes to close 63% of its gap. */
const TAU = 110;

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** h:mm:ss past an hour, d h past a day, m:ss below it – the clock. */
function clock(seconds: number): string {
  if (seconds >= 86_400)
    return `${Math.floor(seconds / 86_400)}d ${Math.floor((seconds % 86_400) / 3600)}h`;
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}

const defaultRenderTime = (ms: number) => clock(Math.max(0, Math.round(ms / 1000)));

/** A signed duration: `+25s`, `−1:30`. */
function signed(ms: number): string {
  const total = Math.round(Math.abs(ms) / 1000);
  return `${ms < 0 ? "−" : "+"}${total < 60 ? `${total}s` : clock(total)}`;
}

const defaultRenderCost = (usd: number) =>
  usd !== 0 && Math.abs(usd) < 0.005 ? `${usd < 0 ? "-" : ""}<$0.01` : currency.format(usd);

/** `--s` / `--d` of a span; a negative span is pinned to zero width. */
function span(start: number, end: number): Vars {
  return { "--s": start, "--d": Math.max(0, end - start) };
}

interface Axis {
  range: number;
  ticks: number[];
}

/** A grid of round step widths, wide enough for the run plus a fifth headroom. */
function axisFor(plannedEnd: number, expectedEnd: number, now: number): Axis {
  const reach = Math.max(plannedEnd, expectedEnd, now) * 1.22;
  let grid = Math.max(plannedEnd, expectedEnd) > 240_000 ? 60_000 : 30_000;
  for (const candidate of GRID) {
    if (candidate > grid && reach / grid > 10) grid = candidate;
  }
  const range = Math.ceil(reach / grid) * grid || grid;
  const ticks: number[] = [];
  for (let index = 1; index * grid < range; index += 1) ticks.push(index * grid);
  return { range, ticks };
}

function placeSteps(steps: PlanStep[], now: number): Placed[] {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const indexOf = new Map(steps.map((step, index) => [step.id, index]));
  const placed = new Map<string, Placed>();
  const visiting = new Set<string>();

  const place = (step: PlanStep, index: number): Placed => {
    const cached = placed.get(step.id);
    if (cached) return cached;
    visiting.add(step.id);
    const deps = (step.deps ?? NO_DEPS)
      .map((id) => byId.get(id))
      .filter((dep): dep is PlanStep => dep !== undefined && !visiting.has(dep.id))
      .map((dep) => place(dep, indexOf.get(dep.id) ?? 0));
    visiting.delete(step.id);

    const plan = Math.max(0, num(step.plan) ?? 0);
    const plannedStart = Math.max(0, ...deps.map((dep) => dep.planEnd));
    const plannedFinish = plannedStart + plan;
    const from = num(step.start);
    const to = num(step.end);
    const status: RowStatus =
      to !== undefined ? "done" : from !== undefined ? "running" : "waiting";
    let start: number;
    let end: number;
    if (to !== undefined) {
      start = from ?? to - plan;
      end = to;
    } else if (from !== undefined) {
      start = from;
      end = Math.max(now, start + plan);
    } else {
      start = Math.max(now, ...deps.map((dep) => dep.end));
      end = start + plan;
    }
    const row: Placed = {
      step,
      index,
      planStart: plannedStart,
      planEnd: plannedFinish,
      start,
      end,
      status,
    };
    placed.set(step.id, row);
    return row;
  };

  return steps.map((step, index) => place(step, index));
}

type Values = Record<string, number>;

/**
 * Eases a value that jumped more than `threshold` toward its target; anything that
 * moves less than that snaps, so a live clock never lags behind itself.
 */
function useGlide(target: Accessor<Values>, threshold: Accessor<number>): Accessor<Values> {
  const initial = untrack(() => target());
  const [shown, setShown] = createSignal<Values>(initial);
  let shownRef: Values = initial;
  let targetRef: Values = initial;
  const gliding = new Set<string>();
  let frame = 0;
  let last = 0;

  createEffect(
    () => [target(), threshold()] as const,
    ([next, limit]) => {
      targetRef = next;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      if (reduced) {
        gliding.clear();
      } else {
        for (const [key, goal] of Object.entries(next)) {
          const from = shownRef[key] ?? goal;
          if (Math.abs(goal - from) > limit) gliding.add(key);
        }
      }
      if (frame !== 0) return;
      if (gliding.size > 0) {
        last = performance.now();
        const tick = (time: number) => {
          const delta = Math.min(64, time - last);
          last = time;
          const current = shownRef;
          const values: Values = {};
          for (const [key, goal] of Object.entries(targetRef)) {
            if (!gliding.has(key)) {
              values[key] = goal;
              continue;
            }
            const from = current[key] ?? goal;
            const eased = from + (goal - from) * (1 - Math.exp(-delta / TAU));
            if (Math.abs(goal - eased) <= limit * 0.04) {
              gliding.delete(key);
              values[key] = goal;
            } else {
              values[key] = eased;
            }
          }
          shownRef = values;
          setShown(values);
          frame = gliding.size > 0 ? requestAnimationFrame(tick) : 0;
        };
        frame = requestAnimationFrame(tick);
        return;
      }
      const current = shownRef;
      const values: Values = {};
      let changed = false;
      for (const [key, goal] of Object.entries(next)) {
        values[key] = goal;
        if (current[key] !== goal) changed = true;
      }
      if (changed) {
        shownRef = values;
        setShown(values);
      }
    },
  );

  onSettled(() => () => {
    if (frame !== 0) cancelAnimationFrame(frame);
  });

  return shown;
}

function StateIcon(props: { status: RowStatus }) {
  if (props.status === "done") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path
          d="M3 7.4 5.7 10 11 4.2"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    );
  }
  if (props.status === "running") {
    return (
      <svg
        class="ui-pvac__spin"
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="7"
          cy="7"
          r="5"
          stroke="currentColor"
          stroke-opacity="0.22"
          stroke-width="1.5"
        />
        <path
          d="M7 2a5 5 0 0 1 5 5"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle
        cx="7"
        cy="7"
        r="4.5"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-dasharray="2 2"
      />
    </svg>
  );
}

export function PlanVsActual(props: PlanVsActualProps) {
  const titleId = createUniqueId();
  let bodyEl: HTMLDivElement | undefined;
  const [focusId, setFocusId] = createSignal<string | null>(null);
  const [trackWidth, setTrackWidth] = createSignal(0);

  const liveNow = (): number => num(props.now) ?? 0;
  const placed = createMemo<Placed[]>(() => placeSteps(props.steps, liveNow()));

  const plannedEnd = createMemo(() => Math.max(0, ...placed().map((row) => row.planEnd)));
  const expectedEnd = createMemo(() => Math.max(0, ...placed().map((row) => row.end)));
  const allDone = createMemo(() => placed().every((row) => row.status === "done"));
  const axis = createMemo(() => axisFor(plannedEnd(), expectedEnd(), liveNow()));
  const range = () => axis().range;
  const ticks = () => axis().ticks;
  const drift = () => expectedEnd() - plannedEnd();

  const glides = createMemo<Values>(() => {
    const values: Values = { eta: expectedEnd() };
    for (const row of placed()) {
      values[`${row.step.id}:s`] = row.start;
      values[`${row.step.id}:e`] = row.end;
    }
    return values;
  });
  const glide = useGlide(glides, () => range() * 0.012);
  const eta = () => glide().eta ?? expectedEnd();
  const shown = createMemo<Placed[]>(() =>
    placed().map((row) =>
      row.status === "waiting"
        ? {
            ...row,
            start: glide()[`${row.step.id}:s`] ?? row.start,
            end: glide()[`${row.step.id}:e`] ?? row.end,
          }
        : row,
    ),
  );

  createEffect(
    () => props.steps.length > 0,
    (anySteps) => {
      if (!anySteps) return;
      const track = bodyEl?.querySelector(".ui-pvac__track");
      if (!track) return;
      const measure = () => setTrackWidth(() => track.getBoundingClientRect().width);
      measure();
      if (typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(measure);
      observer.observe(track);
      return () => observer.disconnect();
    },
  );

  const result = createMemo<Result>(() => {
    const gap = drift();
    return Math.abs(gap) < TOLERANCE ? "on" : gap > 0 ? "late" : "early";
  });
  const resultText = createMemo(() => {
    const gap = drift();
    return result() === "on"
      ? "On plan"
      : gap > 0
        ? `${signed(gap)} ${allDone() ? "late" : "behind"}`
        : `${signed(gap).slice(1)} ${allDone() ? "early" : "ahead"}`;
  });

  const spent = createMemo(() => props.steps.reduce((sum, step) => sum + (num(step.cost) ?? 0), 0));
  const plannedCost = createMemo(() =>
    props.steps.reduce((sum, step) => sum + (num(step.planCost) ?? 0), 0),
  );
  const hasCost = createMemo(() =>
    props.steps.some((step) => num(step.cost) !== undefined || num(step.planCost) !== undefined),
  );

  const focused = createMemo(() => shown().find((row) => row.step.id === focusId()) ?? null);
  const graph = createMemo(() => {
    const lit = new Set<string>();
    const links: Link[] = [];
    const focus = focused();
    if (focus) {
      lit.add(focus.step.id);
      const connect = (from: Placed, to: Placed) => {
        lit.add(from.step.id);
        lit.add(to.step.id);
        links.push({
          key: `${from.step.id}-${to.step.id}`,
          from: from.index,
          to: to.index,
          a0: from.start,
          a1: from.end,
          b0: Math.max(from.end, to.start),
        });
      };
      for (const id of focus.step.deps ?? NO_DEPS) {
        const dep = shown().find((row) => row.step.id === id);
        if (dep) connect(dep, focus);
      }
      for (const row of shown()) {
        if ((row.step.deps ?? NO_DEPS).includes(focus.step.id)) connect(focus, row);
      }
    }
    return { lit, links };
  });

  const renderTime = (ms: number): string => (props.renderTime ?? defaultRenderTime)(ms);
  const renderCost = (usd: number): string => (props.renderCost ?? defaultRenderCost)(usd);
  const title = (): string => (props.title === undefined ? "Plan vs actual" : props.title);

  return (
    <div
      class={cn("ui-pvac", props.className)}
      style={withVars({ "--ui-pvac-range": range(), "--ui-pvac-rows": shown().length })}
    >
      <header class="ui-pvac__head">
        <span class="ui-pvac__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1.5" y="2.5" width="7" height="3" rx="1.5" fill="currentColor" />
            <rect x="5" y="6.5" width="8" height="3" rx="1.5" fill="currentColor" opacity="0.6" />
            <rect
              x="8.5"
              y="10.5"
              width="6"
              height="3"
              rx="1.5"
              fill="currentColor"
              opacity="0.32"
            />
          </svg>
        </span>
        <span class="ui-pvac__title" id={titleId} dir="auto" title={title()}>
          {title()}
        </span>
        {props.task && (
          <span class="ui-pvac__task" dir="auto" title={props.task}>
            {props.task}
          </span>
        )}
        <dl class="ui-pvac__stats">
          <div
            class="ui-pvac__stat"
            data-over={!allDone() && liveNow() > plannedEnd() ? "" : undefined}
          >
            <dt>Time</dt>
            <dd>
              <b class="ui-pvac__live" data-live={allDone() ? undefined : ""}>
                {renderTime(allDone() ? expectedEnd() : liveNow())}
              </b>
              <span>{` / ${renderTime(plannedEnd())}`}</span>
            </dd>
          </div>
          {hasCost() && (
            <div
              class="ui-pvac__stat"
              data-over={plannedCost() > 0 && spent() > plannedCost() ? "" : undefined}
            >
              <dt>Cost</dt>
              <dd>
                <b class="ui-pvac__live" data-live={allDone() ? undefined : ""}>
                  {renderCost(spent())}
                </b>
                {plannedCost() > 0 && <span>{` / ${renderCost(plannedCost())}`}</span>}
              </dd>
            </div>
          )}
        </dl>
        <span class="ui-pvac__verdict" data-state={result()}>
          {resultText()}
        </span>
      </header>
      <div
        ref={(element) => (bodyEl = element)}
        class="ui-pvac__body"
        role="list"
        aria-labelledby={titleId}
        data-focus={focused() ? "" : undefined}
      >
        <div class="ui-pvac__layer" aria-hidden="true">
          <For each={ticks()} keyed={(tick) => tick}>
            {(tick) => {
              const label = () => renderTime(tick());
              return (
                <span
                  class="ui-pvac__tick"
                  data-flip={
                    trackWidth() > 0 &&
                    (tick() / range()) * trackWidth() + 6 + label().length * GLYPH > trackWidth()
                      ? ""
                      : undefined
                  }
                  style={withVars({ "--v": tick() })}
                >
                  <span>{label()}</span>
                </span>
              );
            }}
          </For>
          {Math.abs(drift()) >= TOLERANCE && (
            <span
              class="ui-pvac__gap"
              data-state={drift() > 0 ? "late" : "early"}
              style={withVars(span(Math.min(plannedEnd(), eta()), Math.max(plannedEnd(), eta())))}
            />
          )}
          <span
            class="ui-pvac__finish"
            data-kind="plan"
            data-side={drift() < 0 ? "right" : "left"}
            style={withVars({ "--v": plannedEnd() })}
          >
            <span>{`Plan ${renderTime(plannedEnd())}`}</span>
          </span>
          <span
            class="ui-pvac__finish"
            data-kind="eta"
            data-side={drift() < 0 ? "left" : "right"}
            data-state={result()}
            data-hidden={Math.abs(drift()) < TOLERANCE ? "" : undefined}
            style={withVars({ "--v": eta() })}
          >
            <span>{`${allDone() ? "Done" : "ETA"} ${renderTime(expectedEnd())}`}</span>
          </span>
          {!allDone() && <span class="ui-pvac__now" style={withVars({ "--v": liveNow() })} />}
        </div>
        <div class="ui-pvac__axis" aria-hidden="true">
          Step
        </div>
        <For each={shown()} keyed={(row) => row.step.id}>
          {(row) => {
            const plan = () => Math.max(0, num(row().step.plan) ?? 0);
            const elapsed = () =>
              row().status === "done"
                ? row().end - row().start
                : row().status === "running"
                  ? liveNow() - row().start
                  : 0;
            const over = () => row().status !== "waiting" && elapsed() - plan() >= TOLERANCE;
            const late = () => (row().status === "done" || over() ? elapsed() - plan() : 0);
            const end = () => (row().status === "running" ? liveNow() : row().end);
            const showDiff = () =>
              (row().status === "done" || over()) && Math.abs(late()) >= TOLERANCE;
            const isFocused = () => focusId() === row().step.id;
            const cost = () => num(row().step.cost);
            const costText = () => (cost() !== undefined && isFocused() ? renderCost(cost()!) : "");
            const diffText = () => (showDiff() ? signed(late()) : "");
            const text = () =>
              row().status === "waiting"
                ? renderTime(plan())
                : `${renderTime(elapsed())}${diffText()}${costText()}`;
            const tagWidth = () =>
              text().length * GLYPH + 8 + (diffText() ? 13 : 0) + (costText() ? 10 : 0);
            const tagStart = () => Math.min(row().start, row().planStart);
            const tagEnd = () => Math.max(row().end, row().planEnd);
            const side = (): "before" | "after" => {
              let placement: "before" | "after" = tagEnd() / range() > 0.8 ? "before" : "after";
              const width = trackWidth();
              if (width > 0) {
                const after = width - (tagEnd() / range()) * width - 3;
                const before = (tagStart() / range()) * width - 3;
                if (placement === "after" && tagWidth() > after && before > after) {
                  placement = "before";
                } else if (placement === "before" && tagWidth() > before && after > before) {
                  placement = "after";
                }
              }
              return placement;
            };
            const ariaLabel = () =>
              `${row().step.title}: ${
                row().status === "done"
                  ? `took ${renderTime(elapsed())}, planned ${renderTime(plan())}`
                  : row().status === "running"
                    ? `running for ${renderTime(elapsed())} of ${renderTime(plan())} planned`
                    : `starts in about ${renderTime(Math.max(0, Math.round((row().start - liveNow()) / 1000)) * 1000)}`
              }${cost() === undefined ? "" : `, ${renderCost(cost()!)}`}`;
            return (
              <div
                class="ui-pvac__row"
                role="listitem"
                tabindex={0}
                data-status={row().status}
                data-lit={graph().lit.has(row().step.id) ? "" : undefined}
                data-focus={isFocused() ? "" : undefined}
                aria-label={ariaLabel()}
                onPointerEnter={() => setFocusId(row().step.id)}
                onPointerLeave={() => setFocusId((id) => (id === row().step.id ? null : id))}
                onFocusIn={() => setFocusId(row().step.id)}
                onFocusOut={() => setFocusId((id) => (id === row().step.id ? null : id))}
              >
                <span class="ui-pvac__name">
                  <span class="ui-pvac__state" data-status={row().status}>
                    <StateIcon status={row().status} />
                  </span>
                  {row().step.icon && <span class="ui-pvac__icon">{row().step.icon}</span>}
                  <span class="ui-pvac__label" dir="auto" title={row().step.title}>
                    {row().step.title}
                  </span>
                </span>
                <span class="ui-pvac__track">
                  {row().status === "waiting" ? (
                    <span
                      class="ui-pvac__bar"
                      data-kind="forecast"
                      style={withVars(span(row().start, row().end))}
                    />
                  ) : (
                    <>
                      {row().status === "running" && !over() && (
                        <span
                          class="ui-pvac__bar"
                          data-kind="forecast"
                          data-rest=""
                          style={withVars(span(liveNow(), row().end))}
                        />
                      )}
                      <span
                        class="ui-pvac__bar"
                        data-kind="actual"
                        data-status={row().status}
                        data-over={over() ? "" : undefined}
                        style={withVars(span(row().start, end()))}
                      />
                      {over() && (
                        <span
                          class="ui-pvac__bar"
                          data-kind="over"
                          data-status={row().status}
                          style={withVars(span(row().start + plan(), end()))}
                        />
                      )}
                    </>
                  )}
                  <span
                    class="ui-pvac__ghost"
                    style={withVars(span(row().planStart, row().planEnd))}
                  />
                  <span
                    class="ui-pvac__tag"
                    data-side={side()}
                    data-status={row().status}
                    style={withVars({
                      "--s": side() === "after" ? tagEnd() : tagStart(),
                      "--tw": tagWidth(),
                    })}
                  >
                    {row().status === "waiting" ? (
                      text()
                    ) : (
                      <>
                        <span class="ui-pvac__took">{renderTime(elapsed())}</span>
                        {showDiff() && (
                          <span class="ui-pvac__diff" data-late={late() > 0 ? "" : undefined}>
                            {diffText()}
                          </span>
                        )}
                        {costText() && <span class="ui-pvac__cost">{costText()}</span>}
                      </>
                    )}
                  </span>
                </span>
              </div>
            );
          }}
        </For>
        <div class="ui-pvac__links" aria-hidden="true">
          <For each={graph().links} keyed={(link) => link.key}>
            {(link) => (
              <span
                class="ui-pvac__link"
                style={withVars({
                  "--a0": link().a0,
                  "--a1": link().a1,
                  "--b0": link().b0,
                  "--from": link().from,
                  "--to": link().to,
                })}
              />
            )}
          </For>
        </div>
        <div class="ui-pvac__foot" aria-hidden="true">
          <span class="ui-pvac__key" data-kind="plan">
            Plan
          </span>
          <span class="ui-pvac__key" data-kind="actual">
            Actual
          </span>
          <span class="ui-pvac__key" data-kind="over">
            Over plan
          </span>
        </div>
      </div>
    </div>
  );
}
