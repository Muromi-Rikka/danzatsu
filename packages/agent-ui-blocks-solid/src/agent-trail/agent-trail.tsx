import {
  For,
  Show,
  Switch,
  Match,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/agent-trail/agent-trail.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type TrackStepState = "done" | "running" | "pending" | "waiting" | "failed" | "declined";

export interface TrackSubstep {
  id?: string;
  title: string;
  state?: "done" | "running" | "pending";
  detail?: string;
}

export interface TrackStep {
  id: string;
  title: string;
  state: TrackStepState;
  duration?: number | string;
  status?: string;
  startedAt?: number;
  gate?: boolean;
  tool?: { logo: JSX.Element; name: string };
  substeps?: TrackSubstep[];
  ask?: string;
}

export interface AgentTrailLabels {
  title: string;
  running: string;
  approval: string;
  waiting: string;
  failed: string;
  declined: string;
  done: string;
  pending: string;
  empty: string;
  untitled: string;
  earlier: string;
  more: string;
  fewer: string;
  approve: string;
  decline: string;
}

export interface AgentTrailProps {
  steps: TrackStep[];
  title?: string;
  agent?: { name: string; logo?: JSX.Element };
  expanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  onApprove?: (step: TrackStep) => void;
  onDecline?: (step: TrackStep) => void;
  /** A fixed clock for tests and demos; the live timer stops while it is set. */
  now?: number;
  labels?: Partial<AgentTrailLabels>;
  className?: string;
}

const LABELS: AgentTrailLabels = {
  title: "Trail",
  running: "Running",
  approval: "Approval",
  waiting: "Needs you",
  failed: "Failed",
  declined: "Declined",
  done: "Done",
  pending: "Up next",
  empty: "No steps yet",
  untitled: "Untitled step",
  earlier: "earlier",
  more: "more",
  fewer: "fewer",
  approve: "Approve",
  decline: "Decline",
};

/** The branch: out of the row, across 12px, and down into the sub-steps. */
const BEND = "M9 0 C9 8 21 6 21 14";
const BEND_OUT = "M21 0 C21 8 9 6 9 14";
const BEND_HEAD = 14;
/** How long the fading light is, and the spacing of its slices along the branch. */
const LIGHT = 28;
const SLICE = 2;
const SUB_ROW_LIMIT = 5;
const FOLD_AT = 6;

const BEND_PATH = "M9 0 C9 8 21 6 21 14 L21 ";

const SLICES: number[] = [];
for (let k = LIGHT; k >= SLICE; k -= SLICE) SLICES.push(k);

function Chevron(props: { className?: string }): JSX.Element {
  return (
    <svg
      class={props.className}
      viewBox="0 0 24 24"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" />
    </svg>
  );
}

function Mark(props: { kind: string }): JSX.Element {
  return (
    <Switch fallback={<span class="ui-atrc__mark" data-kind={props.kind} aria-hidden="true" />}>
      <Match when={props.kind === "pending"}>
        <span class="ui-atrc__mark" data-kind="pending" />
      </Match>
      <Match when={props.kind === "done"}>
        <span class="ui-atrc__mark" data-kind="done" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">
            <path d="M5 8.3L7 10.2L11 6" pathLength={1} />
          </svg>
        </span>
      </Match>
      <Match when={props.kind === "running"}>
        <span class="ui-atrc__mark" data-kind="running" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">
            <circle class="ui-atrc__track" cx="8" cy="8" r="6.25" />
            <circle class="ui-atrc__arc" cx="8" cy="8" r="6.25" pathLength={40} />
          </svg>
        </span>
      </Match>
      <Match when={props.kind === "gate"}>
        <span class="ui-atrc__mark" data-kind="gate" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">
            <circle cx="8" cy="8" r="6.25" />
          </svg>
        </span>
      </Match>
      <Match when={props.kind === "waiting"}>
        <span class="ui-atrc__mark" data-kind="waiting" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">
            <path d="M6.4 5.7v4.6M9.6 5.7v4.6" />
          </svg>
        </span>
      </Match>
      <Match when={props.kind === "failed"}>
        <span class="ui-atrc__mark" data-kind="failed" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">
            <path d="M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2" />
          </svg>
        </span>
      </Match>
      <Match when={props.kind === "declined"}>
        <span class="ui-atrc__mark" data-kind="declined" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="16" height="16">
            <path d="M5.2 8h5.6" />
          </svg>
        </span>
      </Match>
    </Switch>
  );
}

export function AgentTrail(props: AgentTrailProps): JSX.Element {
  const text = createMemo<AgentTrailLabels>(() => ({ ...LABELS, ...props.labels }));
  const uid = createUniqueId();
  const doneCount = () => props.steps.filter((step) => step.state === "done").length;
  const [open, setOpen] = useChange<string[]>(
    () => props.expanded,
    untrack(() => {
      const running = props.steps.find((step) => step.state === "running");
      return running ? [running.id] : [];
    }),
    (next) => props.onExpandedChange?.(next),
  );
  const [showing, setShowing] = createSignal<Record<string, boolean>>({});
  const [answering, setAnswering] = createSignal<string | null>(null);
  const [announce, setAnnounce] = createSignal("");
  const [lights, setLights] = createSignal<Record<string, { height: number; len: number }>>({});

  let root: HTMLDivElement | undefined;
  const needsRefs = new Map<string, HTMLButtonElement>();
  const approveRefs = new Map<string, HTMLButtonElement>();
  let foldFocus: number | null = null;
  let states: Record<string, TrackStepState> = {};

  const live = () =>
    props.steps.some((step) => step.state === "running" && step.startedAt !== undefined);
  const now = useNow(live, () => props.now);

  createEffect(
    () => [props.steps, open()] as const,
    ([steps, openIds]) => {
      const el = root;
      if (!el) return undefined;
      const openSet = new Set(openIds);
      const measure = () => {
        const items = el.querySelectorAll<HTMLElement>(".ui-atrc__list > .ui-atrc__step");
        const next: Record<string, { height: number; len: number }> = {};
        items.forEach((item, index) => {
          const step = steps[index];
          if (!step || !openSet.has(step.id)) return;
          const row = item.querySelector<HTMLElement>(".ui-atrc__row");
          const dot = item.querySelector<HTMLElement>('.ui-atrc__sub[data-state="running"]');
          if (!row || !dot || dot.offsetHeight === 0) return;
          const top = row.offsetHeight / 2 + 8;
          const end = dot.offsetTop + dot.offsetHeight / 2 - top;
          if (!(end > BEND_HEAD)) return;
          const height = Math.round(end) + 2;
          const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
          probe.setAttribute("d", `${BEND_PATH}${height - 2}`);
          const total = typeof probe.getTotalLength === "function" ? probe.getTotalLength() : 0;
          if (!(total > 0)) return;
          next[step.id] = { height, len: Math.round(total) };
        });
        setLights((prev) => {
          const keys = Object.keys(next);
          const same =
            keys.length === Object.keys(prev).length &&
            keys.every((key) => {
              const before = prev[key];
              const after = next[key];
              return (
                before !== undefined &&
                after !== undefined &&
                before.height === after.height &&
                before.len === after.len
              );
            });
          return same ? prev : next;
        });
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    },
  );

  createEffect(
    () => showing(),
    () => {
      const index = foldFocus;
      if (index === null) return;
      foldFocus = null;
      root?.querySelector<HTMLButtonElement>(`[data-fold="${index}"]`)?.focus();
    },
  );

  createEffect(
    () => [props.steps, text()] as const,
    ([steps, labels]) => {
      const previous = states;
      const next: Record<string, TrackStepState> = {};
      let message = "";
      for (const step of steps) {
        next[step.id] = step.state;
        const before = previous[step.id];
        if (before === undefined || before === step.state) continue;
        if (step.state !== "done" && step.state !== "failed" && step.state !== "waiting") continue;
        const label =
          step.state === "failed"
            ? labels.failed
            : step.state === "waiting"
              ? labels.waiting
              : labels.done;
        message = `${step.title || labels.untitled} – ${label}`;
      }
      states = next;
      if (message) setAnnounce(() => message);
    },
  );

  const toggle = (id: string) => {
    const current = open();
    setOpen(current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  };

  const toggleFold = (id: string, index: number) => {
    foldFocus = index;
    setShowing((current) => ({ ...current, [id]: !current[id] }));
  };

  return (
    <div
      class={cn("ui-atrc", props.className)}
      ref={(node) => {
        root = node;
      }}
    >
      {(props.title || props.agent) && (
        <div class="ui-atrc__head">
          {props.title && (
            <span class="ui-atrc__task" dir="auto" title={props.title}>
              {props.title}
            </span>
          )}
          {props.agent && (
            <span class="ui-atrc__agent" title={props.agent.name}>
              {props.agent.logo && (
                <span class="ui-atrc__logo" aria-hidden="true">
                  {props.agent.logo}
                </span>
              )}
              <span class="ui-atrc__agent-name" dir="auto">
                {props.agent.name}
              </span>
            </span>
          )}
          <span
            class="ui-atrc__count"
            aria-label={`${doneCount()} of ${props.steps.length} steps done`}
          >
            {doneCount()}/{props.steps.length}
          </span>
        </div>
      )}

      <ol
        class="ui-atrc__list"
        aria-label={props.title ?? text().title}
        hidden={props.steps.length === 0}
      >
        <For each={props.steps} keyed={(step) => step.id}>
          {(step, index) => {
            const id = step().id;
            onSettled(() => () => {
              needsRefs.delete(id);
              approveRefs.delete(id);
            });
            const sub = () => step().substeps ?? [];
            const hasSubs = () => sub().length > 0;
            const isOpen = () => open().includes(id);
            const previous = () => props.steps[index() - 1];
            const next = () => props.steps[index() + 1];
            const previousOpen = () => {
              const before = previous();
              return before
                ? open().includes(before.id) && (before.substeps?.length ?? 0) > 0
                : false;
            };
            const runningIndex = () =>
              sub().findIndex((entry) => (entry.state ?? "done") === "running");
            const expandedAll = () => showing()[id] ?? false;
            const folding = () => hasSubs() && !expandedAll() && sub().length > FOLD_AT;
            const start = () => {
              if (!folding()) return 0;
              const anchor = runningIndex() < 0 ? 0 : runningIndex();
              return Math.min(Math.max(0, anchor - 2), sub().length - SUB_ROW_LIMIT);
            };
            const visible = () => {
              const from = start();
              return folding() ? sub().slice(from, from + SUB_ROW_LIMIT) : sub();
            };
            const hiddenBefore = () => start();
            const hiddenAfter = () => sub().length - start() - visible().length;
            const kind = () =>
              step().state === "pending" ? (step().gate ? "gate" : "pending") : step().state;
            const durationText = () => {
              const value = step().duration;
              if (value === undefined) return "";
              return typeof value === "number" ? formatDuration(value) : value;
            };
            const statusText = () => {
              const label = text();
              const state = step().state;
              if (state === "running") return step().status ?? label.running;
              if (state === "waiting") return label.waiting;
              if (state === "failed") return label.failed;
              if (state === "declined") return label.declined;
              if (state === "done") return label.done;
              return step().gate ? label.approval : label.pending;
            };
            const clock = () => {
              const startedAt = step().startedAt;
              return step().state === "running" && startedAt !== undefined
                ? formatDuration(Math.max(0, now() - startedAt))
                : "";
            };
            const label = () =>
              `${step().title || text().untitled}${step().tool ? ` (${step().tool!.name})` : ""} – ${statusText()}${
                step().state === "done" && durationText() ? `, ${durationText()}` : ""
              }`;
            const answerable = () =>
              step().state === "waiting" && Boolean(props.onApprove || props.onDecline);
            const askOpen = () => answering() === id;
            const light = () => lights()[id];
            const spark = () => {
              const shape = light();
              return hasSubs() && isOpen() && runningIndex() >= 0 && shape ? shape : undefined;
            };

            const meta = (): JSX.Element => {
              const state = step().state;
              if (state === "running") {
                return (
                  <span class="ui-atrc__live">
                    {step().status && (
                      <span class="ui-atrc__status" dir="auto" title={step().status}>
                        {step().status}
                      </span>
                    )}
                    {clock() && (
                      <span class="ui-atrc__clock" dir="auto">
                        {clock()}
                      </span>
                    )}
                  </span>
                );
              }
              if (state === "done") {
                return durationText() ? (
                  <span class="ui-atrc__time" dir="auto">
                    {durationText()}
                  </span>
                ) : null;
              }
              if (state === "failed") {
                return (
                  <>
                    <span class="ui-atrc__fail" dir="auto">
                      {text().failed}
                    </span>
                    {durationText() && (
                      <span class="ui-atrc__time" dir="auto">
                        {durationText()}
                      </span>
                    )}
                  </>
                );
              }
              if (state === "declined") {
                return (
                  <span class="ui-atrc__declined" dir="auto">
                    {text().declined}
                  </span>
                );
              }
              if (state === "waiting") {
                if (answerable()) {
                  return (
                    <Button
                      unstyled
                      ref={(element) => {
                        needsRefs.set(id, element);
                      }}
                      type="button"
                      class="ui-atrc__needs ui-atrc__badge"
                      aria-expanded={askOpen() ? "true" : "false"}
                      aria-controls={`${uid}-${index()}-ask`}
                      onClick={() => {
                        if (askOpen()) {
                          setAnswering(null);
                          return;
                        }
                        setAnswering(() => id);
                        approveRefs.get(id)?.focus();
                      }}
                    >
                      {text().waiting}
                      <Chevron />
                    </Button>
                  );
                }
                return (
                  <span class="ui-atrc__badge" dir="auto" title={text().waiting}>
                    {text().waiting}
                  </span>
                );
              }
              if (step().gate) {
                return (
                  <span class="ui-atrc__badge" dir="auto" title={text().approval}>
                    {text().approval}
                  </span>
                );
              }
              return null;
            };

            const tool = () =>
              step().tool ? (
                <span
                  class="ui-atrc__tool ui-atrc__logo"
                  title={step().tool!.name}
                  aria-hidden="true"
                >
                  {step().tool!.logo}
                </span>
              ) : null;

            const title = () => (
              <span
                class="ui-atrc__title"
                dir="auto"
                title={step().title || text().untitled}
                data-untitled={step().title ? undefined : "true"}
              >
                {step().title || text().untitled}
              </span>
            );

            return (
              <li
                class="ui-atrc__step"
                data-state={step().state}
                data-open={hasSubs() && isOpen() ? "true" : undefined}
                data-in={
                  previous()
                    ? step().state === "done" ||
                      step().state === "running" ||
                      step().state === "failed"
                      ? "on"
                      : "off"
                    : undefined
                }
                data-out={
                  next()
                    ? isOpen()
                      ? "off"
                      : next()!.state === "done" ||
                          next()!.state === "running" ||
                          next()!.state === "failed"
                        ? "on"
                        : "off"
                    : undefined
                }
                data-after-branch={previousOpen() ? "true" : undefined}
                data-gate={step().gate ? "true" : undefined}
                aria-current={step().state === "running" ? "step" : undefined}
              >
                {hasSubs() ? (
                  <Button
                    unstyled
                    type="button"
                    class="ui-atrc__row"
                    aria-expanded={isOpen() ? "true" : "false"}
                    aria-controls={`${uid}-${index()}`}
                    aria-label={label()}
                    onClick={() => toggle(id)}
                  >
                    <Mark kind={kind()} />
                    {tool()}
                    {title()}
                    <Chevron className="ui-atrc__chev" />
                    <span class="ui-atrc__meta">{meta()}</span>
                  </Button>
                ) : (
                  <div class="ui-atrc__row" role="group" aria-label={label()} tabindex={-1}>
                    <Mark kind={kind()} />
                    {tool()}
                    {title()}
                    <span class="ui-atrc__meta">{meta()}</span>
                  </div>
                )}

                {hasSubs() && (
                  <span class="ui-atrc__wire" aria-hidden="true">
                    <svg class="ui-atrc__bend" viewBox="0 0 28 14" width="28" height="14">
                      <path d={BEND} />
                    </svg>
                    <span class="ui-atrc__spine" />
                    <svg
                      class="ui-atrc__bend ui-atrc__bend--out"
                      viewBox="0 0 28 14"
                      width="28"
                      height="14"
                    >
                      <path d={BEND_OUT} />
                    </svg>
                  </span>
                )}

                <Show when={spark()} keyed>
                  {(shape) => (
                    <svg
                      class="ui-atrc__spark"
                      viewBox={`0 0 28 ${shape.height}`}
                      width={28}
                      height={shape.height}
                      aria-hidden="true"
                      style={{ "--len": shape.len, "--tail": LIGHT }}
                    >
                      <path class="ui-atrc__probe" d={`${BEND_PATH}${shape.height - 2}`} />
                      <For each={SLICES}>
                        {(k) => (
                          <path
                            class="ui-atrc__slice"
                            d={`${BEND_PATH}${shape.height - 2}`}
                            style={{
                              "--k": k,
                              opacity: (LIGHT - k + SLICE) / LIGHT,
                              "stroke-dasharray": "2, 9999",
                            }}
                          />
                        )}
                      </For>
                    </svg>
                  )}
                </Show>

                {hasSubs() && (
                  <div
                    class="ui-atrc__subs"
                    id={`${uid}-${index()}`}
                    data-open={isOpen() ? "true" : undefined}
                    inert={!isOpen()}
                  >
                    <ul class="ui-atrc__sublist">
                      {folding() && hiddenBefore() > 0 && (
                        <li class="ui-atrc__sub ui-atrc__sub--fold">
                          <Button
                            unstyled
                            type="button"
                            class="ui-atrc__fold"
                            data-fold={index()}
                            onClick={() => toggleFold(id, index())}
                          >
                            <span class="ui-atrc__dot" aria-hidden="true" />
                            <span>
                              +{hiddenBefore()} {text().earlier}
                            </span>
                          </Button>
                        </li>
                      )}
                      <For each={visible()}>
                        {(entry) => (
                          <li
                            class="ui-atrc__sub"
                            data-state={entry.state ?? "done"}
                            aria-current={entry.state === "running" ? "step" : undefined}
                          >
                            <span class="ui-atrc__dot" aria-hidden="true" />
                            <span
                              class="ui-atrc__subtitle"
                              dir="auto"
                              title={entry.title || text().untitled}
                              data-untitled={entry.title ? undefined : "true"}
                            >
                              {entry.title || text().untitled}
                            </span>
                            {entry.detail && (
                              <span class="ui-atrc__detail" dir="auto" title={entry.detail}>
                                {entry.detail}
                              </span>
                            )}
                          </li>
                        )}
                      </For>
                      {folding() && hiddenAfter() > 0 && (
                        <li class="ui-atrc__sub ui-atrc__sub--fold">
                          <Button
                            unstyled
                            type="button"
                            class="ui-atrc__fold"
                            data-fold={index()}
                            onClick={() => toggleFold(id, index())}
                          >
                            <span class="ui-atrc__dot" aria-hidden="true" />
                            <span>
                              +{hiddenAfter()} {text().more}
                            </span>
                          </Button>
                        </li>
                      )}
                      {expandedAll() && sub().length > FOLD_AT && (
                        <li class="ui-atrc__sub ui-atrc__sub--fold">
                          <Button
                            unstyled
                            type="button"
                            class="ui-atrc__fold"
                            data-fold={index()}
                            aria-expanded="true"
                            onClick={() => toggleFold(id, index())}
                          >
                            <span class="ui-atrc__dot" aria-hidden="true" />
                            <span>Show {text().fewer}</span>
                          </Button>
                        </li>
                      )}
                    </ul>
                  </div>
                )}

                {answerable() && (
                  <div
                    class="ui-atrc__ask"
                    id={`${uid}-${index()}-ask`}
                    data-open={askOpen() ? "true" : undefined}
                    onKeyDown={(event) => {
                      if (event.key !== "Escape") return;
                      event.stopPropagation();
                      setAnswering(null);
                      needsRefs.get(id)?.focus();
                    }}
                  >
                    <div class="ui-atrc__ask-in">
                      {step().ask && <p class="ui-atrc__ask-text">{step().ask}</p>}
                      <div class="ui-atrc__ask-actions">
                        <Button
                          unstyled
                          ref={(element) => {
                            approveRefs.set(id, element);
                          }}
                          type="button"
                          class="ui-atrc__ask-btn"
                          data-approve=""
                          onClick={() => {
                            setAnswering(null);
                            props.onApprove?.(step());
                          }}
                        >
                          {text().approve}
                        </Button>
                        <Button
                          unstyled
                          type="button"
                          class="ui-atrc__ask-btn"
                          onClick={() => {
                            setAnswering(null);
                            props.onDecline?.(step());
                          }}
                        >
                          {text().decline}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            );
          }}
        </For>
      </ol>

      {props.steps.length === 0 && <p class="ui-atrc__empty">{text().empty}</p>}

      <span class="ui-atrc__sr" role="status" aria-live="polite">
        {announce()}
      </span>
    </div>
  );
}
