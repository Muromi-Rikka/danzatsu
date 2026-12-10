"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/plan-vs-actual/plan-vs-actual.css";

export interface PlanStep {
  id: string;
  title: string;
  plan: number;
  deps?: string[];
  start?: number;
  end?: number;
  icon?: ReactNode;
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

type Vars = CSSProperties & Record<`--${string}`, string | number>;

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
function useGlide(target: Values, threshold: number): Values {
  const [shown, setShown] = useState<Values>(target);
  const shownRef = useRef(target);
  const targetRef = useRef(target);
  const gliding = useRef(new Set<string>());
  const frame = useRef(0);
  const last = useRef(0);

  useEffect(() => {
    targetRef.current = target;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduced) {
      gliding.current.clear();
    } else {
      for (const [key, goal] of Object.entries(target)) {
        const from = shownRef.current[key] ?? goal;
        if (Math.abs(goal - from) > threshold) gliding.current.add(key);
      }
    }
    if (frame.current) return;
    if (gliding.current.size > 0) {
      last.current = performance.now();
      const tick = (time: number) => {
        const delta = Math.min(64, time - last.current);
        last.current = time;
        const current = shownRef.current;
        const next: Values = {};
        for (const [key, goal] of Object.entries(targetRef.current)) {
          if (!gliding.current.has(key)) {
            next[key] = goal;
            continue;
          }
          const from = current[key] ?? goal;
          const eased = from + (goal - from) * (1 - Math.exp(-delta / TAU));
          if (Math.abs(goal - eased) <= threshold * 0.04) {
            gliding.current.delete(key);
            next[key] = goal;
          } else {
            next[key] = eased;
          }
        }
        shownRef.current = next;
        setShown(next);
        frame.current = gliding.current.size > 0 ? requestAnimationFrame(tick) : 0;
      };
      frame.current = requestAnimationFrame(tick);
      return;
    }
    const current = shownRef.current;
    const next: Values = {};
    let changed = false;
    for (const [key, goal] of Object.entries(target)) {
      next[key] = goal;
      if (current[key] !== goal) changed = true;
    }
    if (changed) {
      shownRef.current = next;
      // eslint-disable-next-line react/set-state-in-effect -- the glide's next frame lands as state
      setShown(next);
    }
  }, [target, threshold]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return shown;
}

function StateIcon({ status }: { status: RowStatus }) {
  if (status === "done") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path
          d="M3 7.4 5.7 10 11 4.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (status === "running") {
    return (
      <svg
        className="ui-pvac__spin"
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="7" cy="7" r="5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
        <path
          d="M7 2a5 5 0 0 1 5 5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2" />
    </svg>
  );
}

export function PlanVsActual({
  steps,
  now = 0,
  task,
  renderTime = defaultRenderTime,
  renderCost = defaultRenderCost,
  title = "Plan vs actual",
  className,
}: PlanVsActualProps) {
  const titleId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);

  const liveNow = num(now) ?? 0;
  const placed = useMemo(() => placeSteps(steps, liveNow), [steps, liveNow]);

  const plannedEnd = Math.max(0, ...placed.map((row) => row.planEnd));
  const expectedEnd = Math.max(0, ...placed.map((row) => row.end));
  const allDone = placed.every((row) => row.status === "done");
  const { range, ticks } = axisFor(plannedEnd, expectedEnd, liveNow);
  const drift = expectedEnd - plannedEnd;

  const glides: Values = useMemo(() => {
    const values: Values = { eta: expectedEnd };
    for (const row of placed) {
      values[`${row.step.id}:s`] = row.start;
      values[`${row.step.id}:e`] = row.end;
    }
    return values;
  }, [placed, expectedEnd]);
  const glide = useGlide(glides, range * 0.012);
  const eta = glide.eta ?? expectedEnd;
  const shown = useMemo(
    () =>
      placed.map((row) =>
        row.status === "waiting"
          ? {
              ...row,
              start: glide[`${row.step.id}:s`] ?? row.start,
              end: glide[`${row.step.id}:e`] ?? row.end,
            }
          : row,
      ),
    [placed, glide],
  );

  const hasSteps = steps.length > 0;

  useLayoutEffect(() => {
    if (!hasSteps) return;
    const track = bodyRef.current?.querySelector(".ui-pvac__track");
    if (!track) return;
    const measure = () => setTrackWidth(track.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [hasSteps]);

  const result: Result = Math.abs(drift) < TOLERANCE ? "on" : drift > 0 ? "late" : "early";
  const resultText =
    result === "on"
      ? "On plan"
      : drift > 0
        ? `${signed(drift)} ${allDone ? "late" : "behind"}`
        : `${signed(drift).slice(1)} ${allDone ? "early" : "ahead"}`;

  const spent = steps.reduce((sum, step) => sum + (num(step.cost) ?? 0), 0);
  const plannedCost = steps.reduce((sum, step) => sum + (num(step.planCost) ?? 0), 0);
  const hasCost = steps.some(
    (step) => num(step.cost) !== undefined || num(step.planCost) !== undefined,
  );

  const focused = shown.find((row) => row.step.id === focusId) ?? null;
  const lit = new Set<string>();
  const links: Link[] = [];
  if (focused) {
    lit.add(focused.step.id);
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
    for (const id of focused.step.deps ?? NO_DEPS) {
      const dep = shown.find((row) => row.step.id === id);
      if (dep) connect(dep, focused);
    }
    for (const row of shown) {
      if ((row.step.deps ?? NO_DEPS).includes(focused.step.id)) connect(focused, row);
    }
  }

  return (
    <div
      className={cn("ui-pvac", className)}
      style={{ "--ui-pvac-range": range, "--ui-pvac-rows": shown.length } as Vars}
    >
      <header className="ui-pvac__head">
        <span className="ui-pvac__mark">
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
        <span className="ui-pvac__title" id={titleId} dir="auto" title={title}>
          {title}
        </span>
        {task && (
          <span className="ui-pvac__task" dir="auto" title={task}>
            {task}
          </span>
        )}
        <dl className="ui-pvac__stats">
          <div
            className="ui-pvac__stat"
            data-over={!allDone && liveNow > plannedEnd ? "" : undefined}
          >
            <dt>Time</dt>
            <dd>
              <b className="ui-pvac__live" data-live={allDone ? undefined : ""}>
                {renderTime(allDone ? expectedEnd : liveNow)}
              </b>
              <span>{` / ${renderTime(plannedEnd)}`}</span>
            </dd>
          </div>
          {hasCost && (
            <div
              className="ui-pvac__stat"
              data-over={plannedCost > 0 && spent > plannedCost ? "" : undefined}
            >
              <dt>Cost</dt>
              <dd>
                <b className="ui-pvac__live" data-live={allDone ? undefined : ""}>
                  {renderCost(spent)}
                </b>
                {plannedCost > 0 && <span>{` / ${renderCost(plannedCost)}`}</span>}
              </dd>
            </div>
          )}
        </dl>
        <span className="ui-pvac__verdict" data-state={result}>
          {resultText}
        </span>
      </header>
      <div
        ref={bodyRef}
        className="ui-pvac__body"
        role="list"
        aria-labelledby={titleId}
        data-focus={focused ? "" : undefined}
      >
        <div className="ui-pvac__layer" aria-hidden="true">
          {ticks.map((tick) => {
            const label = renderTime(tick);
            return (
              <span
                key={tick}
                className="ui-pvac__tick"
                data-flip={
                  trackWidth > 0 &&
                  (tick / range) * trackWidth + 6 + label.length * GLYPH > trackWidth
                    ? ""
                    : undefined
                }
                style={{ "--v": tick } as Vars}
              >
                <span>{label}</span>
              </span>
            );
          })}
          {Math.abs(drift) >= TOLERANCE && (
            <span
              className="ui-pvac__gap"
              data-state={drift > 0 ? "late" : "early"}
              style={span(Math.min(plannedEnd, eta), Math.max(plannedEnd, eta))}
            />
          )}
          <span
            className="ui-pvac__finish"
            data-kind="plan"
            data-side={drift < 0 ? "right" : "left"}
            style={{ "--v": plannedEnd } as Vars}
          >
            <span>{`Plan ${renderTime(plannedEnd)}`}</span>
          </span>
          <span
            className="ui-pvac__finish"
            data-kind="eta"
            data-side={drift < 0 ? "left" : "right"}
            data-state={result}
            data-hidden={Math.abs(drift) < TOLERANCE ? "" : undefined}
            style={{ "--v": eta } as Vars}
          >
            <span>{`${allDone ? "Done" : "ETA"} ${renderTime(expectedEnd)}`}</span>
          </span>
          {!allDone && <span className="ui-pvac__now" style={{ "--v": liveNow } as Vars} />}
        </div>
        <div className="ui-pvac__axis" aria-hidden="true">
          Step
        </div>
        {shown.map((row) => {
          const plan = Math.max(0, num(row.step.plan) ?? 0);
          const elapsed =
            row.status === "done"
              ? row.end - row.start
              : row.status === "running"
                ? liveNow - row.start
                : 0;
          const over = row.status !== "waiting" && elapsed - plan >= TOLERANCE;
          const late = row.status === "done" || over ? elapsed - plan : 0;
          const end = row.status === "running" ? liveNow : row.end;
          const showDiff = (row.status === "done" || over) && Math.abs(late) >= TOLERANCE;
          const isFocused = focusId === row.step.id;
          const cost = num(row.step.cost);
          const costText = cost !== undefined && isFocused ? renderCost(cost) : "";
          const diffText = showDiff ? signed(late) : "";
          const text =
            row.status === "waiting"
              ? renderTime(plan)
              : `${renderTime(elapsed)}${diffText}${costText}`;
          const tagWidth = text.length * GLYPH + 8 + (diffText ? 13 : 0) + (costText ? 10 : 0);
          const tagStart = Math.min(row.start, row.planStart);
          const tagEnd = Math.max(row.end, row.planEnd);
          let side: "before" | "after" = tagEnd / range > 0.8 ? "before" : "after";
          if (trackWidth > 0) {
            const after = trackWidth - (tagEnd / range) * trackWidth - 3;
            const before = (tagStart / range) * trackWidth - 3;
            if (side === "after" && tagWidth > after && before > after) side = "before";
            else if (side === "before" && tagWidth > before && after > before) side = "after";
          }
          return (
            <div
              key={row.step.id}
              className="ui-pvac__row"
              role="listitem"
              tabIndex={0}
              data-status={row.status}
              data-lit={lit.has(row.step.id) ? "" : undefined}
              data-focus={isFocused ? "" : undefined}
              aria-label={`${row.step.title}: ${
                row.status === "done"
                  ? `took ${renderTime(elapsed)}, planned ${renderTime(plan)}`
                  : row.status === "running"
                    ? `running for ${renderTime(elapsed)} of ${renderTime(plan)} planned`
                    : `starts in about ${renderTime(Math.max(0, Math.round((row.start - liveNow) / 1000)) * 1000)}`
              }${cost === undefined ? "" : `, ${renderCost(cost)}`}`}
              onPointerEnter={() => setFocusId(row.step.id)}
              onPointerLeave={() => setFocusId((id) => (id === row.step.id ? null : id))}
              onFocus={() => setFocusId(row.step.id)}
              onBlur={() => setFocusId((id) => (id === row.step.id ? null : id))}
            >
              <span className="ui-pvac__name">
                <span className="ui-pvac__state" data-status={row.status}>
                  <StateIcon status={row.status} />
                </span>
                {row.step.icon && <span className="ui-pvac__icon">{row.step.icon}</span>}
                <span className="ui-pvac__label" dir="auto" title={row.step.title}>
                  {row.step.title}
                </span>
              </span>
              <span className="ui-pvac__track">
                {row.status === "waiting" ? (
                  <span
                    className="ui-pvac__bar"
                    data-kind="forecast"
                    style={span(row.start, row.end)}
                  />
                ) : (
                  <>
                    {row.status === "running" && !over && (
                      <span
                        className="ui-pvac__bar"
                        data-kind="forecast"
                        data-rest=""
                        style={span(liveNow, row.end)}
                      />
                    )}
                    <span
                      className="ui-pvac__bar"
                      data-kind="actual"
                      data-status={row.status}
                      data-over={over ? "" : undefined}
                      style={span(row.start, end)}
                    />
                    {over && (
                      <span
                        className="ui-pvac__bar"
                        data-kind="over"
                        data-status={row.status}
                        style={span(row.start + plan, end)}
                      />
                    )}
                  </>
                )}
                <span className="ui-pvac__ghost" style={span(row.planStart, row.planEnd)} />
                <span
                  className="ui-pvac__tag"
                  data-side={side}
                  data-status={row.status}
                  style={{ "--s": side === "after" ? tagEnd : tagStart, "--tw": tagWidth } as Vars}
                >
                  {row.status === "waiting" ? (
                    text
                  ) : (
                    <>
                      <span className="ui-pvac__took">{renderTime(elapsed)}</span>
                      {showDiff && (
                        <span className="ui-pvac__diff" data-late={late > 0 ? "" : undefined}>
                          {diffText}
                        </span>
                      )}
                      {costText && <span className="ui-pvac__cost">{costText}</span>}
                    </>
                  )}
                </span>
              </span>
            </div>
          );
        })}
        <div className="ui-pvac__links" aria-hidden="true">
          {links.map((link) => (
            <span
              key={link.key}
              className="ui-pvac__link"
              style={
                {
                  "--a0": link.a0,
                  "--a1": link.a1,
                  "--b0": link.b0,
                  "--from": link.from,
                  "--to": link.to,
                } as Vars
              }
            />
          ))}
        </div>
        <div className="ui-pvac__foot" aria-hidden="true">
          <span className="ui-pvac__key" data-kind="plan">
            Plan
          </span>
          <span className="ui-pvac__key" data-kind="actual">
            Actual
          </span>
          <span className="ui-pvac__key" data-kind="over">
            Over plan
          </span>
        </div>
      </div>
    </div>
  );
}
