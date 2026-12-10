/* oxlint-disable oxc/no-map-spread */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/agent-plan/agent-plan.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";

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
    <svg class="ui-plc__spinner" viewBox="0 0 16 16">
      <For each={RAYS}>
        {(angle, index) => (
          <line
            x1="8"
            y1="1.75"
            x2="8"
            y2="4.75"
            transform={`rotate(${angle} 8 8)`}
            style={{ "animation-delay": `${-800 + index() * 100}ms` }}
          ></line>
        )}
      </For>
    </svg>
  );
}

function DoneBadge() {
  return (
    <svg class="ui-plc__badge" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="7"></circle>
      <path d="M5.2 8.2 7.1 10l3.7-4" pathLength={1} class="ui-plc__draw"></path>
    </svg>
  );
}

function FailedBadge() {
  return (
    <svg class="ui-plc__badge" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="7"></circle>
      <path d="M8 4.8v3.8M8 11.2h.01"></path>
    </svg>
  );
}

function DoneMark() {
  return (
    <svg class="ui-plc__mark" viewBox="0 0 16 16">
      <path d="M4.2 8.4 6.8 11l5-5.6" pathLength={1} class="ui-plc__draw"></path>
    </svg>
  );
}

function FailedMark() {
  return (
    <svg class="ui-plc__mark" viewBox="0 0 16 16">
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

interface Clocks {
  starts: Record<string, number>;
  took: Record<string, number>;
}

export function AgentPlan(props: AgentPlanProps): JSX.Element {
  const status = (): PlanStatus => (props.status === undefined ? "draft" : props.status);
  const title = (): string | undefined => props.title;
  const estimate = (): string | undefined => props.estimate;
  const editable = (): boolean => status() === "draft";

  const [steps, setSteps] = useChange<PlanStep[]>(
    () => props.steps,
    untrack(() => (props.defaultSteps === undefined ? NO_STEPS : props.defaultSteps)),
    (next) => props.onChange?.(next),
  );

  const uid = createUniqueId();
  let sequence = 0;
  const rowRefs = new Map<string, HTMLLIElement>();
  let addRef: HTMLInputElement | undefined;
  let editRef: HTMLInputElement | undefined;
  let dragInfo: DragInfo | null = null;
  let dragCleanup: () => void = () => {};
  let dropTops: Map<string, number> | null = null;
  const lastTops = new Map<string, number>();
  let lastOrder: string[] = [];
  const announce = untrack(() => ({
    status: status(),
    steps: new Map<string, PlanStepStatus | undefined>(
      steps().map((step) => [step.id, step.status]),
    ),
  }));
  let statusRef: PlanStatus | undefined;

  const [runStart, setRunStart] = createSignal<number | null>(
    untrack(() => (status() === "running" ? Date.now() : null)),
  );
  const [runEnd, setRunEnd] = createSignal<number | null>(null);
  const [clocks, setClocks] = createSignal<Clocks>({ starts: {}, took: {} });

  const [editing, setEditing] = createSignal<string | null>(null);
  const [draft, setDraft] = createSignal("");
  const [adding, setAdding] = createSignal("");
  const [removing, setRemoving] = createSignal<string | null>(null);
  const [entering, setEntering] = createSignal<string | null>(null);
  const [dragging, setDragging] = createSignal<string | null>(null);
  const [message, setMessage] = createSignal("");

  const hintId = `${uid}-hint`;
  const tick = useNow(
    () => status() === "running",
    () => undefined,
    CLOCK_MS,
  );

  const measured = createMemo(() =>
    steps().reduce((total, step) => total + (step.duration ?? 0), 0),
  );
  const elapsed = (): number => {
    const start = runStart();
    if (start === null) return 0;
    return Math.max(0, (status() === "running" ? tick() : (runEnd() ?? tick())) - start);
  };
  const total = (): number => (runStart() === null ? measured() : elapsed());

  /* eslint-disable react/set-state-in-effect -- run status comes from props, so the run clock is seeded here */
  createEffect(
    () => [status()] as const,
    ([next]) => {
      const previous = statusRef;
      statusRef = next;
      if (previous === undefined || previous === next) return;
      if (next === "running") {
        setRunStart(() => Date.now());
        setRunEnd(() => null);
        return;
      }
      if (next === "draft") {
        setRunStart(() => null);
        setRunEnd(() => null);
        return;
      }
      setRunEnd(() => Date.now());
    },
  );
  /* eslint-enable react/set-state-in-effect */

  // Track when each step turned active, and freeze its own span when it settles.
  createEffect(
    () => [steps(), status(), clocks()] as const,
    ([items, phase, current]) => {
      const now = Date.now();
      if (phase === "draft") {
        if (Object.keys(current.starts).length || Object.keys(current.took).length) {
          setClocks(() => ({ starts: {}, took: {} }));
        }
        return;
      }
      const starts = { ...current.starts };
      const took = { ...current.took };
      let changed = false;
      const ids = new Set(items.map((step) => step.id));
      for (const step of items) {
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
      if (changed) setClocks(() => ({ starts, took }));
    },
  );

  createEffect(
    () => [editing()] as const,
    ([id]) => {
      if (id) editRef?.focus();
    },
  );

  onSettled(() => () => dragCleanup());

  // Announce run progress: the run starting, each step settling, and the finished total.
  createEffect(
    () => [steps(), status(), runStart(), measured()] as const,
    ([items, phase, started, measuredMs]) => {
      const previousStatus = announce.status;
      const previous = announce.steps;
      const next = new Map<string, PlanStepStatus | undefined>();
      for (const step of items) next.set(step.id, step.status);

      let notice = "";
      if (phase !== previousStatus) {
        if (phase === "running") notice = "Running plan";
        else if (phase === "done") {
          const span = started === null ? measuredMs : Math.max(0, Date.now() - started);
          notice = `Plan done in ${formatDuration(span)}`;
        }
      } else if (phase === "running") {
        for (const [index, step] of items.entries()) {
          if (step.status === previous.get(step.id)) continue;
          const position = index + 1;
          if (step.status === "done") notice = `Step ${position} done: ${step.title}`;
          else if (step.status === "failed") {
            notice = `Step ${position} failed: ${step.title}${step.error ? `. ${step.error}` : ""}`;
          } else if (step.status === "skipped") notice = `Step ${position} skipped: ${step.title}`;
        }
      }

      announce.status = phase;
      announce.steps = next;
      if (notice) setMessage(() => notice);
    },
  );

  // FLIP: reorders from the keyboard, from props, and from a drop glide into place.
  createEffect(
    () => [steps(), dragging()] as const,
    ([items]) => {
      const order = items.map((step) => step.id);
      const tops = new Map<string, number>();
      for (const [id, element] of rowRefs) tops.set(id, element.offsetTop);

      const dropped = dropTops;
      dropTops = null;
      const reordered =
        order.length === lastOrder.length && order.some((id, index) => id !== lastOrder[index]);
      const source = dropped ?? (reordered ? lastTops : null);

      if (source) {
        for (const [id, element] of rowRefs) {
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

      lastTops.clear();
      for (const [id, top] of tops) lastTops.set(id, top);
      lastOrder = order;
    },
  );

  function focusStep(id: string) {
    queueMicrotask(() => rowRefs.get(id)?.focus());
  }

  function startEdit(step: PlanStep) {
    if (!editable()) return;
    setEditing(() => step.id);
    setDraft(() => step.title);
  }

  function saveEdit(step: PlanStep) {
    const value = (editRef?.value ?? draft()).trim();
    setEditing(() => null);
    if (!value || value === step.title) return;
    const next = steps().map((item) => (item.id === step.id ? { ...item, title: value } : item));
    setSteps(next);
    setMessage(() => `Renamed '${step.title}' to '${value}'`);
  }

  function cancelEdit() {
    setEditing(() => null);
  }

  function move(index: number, delta: number) {
    if (!editable()) return;
    const target = index + delta;
    const current = steps();
    if (target < 0 || target >= current.length) return;
    const next = [...current];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    setSteps(next);
    setMessage(() => `Moved '${item.title}' to position ${target + 1} of ${next.length}`);
    focusStep(item.id);
  }

  function remove(step: PlanStep) {
    if (!editable()) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = () => {
      setRemoving(() => null);
      setSteps(steps().filter((item) => item.id !== step.id));
    };
    if (instant) {
      finish();
    } else {
      setRemoving(() => step.id);
      window.setTimeout(finish, 260);
    }
    setMessage(() => `Removed '${step.title}'`);
  }

  function addStep() {
    const value = (addRef?.value ?? adding()).trim();
    if (!value) return;
    sequence += 1;
    const step: PlanStep = { id: `${uid}-${sequence}`, title: value };
    const next = [...steps(), step];
    setAdding(() => "");
    setEntering(() => step.id);
    setSteps(next);
    setMessage(() => `Added '${value}' at position ${next.length} of ${next.length}`);
    window.setTimeout(() => setEntering(() => null), 400);
    addRef?.focus();
  }

  function paintDrag(info: DragInfo, dy: number) {
    const slot = info.slot;
    const target = Math.max(0, Math.min(info.steps.length - 1, info.from + Math.trunc(dy / slot)));
    info.target = target;
    for (const [index, step] of info.steps.entries()) {
      const element = rowRefs.get(step.id);
      if (!element) continue;
      let offset = 0;
      if (index === info.from) offset = dy;
      else if (info.from < target && index > info.from && index <= target) offset = -slot;
      else if (info.from > target && index >= target && index < info.from) offset = slot;
      element.style.transform = offset === 0 ? "" : `translateY(${offset}px)`;
    }
  }

  function startDrag(
    event: PointerEvent & { currentTarget: HTMLSpanElement },
    step: PlanStep,
    index: number,
  ) {
    if (!editable() || event.button !== 0) return;
    const row = rowRefs.get(step.id);
    if (!row) return;
    event.preventDefault();
    const info: DragInfo = {
      from: index,
      target: index,
      startY: event.clientY,
      slot: row.offsetHeight,
      steps: [...steps()],
    };
    dragInfo = info;
    setDragging(() => step.id);

    const onMove = (moveEvent: PointerEvent) => {
      const current = dragInfo;
      if (!current) return;
      paintDrag(current, moveEvent.clientY - current.startY);
    };
    const finish = (revert: boolean) => {
      const current = dragInfo;
      dragInfo = null;
      cleanup();
      setDragging(() => null);
      if (!current) return;

      const visual = new Map<string, number>();
      for (const [id, element] of rowRefs) {
        visual.set(id, element.offsetTop + offsetOf(element));
      }

      const target = revert ? current.from : current.target;
      if (target !== current.from) {
        const next = [...current.steps];
        const [item] = next.splice(current.from, 1);
        if (item) {
          next.splice(target, 0, item);
          setSteps(next);
          setMessage(() => `Moved '${item.title}' to position ${target + 1} of ${next.length}`);
        }
      }
      dropTops = visual;
    };
    const onUp = () => finish(false);
    const onPointerCancel = () => finish(true);
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      dragCleanup = () => {};
    };
    dragCleanup = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onPointerCancel);
  }

  function onRowKey(
    event: KeyboardEvent & { currentTarget: HTMLLIElement },
    step: PlanStep,
    index: number,
  ) {
    if (event.target !== event.currentTarget) return;
    if (editable() && event.altKey && event.key === "ArrowUp") {
      event.preventDefault();
      move(index, -1);
      return;
    }
    if (editable() && event.altKey && event.key === "ArrowDown") {
      event.preventDefault();
      move(index, 1);
      return;
    }
    if (!event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      const neighbour = steps()[index + (event.key === "ArrowUp" ? -1 : 1)];
      if (!neighbour) return;
      event.preventDefault();
      focusStep(neighbour.id);
      return;
    }
    if (!editable()) return;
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

  const failed = createMemo(() => steps().some((step) => step.status === "failed"));
  const phase = (): PlanStatus | "failed" =>
    status() === "running" && failed() ? "failed" : status();

  const position = createMemo(() => {
    const current = steps();
    const active = current.findIndex((step) => step.status === "active");
    if (active >= 0) return active + 1;
    const failedAt = current.findIndex((step) => step.status === "failed");
    if (failedAt >= 0) return failedAt + 1;
    return current.filter((step) => step.status === "done" || step.status === "skipped").length;
  });

  const reached = (): number => {
    const count = steps().length;
    return count === 0 ? 0 : Math.min(count, Math.max(1, position()));
  };

  const statusLabel = (): string => {
    if (status() === "running") {
      return phase() === "failed"
        ? `Stopped · step ${reached()} failed`
        : `Running · ${reached()} of ${steps().length}`;
    }
    return `Done in ${formatDuration(total())}`;
  };

  function spanOf(step: PlanStep): number | undefined {
    if (step.status === "active") {
      const started = clocks().starts[step.id];
      return started === undefined ? 0 : Math.max(0, tick() - started);
    }
    return step.duration ?? clocks().took[step.id];
  }

  return (
    <div
      class={cn("ui-plc", props.className)}
      data-status={status()}
      data-dragging={dragging() ? "" : undefined}
    >
      <div class="ui-plc__card">
        <div class="ui-plc__head">
          <div class="ui-plc__meta">
            <span class="ui-plc__state">
              <span class="ui-plc__state-icon" aria-hidden="true">
                <PlanIcon />
              </span>
              <span class="ui-plc__state-label">
                {`Plan · ${steps().length} ${steps().length === 1 ? "step" : "steps"}`}
              </span>
            </span>
            {editable() && estimate() && (
              <span class="ui-plc__estimate" title={estimate()}>
                <ClockIcon />
                <span>
                  <span class="ui-plc__sr">Estimated time</span>
                  {estimate()}
                </span>
              </span>
            )}
          </div>
          {title() && (
            <h3 class="ui-plc__title" dir="auto">
              {title()}
            </h3>
          )}
        </div>

        <p id={hintId} class="ui-plc__sr">
          {SHORTCUTS}
        </p>

        <ol class="ui-plc__list" aria-label={title() ? `Plan: ${title()}` : "Plan"}>
          <For each={steps()} keyed={(step) => step.id}>
            {(step, index) => {
              onSettled(() => () => {
                rowRefs.delete(step().id);
              });
              const state = () => step().status;
              const editingThis = () => editing() === step().id;
              const span = () => spanOf(step());
              return (
                <li
                  ref={(element) => {
                    rowRefs.set(step().id, element);
                  }}
                  class="ui-plc__step"
                  tabindex={editable() ? 0 : undefined}
                  data-step={state()}
                  data-dragging={dragging() === step().id ? "" : undefined}
                  data-removing={removing() === step().id ? "" : undefined}
                  data-enter={entering() === step().id ? "" : undefined}
                  aria-current={state() === "active" ? "step" : undefined}
                  aria-describedby={editable() ? hintId : undefined}
                  onKeyDown={(event) => onRowKey(event, step(), index())}
                >
                  {editable() && (
                    <span
                      class="ui-plc__grip"
                      aria-hidden="true"
                      title="Drag to reorder"
                      onPointerDown={(event) => startDrag(event, step(), index())}
                    >
                      <GripIcon />
                    </span>
                  )}
                  <span class="ui-plc__marker" aria-hidden="true">
                    {state() === "active" ? (
                      <Spinner />
                    ) : state() === "done" ? (
                      <DoneMark />
                    ) : state() === "failed" ? (
                      <FailedMark />
                    ) : (
                      <span class="ui-plc__num">{index() + 1}</span>
                    )}
                  </span>
                  <div
                    class="ui-plc__main"
                    onDblClick={() => {
                      if (!editingThis()) startEdit(step());
                    }}
                  >
                    <Show
                      when={editingThis()}
                      fallback={
                        <span class="ui-plc__name" dir="auto">
                          {step().title}
                        </span>
                      }
                    >
                      <Input
                        unstyled
                        class="ui-plc__edit"
                        value={draft()}
                        aria-label="Step title"
                        ref={(node) => {
                          editRef = node;
                        }}
                        onInput={(event) => setDraft(() => event.currentTarget.value)}
                        onFocusOut={() => saveEdit(step())}
                        onKeyDown={(event) => {
                          event.stopPropagation();
                          if (event.key === "Enter") {
                            event.preventDefault();
                            saveEdit(step());
                            focusStep(step().id);
                          }
                          if (event.key === "Escape") {
                            event.preventDefault();
                            cancelEdit();
                            focusStep(step().id);
                          }
                        }}
                      />
                    </Show>
                    {(step().detail || step().tool) && (
                      <span class="ui-plc__sub">
                        {step().detail && (
                          <span class="ui-plc__detail" dir="auto">
                            {step().detail}
                          </span>
                        )}
                        {step().tool && (
                          <code class="ui-plc__tool" title={step().tool}>
                            {step().tool}
                          </code>
                        )}
                      </span>
                    )}
                    {state() && <span class="ui-plc__sr">{`, ${STATE_LABEL[state()!]}`}</span>}
                    {state() === "failed" && (step().error || props.onRetry) && (
                      <span class="ui-plc__fail">
                        {step().error && (
                          <span class="ui-plc__error" dir="auto">
                            {step().error}
                          </span>
                        )}
                        {props.onRetry && (
                          <Button
                            unstyled
                            type="button"
                            class="ui-plc__retry"
                            onClick={() => props.onRetry?.(step().id)}
                          >
                            <RetryIcon />
                            Retry from here
                          </Button>
                        )}
                      </span>
                    )}
                  </div>
                  <span class="ui-plc__aside">
                    {editable() ? (
                      <Button
                        unstyled
                        type="button"
                        class="ui-plc__remove"
                        aria-label={`Remove step ${index() + 1}: ${step().title}`}
                        onClick={() => remove(step())}
                      >
                        <CloseIcon />
                      </Button>
                    ) : state() === "active" ? (
                      <span class="ui-plc__time" aria-hidden="true">
                        {formatSpan(span() ?? 0)}
                      </span>
                    ) : (state() === "done" || state() === "skipped") && span() !== undefined ? (
                      <span class="ui-plc__time ui-plc__time--done">
                        <span class="ui-plc__sr">took </span>
                        {formatSpan(span()!)}
                      </span>
                    ) : null}
                  </span>
                  {index() < steps().length - 1 && (
                    <span class="ui-plc__rail" aria-hidden="true"></span>
                  )}
                </li>
              );
            }}
          </For>
        </ol>

        <div class="ui-plc__tail" inert={editable() ? undefined : true}>
          <div class="ui-plc__tail-inner">
            <label class="ui-plc__add" for={`${uid}-add-step`}>
              <span class="ui-plc__add-icon" aria-hidden="true">
                <PlusIcon />
              </span>
              <Input
                unstyled
                id={`${uid}-add-step`}
                ref={(node) => {
                  addRef = node;
                }}
                value={adding()}
                placeholder="Add step"
                aria-label="Add a step at the end"
                enterkeyhint="done"
                onInput={(event) => setAdding(() => event.currentTarget.value)}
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

        <div class="ui-plc__foot" data-phase={phase()}>
          {status() === "draft" ? (
            <>
              <span class="ui-plc__hint" aria-hidden="true">
                {FOOT_HINT}
              </span>
              <span class="ui-plc__actions">
                {props.onCancel && (
                  <Button
                    unstyled
                    type="button"
                    class="ui-plc__btn ui-plc__btn--secondary"
                    onClick={props.onCancel}
                  >
                    Cancel
                  </Button>
                )}
                <Button
                  unstyled
                  type="button"
                  class="ui-plc__btn ui-plc__btn--primary ui-plc__run"
                  onClick={() => props.onRun?.(steps())}
                >
                  Run plan
                  <PlayIcon />
                </Button>
              </span>
            </>
          ) : (
            <>
              <span class="ui-plc__status">
                <span class="ui-plc__status-icon" aria-hidden="true">
                  {status() === "running" && phase() === "running" ? (
                    <Spinner />
                  ) : phase() === "failed" ? (
                    <FailedBadge />
                  ) : (
                    <DoneBadge />
                  )}
                </span>
                <span
                  class={cn(
                    "ui-plc__status-label",
                    status() === "running" && phase() === "running" && "ui-plc__shimmer",
                  )}
                  data-text={statusLabel()}
                >
                  {statusLabel()}
                </span>
              </span>
              {status() === "running" && phase() === "running" && (
                <span class="ui-plc__elapsed" aria-hidden="true">
                  {formatDuration(elapsed())}
                </span>
              )}
              {status() === "done" && props.onRun && (
                <span class="ui-plc__actions">
                  <Button
                    unstyled
                    type="button"
                    class="ui-plc__btn ui-plc__btn--secondary ui-plc__again"
                    onClick={() => props.onRun?.(steps())}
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

      <p class="ui-plc__sr" role="status" aria-live="polite">
        {message()}
      </p>
    </div>
  );
}
