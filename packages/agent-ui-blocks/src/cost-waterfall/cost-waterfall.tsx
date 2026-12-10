"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/cost-waterfall/cost-waterfall.css";
import { Button } from "@danzatsu/agent-ui/button";

export type CostStepKind = "agent" | "llm" | "tool";
export type CostStepStatus = "running" | "done" | "failed";
export type CostMode = "cost" | "tokens";

export interface CostStep {
  id: string;
  name: string;
  kind: CostStepKind;
  status: CostStepStatus;
  model?: string;
  detail?: string;
  icon?: ReactNode;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  duration?: number;
  input?: string;
  output?: string;
  error?: string;
  children?: CostStep[];
}

export interface CostWaterfallProps {
  steps: CostStep[];
  task?: string;
  status?: CostStepStatus;
  mode?: CostMode;
  defaultMode?: CostMode;
  onModeChange?: (mode: CostMode) => void;
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, step?: CostStep) => void;
  maxHeight?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

type Style = CSSProperties & Record<string, string | number>;

interface Row {
  step: CostStep;
  depth: number;
  parentId: string | undefined;
  hidden: boolean;
  start: number;
  size: number;
  split: number;
  credit: boolean;
}

const KIND_WORD: Record<CostStepKind, string> = {
  agent: "Sub-agent",
  llm: "LLM call",
  tool: "Tool call",
};

const STATUS_WORD: Record<CostStepStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const LABELS: Record<CostStepKind, [string, string]> = {
  agent: ["Task", "Result"],
  llm: ["Prompt", "Response"],
  tool: ["Input", "Output"],
};

const RUNNING_HINT: Record<CostStepKind, string> = {
  agent: "Still working…",
  llm: "Waiting for the response…",
  tool: "Running…",
};

const NO_IDS: string[] = [];
const RANGE_GLIDE_MS = 720;
const ROW_DELAY_MS = 36;
const ROW_DELAY_BASE_MS = 60;
const ROW_DELAY_MAX_MS = 400;
const SWITCH_MS = 600;
const CLOSE_MS = 240;

function finite(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined;
}

function dollars(amount: number): string {
  if (amount < 0) return `−${dollars(-amount)}`;
  if (amount === 0) return "$0";
  if (amount < 0.001) return "<$0.001";
  if (amount < 0.01) return `$${amount.toFixed(3)}`;
  if (amount < 10) return `$${amount.toFixed(2)}`;
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

function countUp(value: number): string {
  if (value < 1_000) return String(Math.round(value));
  if (value < 100_000) return `${(value / 1_000).toFixed(1)}k`;
  if (value < 999_500) return `${Math.round(value / 1_000)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

function clockLabel(ms: number): string {
  if (ms < 1_000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1_000).toFixed(1)}s`;
  const seconds = Math.round(ms / 1_000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function reduceMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function easeOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - (-2 * value + 2) ** 3 / 2;
}

function niceCeil(value: number): number {
  const unit = 10 ** Math.floor(Math.log10(value));
  const mantissa =
    [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((step) => step * unit >= value - 1e-12) ?? 10;
  return mantissa * unit;
}

function tickStep(range: number, count: number): number {
  const unit = range / count;
  const floor = 10 ** Math.floor(Math.log10(unit));
  return ([1, 2, 5, 10].find((step) => step * floor >= unit - 1e-12) ?? 10) * floor;
}

function ownValue(step: CostStep, mode: CostMode): number {
  if (mode === "cost") return finite(step.cost) ?? 0;
  return Math.max(0, finite(step.tokensIn) ?? 0) + Math.max(0, finite(step.tokensOut) ?? 0);
}

function tokensOf(step: CostStep): [number, number] {
  return (step.children ?? []).reduce<[number, number]>(
    (totals, child) => {
      const [into, out] = tokensOf(child);
      return [totals[0] + into, totals[1] + out];
    },
    [Math.max(0, finite(step.tokensIn) ?? 0), Math.max(0, finite(step.tokensOut) ?? 0)],
  );
}

function costOf(step: CostStep): number {
  return (
    (finite(step.cost) ?? 0) + (step.children ?? []).reduce((sum, child) => sum + costOf(child), 0)
  );
}

function knowsCost(step: CostStep): boolean {
  return finite(step.cost) !== undefined || (step.children ?? []).some(knowsCost);
}

function allOf(step: CostStep): CostStep[] {
  return [step, ...(step.children ?? []).flatMap(allOf)];
}

function descendantsOf(step: CostStep): CostStep[] {
  return (step.children ?? []).flatMap(allOf);
}

function hasRunning(step: CostStep): boolean {
  return step.status === "running" || (step.children ?? []).some(hasRunning);
}

function findStep(steps: readonly CostStep[], id: string): CostStep | undefined {
  for (const step of steps) {
    if (step.id === id) return step;
    const hit = step.children ? findStep(step.children, id) : undefined;
    if (hit) return hit;
  }
  return undefined;
}

function autosize(node: HTMLParagraphElement | null): void {
  if (!node) return;
  if (node.scrollHeight > node.clientHeight + 1) node.tabIndex = 0;
  else node.removeAttribute("tabindex");
}

function SparkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      />
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function ChevronGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function SpinnerGlyph() {
  return (
    <svg
      className="ui-cwfc__spin"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2.5"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.5"
      />
    </svg>
  );
}

function WarningGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <path
        d="M12 9V13"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
      />
      <path
        d="M12 16.8V17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.6"
      />
    </svg>
  );
}

export function CostWaterfall({
  steps,
  task,
  status,
  mode,
  defaultMode = "cost",
  onModeChange,
  collapsed,
  defaultCollapsed = NO_IDS,
  onCollapsedChange,
  openId,
  defaultOpenId = null,
  onOpenChange,
  maxHeight,
  renderCost = dollars,
  title = "Run cost",
  className,
}: CostWaterfallProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const shownRange = useRef(0);
  const firstRange = useRef(true);
  const rangeFrame = useRef(0);
  const shownMode = useRef(mode ?? defaultMode);
  const firstSwitch = useRef(true);
  const previousOpen = useRef<string | null>(null);
  const pendingFocus = useRef<string | null>(null);

  const [trackW, setTrackW] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | undefined>(undefined);
  const [delayBook, setDelayBook] = useState<{ seeded: boolean; values: Map<string, number> }>({
    seeded: false,
    values: new Map(),
  });

  const allSteps = useMemo(() => steps.flatMap(allOf), [steps]);

  const openPayload = useCallback(
    (next: string | null) => {
      onOpenChange?.(next, next === null ? undefined : findStep(steps, next));
    },
    [onOpenChange, steps],
  );

  const [metric, setMetric] = useChange<CostMode>(mode, defaultMode, onModeChange);
  const [closedList, setClosed] = useChange<string[]>(
    collapsed,
    defaultCollapsed,
    onCollapsedChange,
  );
  const [open, setOpen] = useChange<string | null>(openId, defaultOpenId, openPayload);
  const folded = useMemo(() => new Set(closedList), [closedList]);

  const { rows, reach } = useMemo(() => {
    const list: Row[] = [];
    let end = 0;
    let max = 0;
    const walk = (step: CostStep, depth: number, parentId: string | undefined, hidden: boolean) => {
      const row: Row = {
        step,
        depth,
        parentId,
        hidden,
        start: end,
        size: 0,
        split: 0,
        credit: false,
      };
      list.push(row);
      end += ownValue(step, metric);
      max = Math.max(max, end);
      const childHidden = hidden || folded.has(step.id);
      for (const child of step.children ?? []) walk(child, depth + 1, step.id, childHidden);
      row.credit = end < row.start;
      row.size = Math.abs(end - row.start);
      row.start = Math.max(0, Math.min(row.start, end));
      const [into, out] = tokensOf(step);
      row.split = metric === "tokens" && into + out > 0 ? out / (into + out) : 0;
    };
    for (const step of steps) walk(step, 0, undefined, false);
    return { rows: list, reach: max };
  }, [steps, metric, folded]);

  const axis = niceCeil(Math.max(metric === "cost" ? 0.1 : 10_000, reach * 1.08));
  const tickCount = Math.min(6, Math.max(2, Math.round((trackW || 400) / 90)));
  const step = tickStep(axis, tickCount);
  const ticks: number[] = [];
  for (let value = 0; value < axis - step * 0.01; value += step) {
    ticks.push(Number(value.toPrecision(6)));
  }

  const visible = useMemo(() => rows.filter((row) => !row.hidden), [rows]);

  const activeId = useMemo(() => {
    let id = focusId;
    let row = id === undefined ? undefined : rows.find((entry) => entry.step.id === id);
    while (row?.hidden) {
      id = row.parentId;
      row = id === undefined ? undefined : rows.find((entry) => entry.step.id === id);
    }
    if (!visible.some((entry) => entry.step.id === id)) id = visible[0]?.step.id;
    return id;
  }, [focusId, rows, visible]);

  const anyRunning = allSteps.some((entry) => entry.status === "running");
  const runState =
    status ??
    (anyRunning
      ? "running"
      : allSteps.some((entry) => entry.status === "failed") && steps.at(-1)?.status === "failed"
        ? "failed"
        : "done");

  let tokensIn = 0;
  let tokensOut = 0;
  for (const entry of steps) {
    const [into, out] = tokensOf(entry);
    tokensIn += into;
    tokensOut += out;
  }
  const totalCost = steps.reduce((sum, entry) => sum + costOf(entry), 0);

  const priced = allSteps.filter(
    (entry) => entry.kind !== "agent" && (finite(entry.cost) ?? 0) > 0,
  );
  const expensive = priced.length
    ? priced.reduce((best, entry) =>
        (finite(entry.cost) ?? 0) > (finite(best.cost) ?? 0) ? entry : best,
      )
    : undefined;
  const marksBest = priced.length > 1;

  const delays = new Map<string, number>();
  let fresh = 0;
  for (const row of rows) {
    const known = delayBook.values.get(row.step.id);
    if (known !== undefined) delays.set(row.step.id, known);
    else {
      delays.set(
        row.step.id,
        Math.min(
          ROW_DELAY_MAX_MS,
          (delayBook.seeded ? 0 : ROW_DELAY_BASE_MS) + fresh * ROW_DELAY_MS,
        ),
      );
      fresh += 1;
    }
  }

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return undefined;
    const observer = new ResizeObserver(() => setTrackW(layer.offsetWidth));
    observer.observe(layer);
    setTrackW(layer.offsetWidth);
    return () => observer.disconnect();
  }, []);

  // The axis glides to its next round value; bars and ticks rescale with the variable.
  useLayoutEffect(() => {
    const host = rootRef.current;
    if (!host) return undefined;
    const apply = (value: number) => host.style.setProperty("--ui-cwfc-range", String(value));
    cancelAnimationFrame(rangeFrame.current);
    const changed = shownMode.current !== metric;
    shownMode.current = metric;
    if (firstRange.current || changed || reduceMotion()) {
      firstRange.current = false;
      shownRange.current = axis;
      apply(axis);
      return undefined;
    }
    const from = shownRange.current;
    if (from === axis) return undefined;
    const started = performance.now();
    const frame = () => {
      const progress = Math.min(1, (performance.now() - started) / RANGE_GLIDE_MS);
      const value = from + (axis - from) * easeOutCubic(progress);
      shownRange.current = progress < 1 ? value : axis;
      apply(value);
      if (progress < 1) rangeFrame.current = requestAnimationFrame(frame);
    };
    rangeFrame.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rangeFrame.current);
  }, [axis, metric]);

  useEffect(() => () => cancelAnimationFrame(rangeFrame.current), []);

  useLayoutEffect(() => {
    if (firstSwitch.current || reduceMotion()) {
      firstSwitch.current = false;
      return undefined;
    }
    // oxlint-disable-next-line react/set-state-in-effect -- the switch beat starts before the next paint
    setSwitching(true);
    const timer = window.setTimeout(() => setSwitching(false), SWITCH_MS);
    return () => window.clearTimeout(timer);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the mode change is the trigger, not an input
  }, [metric]);

  // New rows keep their entry delay; later arrivals rise at once.
  useLayoutEffect(() => {
    const alive = new Set(rows.map((row) => row.step.id));
    // oxlint-disable-next-line react/set-state-in-effect -- the delays are recorded before the next paint
    setDelayBook((previous) => {
      const values = new Map(previous.values);
      let changed = false;
      for (const id of values.keys()) {
        if (!alive.has(id)) {
          values.delete(id);
          changed = true;
        }
      }
      let added = 0;
      for (const row of rows) {
        if (values.has(row.step.id)) continue;
        values.set(
          row.step.id,
          Math.min(
            ROW_DELAY_MAX_MS,
            (previous.seeded ? 0 : ROW_DELAY_BASE_MS) + added * ROW_DELAY_MS,
          ),
        );
        added += 1;
        changed = true;
      }
      if (!changed && previous.seeded) return previous;
      return { seeded: true, values };
    });
  }, [rows]);

  // A closed window keeps its last frame for the fade, then unmounts.
  useLayoutEffect(() => {
    const before = previousOpen.current;
    previousOpen.current = open;
    if (before && before !== open && !reduceMotion()) {
      // oxlint-disable-next-line react/set-state-in-effect -- the closing frame is this effect's job
      setClosing(before);
      const timer = window.setTimeout(() => setClosing(null), CLOSE_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    pendingFocus.current = null;
    const node = nodes.current.get(id);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
  });

  function moveTo(id: string | undefined) {
    if (!id) return;
    setFocusId(id);
    nodes.current.get(id)?.focus();
  }

  function toggleFold(id: string) {
    setClosed(folded.has(id) ? closedList.filter((item) => item !== id) : [...closedList, id]);
  }

  function toggleOpen(id: string) {
    setFocusId(id);
    setOpen(open === id ? null : id);
  }

  function revealExpensive(id: string) {
    const chain: string[] = [];
    let row = rows.find((entry) => entry.step.id === id);
    while (row?.parentId) {
      chain.push(row.parentId);
      row = rows.find((entry) => entry.step.id === row?.parentId);
    }
    const foldedChain = chain.filter((item) => closedList.includes(item));
    if (foldedChain.length > 0) {
      setClosed(closedList.filter((item) => !foldedChain.includes(item)));
    }
    setFocusId(id);
    setOpen(id);
    pendingFocus.current = id;
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLDivElement>, row: Row) {
    if (event.target !== event.currentTarget) return;
    const index = visible.indexOf(row);
    if (index < 0) return;
    const hasChildren = (row.step.children ?? []).length > 0;
    const isFolded = folded.has(row.step.id);
    const actions: Record<string, () => void> = {
      ArrowDown: () => moveTo(visible[index + 1]?.step.id),
      ArrowUp: () => moveTo(visible[index - 1]?.step.id),
      Home: () => moveTo(visible[0]?.step.id),
      End: () => moveTo(visible.at(-1)?.step.id),
      ArrowRight: () => {
        if (hasChildren && isFolded) toggleFold(row.step.id);
        else if (hasChildren) moveTo(visible[index + 1]?.step.id);
      },
      ArrowLeft: () => {
        if (hasChildren && !isFolded) toggleFold(row.step.id);
        else moveTo(row.parentId);
      },
      Enter: () => toggleOpen(row.step.id),
      " ": () => toggleOpen(row.step.id),
      Escape: () => {
        if (open !== null) setOpen(null);
      },
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  function closeDetails(id: string) {
    setOpen(null);
    nodes.current.get(id)?.focus();
  }

  function labelOf(row: Row): string {
    const stepValue = row.step;
    const [into, out] = tokensOf(stepValue);
    const cost = knowsCost(stepValue) ? costOf(stepValue) : undefined;
    const duration = finite(stepValue.duration);
    return [
      stepValue.name,
      KIND_WORD[stepValue.kind],
      STATUS_WORD[stepValue.status],
      cost === undefined ? "" : renderCost(cost),
      into + out > 0 ? `${countUp(into + out)} tokens` : "",
      duration === undefined ? "" : clockLabel(duration),
      marksBest && expensive?.id === stepValue.id ? "most expensive" : "",
    ]
      .filter(Boolean)
      .join(", ");
  }

  function axisLabel(value: number): string {
    if (value === 0) return metric === "cost" ? renderCost(0) : "0";
    return metric === "cost" ? renderCost(value) : countUp(value);
  }

  function detailsOf(row: Row, closingFrame: boolean) {
    const stepValue = row.step;
    const [inLabel, outLabel] = LABELS[stepValue.kind];
    const mono = stepValue.kind === "tool" ? "" : undefined;
    return (
      <div
        className="ui-cwfc__detail"
        data-closing={closingFrame ? "" : undefined}
        role="region"
        aria-label={`${stepValue.name} details`}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          closeDetails(stepValue.id);
        }}
      >
        <div className="ui-cwfc__detail-in" style={{ "--ui-cwfc-level": row.depth } as Style}>
          {row.depth > 0 ? <span className="ui-cwfc__guides" aria-hidden="true" /> : null}
          {stepValue.error ? (
            <p className="ui-cwfc__error">
              <WarningGlyph />
              <span dir="auto">{stepValue.error}</span>
            </p>
          ) : null}
          <div className="ui-cwfc__io">
            <div>
              <span>{inLabel}</span>
              <p dir="auto" data-mono={mono} ref={autosize}>
                {stepValue.input ?? "–"}
              </p>
            </div>
            <div>
              <span>{outLabel}</span>
              <p
                dir="auto"
                data-mono={mono}
                data-live={stepValue.status === "running" ? "" : undefined}
                ref={autosize}
              >
                {stepValue.output ??
                  (stepValue.status === "running" ? RUNNING_HINT[stepValue.kind] : "–")}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={cn("ui-cwfc", className)}
      data-mode={metric}
      data-switching={switching ? "" : undefined}
    >
      <header className="ui-cwfc__head">
        <span className="ui-cwfc__spark">
          <SparkIcon />
        </span>
        <span className="ui-cwfc__heading">{title}</span>
        {task ? (
          <span className="ui-cwfc__task" dir="auto" title={task}>
            {task}
          </span>
        ) : null}
        <span className="ui-cwfc__switch" role="group" aria-label="Measure by">
          {(["cost", "tokens"] as const).map((value) => (
            <Button
              unstyled
              key={value}
              type="button"
              aria-pressed={metric === value}
              onClick={() => {
                if (value === metric) return;
                setMetric(value);
              }}
            >
              {value === "cost" ? "Cost" : "Tokens"}
            </Button>
          ))}
        </span>
        <span className="ui-cwfc__pill" data-status={runState} aria-live="polite">
          {runState === "running" ? <span className="ui-cwfc__pulse" aria-hidden="true" /> : null}
          {runState === "running" ? "Live" : STATUS_WORD[runState]}
        </span>
      </header>

      <dl className="ui-cwfc__stats">
        <div className="ui-cwfc__stat">
          <dt>Total cost</dt>
          <dd>
            <span className="ui-cwfc__amount" data-live={anyRunning ? "" : undefined}>
              {renderCost(totalCost)}
            </span>
          </dd>
        </div>
        <div className="ui-cwfc__stat">
          <dt>Total tokens</dt>
          <dd>
            <span className="ui-cwfc__amount" data-live={anyRunning ? "" : undefined}>
              {countUp(tokensIn + tokensOut)}
            </span>
            <span className="ui-cwfc__sub">
              {`${countUp(tokensIn)} in · ${countUp(tokensOut)} out`}
            </span>
          </dd>
        </div>
        <div className="ui-cwfc__stat">
          <dt>Most expensive</dt>
          <dd>
            {expensive ? (
              <Button
                unstyled
                type="button"
                className="ui-cwfc__top"
                onClick={() => revealExpensive(expensive.id)}
              >
                <span className="ui-cwfc__top-name" dir="auto" title={expensive.name}>
                  {expensive.name}
                </span>
                <span className="ui-cwfc__sub">{renderCost(finite(expensive.cost) ?? 0)}</span>
              </Button>
            ) : (
              <span className="ui-cwfc__sub">–</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="ui-cwfc__body">
        <div ref={layerRef} className="ui-cwfc__layer" aria-hidden="true">
          {ticks.map((value) => (
            <span
              key={`${metric}:${value}`}
              className="ui-cwfc__tick"
              data-zero={value === 0 ? "" : undefined}
              style={{ "--v": value } as Style}
            >
              <span>{axisLabel(value)}</span>
            </span>
          ))}
        </div>

        <div className="ui-cwfc__cols" aria-hidden="true">
          <span>Step</span>
          <span />
          <span data-col="in">In</span>
          <span data-col="out">Out</span>
          <span data-col="cost">Cost</span>
          <span data-col="tok">Tokens</span>
          <span data-col="time">Time</span>
        </div>

        {rows.length === 0 ? (
          <p className="ui-cwfc__empty">
            {runState === "running" ? "Waiting for the first step…" : "No steps in this run"}
          </p>
        ) : null}

        <div
          className="ui-cwfc__rows"
          role="tree"
          aria-label={title}
          hidden={rows.length === 0}
          data-scroll={maxHeight ? "" : undefined}
          style={maxHeight ? { maxHeight } : undefined}
        >
          {rows.map((row) => {
            const { step: item } = row;
            const hasChildren = (item.children ?? []).length > 0;
            const isFolded = hasChildren && folded.has(item.id);
            const isOpen = open === item.id;
            const closingFrame = closing === item.id && !isOpen;
            const [into, out] = tokensOf(item);
            const cost = knowsCost(item) ? costOf(item) : undefined;
            const duration = finite(item.duration);
            const running = item.status === "running";
            const subtreeRunning = hasRunning(item);
            const hiddenCount = isFolded ? descendantsOf(item).length : 0;
            const numeric = {
              "--s": row.start,
              "--d": row.size,
              "--split": row.split,
            };

            return (
              <div
                key={item.id}
                className="ui-cwfc__item"
                data-hidden={row.hidden ? "" : undefined}
                style={{ "--ui-cwfc-delay": `${delays.get(item.id) ?? 0}ms` } as Style}
              >
                <div className="ui-cwfc__clip">
                  <div
                    ref={(element) => {
                      if (element) nodes.current.set(item.id, element);
                      else nodes.current.delete(item.id);
                    }}
                    className="ui-cwfc__row"
                    role="treeitem"
                    aria-level={row.depth + 1}
                    aria-expanded={hasChildren ? !isFolded : undefined}
                    aria-selected={isOpen}
                    aria-hidden={row.hidden || undefined}
                    aria-label={labelOf(row)}
                    tabIndex={!row.hidden && activeId === item.id ? 0 : -1}
                    data-kind={item.kind}
                    data-status={item.status}
                    data-parent={hasChildren ? "" : undefined}
                    data-folded={isFolded ? "" : undefined}
                    data-open={isOpen ? "" : undefined}
                    style={numeric as Style}
                    onClick={() => {
                      setFocusId(item.id);
                      setOpen(isOpen ? null : item.id);
                    }}
                    onFocus={(event) => {
                      if (event.target === event.currentTarget) setFocusId(item.id);
                    }}
                    onKeyDown={(event) => onRowKeyDown(event, row)}
                  >
                    <div className="ui-cwfc__name">
                      {row.depth > 0 ? (
                        <span
                          className="ui-cwfc__guides"
                          style={{
                            width: `calc(min(${row.depth}, var(--ui-cwfc-depth)) * var(--ui-cwfc-indent))`,
                          }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span
                        className="ui-cwfc__chev"
                        data-leaf={hasChildren ? undefined : ""}
                        aria-hidden="true"
                        onClick={(event) => {
                          if (!hasChildren) return;
                          event.stopPropagation();
                          setFocusId(item.id);
                          toggleFold(item.id);
                        }}
                      >
                        {hasChildren ? <ChevronGlyph /> : null}
                      </span>
                      <span className="ui-cwfc__icon">
                        {item.icon ?? <span className="ui-cwfc__swatch" />}
                      </span>
                      <span
                        className="ui-cwfc__label"
                        title={`${item.name}${
                          (item.model ?? item.detail) ? ` · ${item.model ?? item.detail}` : ""
                        }`}
                      >
                        <span className="ui-cwfc__title" dir="auto">
                          {item.name}
                        </span>
                        {(item.model ?? item.detail) ? (
                          <span className="ui-cwfc__model" dir="auto">
                            {item.model ?? item.detail}
                          </span>
                        ) : null}
                      </span>
                      {hiddenCount > 0 ? (
                        <span className="ui-cwfc__more">{`+${hiddenCount}`}</span>
                      ) : null}
                      {marksBest && expensive?.id === item.id ? (
                        <span className="ui-cwfc__flag">Top</span>
                      ) : null}
                      {running && !hasChildren ? (
                        <span className="ui-cwfc__state" data-status="running">
                          <SpinnerGlyph />
                        </span>
                      ) : null}
                      {item.status === "failed" ? (
                        <span className="ui-cwfc__state" data-status="failed">
                          <WarningGlyph />
                        </span>
                      ) : null}
                    </div>

                    <div className="ui-cwfc__track">
                      <span
                        className="ui-cwfc__bar"
                        data-kind={item.kind}
                        data-status={subtreeRunning ? "running" : item.status}
                        data-credit={row.credit ? "" : undefined}
                      >
                        <span className="ui-cwfc__out" />
                      </span>
                    </div>

                    <span className="ui-cwfc__num" data-col="in">
                      <span
                        className="ui-cwfc__amount"
                        data-live={subtreeRunning && into > 0 ? "" : undefined}
                      >
                        {into > 0 ? countUp(into) : "–"}
                      </span>
                    </span>
                    <span className="ui-cwfc__num" data-col="out">
                      <span
                        className="ui-cwfc__amount"
                        data-live={subtreeRunning && out > 0 ? "" : undefined}
                      >
                        {out > 0 ? countUp(out) : "–"}
                      </span>
                    </span>
                    <span className="ui-cwfc__num" data-col="cost">
                      <span
                        className="ui-cwfc__amount"
                        data-live={subtreeRunning && cost !== undefined ? "" : undefined}
                      >
                        {cost === undefined ? "–" : renderCost(cost)}
                      </span>
                    </span>
                    <span className="ui-cwfc__num" data-col="tok">
                      <span
                        className="ui-cwfc__amount"
                        data-live={subtreeRunning && into + out > 0 ? "" : undefined}
                      >
                        {into + out > 0 ? countUp(into + out) : "–"}
                      </span>
                    </span>
                    <span className="ui-cwfc__num" data-col="time">
                      <span
                        className="ui-cwfc__amount"
                        data-live={subtreeRunning && duration !== undefined ? "" : undefined}
                      >
                        {duration === undefined ? "–" : clockLabel(duration)}
                      </span>
                    </span>
                  </div>

                  {!row.hidden && (isOpen || closingFrame) ? detailsOf(row, closingFrame) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
