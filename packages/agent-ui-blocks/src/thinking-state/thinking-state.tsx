"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/thinking-state/thinking-state.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface ThinkingSource {
  label: string;
  href?: string;
  tooltip?: string;
  icon?: ReactNode;
}

export interface ThinkingStep {
  kind?: "step";
  label: string;
}

export interface ThinkingSearchStep {
  kind: "search";
  label: string;
  /** Label shown while this step is the active one */
  activeLabel?: string;
  sources: ThinkingSource[];
  /** Sources behind the "+N more" chip */
  moreSources?: ThinkingSource[];
}

export type ThinkingEntry = ThinkingStep | ThinkingSearchStep;

export interface ThinkingStateProps {
  steps: ThinkingEntry[];
  doneLabel?: string;
  /** How long each step stays, in ms */
  stepMs?: number;
  /** Starts over a few seconds after finishing */
  loop?: boolean;
  /** Folds the list away when the work finishes */
  collapseOnDone?: boolean;
  onDone?: (seconds: number) => void;
  className?: string;
}

const STEP_DELAY = 160;
const MAX_SHOWN = 12;
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const GLOBE_PATHS = [
  "M22 12A10 10 0 1 0 12 22",
  "M20 5.7c-.93.07-2.13.43-2.96 1.5-1.5 1.94-3 2.1-4 1.46-1.5-.97-.24-2.54-2-3.4-1.15-.56-1.31-2.07-.67-3.26",
  "M2 11c.76.66 1.83 1.27 3.09 1.27 2.6 0 3.12.5 3.12 2.48s0 1.99.52 3.48c.34.97.46 1.94-.22 2.77",
  "m19.9 19.93 2.1 2.07m-.89-4.95a4.05 4.05 0 1 1-8.11 0 4.05 4.05 0 0 1 8.11 0Z",
];

function durationLabel(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function Timer({ since }: { since: number }): ReactNode {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  return <>{durationLabel((now - since) / 1000)}</>;
}

function sourcesOf(value: unknown): ThinkingSource[] {
  return Array.isArray(value)
    ? value
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => ({
          ...(entry as ThinkingSource),
          label: String((entry as ThinkingSource).label ?? ""),
        }))
    : [];
}

function normalize(steps: ThinkingEntry[]): Array<
  | { kind: "step"; label: string }
  | {
      kind: "search";
      label: string;
      activeLabel?: string;
      sources: ThinkingSource[];
      moreSources: ThinkingSource[];
    }
> {
  return Array.isArray(steps)
    ? steps
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) =>
          entry.kind === "search"
            ? {
                ...entry,
                label: String(entry.label ?? ""),
                sources: sourcesOf(entry.sources),
                moreSources: sourcesOf(entry.moreSources),
              }
            : { kind: "step" as const, label: String(entry.label ?? "") },
        )
    : [];
}

function SourceChip({ source, delay }: { source: ThinkingSource; delay: number }): ReactNode {
  const tip = source.tooltip ?? source.href?.replace(/^https?:\/\//, "");
  const content = (
    <>
      {source.icon ? (
        <span
          className="ui-thinkc__favicon"
          onErrorCapture={(event) => {
            event.currentTarget.style.display = "none";
          }}
        >
          {source.icon}
        </span>
      ) : null}
      <span className="ui-thinkc__source-label" dir="auto" title={tip ? undefined : source.label}>
        {source.label}
      </span>
      {tip ? (
        <span className="ui-thinkc__tip" aria-hidden="true">
          {tip}
        </span>
      ) : null}
    </>
  );
  const props = {
    className: "ui-thinkc__source",
    "data-count": (!source.icon || undefined) as string | undefined,
    style: { animationDelay: `${delay}ms` } as CSSProperties,
  };
  return source.href ? (
    <a {...props} href={source.href} target="_blank" rel="noreferrer">
      {content}
    </a>
  ) : (
    <span {...props}>{content}</span>
  );
}

export function ThinkingState({
  steps,
  doneLabel = "Finished thinking",
  stepMs = 1300,
  loop = false,
  collapseOnDone = false,
  onDone,
  className,
}: ThinkingStateProps): ReactNode {
  const normalized = useMemo(() => normalize(steps), [steps]);
  const pace = Number.isFinite(stepMs) && stepMs >= 0 ? stepMs : 1300;
  const [round, setRound] = useState(0);
  const [shown, setShown] = useState(() => Math.min(1, normalized.length));
  const [done, setDone] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [open, setOpen] = useState(true);
  const [more, setMore] = useState<Set<number>>(new Set());
  const started = useRef(false);

  useEffect(() => {
    const begin = Date.now();
    setStartedAt(begin);
    setShown(Math.min(1, normalized.length));
    setDone(false);
    setSeconds(0);
    setOpen(true);
    setMore(new Set());
    const timers: number[] = [];
    let wait = 0;
    normalized.forEach((entry, index) => {
      if (index > 0) timers.push(window.setTimeout(() => setShown(index + 1), wait));
      wait +=
        pace +
        (entry.kind === "search"
          ? (Math.min(entry.sources.length, MAX_SHOWN) + 1) * STEP_DELAY
          : 0);
    });
    timers.push(
      window.setTimeout(() => {
        const spent = Math.max(1, Math.round((Date.now() - begin) / 1000));
        setSeconds(spent);
        setDone(true);
        if (collapseOnDone) setOpen(false);
        onDone?.(spent);
      }, wait),
    );
    if (loop) {
      timers.push(
        window.setTimeout(() => {
          if (!started.current) setRound((value) => value + 1);
        }, wait + 4000),
      );
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [round, normalized, pace, loop, onDone]);

  const active = done ? -1 : shown - 1;

  return (
    <div className={cn("ui-thinkc", className)} data-done={done || undefined} key={round}>
      <Button
        unstyled
        type="button"
        className="ui-thinkc__head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="ui-thinkc__mark" aria-hidden="true">
          {Array.from({ length: 9 }, (_, pixel) => (
            <i style={{ animationDelay: `${MARK_DELAYS[pixel]}ms` }} key={pixel} />
          ))}
        </span>
        <span className="ui-thinkc__title" key={done ? "done" : "busy"}>
          {done ? (
            `Worked for ${durationLabel(seconds)}`
          ) : (
            <>
              <span className="ui-thinkc__shimmer" data-text="Thinking">
                Thinking
              </span>
              <span className="ui-thinkc__time">
                <Timer since={startedAt} />
              </span>
            </>
          )}
        </span>
        <span className="ui-thinkc__chevron" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path d="M4.5 6.25 8 9.75l3.5-3.5" />
          </svg>
        </span>
      </Button>
      <div className="ui-thinkc__body" data-open={open}>
        <div className="ui-thinkc__clip">
          <ol className="ui-thinkc__list" aria-live="polite">
            {normalized.slice(0, shown).map((entry, at) => {
              const isActive = at === active;
              const label =
                entry.kind === "search" && isActive
                  ? (entry.activeLabel ?? "Searching")
                  : entry.label;
              return (
                <li
                  className="ui-thinkc__item"
                  data-kind={entry.kind}
                  data-active={isActive || undefined}
                  key={at}
                >
                  <span className="ui-thinkc__node" aria-hidden="true">
                    {entry.kind === "search" ? (
                      <svg viewBox="0 0 24 24" className="ui-thinkc__globe">
                        {GLOBE_PATHS.map((d) => (
                          <path d={d} key={d} />
                        ))}
                      </svg>
                    ) : (
                      <span className="ui-thinkc__dot" />
                    )}
                  </span>
                  <div className="ui-thinkc__content">
                    <span
                      className={
                        isActive ? "ui-thinkc__label ui-thinkc__shimmer" : "ui-thinkc__label"
                      }
                      data-text={label}
                      dir="auto"
                    >
                      {label}
                    </span>
                    {entry.kind === "search" ? (
                      <div className="ui-thinkc__sources">
                        {[...entry.sources, ...(more.has(at) ? (entry.moreSources ?? []) : [])].map(
                          (source, index) => (
                            <SourceChip
                              source={source}
                              delay={
                                index < entry.sources.length
                                  ? 120 + Math.min(index, MAX_SHOWN) * STEP_DELAY
                                  : Math.min(index - entry.sources.length, MAX_SHOWN) * 70
                              }
                              key={source.label + index}
                            />
                          ),
                        )}
                        {entry.moreSources?.length ? (
                          <Button
                            unstyled
                            type="button"
                            className="ui-thinkc__source ui-thinkc__more"
                            aria-expanded={more.has(at)}
                            style={{
                              animationDelay: `${120 + Math.min(entry.sources.length, MAX_SHOWN) * STEP_DELAY}ms`,
                            }}
                            onClick={() => {
                              started.current = true;
                              setMore((current) => {
                                const next = new Set(current);
                                if (next.has(at)) next.delete(at);
                                else next.add(at);
                                return next;
                              });
                            }}
                            key={at}
                          >
                            {more.has(at)
                              ? "Show less"
                              : `+${entry.moreSources.length.toLocaleString("en-US")} more`}
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
            {done ? (
              <li className="ui-thinkc__item" data-kind="done">
                <span className="ui-thinkc__node" aria-hidden="true">
                  <svg viewBox="0 0 16 16" className="ui-thinkc__check">
                    <circle cx="8" cy="8" r="6.5" />
                    <path d="M5.4 8.3l1.75 1.75L10.7 6.4" />
                  </svg>
                </span>
                <div className="ui-thinkc__content">
                  <span className="ui-thinkc__label" dir="auto">
                    {doneLabel}
                  </span>
                </div>
              </li>
            ) : null}
          </ol>
        </div>
      </div>
    </div>
  );
}
