"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/reasoning-summary/reasoning-summary.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface ReasonStep {
  id: string;
  kind: string;
  label: string;
  model?: string;
  ms?: number;
  running?: boolean;
}

export type ReasonEffort = "low" | "medium" | "high" | "max";

export interface ReasonModel {
  id: string;
  name: string;
  logo?: React.ReactNode;
  effort?: ReasonEffort;
  role?: string;
  provider?: string;
  tokens?: { input?: number; output?: number };
  cost?: number;
  note?: string;
}

export interface ReasonSource {
  id?: string;
  name: string;
  detail?: string;
  href?: string;
  logo?: React.ReactNode;
}

export interface ReasonKind {
  label: string;
  color: string;
  icon?: React.ReactNode;
}

export interface ReasoningSummaryProps {
  steps: ReasonStep[];
  models?: ReasonModel[];
  sources?: ReasonSource[];
  sourceCount?: number;
  running?: boolean;
  estimate?: number;
  kinds?: Record<string, ReasonKind>;
  agent?: { id: string; color?: string };
  defaultOpen?: boolean;
  className?: string;
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const icon = (path: string): ReactNode => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...stroke} aria-hidden="true">
    <path d={path} />
  </svg>
);

const BUILT_IN: Record<string, ReasonKind> = {
  search: {
    label: "Search",
    color: "var(--dz-red, #f04438)",
    icon: icon("M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z"),
  },
  analyze: {
    label: "Analyze",
    color: "var(--dz-amber, #e8b000)",
    icon: icon("M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6"),
  },
  code: {
    label: "Code",
    color: "var(--dz-green, #5fc88a)",
    icon: icon("M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16"),
  },
  test: {
    label: "Test",
    color: "var(--dz-blue, #0190fe)",
    icon: icon(
      "M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10",
    ),
  },
  plan: {
    label: "Plan",
    color: "var(--dz-purple, #a651f0)",
    icon: icon("M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"),
  },
  read: {
    label: "Read",
    color: "var(--dz-teal, #13b3a0)",
    icon: icon(
      "M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14",
    ),
  },
  write: {
    label: "Write",
    color: "var(--dz-cyan, #14b3f0)",
    icon: icon("M15.2 5.3 18.7 8.8M4 20l1-4.5L16.1 4.4a2.5 2.5 0 0 1 3.5 3.5L8.5 19 4 20ZM13 20h7"),
  },
  check: {
    label: "Check",
    color: "var(--dz-pink, #ee3e9e)",
    icon: icon("M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"),
  },
};

const UNKNOWN: ReasonKind = { label: "Working", color: "#8a8a8a" };
const EFFORT: Record<ReasonEffort, number> = { low: 1, medium: 2, high: 3, max: 4 };
const NO_MODELS: ReasonModel[] = [];
const NO_SOURCES: ReasonSource[] = [];
const PIXEL_SLOTS = ["px0", "px1", "px2", "px3", "px4", "px5", "px6", "px7", "px8"];

/** Tenths under ten seconds, whole seconds under a minute, then minutes and hours. */
const spanText = (ms: number): string => {
  const total = Math.max(0, Number.isFinite(ms) ? ms : 0) / 1_000;
  if (total < 60) return `${total < 10 ? total.toFixed(1) : Math.round(total)}s`;
  const minutes = Math.floor(total / 60);
  return minutes < 60
    ? `${minutes}m ${String(Math.round(total % 60)).padStart(2, "0")}s`
    : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
};

const countText = (value: number): string | null =>
  !Number.isFinite(value)
    ? null
    : value >= 1_000_000
      ? `${(value / 1_000_000).toFixed(1)}M`
      : value >= 1_000
        ? `${(value / 1_000).toFixed(1)}k`
        : String(Math.round(value));

/** Deterministic 3×3 pixel mark for an agent id, lit in a diagonal wave. */
function pixelsOf(id: string): boolean[] {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const cell = (hash >> (attempt % 26)) & 63;
    const bits = [0, 1, 2].flatMap((column) => {
      const bit = (cell >> (column * 2)) & 1;
      return [bit, (cell >> (column * 2 + 1)) & 1, bit];
    });
    if (bits.filter(Boolean).length >= 5) return bits.map(Boolean);
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [true, false, true, false, true, false, true, false, true];
}

export function ReasoningSummary({
  steps,
  models = NO_MODELS,
  sources = NO_SOURCES,
  sourceCount,
  running = false,
  estimate,
  kinds,
  agent,
  defaultOpen = false,
  className,
}: ReasoningSummaryProps) {
  const uid = useId();
  const stepsId = `${uid}-steps`;
  const sourcesId = `${uid}-sources`;
  const [clock, setClock] = useState(() => Date.now());
  const [starts, setStarts] = useState<Record<string, number>>({});
  const [known, setKnown] = useState(() => new Set(steps.map((step) => step.id)));
  const [note, setNote] = useState("");
  const [kindFocus, setKindFocus] = useState<string | null>(null);
  const [stepFocus, setStepFocus] = useState<string | null>(null);
  const [kindTab, setKindTab] = useState<string | null>(null);
  const [modelTab, setModelTab] = useState<string | null>(null);
  const [modelFocus, setModelFocus] = useState<string | null>(null);
  const [openModel, setOpenModel] = useState<string | null>(null);
  const [openSteps, setOpenSteps] = useState(defaultOpen);
  const [openSources, setOpenSources] = useState(false);
  const [growHeight, setGrowHeight] = useState<number | null>(null);
  const growRef = useRef<HTMLDivElement>(null);
  const lastToggle = useRef<HTMLElement | null>(null);
  const still =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const counting = running || steps.some((step) => step.running);
  const liveStep = steps.some((step) => step.running && step.ms === undefined);

  useEffect(() => {
    if (!liveStep) return undefined;
    let frame = 0;
    const tick = () => {
      setClock(Date.now());
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [liveStep]);

  useEffect(() => {
    if (!liveStep) return;
    // eslint-disable-next-line react/set-state-in-effect -- seed the first sighting of a running step
    setStarts((current) => {
      const now = Date.now();
      let changed = false;
      const next = { ...current };
      for (const step of steps) {
        if (step.running && step.ms === undefined && next[step.id] === undefined) {
          next[step.id] = now;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [liveStep, steps]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKnown(new Set(steps.map((step) => step.id)));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [steps]);

  useLayoutEffect(() => {
    const node = growRef.current;
    if (!node) return undefined;
    const measure = () => setGrowHeight(node.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (openModel === null && !openSteps && !openSources) return undefined;
    const close = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenModel(null);
      setOpenSteps(false);
      setOpenSources(false);
      lastToggle.current?.focus();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [openModel, openSteps, openSources]);

  const dictionary = { ...BUILT_IN, ...kinds };
  const kindOf = (kind: string): ReasonKind =>
    dictionary[kind] ?? {
      color: UNKNOWN.color,
      label: kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : UNKNOWN.label,
    };

  const timeOf = (step: ReasonStep): number => {
    if (typeof step.ms === "number" && Number.isFinite(step.ms)) return Math.max(0, step.ms);
    if (step.running) return Math.max(0, clock - (starts[step.id] ?? clock));
    return 0;
  };

  const total = steps.reduce((sum, step) => sum + timeOf(step), 0);
  const perKind = new Map<string, number>();
  for (const step of steps) perKind.set(step.kind, (perKind.get(step.kind) ?? 0) + timeOf(step));
  const kindOrder = [...perKind.keys()];
  const brightest = [...perKind.entries()].toSorted((left, right) => right[1] - left[1])[0]?.[0];
  const stepsOfModel = (id: string) => steps.filter((step) => step.model === id);
  const timeOfModel = (id: string) => stepsOfModel(id).reduce((sum, step) => sum + timeOf(step), 0);
  const dominantKind = (id: string) => {
    const own = stepsOfModel(id);
    if (own.length === 0) return brightest;
    const tally = new Map<string, number>();
    for (const step of own) tally.set(step.kind, (tally.get(step.kind) ?? 0) + timeOf(step));
    return [...tally.entries()].toSorted((left, right) => right[1] - left[1])[0]?.[0];
  };
  const fill = Math.max(
    total,
    estimate !== undefined && Number.isFinite(estimate) ? estimate : 0,
    counting ? total / 0.82 : 0,
    1,
  );
  const rest = fill - total;
  const sourceTotal =
    sourceCount !== undefined && Number.isFinite(sourceCount)
      ? Math.max(0, Math.round(sourceCount))
      : sources.length;
  const pixels = pixelsOf(agent?.id ?? "agent");
  const wasRunning = useRef(counting);
  const noteText = counting ? "" : `Reasoned for ${spanText(total)}, ${steps.length} steps`;
  useEffect(() => {
    if (wasRunning.current && !counting) {
      // eslint-disable-next-line react/set-state-in-effect -- announce the finished run
      setNote(noteText);
    }
    wasRunning.current = counting;
  }, [counting, noteText]);
  const kindTabStop = kindTab ?? kindOrder[0] ?? null;
  const modelTabStop = modelTab ?? models[0]?.id ?? null;
  const barLabel = kindOrder
    .map((kind) => `${kindOf(kind).label} ${spanText(perKind.get(kind) ?? 0)}`)
    .join(", ");

  const selected = (step: ReasonStep): boolean =>
    kindFocus === null && modelFocus === null && stepFocus === null
      ? true
      : (kindFocus !== null && step.kind === kindFocus) ||
        (modelFocus !== null && step.model === modelFocus) ||
        (stepFocus !== null && step.id === stepFocus);

  const dimOfKind = (kind: string) => {
    if (kindFocus !== null) return kindFocus !== kind;
    if (modelFocus !== null)
      return !steps.some((step) => step.model === modelFocus && step.kind === kind);
    if (stepFocus !== null)
      return !steps.some((step) => step.id === stepFocus && step.kind === kind);
    return false;
  };

  const dimOfModel = (id: string) => {
    if (openModel === id) return false;
    if (modelFocus !== null) return modelFocus !== id;
    if (kindFocus !== null)
      return !steps.some((step) => step.model === id && step.kind === kindFocus);
    if (stepFocus !== null)
      return !steps.some((step) => step.model === id && step.id === stepFocus);
    return false;
  };

  const walkKinds = (event: KeyboardEvent<HTMLUListElement>) => {
    if (kindOrder.length === 0) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = kindTabStop === null ? -1 : kindOrder.indexOf(kindTabStop);
    const delta =
      event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowLeft"
          ? -1
          : event.key === "ArrowDown"
            ? 2
            : event.key === "ArrowUp"
              ? -2
              : 0;
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? kindOrder.length - 1
          : Math.max(0, Math.min(kindOrder.length - 1, index + delta));
    const next = kindOrder[nextIndex] ?? null;
    if (next === null) return;
    setKindTab(next);
    setKindFocus(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-kind="${CSS.escape(next)}"]`)?.focus();
  };

  const walkModels = (event: KeyboardEvent<HTMLUListElement>) => {
    if (models.length === 0) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = models.findIndex((entry) => entry.id === modelTabStop);
    const forward =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? -1
          : 0;
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? models.length - 1
          : Math.max(0, Math.min(models.length - 1, index + forward));
    const next = models[nextIndex];
    if (!next) return;
    setModelTab(next.id);
    setModelFocus(next.id);
    event.currentTarget
      .querySelector<HTMLElement>(`[data-model="${CSS.escape(next.id)}"]`)
      ?.focus();
  };

  return (
    <section className={cn("ui-rsc", className)} aria-label="Reasoning summary">
      <div className="ui-rsc__block">
        <div className="ui-rsc__head">
          <p className="ui-rsc__title">
            <span
              className="ui-rsc__mark"
              data-busy={counting ? "" : undefined}
              aria-hidden="true"
              style={agent?.color ? withVars({ "--ui-rsc-mark": agent.color }) : undefined}
            >
              {PIXEL_SLOTS.map((slot, index) => (
                <i
                  key={slot}
                  data-on={pixels[index] ? "" : undefined}
                  style={{ animationDelay: `${(Math.floor(index / 3) + (index % 3)) * 120}ms` }}
                />
              ))}
            </span>
            <span className="ui-rsc__label">
              {counting ? (
                <span className="ui-rsc__live">Reasoning</span>
              ) : (
                <span>Reasoned for</span>
              )}
            </span>
          </p>
          <p className="ui-rsc__total">
            <b>{spanText(total)}</b>
          </p>
        </div>

        <div className="ui-rsc__bar" role="img" aria-label={barLabel || "No steps yet"}>
          {steps.map((step) => (
            <span
              key={step.id}
              className="ui-rsc__seg"
              data-fresh={!known.has(step.id) && !still ? "" : undefined}
              data-dim={selected(step) ? undefined : ""}
              data-running={step.running ? "" : undefined}
              title={`${step.label} · ${spanText(timeOf(step))}`}
              style={withVars({
                "--ui-rsc-k": kindOf(step.kind).color,
                flexGrow: timeOf(step),
              })}
              onPointerEnter={() => setStepFocus(step.id)}
              onPointerLeave={() =>
                setStepFocus((current) => (current === step.id ? null : current))
              }
            />
          ))}
          {rest > 1 || steps.length === 0 ? (
            <span
              className="ui-rsc__rest"
              aria-hidden="true"
              style={{ flexGrow: Math.max(1, rest) }}
            />
          ) : null}
        </div>

        <div
          className="ui-rsc__grow"
          style={{ height: growHeight === null ? undefined : growHeight }}
        >
          <div ref={growRef}>
            {kindOrder.length > 0 ? (
              <ul
                className="ui-rsc__kinds"
                aria-label="Time per kind"
                onKeyDown={walkKinds}
                onPointerLeave={() => setKindFocus(null)}
              >
                {kindOrder.map((kind) => {
                  const info = kindOf(kind);
                  return (
                    <li key={kind}>
                      <Button
                        unstyled
                        type="button"
                        className="ui-rsc__kind"
                        data-kind={kind}
                        data-hover={kindFocus === kind ? "" : undefined}
                        data-dim={dimOfKind(kind) ? "" : undefined}
                        tabIndex={kind === kindTabStop ? 0 : -1}
                        aria-pressed={kindFocus === kind}
                        onPointerEnter={() => setKindFocus(kind)}
                        onFocus={() => setKindFocus(kind)}
                        onBlur={() => setKindFocus(null)}
                        onClick={() => setKindFocus(kindFocus === kind ? null : kind)}
                        style={withVars({ "--ui-rsc-k": info.color })}
                      >
                        <span className="ui-rsc__icon" aria-hidden="true">
                          {info.icon ?? <i />}
                        </span>
                        <span className="ui-rsc__kind-name">{info.label}</span>
                        <span className="ui-rsc__kind-time">
                          {spanText(perKind.get(kind) ?? 0)}
                        </span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </div>
      </div>

      {models.length > 0 ? (
        <ul className="ui-rsc__block ui-rsc__models" aria-label="Models" onKeyDown={walkModels}>
          {models.map((entry) => {
            const effort = entry.effort ?? "medium";
            const own = stepsOfModel(entry.id);
            const kind = dominantKind(entry.id);
            const colour = kind === undefined ? undefined : kindOf(kind).color;
            const isRunning = own.some((step) => step.running);
            const open = openModel === entry.id;
            const moreId = `${uid}-${entry.id}`;
            const selecting = kindFocus !== null || modelFocus !== null || stepFocus !== null;
            const lit = open || (selecting && own.some(selected));
            const tokenTotal = (entry.tokens?.input ?? 0) + (entry.tokens?.output ?? 0);
            const facts = [
              entry.provider,
              `${own.length} ${own.length === 1 ? "step" : "steps"}`,
              tokenTotal > 0
                ? `${countText(tokenTotal)} ${tokenTotal === 1 ? "token" : "tokens"}`
                : null,
              entry.cost !== undefined && Number.isFinite(entry.cost)
                ? `$${entry.cost < 0.01 ? entry.cost.toFixed(3) : entry.cost.toFixed(2)}`
                : null,
            ].filter((fact): fact is string => fact !== undefined && fact !== null);
            return (
              <li
                key={entry.id}
                className="ui-rsc__model"
                data-on={isRunning ? "" : undefined}
                data-lit={lit ? "" : undefined}
                data-dim={dimOfModel(entry.id) ? "" : undefined}
                style={colour === undefined ? undefined : withVars({ "--ui-rsc-k": colour })}
                onPointerEnter={() => setModelFocus(entry.id)}
                onPointerLeave={() => setModelFocus(null)}
              >
                <Button
                  unstyled
                  type="button"
                  className="ui-rsc__model-btn"
                  data-model={entry.id}
                  tabIndex={entry.id === modelTabStop ? 0 : -1}
                  aria-expanded={open}
                  aria-controls={moreId}
                  aria-label={`${entry.name}${entry.role ? `, ${entry.role}` : ""}, ${spanText(timeOfModel(entry.id))}${entry.effort ? `, ${entry.effort} effort` : ""}`}
                  onFocus={() => setModelFocus(entry.id)}
                  onBlur={() => setModelFocus(null)}
                  onClick={(event) => {
                    lastToggle.current = event.currentTarget;
                    setOpenModel(open ? null : entry.id);
                  }}
                >
                  <span className="ui-rsc__logo" aria-hidden="true">
                    {entry.logo ?? <b>{entry.name.slice(0, 1)}</b>}
                  </span>
                  <span className="ui-rsc__model-name" dir="auto" title={entry.name}>
                    {entry.name}
                  </span>
                  <span className="ui-rsc__effort" aria-hidden="true">
                    {[1, 2, 3, 4].map((level) => (
                      <i
                        key={level}
                        data-on={level <= EFFORT[effort] ? "" : undefined}
                        style={{ height: `${4.5 + (level - 1) * 1.5}px` }}
                      />
                    ))}
                  </span>
                  <span className="ui-rsc__role" dir="auto" title={entry.role}>
                    {isRunning ? (
                      <span className="ui-rsc__live">{entry.role}</span>
                    ) : (
                      <span>{entry.role}</span>
                    )}
                  </span>
                  <b className="ui-rsc__mtime">{spanText(timeOfModel(entry.id))}</b>
                </Button>
                <div className="ui-rsc__more" id={moreId} data-open={open ? "" : undefined}>
                  <div className="ui-rsc__more-in">
                    {open ? (
                      <div className="ui-rsc__md">
                        {own.length > 0 ? (
                          <div className="ui-rsc__md-bar" aria-hidden="true">
                            {own.map((step) => (
                              <i
                                key={step.id}
                                style={withVars({
                                  "--ui-rsc-k": kindOf(step.kind).color,
                                  flexGrow: Math.max(1, timeOf(step)),
                                })}
                              />
                            ))}
                          </div>
                        ) : null}
                        <p className="ui-rsc__md-facts">
                          {facts.map((fact) => (
                            <span key={fact}>{fact}</span>
                          ))}
                        </p>
                        {entry.note ? <p className="ui-rsc__md-note">{entry.note}</p> : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="ui-rsc__block ui-rsc__foot">
        {sourceTotal > 0 ? (
          <Button
            unstyled
            type="button"
            className="ui-rsc__sources"
            disabled={sources.length === 0}
            aria-expanded={openSources}
            aria-controls={sourcesId}
            onClick={() => {
              if (sources.length === 0) return;
              lastToggle.current = null;
              setOpenSources(!openSources);
            }}
          >
            <span className="ui-rsc__stack" aria-hidden="true">
              {sources.slice(0, 4).map((source, index) => (
                <span
                  className="ui-rsc__src"
                  title={source.name}
                  key={source.id ?? `${source.name}-${index}`}
                >
                  {source.logo ?? <b>{source.name.slice(0, 1)}</b>}
                </span>
              ))}
            </span>
            <span>
              Searched {sourceTotal.toLocaleString("en-US")}{" "}
              {sourceTotal === 1 ? "source" : "sources"}
            </span>
          </Button>
        ) : (
          <span className="ui-rsc__sources ui-rsc__muted">No sources</span>
        )}
        {steps.length > 0 ? (
          <Button
            unstyled
            type="button"
            className="ui-rsc__toggle"
            aria-label="Steps"
            title="Steps"
            aria-expanded={openSteps}
            aria-controls={stepsId}
            onClick={(event) => {
              lastToggle.current = event.currentTarget;
              setOpenSteps(!openSteps);
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" {...stroke} aria-hidden="true">
              <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
            </svg>
          </Button>
        ) : null}
      </div>

      <div
        className="ui-rsc__more"
        id={stepsId}
        data-open={openSteps ? "" : undefined}
        hidden={steps.length === 0}
      >
        <div className="ui-rsc__more-in">
          <ol className="ui-rsc__steps" aria-label="Steps">
            {steps.map((step) => (
              <li
                key={step.id}
                className="ui-rsc__step"
                data-running={step.running ? "" : undefined}
                style={withVars({ "--ui-rsc-k": kindOf(step.kind).color })}
              >
                <span className="ui-rsc__icon" aria-hidden="true">
                  {kindOf(step.kind).icon ?? <i />}
                </span>
                <span className="ui-rsc__step-label" dir="auto" title={step.label}>
                  {step.running ? (
                    <span className="ui-rsc__live">{step.label}</span>
                  ) : (
                    <span>{step.label}</span>
                  )}
                </span>
                {step.model ? (
                  <span
                    className="ui-rsc__step-model"
                    title={models.find((entry) => entry.id === step.model)?.name ?? step.model}
                  >
                    {models.find((entry) => entry.id === step.model)?.logo}
                  </span>
                ) : null}
                <span className="ui-rsc__step-time">{spanText(timeOf(step))}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div
        className="ui-rsc__more"
        id={sourcesId}
        data-open={openSources ? "" : undefined}
        hidden={sources.length === 0}
      >
        <div className="ui-rsc__more-in">
          <ul className="ui-rsc__steps" aria-label="Sources">
            {sources.map((source, index) => (
              <li className="ui-rsc__step" key={source.id ?? `${source.name}-${index}`}>
                <span className="ui-rsc__src" aria-hidden="true">
                  {source.logo ?? <b>{source.name.slice(0, 1)}</b>}
                </span>
                <span className="ui-rsc__step-label" dir="auto" title={source.name}>
                  {source.href ? (
                    <a href={source.href} target="_blank" rel="noreferrer">
                      {source.name}
                    </a>
                  ) : (
                    <span>{source.name}</span>
                  )}
                </span>
                {source.detail ? (
                  <span className="ui-rsc__src-detail" dir="auto" title={source.detail}>
                    {source.detail}
                  </span>
                ) : null}
              </li>
            ))}
            {sourceTotal > sources.length ? (
              <li className="ui-rsc__step ui-rsc__src-more">
                +{(sourceTotal - sources.length).toLocaleString("en-US")} more
              </li>
            ) : null}
          </ul>
        </div>
      </div>

      <span className="ui-rsc__sr" aria-live="polite">
        {note}
      </span>
    </section>
  );
}
