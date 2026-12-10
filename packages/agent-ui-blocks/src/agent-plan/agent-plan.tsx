"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/agent-plan/agent-plan.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";

export type PlanStatus = "draft" | "running" | "done";
export type PlanStepStatus = "pending" | "active" | "done" | "failed" | "skipped";

export interface PlanStep {
  id: string;
  title: string;
  detail?: string;
  tool?: string;
  status?: PlanStepStatus;
  duration?: number;
  error?: string;
}

export interface AgentPlanProps {
  steps?: PlanStep[];
  defaultSteps?: PlanStep[];
  status?: PlanStatus;
  onChange?: (steps: PlanStep[]) => void;
  onRun?: (steps: PlanStep[]) => void;
  onCancel?: () => void;
  onRetry?: (stepId: string) => void;
  title?: string;
  estimate?: string;
  className?: string;
}

const NO_STEPS: PlanStep[] = [];

const SHORTCUTS = "Press Enter to rename, Alt plus arrow keys to move, Delete to remove.";
const FOOT_HINT = "Drag to reorder · double-click to rename";
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const CLOCK_MS = 100;

const STATE_LABEL: Record<PlanStepStatus, string> = {
  pending: "Pending",
  active: "In progress",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

function GripIcon() {
  return (
    <svg viewBox="0 0 16 16">
      <circle cx="6" cy="4" r="1.1"></circle>
      <circle cx="10" cy="4" r="1.1"></circle>
      <circle cx="6" cy="8" r="1.1"></circle>
      <circle cx="10" cy="8" r="1.1"></circle>
      <circle cx="6" cy="12" r="1.1"></circle>
      <circle cx="10" cy="12" r="1.1"></circle>
    </svg>
  );
}

function PlanIcon() {
  return (
    <svg viewBox="0 0 16 16">
      <path d="M6.5 4.5h7M6.5 8h7M6.5 11.5h7"></path>
      <circle cx="3.25" cy="4.5" r=".6"></circle>
      <circle cx="3.25" cy="8" r=".6"></circle>
      <circle cx="3.25" cy="11.5" r=".6"></circle>
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6"></circle>
      <path d="M8 5v3.2l2 1.3"></path>
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4.5 4.5l7 7M11.5 4.5l-7 7"></path>
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16">
      <path d="M8 4.5v7M4.5 8h7"></path>
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5.5 3.8v8.4L12 8z"></path>
    </svg>
  );
}

function RetryIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M13 8a5 5 0 1 1-1.6-3.7"></path>
      <path d="M13 3v2.6h-2.6"></path>
    </svg>
  );
}

function Spinner() {
  return (
    <svg className="ui-plc__spinner" viewBox="0 0 16 16">
      {RAYS.map((angle, index) => (
        <line
          key={angle}
          x1="8"
          y1="1.75"
          x2="8"
          y2="4.75"
          transform={`rotate(${angle} 8 8)`}
          style={{ animationDelay: `${-800 + index * 100}ms` }}
        ></line>
      ))}
    </svg>
  );
}

function DoneBadge() {
  return (
    <svg className="ui-plc__badge" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="7"></circle>
      <path d="M5.2 8.2 7.1 10l3.7-4" pathLength="1" className="ui-plc__draw"></path>
    </svg>
  );
}

function FailedBadge() {
  return (
    <svg className="ui-plc__badge" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="7"></circle>
      <path d="M8 4.8v3.8M8 11.2h.01"></path>
    </svg>
  );
}

function DoneMark() {
  return (
    <svg className="ui-plc__mark" viewBox="0 0 16 16">
      <path d="M4.2 8.4 6.8 11l5-5.6" pathLength="1" className="ui-plc__draw"></path>
    </svg>
  );
}

function FailedMark() {
  return (
    <svg className="ui-plc__mark" viewBox="0 0 16 16">
      <path d="M8 4.2v4.4M8 11.6h.01"></path>
    </svg>
  );
}

/** The inline offset our own settle animation or drag left on a row. */
function offsetOf(element: HTMLElement): number {
  const match = element.style.transform.match(/translateY\((-?[\d.]+)px\)/);
  return match?.[1] === undefined ? 0 : Number(match[1]);
}

interface DragInfo {
  from: number;
  target: number;
  startY: number;
  slot: number;
  steps: PlanStep[];
}

export function AgentPlan({
  steps: controlled,
  defaultSteps = NO_STEPS,
  status = "draft",
  onChange,
  onRun,
  onCancel,
  onRetry,
  title,
  estimate,
  className,
}: AgentPlanProps) {
  const [steps, setSteps] = useChange<PlanStep[]>(controlled, defaultSteps, onChange);

  const uid = useId();
  const sequence = useRef(0);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const addRef = useRef<HTMLInputElement | null>(null);
  const editRef = useRef<HTMLInputElement | null>(null);
  const dragInfo = useRef<DragInfo | null>(null);
  const dragCleanup = useRef<() => void>(() => {});
  const dropTops = useRef<Map<string, number> | null>(null);
  const lastTops = useRef(new Map<string, number>());
  const lastOrder = useRef<string[]>([]);
  const announce = useRef({
    status,
    steps: new Map<string, PlanStepStatus | undefined>(steps.map((step) => [step.id, step.status])),
  });
  const statusRef = useRef(status);

  const [runStart, setRunStart] = useState<number | null>(() =>
    status === "running" ? Date.now() : null,
  );
  const [runEnd, setRunEnd] = useState<number | null>(null);
  const [clocks, setClocks] = useState<{
    starts: Record<string, number>;
    took: Record<string, number>;
  }>({ starts: {}, took: {} });

  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [entering, setEntering] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const editable = status === "draft";
  const hintId = `${uid}-hint`;
  const tick = useNow(status === "running", undefined, CLOCK_MS);

  const measured = steps.reduce((total, step) => total + (step.duration ?? 0), 0);
  const elapsed =
    runStart === null
      ? 0
      : Math.max(0, (status === "running" ? tick : (runEnd ?? tick)) - runStart);
  const total = runStart === null ? measured : elapsed;

  /* eslint-disable react/set-state-in-effect -- run status comes from props, so the run clock is seeded here */
  useEffect(() => {
    const previous = statusRef.current;
    if (previous === status) return;
    statusRef.current = status;
    if (status === "running") {
      setRunStart(Date.now());
      setRunEnd(null);
      return;
    }
    if (status === "draft") {
      setRunStart(null);
      setRunEnd(null);
      return;
    }
    setRunEnd(Date.now());
  }, [status]);
  /* eslint-enable react/set-state-in-effect */

  // Track when each step turned active, and freeze its own span when it settles.
  useEffect(() => {
    const now = Date.now();
    // eslint-disable-next-line react/set-state-in-effect -- step transitions come from props, so their clocks are seeded here
    setClocks((current) => {
      if (status === "draft") {
        return Object.keys(current.starts).length || Object.keys(current.took).length
          ? { starts: {}, took: {} }
          : current;
      }
      const starts = { ...current.starts };
      const took = { ...current.took };
      let changed = false;
      const ids = new Set(steps.map((step) => step.id));
      for (const step of steps) {
        if (step.status === "active") {
          if (starts[step.id] === undefined) {
            starts[step.id] = now;
            changed = true;
          }
          continue;
        }
        const started = starts[step.id];
        if (started !== undefined) {
          if (step.status === "done" || step.status === "skipped") took[step.id] = now - started;
          delete starts[step.id];
          changed = true;
        }
      }
      for (const id of Object.keys(starts)) {
        if (!ids.has(id)) {
          delete starts[id];
          changed = true;
        }
      }
      for (const id of Object.keys(took)) {
        if (!ids.has(id)) {
          delete took[id];
          changed = true;
        }
      }
      return changed ? { starts, took } : current;
    });
  }, [steps, status]);

  useEffect(() => {
    if (editing) editRef.current?.focus();
  }, [editing]);

  useEffect(() => () => dragCleanup.current(), []);

  // Announce run progress: the run starting, each step settling, and the finished total.
  useEffect(() => {
    const previousStatus = announce.current.status;
    const previous = announce.current.steps;
    const next = new Map<string, PlanStepStatus | undefined>();
    for (const step of steps) next.set(step.id, step.status);

    let notice = "";
    if (status !== previousStatus) {
      if (status === "running") notice = "Running plan";
      else if (status === "done") {
        const span = runStart === null ? measured : Math.max(0, Date.now() - runStart);
        notice = `Plan done in ${formatDuration(span)}`;
      }
    } else if (status === "running") {
      for (const [index, step] of steps.entries()) {
        if (step.status === previous.get(step.id)) continue;
        const position = index + 1;
        if (step.status === "done") notice = `Step ${position} done: ${step.title}`;
        else if (step.status === "failed") {
          notice = `Step ${position} failed: ${step.title}${step.error ? `. ${step.error}` : ""}`;
        } else if (step.status === "skipped") notice = `Step ${position} skipped: ${step.title}`;
      }
    }

    announce.current = { status, steps: next };
    if (notice) setMessage(notice);
  }, [steps, status, runStart, measured]);

  // FLIP: reorders from the keyboard, from props, and from a drop glide into place.
  useLayoutEffect(() => {
    const order = steps.map((step) => step.id);
    const tops = new Map<string, number>();
    for (const [id, element] of rowRefs.current) tops.set(id, element.offsetTop);

    const dropped = dropTops.current;
    dropTops.current = null;
    const reordered =
      order.length === lastOrder.current.length &&
      order.some((id, index) => id !== lastOrder.current[index]);
    const source = dropped ?? (reordered ? lastTops.current : null);

    if (source) {
      for (const [id, element] of rowRefs.current) {
        const before = source.get(id);
        if (before === undefined) continue;
        const delta = before - (tops.get(id) ?? before);
        element.style.transition = "none";
        element.style.transform = delta === 0 ? "" : `translateY(${delta}px)`;
        requestAnimationFrame(() => {
          element.style.transition = "";
          element.style.transform = "";
        });
      }
    }

    lastTops.current = tops;
    lastOrder.current = order;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a drop has to settle even when the order did not change
  }, [steps, dragging]);

  function focusStep(id: string) {
    queueMicrotask(() => rowRefs.current.get(id)?.focus());
  }

  function startEdit(step: PlanStep) {
    if (!editable) return;
    setEditing(step.id);
    setDraft(step.title);
  }

  function saveEdit(step: PlanStep) {
    const value = draft.trim();
    setEditing(null);
    if (!value || value === step.title) return;
    const next = steps.map((item) => (item.id === step.id ? { ...item, title: value } : item));
    setSteps(next);
    setMessage(`Renamed '${step.title}' to '${value}'`);
  }

  function cancelEdit() {
    setEditing(null);
  }

  function move(index: number, delta: number) {
    if (!editable) return;
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    setSteps(next);
    setMessage(`Moved '${item.title}' to position ${target + 1} of ${next.length}`);
    focusStep(item.id);
  }

  function remove(step: PlanStep) {
    if (!editable) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = () => {
      setRemoving(null);
      setSteps(steps.filter((item) => item.id !== step.id));
    };
    if (instant) {
      finish();
    } else {
      setRemoving(step.id);
      window.setTimeout(finish, 260);
    }
    setMessage(`Removed '${step.title}'`);
  }

  function addStep() {
    const value = adding.trim();
    if (!value) return;
    sequence.current += 1;
    const step: PlanStep = { id: `${uid}-${sequence.current}`, title: value };
    const next = [...steps, step];
    setAdding("");
    setEntering(step.id);
    setSteps(next);
    setMessage(`Added '${value}' at position ${next.length} of ${next.length}`);
    window.setTimeout(() => setEntering(null), 400);
    addRef.current?.focus();
  }

  function paintDrag(info: DragInfo, dy: number) {
    const slot = info.slot;
    const target = Math.max(0, Math.min(info.steps.length - 1, info.from + Math.trunc(dy / slot)));
    info.target = target;
    for (const [index, step] of info.steps.entries()) {
      const element = rowRefs.current.get(step.id);
      if (!element) continue;
      let offset = 0;
      if (index === info.from) offset = dy;
      else if (info.from < target && index > info.from && index <= target) offset = -slot;
      else if (info.from > target && index >= target && index < info.from) offset = slot;
      element.style.transform = offset === 0 ? "" : `translateY(${offset}px)`;
    }
  }

  function startDrag(event: ReactPointerEvent<HTMLSpanElement>, step: PlanStep, index: number) {
    if (!editable || event.button !== 0) return;
    const row = rowRefs.current.get(step.id);
    if (!row) return;
    event.preventDefault();
    const info: DragInfo = {
      from: index,
      target: index,
      startY: event.clientY,
      slot: row.offsetHeight,
      steps: [...steps],
    };
    dragInfo.current = info;
    setDragging(step.id);

    const onMove = (moveEvent: PointerEvent) => {
      const current = dragInfo.current;
      if (!current) return;
      paintDrag(current, moveEvent.clientY - current.startY);
    };
    const finish = (revert: boolean) => {
      const current = dragInfo.current;
      dragInfo.current = null;
      cleanup();
      setDragging(null);
      if (!current) return;

      const visual = new Map<string, number>();
      for (const [id, element] of rowRefs.current) {
        visual.set(id, element.offsetTop + offsetOf(element));
      }

      const target = revert ? current.from : current.target;
      if (target !== current.from) {
        const next = [...current.steps];
        const [item] = next.splice(current.from, 1);
        if (item) {
          next.splice(target, 0, item);
          setSteps(next);
          setMessage(`Moved '${item.title}' to position ${target + 1} of ${next.length}`);
        }
      }
      dropTops.current = visual;
    };
    const onUp = () => finish(false);
    const onPointerCancel = () => finish(true);
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      dragCleanup.current = () => {};
    };
    dragCleanup.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onPointerCancel);
  }

  function onRowKey(event: KeyboardEvent<HTMLLIElement>, step: PlanStep, index: number) {
    if (event.target !== event.currentTarget) return;
    if (editable && event.altKey && event.key === "ArrowUp") {
      event.preventDefault();
      move(index, -1);
      return;
    }
    if (editable && event.altKey && event.key === "ArrowDown") {
      event.preventDefault();
      move(index, 1);
      return;
    }
    if (!event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      const neighbour = steps[index + (event.key === "ArrowUp" ? -1 : 1)];
      if (!neighbour) return;
      event.preventDefault();
      focusStep(neighbour.id);
      return;
    }
    if (!editable) return;
    if (event.key === "Enter") {
      event.preventDefault();
      startEdit(step);
      return;
    }
    if (event.key === "Delete") {
      event.preventDefault();
      remove(step);
    }
  }

  const failed = steps.some((step) => step.status === "failed");
  const phase = status === "running" && failed ? "failed" : status;

  const position = (() => {
    const active = steps.findIndex((step) => step.status === "active");
    if (active >= 0) return active + 1;
    const failedAt = steps.findIndex((step) => step.status === "failed");
    if (failedAt >= 0) return failedAt + 1;
    return steps.filter((step) => step.status === "done" || step.status === "skipped").length;
  })();

  const reached = steps.length === 0 ? 0 : Math.min(steps.length, Math.max(1, position));

  const statusLabel =
    status === "running"
      ? phase === "failed"
        ? `Stopped · step ${reached} failed`
        : `Running · ${reached} of ${steps.length}`
      : `Done in ${formatDuration(total)}`;

  function spanOf(step: PlanStep): number | undefined {
    if (step.status === "active") {
      const started = clocks.starts[step.id];
      return started === undefined ? 0 : Math.max(0, tick - started);
    }
    return step.duration ?? clocks.took[step.id];
  }

  return (
    <div
      className={cn("ui-plc", className)}
      data-status={status}
      data-dragging={dragging ? "" : undefined}
    >
      <div className="ui-plc__card">
        <div className="ui-plc__head">
          <div className="ui-plc__meta">
            <span className="ui-plc__state">
              <span className="ui-plc__state-icon" aria-hidden="true">
                <PlanIcon />
              </span>
              <span className="ui-plc__state-label">
                {`Plan · ${steps.length} ${steps.length === 1 ? "step" : "steps"}`}
              </span>
            </span>
            {editable && estimate && (
              <span className="ui-plc__estimate" title={estimate}>
                <ClockIcon />
                <span>
                  <span className="ui-plc__sr">Estimated time</span>
                  {estimate}
                </span>
              </span>
            )}
          </div>
          {title && (
            <h3 className="ui-plc__title" dir="auto">
              {title}
            </h3>
          )}
        </div>

        <p id={hintId} className="ui-plc__sr">
          {SHORTCUTS}
        </p>

        <ol className="ui-plc__list" aria-label={title ? `Plan: ${title}` : "Plan"}>
          {steps.map((step, index) => {
            const state = step.status;
            const editingThis = editing === step.id;
            const span = spanOf(step);
            return (
              <li
                key={step.id}
                ref={(element) => {
                  if (element) rowRefs.current.set(step.id, element);
                  else rowRefs.current.delete(step.id);
                }}
                className="ui-plc__step"
                tabIndex={editable ? 0 : undefined}
                data-step={state}
                data-dragging={dragging === step.id ? "" : undefined}
                data-removing={removing === step.id ? "" : undefined}
                data-enter={entering === step.id ? "" : undefined}
                aria-current={state === "active" ? "step" : undefined}
                aria-describedby={editable ? hintId : undefined}
                onKeyDown={(event) => onRowKey(event, step, index)}
              >
                {editable && (
                  <span
                    className="ui-plc__grip"
                    aria-hidden="true"
                    title="Drag to reorder"
                    onPointerDown={(event) => startDrag(event, step, index)}
                  >
                    <GripIcon />
                  </span>
                )}
                <span className="ui-plc__marker" aria-hidden="true">
                  {state === "active" ? (
                    <Spinner />
                  ) : state === "done" ? (
                    <DoneMark />
                  ) : state === "failed" ? (
                    <FailedMark />
                  ) : (
                    <span className="ui-plc__num">{index + 1}</span>
                  )}
                </span>
                <div
                  className="ui-plc__main"
                  onDoubleClick={() => {
                    if (!editingThis) startEdit(step);
                  }}
                >
                  {editingThis ? (
                    <Input
                      unstyled
                      className="ui-plc__edit"
                      value={draft}
                      aria-label="Step title"
                      ref={editRef}
                      onChange={(event) => setDraft(event.target.value)}
                      onBlur={() => saveEdit(step)}
                      onKeyDown={(event) => {
                        event.stopPropagation();
                        if (event.key === "Enter") {
                          event.preventDefault();
                          saveEdit(step);
                          focusStep(step.id);
                        }
                        if (event.key === "Escape") {
                          event.preventDefault();
                          cancelEdit();
                          focusStep(step.id);
                        }
                      }}
                    />
                  ) : (
                    <span className="ui-plc__name" dir="auto">
                      {step.title}
                    </span>
                  )}
                  {(step.detail || step.tool) && (
                    <span className="ui-plc__sub">
                      {step.detail && (
                        <span className="ui-plc__detail" dir="auto">
                          {step.detail}
                        </span>
                      )}
                      {step.tool && (
                        <code className="ui-plc__tool" title={step.tool}>
                          {step.tool}
                        </code>
                      )}
                    </span>
                  )}
                  {state && <span className="ui-plc__sr">{`, ${STATE_LABEL[state]}`}</span>}
                  {state === "failed" && (step.error || onRetry) && (
                    <span className="ui-plc__fail">
                      {step.error && (
                        <span className="ui-plc__error" dir="auto">
                          {step.error}
                        </span>
                      )}
                      {onRetry && (
                        <Button
                          unstyled
                          type="button"
                          className="ui-plc__retry"
                          onClick={() => onRetry(step.id)}
                        >
                          <RetryIcon />
                          Retry from here
                        </Button>
                      )}
                    </span>
                  )}
                </div>
                <span className="ui-plc__aside">
                  {editable ? (
                    <Button
                      unstyled
                      type="button"
                      className="ui-plc__remove"
                      aria-label={`Remove step ${index + 1}: ${step.title}`}
                      onClick={() => remove(step)}
                    >
                      <CloseIcon />
                    </Button>
                  ) : state === "active" ? (
                    <span className="ui-plc__time" aria-hidden="true">
                      {formatSpan(span ?? 0)}
                    </span>
                  ) : (state === "done" || state === "skipped") && span !== undefined ? (
                    <span className="ui-plc__time ui-plc__time--done">
                      <span className="ui-plc__sr">took </span>
                      {formatSpan(span)}
                    </span>
                  ) : null}
                </span>
                {index < steps.length - 1 && (
                  <span className="ui-plc__rail" aria-hidden="true"></span>
                )}
              </li>
            );
          })}
        </ol>

        <div className="ui-plc__tail" inert={!editable}>
          <div className="ui-plc__tail-inner">
            <label className="ui-plc__add" htmlFor={`${uid}-add-step`}>
              <span className="ui-plc__add-icon" aria-hidden="true">
                <PlusIcon />
              </span>
              <Input
                unstyled
                ref={addRef}
                id={`${uid}-add-step`}
                value={adding}
                placeholder="Add step"
                aria-label="Add a step at the end"
                enterKeyHint="done"

                onChange={(event) => setAdding(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addStep();
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="ui-plc__foot" data-phase={phase}>
          {status === "draft" ? (
            <>
              <span className="ui-plc__hint" aria-hidden="true">
                {FOOT_HINT}
              </span>
              <span className="ui-plc__actions">
                {onCancel && (
                  <Button
                    unstyled
                    type="button"
                    className="ui-plc__btn ui-plc__btn--secondary"
                    onClick={onCancel}
                  >
                    Cancel
                  </Button>
                )}
                <Button
                  unstyled
                  type="button"
                  className="ui-plc__btn ui-plc__btn--primary ui-plc__run"
                  onClick={() => onRun?.(steps)}
                >
                  Run plan
                  <PlayIcon />
                </Button>
              </span>
            </>
          ) : (
            <>
              <span className="ui-plc__status">
                <span className="ui-plc__status-icon" aria-hidden="true">
                  {status === "running" && phase === "running" ? (
                    <Spinner />
                  ) : phase === "failed" ? (
                    <FailedBadge />
                  ) : (
                    <DoneBadge />
                  )}
                </span>
                <span
                  className={cn(
                    "ui-plc__status-label",
                    status === "running" && phase === "running" && "ui-plc__shimmer",
                  )}
                  data-text={statusLabel}
                >
                  {statusLabel}
                </span>
              </span>
              {status === "running" && phase === "running" && (
                <span className="ui-plc__elapsed" aria-hidden="true">
                  {formatDuration(elapsed)}
                </span>
              )}
              {status === "done" && onRun && (
                <span className="ui-plc__actions">
                  <Button
                    unstyled
                    type="button"
                    className="ui-plc__btn ui-plc__btn--secondary ui-plc__again"
                    onClick={() => onRun(steps)}
                  >
                    <RetryIcon />
                    Run again
                  </Button>
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <p className="ui-plc__sr" role="status" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
