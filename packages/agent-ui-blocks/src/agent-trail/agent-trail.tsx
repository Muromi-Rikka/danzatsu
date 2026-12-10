"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/agent-trail/agent-trail.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  tool?: { logo: ReactNode; name: string };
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
  agent?: { name: string; logo?: ReactNode };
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

/** Inline custom properties the styles read for the moving light. */
type SparkVars = CSSProperties & { "--len": number; "--tail": number };
type SliceVars = CSSProperties & { "--k": number };

const BEND_PATH = "M9 0 C9 8 21 6 21 14 L21 ";

function Chevron({ className }: { className?: string }): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" />
    </svg>
  );
}

function Mark({ kind }: { kind: string }): ReactElement {
  if (kind === "pending") return <span className="ui-atrc__mark" data-kind="pending" />;
  return (
    <span className="ui-atrc__mark" data-kind={kind} aria-hidden="true">
      {kind === "done" && (
        <svg viewBox="0 0 16 16" width="16" height="16">
          <path d="M5 8.3L7 10.2L11 6" pathLength={1} />
        </svg>
      )}
      {kind === "running" && (
        <svg viewBox="0 0 16 16" width="16" height="16">
          <circle className="ui-atrc__track" cx="8" cy="8" r="6.25" />
          <circle className="ui-atrc__arc" cx="8" cy="8" r="6.25" pathLength={40} />
        </svg>
      )}
      {kind === "gate" && (
        <svg viewBox="0 0 16 16" width="16" height="16">
          <circle cx="8" cy="8" r="6.25" />
        </svg>
      )}
      {kind === "waiting" && (
        <svg viewBox="0 0 16 16" width="16" height="16">
          <path d="M6.4 5.7v4.6M9.6 5.7v4.6" />
        </svg>
      )}
      {kind === "failed" && (
        <svg viewBox="0 0 16 16" width="16" height="16">
          <path d="M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2" />
        </svg>
      )}
      {kind === "declined" && (
        <svg viewBox="0 0 16 16" width="16" height="16">
          <path d="M5.2 8h5.6" />
        </svg>
      )}
    </span>
  );
}

export function AgentTrail({
  steps,
  title,
  agent,
  expanded,
  onExpandedChange,
  onApprove,
  onDecline,
  now: fixedNow,
  labels,
  className,
}: AgentTrailProps): ReactElement {
  const text = useMemo(() => ({ ...LABELS, ...labels }), [labels]);
  const uid = useId();
  const doneCount = steps.filter((step) => step.state === "done").length;
  const runningId = steps.find((step) => step.state === "running")?.id;
  const [open, setOpen] = useChange<string[]>(
    expanded,
    runningId ? [runningId] : [],
    onExpandedChange,
  );
  const [showing, setShowing] = useState<Record<string, boolean>>({});
  const [answering, setAnswering] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [lights, setLights] = useState<Record<string, { height: number; len: number }>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const needsRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const approveRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const foldFocus = useRef<number | null>(null);
  const statesRef = useRef<Record<string, TrackStepState>>({});

  const live = steps.some((step) => step.state === "running" && step.startedAt !== undefined);
  const now = useNow(live, fixedNow);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const measure = () => {
      const items = root.querySelectorAll<HTMLElement>(".ui-atrc__list > .ui-atrc__step");
      const next: Record<string, { height: number; len: number }> = {};
      const openSet = new Set(open);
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
    observer.observe(root);
    return () => observer.disconnect();
  }, [steps, open]);

  useEffect(() => {
    const index = foldFocus.current;
    if (index === null) return;
    foldFocus.current = null;
    rootRef.current?.querySelector<HTMLButtonElement>(`[data-fold="${index}"]`)?.focus();
  });

  useEffect(() => {
    const previous = statesRef.current;
    const next: Record<string, TrackStepState> = {};
    let message = "";
    for (const step of steps) {
      next[step.id] = step.state;
      const before = previous[step.id];
      if (before === undefined || before === step.state) continue;
      if (step.state !== "done" && step.state !== "failed" && step.state !== "waiting") continue;
      const label =
        step.state === "failed" ? text.failed : step.state === "waiting" ? text.waiting : text.done;
      message = `${step.title || text.untitled} – ${label}`;
    }
    statesRef.current = next;
    if (message) setAnnounce(message);
  }, [steps, text]);

  const toggle = (id: string) => {
    setOpen(open.includes(id) ? open.filter((entry) => entry !== id) : [...open, id]);
  };

  const toggleFold = (id: string, index: number) => {
    foldFocus.current = index;
    setShowing((current) => ({ ...current, [id]: !current[id] }));
  };

  const slices: number[] = [];
  for (let k = LIGHT; k >= SLICE; k -= SLICE) slices.push(k);

  return (
    <div className={cn("ui-atrc", className)} ref={rootRef}>
      {(title || agent) && (
        <div className="ui-atrc__head">
          {title && (
            <span className="ui-atrc__task" dir="auto" title={title}>
              {title}
            </span>
          )}
          {agent && (
            <span className="ui-atrc__agent" title={agent.name}>
              {agent.logo && (
                <span className="ui-atrc__logo" aria-hidden="true">
                  {agent.logo}
                </span>
              )}
              <span className="ui-atrc__agent-name" dir="auto">
                {agent.name}
              </span>
            </span>
          )}
          <span
            className="ui-atrc__count"
            aria-label={`${doneCount} of ${steps.length} steps done`}
          >
            {doneCount}/{steps.length}
          </span>
        </div>
      )}

      <ol className="ui-atrc__list" aria-label={title ?? text.title} hidden={steps.length === 0}>
        {steps.map((step, index) => {
          const sub = step.substeps ?? [];
          const hasSubs = sub.length > 0;
          const isOpen = open.includes(step.id);
          const previous = steps[index - 1];
          const next = steps[index + 1];
          const previousOpen = previous
            ? open.includes(previous.id) && (previous.substeps?.length ?? 0) > 0
            : false;
          const runningIndex = sub.findIndex((entry) => (entry.state ?? "done") === "running");
          const expandedAll = showing[step.id] ?? false;
          const folding = hasSubs && !expandedAll && sub.length > FOLD_AT;
          let start = 0;
          if (folding) {
            const anchor = runningIndex < 0 ? 0 : runningIndex;
            start = Math.min(Math.max(0, anchor - 2), sub.length - SUB_ROW_LIMIT);
          }
          const visible = folding ? sub.slice(start, start + SUB_ROW_LIMIT) : sub;
          const hiddenBefore = start;
          const hiddenAfter = sub.length - start - visible.length;
          const kind = step.state === "pending" ? (step.gate ? "gate" : "pending") : step.state;
          const durationText =
            step.duration === undefined
              ? ""
              : typeof step.duration === "number"
                ? formatDuration(step.duration)
                : step.duration;
          const statusText =
            step.state === "running"
              ? (step.status ?? text.running)
              : step.state === "waiting"
                ? text.waiting
                : step.state === "failed"
                  ? text.failed
                  : step.state === "declined"
                    ? text.declined
                    : step.state === "done"
                      ? text.done
                      : step.gate
                        ? text.approval
                        : text.pending;
          const clock =
            step.state === "running" && step.startedAt !== undefined
              ? formatDuration(Math.max(0, now - step.startedAt))
              : "";
          const label = `${step.title || text.untitled}${step.tool ? ` (${step.tool.name})` : ""} – ${statusText}${
            step.state === "done" && durationText ? `, ${durationText}` : ""
          }`;
          const answerable = step.state === "waiting" && Boolean(onApprove || onDecline);
          const askOpen = answering === step.id;
          const light = lights[step.id];
          const sparkVars: SparkVars | undefined = light
            ? { "--len": light.len, "--tail": LIGHT }
            : undefined;

          const meta: ReactNode =
            step.state === "running" ? (
              <span className="ui-atrc__live">
                {step.status && (
                  <span className="ui-atrc__status" dir="auto" title={step.status}>
                    {step.status}
                  </span>
                )}
                {clock && (
                  <span className="ui-atrc__clock" dir="auto">
                    {clock}
                  </span>
                )}
              </span>
            ) : step.state === "done" ? (
              durationText ? (
                <span className="ui-atrc__time" dir="auto">
                  {durationText}
                </span>
              ) : null
            ) : step.state === "failed" ? (
              <>
                <span className="ui-atrc__fail" dir="auto">
                  {text.failed}
                </span>
                {durationText && (
                  <span className="ui-atrc__time" dir="auto">
                    {durationText}
                  </span>
                )}
              </>
            ) : step.state === "declined" ? (
              <span className="ui-atrc__declined" dir="auto">
                {text.declined}
              </span>
            ) : step.state === "waiting" ? (
              answerable ? (
                <Button
                  unstyled
                  ref={(element) => {
                    needsRefs.current[step.id] = element;
                  }}
                  type="button"
                  className="ui-atrc__needs ui-atrc__badge"
                  aria-expanded={askOpen}
                  aria-controls={`${uid}-${index}-ask`}
                  onClick={() => {
                    if (askOpen) {
                      setAnswering(null);
                      return;
                    }
                    setAnswering(step.id);
                    approveRefs.current[step.id]?.focus();
                  }}
                >
                  {text.waiting}
                  <Chevron />
                </Button>
              ) : (
                <span className="ui-atrc__badge" dir="auto" title={text.waiting}>
                  {text.waiting}
                </span>
              )
            ) : step.gate ? (
              <span className="ui-atrc__badge" dir="auto" title={text.approval}>
                {text.approval}
              </span>
            ) : null;

          return (
            <li
              key={step.id}
              className="ui-atrc__step"
              data-state={step.state}
              data-open={hasSubs && isOpen ? "true" : undefined}
              data-in={
                previous
                  ? step.state === "done" || step.state === "running" || step.state === "failed"
                    ? "on"
                    : "off"
                  : undefined
              }
              data-out={
                next
                  ? isOpen
                    ? "off"
                    : next.state === "done" || next.state === "running" || next.state === "failed"
                      ? "on"
                      : "off"
                  : undefined
              }
              data-after-branch={previousOpen ? "true" : undefined}
              data-gate={step.gate ? "true" : undefined}
              aria-current={step.state === "running" ? "step" : undefined}
            >
              {hasSubs ? (
                <Button
                  unstyled
                  type="button"
                  className="ui-atrc__row"
                  aria-expanded={isOpen}
                  aria-controls={`${uid}-${index}`}
                  aria-label={label}
                  onClick={() => toggle(step.id)}
                >
                  <Mark kind={kind} />
                  {step.tool && (
                    <span
                      className="ui-atrc__tool ui-atrc__logo"
                      title={step.tool.name}
                      aria-hidden="true"
                    >
                      {step.tool.logo}
                    </span>
                  )}
                  <span
                    className="ui-atrc__title"
                    dir="auto"
                    title={step.title || text.untitled}
                    data-untitled={step.title ? undefined : true}
                  >
                    {step.title || text.untitled}
                  </span>
                  <Chevron className="ui-atrc__chev" />
                  <span className="ui-atrc__meta">{meta}</span>
                </Button>
              ) : (
                <div className="ui-atrc__row" role="group" aria-label={label} tabIndex={-1}>
                  <Mark kind={kind} />
                  {step.tool && (
                    <span
                      className="ui-atrc__tool ui-atrc__logo"
                      title={step.tool.name}
                      aria-hidden="true"
                    >
                      {step.tool.logo}
                    </span>
                  )}
                  <span
                    className="ui-atrc__title"
                    dir="auto"
                    title={step.title || text.untitled}
                    data-untitled={step.title ? undefined : true}
                  >
                    {step.title || text.untitled}
                  </span>
                  <span className="ui-atrc__meta">{meta}</span>
                </div>
              )}

              {hasSubs && (
                <span className="ui-atrc__wire" aria-hidden="true">
                  <svg className="ui-atrc__bend" viewBox="0 0 28 14" width="28" height="14">
                    <path d={BEND} />
                  </svg>
                  <span className="ui-atrc__spine" />
                  <svg
                    className="ui-atrc__bend ui-atrc__bend--out"
                    viewBox="0 0 28 14"
                    width="28"
                    height="14"
                  >
                    <path d={BEND_OUT} />
                  </svg>
                </span>
              )}

              {hasSubs && isOpen && runningIndex >= 0 && light && (
                <svg
                  className="ui-atrc__spark"
                  viewBox={`0 0 28 ${light.height}`}
                  width={28}
                  height={light.height}
                  aria-hidden="true"
                  style={sparkVars}
                >
                  <path className="ui-atrc__probe" d={`${BEND_PATH}${light.height - 2}`} />
                  {slices.map((k) => {
                    const sliceVars: SliceVars = {
                      "--k": k,
                      opacity: (LIGHT - k + SLICE) / LIGHT,
                      strokeDasharray: "2, 9999",
                    };
                    return (
                      <path
                        key={k}
                        className="ui-atrc__slice"
                        d={`${BEND_PATH}${light.height - 2}`}
                        style={sliceVars}
                      />
                    );
                  })}
                </svg>
              )}

              {hasSubs && (
                <div
                  className="ui-atrc__subs"
                  id={`${uid}-${index}`}
                  data-open={isOpen ? "true" : undefined}
                  inert={!isOpen}
                >
                  <ul className="ui-atrc__sublist">
                    {folding && hiddenBefore > 0 && (
                      <li className="ui-atrc__sub ui-atrc__sub--fold">
                        <Button
                          unstyled
                          type="button"
                          className="ui-atrc__fold"
                          data-fold={index}
                          onClick={() => toggleFold(step.id, index)}
                        >
                          <span className="ui-atrc__dot" aria-hidden="true" />
                          <span>
                            +{hiddenBefore} {text.earlier}
                          </span>
                        </Button>
                      </li>
                    )}
                    {visible.map((entry, offset) => (
                      <li
                        key={entry.id ?? `${step.id}-${start + offset}`}
                        className="ui-atrc__sub"
                        data-state={entry.state ?? "done"}
                        aria-current={entry.state === "running" ? "step" : undefined}
                      >
                        <span className="ui-atrc__dot" aria-hidden="true" />
                        <span
                          className="ui-atrc__subtitle"
                          dir="auto"
                          title={entry.title || text.untitled}
                          data-untitled={entry.title ? undefined : true}
                        >
                          {entry.title || text.untitled}
                        </span>
                        {entry.detail && (
                          <span className="ui-atrc__detail" dir="auto" title={entry.detail}>
                            {entry.detail}
                          </span>
                        )}
                      </li>
                    ))}
                    {folding && hiddenAfter > 0 && (
                      <li className="ui-atrc__sub ui-atrc__sub--fold">
                        <Button
                          unstyled
                          type="button"
                          className="ui-atrc__fold"
                          data-fold={index}
                          onClick={() => toggleFold(step.id, index)}
                        >
                          <span className="ui-atrc__dot" aria-hidden="true" />
                          <span>
                            +{hiddenAfter} {text.more}
                          </span>
                        </Button>
                      </li>
                    )}
                    {expandedAll && sub.length > FOLD_AT && (
                      <li className="ui-atrc__sub ui-atrc__sub--fold">
                        <Button
                          unstyled
                          type="button"
                          className="ui-atrc__fold"
                          data-fold={index}
                          aria-expanded="true"
                          onClick={() => toggleFold(step.id, index)}
                        >
                          <span className="ui-atrc__dot" aria-hidden="true" />
                          <span>Show {text.fewer}</span>
                        </Button>
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {answerable && (
                <div
                  className="ui-atrc__ask"
                  id={`${uid}-${index}-ask`}
                  data-open={askOpen ? "true" : undefined}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape") return;
                    event.stopPropagation();
                    setAnswering(null);
                    needsRefs.current[step.id]?.focus();
                  }}
                >
                  <div className="ui-atrc__ask-in">
                    {step.ask && <p className="ui-atrc__ask-text">{step.ask}</p>}
                    <div className="ui-atrc__ask-actions">
                      <Button
                        unstyled
                        ref={(element) => {
                          approveRefs.current[step.id] = element;
                        }}
                        type="button"
                        className="ui-atrc__ask-btn"
                        data-approve=""
                        onClick={() => {
                          setAnswering(null);
                          onApprove?.(step);
                        }}
                      >
                        {text.approve}
                      </Button>
                      <Button
                        unstyled
                        type="button"
                        className="ui-atrc__ask-btn"
                        onClick={() => {
                          setAnswering(null);
                          onDecline?.(step);
                        }}
                      >
                        {text.decline}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {steps.length === 0 && <p className="ui-atrc__empty">{text.empty}</p>}

      <span className="ui-atrc__sr" role="status" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}
