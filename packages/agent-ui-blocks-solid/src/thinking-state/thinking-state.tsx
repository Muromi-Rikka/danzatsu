/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import { For, Show, createEffect, createMemo, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/thinking-state/thinking-state.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface ThinkingSource {
  label: string;
  href?: string;
  tooltip?: string;
  icon?: JSX.Element;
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

function Timer(props: { since: number }): JSX.Element {
  const [now, setNow] = createSignal(Date.now());
  onSettled(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  });
  return <>{durationLabel((now() - props.since) / 1000)}</>;
}

function isDefined(value: unknown): value is JSX.Element {
  return value !== undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toSource(value: unknown): ThinkingSource | null {
  if (!isRecord(value)) return null;
  const record = value;
  return {
    label: typeof record.label === "string" ? record.label : "",
    href: typeof record.href === "string" ? record.href : undefined,
    tooltip: typeof record.tooltip === "string" ? record.tooltip : undefined,
    icon: isDefined(record.icon) ? record.icon : undefined,
  };
}

function sourcesOf(value: unknown): ThinkingSource[] {
  if (!Array.isArray(value)) return [];
  const out: ThinkingSource[] = [];
  for (const entry of value) {
    const source = toSource(entry);
    if (source) out.push(source);
  }
  return out;
}

type Entry =
  | { kind: "step"; label: string }
  | {
      kind: "search";
      label: string;
      activeLabel?: string;
      sources: ThinkingSource[];
      moreSources: ThinkingSource[];
    };

function normalize(steps: ThinkingEntry[]): Entry[] {
  if (!Array.isArray(steps)) return [];
  const out: Entry[] = [];
  for (const entry of steps) {
    if (!entry || typeof entry !== "object") continue;
    if (entry.kind === "search") {
      out.push({
        kind: "search",
        label: entry.label ?? "",
        activeLabel: entry.activeLabel,
        sources: sourcesOf(entry.sources),
        moreSources: sourcesOf(entry.moreSources),
      });
    } else {
      out.push({ kind: "step", label: entry.label ?? "" });
    }
  }
  return out;
}

function SourceChip(props: { source: ThinkingSource; delay: number }): JSX.Element {
  const tip = (): string | undefined =>
    props.source.tooltip ?? props.source.href?.replace(/^https?:\/\//, "");
  const content = () => (
    <>
      {props.source.icon ? (
        <span
          class="ui-thinkc__favicon"
          ref={(node) => {
            node.addEventListener(
              "error",
              () => {
                node.style.display = "none";
              },
              true,
            );
          }}
        >
          {props.source.icon}
        </span>
      ) : null}
      <span
        class="ui-thinkc__source-label"
        dir="auto"
        title={tip() ? undefined : props.source.label}
      >
        {props.source.label}
      </span>
      {tip() ? (
        <span class="ui-thinkc__tip" aria-hidden="true">
          {tip()}
        </span>
      ) : null}
    </>
  );
  const count = (): string | undefined => (!props.source.icon ? "true" : undefined);
  const style = { "animation-delay": `${props.delay}ms` };
  return props.source.href ? (
    <a
      class="ui-thinkc__source"
      data-count={count()}
      style={style}
      href={props.source.href}
      target="_blank"
      rel="noreferrer"
    >
      {content()}
    </a>
  ) : (
    <span class="ui-thinkc__source" data-count={count()} style={style}>
      {content()}
    </span>
  );
}

export function ThinkingState(props: ThinkingStateProps): JSX.Element {
  const normalized = createMemo(() => normalize(props.steps));
  const pace = (): number => {
    const value = props.stepMs;
    return value !== undefined && Number.isFinite(value) && value >= 0 ? value : 1300;
  };
  const loop = (): boolean => (props.loop === undefined ? false : props.loop);
  const collapseOnDone = (): boolean =>
    props.collapseOnDone === undefined ? false : props.collapseOnDone;
  const doneLabel = (): string => props.doneLabel ?? "Finished thinking";

  const [round, setRound] = createSignal(1);
  const [shown, setShown] = createSignal(1);
  const [done, setDone] = createSignal(false);
  const [seconds, setSeconds] = createSignal(0);
  const [startedAt, setStartedAt] = createSignal(Date.now());
  const [open, setOpen] = createSignal(true);
  const [more, setMore] = createSignal<Set<number>>(new Set());
  let started = false;

  createEffect(
    () => [round(), normalized(), pace(), loop(), props.onDone] as const,
    ([, entries, every, cycles, notify]) => {
      const begin = Date.now();
      setStartedAt(begin);
      setShown(Math.min(1, entries.length));
      setDone(() => false);
      setSeconds(() => 0);
      setOpen(() => true);
      setMore(() => new Set<number>());
      const timers: number[] = [];
      let wait = 0;
      entries.forEach((entry, index) => {
        if (index > 0) timers.push(window.setTimeout(() => setShown(index + 1), wait));
        wait +=
          every +
          (entry.kind === "search"
            ? (Math.min(entry.sources.length, MAX_SHOWN) + 1) * STEP_DELAY
            : 0);
      });
      timers.push(
        window.setTimeout(() => {
          const spent = Math.max(1, Math.round((Date.now() - begin) / 1000));
          setSeconds(() => spent);
          setDone(() => true);
          if (collapseOnDone()) setOpen(() => false);
          notify?.(spent);
        }, wait),
      );
      if (cycles) {
        timers.push(
          window.setTimeout(() => {
            if (!started) setRound((value) => value + 1);
          }, wait + 4000),
        );
      }
      return () => timers.forEach((timer) => window.clearTimeout(timer));
    },
  );

  const active = (): number => (done() ? -1 : shown() - 1);
  const visible = () => normalized().slice(0, shown());
  const sourcesFor = (entry: Entry, at: number): ThinkingSource[] => {
    if (entry.kind !== "search") return [];
    return [...entry.sources, ...(more().has(at) ? (entry.moreSources ?? []) : [])];
  };

  return (
    <Show when={round()} keyed>
      {(_round) => (
        <div class={cn("ui-thinkc", props.className)} data-done={done() ? "true" : undefined}>
          <Button
            unstyled
            type="button"
            class="ui-thinkc__head"
            aria-expanded={open() ? "true" : "false"}
            onClick={() => setOpen((value) => !value)}
          >
            <span class="ui-thinkc__mark" aria-hidden="true">
              <For each={MARK_DELAYS}>
                {(delay) => <i style={{ "animation-delay": `${delay}ms` }} />}
              </For>
            </span>
            <Show when={done() ? "done" : "busy"} keyed>
              {(_state) => (
                <span class="ui-thinkc__title">
                  {done() ? (
                    `Worked for ${durationLabel(seconds())}`
                  ) : (
                    <>
                      <span class="ui-thinkc__shimmer" data-text="Thinking">
                        Thinking
                      </span>
                      <span class="ui-thinkc__time">
                        <Timer since={startedAt()} />
                      </span>
                    </>
                  )}
                </span>
              )}
            </Show>
            <span class="ui-thinkc__chevron" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path d="M4.5 6.25 8 9.75l3.5-3.5" />
              </svg>
            </span>
          </Button>
          <div class="ui-thinkc__body" data-open={open() ? "true" : "false"}>
            <div class="ui-thinkc__clip">
              <ol class="ui-thinkc__list" aria-live="polite">
                <For each={visible()}>
                  {(entry, at) => {
                    const isActive = (): boolean => at() === active();
                    const label = (): string =>
                      entry.kind === "search" && isActive()
                        ? (entry.activeLabel ?? "Searching")
                        : entry.label;
                    return (
                      <li
                        class="ui-thinkc__item"
                        data-kind={entry.kind}
                        data-active={isActive() ? "true" : undefined}
                      >
                        <span class="ui-thinkc__node" aria-hidden="true">
                          {entry.kind === "search" ? (
                            <svg viewBox="0 0 24 24" class="ui-thinkc__globe">
                              <For each={GLOBE_PATHS}>{(d) => <path d={d} />}</For>
                            </svg>
                          ) : (
                            <span class="ui-thinkc__dot" />
                          )}
                        </span>
                        <div class="ui-thinkc__content">
                          <span
                            class={
                              isActive()
                                ? "ui-thinkc__label ui-thinkc__shimmer"
                                : "ui-thinkc__label"
                            }
                            data-text={label()}
                            dir="auto"
                          >
                            {label()}
                          </span>
                          {entry.kind === "search" ? (
                            <div class="ui-thinkc__sources">
                              <For each={sourcesFor(entry, at())}>
                                {(source, index) => (
                                  <SourceChip
                                    source={source}
                                    delay={
                                      index() < entry.sources.length
                                        ? 120 + Math.min(index(), MAX_SHOWN) * STEP_DELAY
                                        : Math.min(index() - entry.sources.length, MAX_SHOWN) * 70
                                    }
                                  />
                                )}
                              </For>
                              {entry.moreSources.length > 0 ? (
                                <Button
                                  unstyled
                                  type="button"
                                  class="ui-thinkc__source ui-thinkc__more"
                                  aria-expanded={more().has(at()) ? "true" : "false"}
                                  style={{
                                    "animation-delay": `${120 + Math.min(entry.sources.length, MAX_SHOWN) * STEP_DELAY}ms`,
                                  }}
                                  onClick={() => {
                                    started = true;
                                    setMore((current) => {
                                      const next = new Set(current);
                                      if (next.has(at())) next.delete(at());
                                      else next.add(at());
                                      return next;
                                    });
                                  }}
                                >
                                  {more().has(at())
                                    ? "Show less"
                                    : `+${entry.moreSources.length.toLocaleString("en-US")} more`}
                                </Button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  }}
                </For>
                {done() ? (
                  <li class="ui-thinkc__item" data-kind="done">
                    <span class="ui-thinkc__node" aria-hidden="true">
                      <svg viewBox="0 0 16 16" class="ui-thinkc__check">
                        <circle cx="8" cy="8" r="6.5" />
                        <path d="M5.4 8.3l1.75 1.75L10.7 6.4" />
                      </svg>
                    </span>
                    <div class="ui-thinkc__content">
                      <span class="ui-thinkc__label" dir="auto">
                        {doneLabel()}
                      </span>
                    </div>
                  </li>
                ) : null}
              </ol>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
