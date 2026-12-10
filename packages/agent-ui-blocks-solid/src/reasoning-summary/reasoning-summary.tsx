/* oxlint-disable typescript/no-unnecessary-type-assertion typescript/no-unsafe-type-assertion */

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
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/reasoning-summary/reasoning-summary.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  logo?: JSX.Element;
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
  logo?: JSX.Element;
}

export interface ReasonKind {
  label: string;
  color: string;
  icon?: JSX.Element;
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
  "stroke-width": 1.8,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
} as const;

type ReasonIcon = JSX.Element | (() => JSX.Element);

interface InternalKind {
  label: string;
  color: string;
  icon?: ReasonIcon;
}

const icon =
  (path: string): (() => JSX.Element) =>
  () => (
    <svg width="14" height="14" viewBox="0 0 24 24" {...stroke} aria-hidden="true">
      <path d={path} />
    </svg>
  );

const BUILT_IN: Record<string, InternalKind> = {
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

const UNKNOWN: InternalKind = { label: "Working", color: "#8a8a8a" };
const EFFORT: Record<ReasonEffort, number> = { low: 1, medium: 2, high: 3, max: 4 };
const NO_MODELS: ReasonModel[] = [];
const NO_SOURCES: ReasonSource[] = [];
const PIXEL_SLOTS = ["px0", "px1", "px2", "px3", "px4", "px5", "px6", "px7", "px8"];
const EFFORT_LEVELS = [1, 2, 3, 4];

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

/** A JSX value can only live in one place; clone nodes so the same mark can repeat. */
function renderNode(node: unknown): JSX.Element {
  if (node === null || node === undefined) return node as JSX.Element;
  if (typeof node === "function") return (node as () => JSX.Element)();
  if (typeof node === "string" || typeof node === "number") return node as JSX.Element;
  if (typeof node === "object" && "cloneNode" in node) {
    return (node as Node).cloneNode(true) as unknown as JSX.Element;
  }
  return node as JSX.Element;
}

function renderIcon(source: ReasonIcon | undefined): JSX.Element {
  if (source === undefined) return <i />;
  return renderNode(source);
}

export function ReasoningSummary(props: ReasoningSummaryProps): JSX.Element {
  const uid = createUniqueId();
  const stepsId = `${uid}-steps`;
  const sourcesId = `${uid}-sources`;
  const [clock, setClock] = createSignal(Date.now());
  const [starts, setStarts] = createSignal<Record<string, number>>({});
  const [known, setKnown] = createSignal(
    untrack(() => new Set(props.steps.map((step) => step.id))),
  );
  const [note, setNote] = createSignal("");
  const [kindFocus, setKindFocus] = createSignal<string | null>(null);
  const [stepFocus, setStepFocus] = createSignal<string | null>(null);
  const [kindTab, setKindTab] = createSignal<string | null>(null);
  const [modelTab, setModelTab] = createSignal<string | null>(null);
  const [modelFocus, setModelFocus] = createSignal<string | null>(null);
  const [openModel, setOpenModel] = createSignal<string | null>(null);
  const [openSteps, setOpenSteps] = createSignal(untrack(() => props.defaultOpen === true));
  const [openSources, setOpenSources] = createSignal(false);
  const [growHeight, setGrowHeight] = createSignal<number | null>(null);
  let growEl: HTMLDivElement | undefined;
  let lastToggle: HTMLElement | null = null;
  const still =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const models = () => props.models ?? NO_MODELS;
  const sources = () => props.sources ?? NO_SOURCES;
  const running = () => props.running === true;
  const counting = () => running() || props.steps.some((step) => step.running === true);
  const liveStep = () => props.steps.some((step) => step.running === true && step.ms === undefined);

  createEffect(
    () => liveStep(),
    (live) => {
      if (!live) return undefined;
      let frame = 0;
      const tick = () => {
        setClock(Date.now());
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    },
  );

  createEffect(
    () => [liveStep(), props.steps] as const,
    ([live, currentSteps]) => {
      if (!live) return undefined;
      setStarts((current) => {
        const now = Date.now();
        let changed = false;
        const next = { ...current };
        for (const step of currentSteps) {
          if (step.running === true && step.ms === undefined && next[step.id] === undefined) {
            next[step.id] = now;
            changed = true;
          }
        }
        return changed ? next : current;
      });
      return undefined;
    },
  );

  createEffect(
    () => props.steps,
    (currentSteps) => {
      const timer = window.setTimeout(() => {
        setKnown(new Set(currentSteps.map((step) => step.id)));
      }, 700);
      return () => window.clearTimeout(timer);
    },
  );

  onSettled(() => {
    const node = growEl;
    if (!node) return undefined;
    const measure = () => setGrowHeight(node.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  });

  createEffect(
    () => [openModel(), openSteps(), openSources()] as const,
    ([model, stepPanel, sourcePanel]) => {
      if (model === null && !stepPanel && !sourcePanel) return undefined;
      const close = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        setOpenModel(null);
        setOpenSteps(false);
        setOpenSources(false);
        lastToggle?.focus();
      };
      document.addEventListener("keydown", close);
      return () => document.removeEventListener("keydown", close);
    },
  );

  const dictionary = () => ({ ...BUILT_IN, ...props.kinds });
  const kindOf = (kind: string): InternalKind => {
    const found = dictionary()[kind];
    if (found) return found;
    return {
      color: UNKNOWN.color,
      label: kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : UNKNOWN.label,
    };
  };

  const timeOf = (step: ReasonStep): number => {
    if (typeof step.ms === "number" && Number.isFinite(step.ms)) return Math.max(0, step.ms);
    if (step.running === true) return Math.max(0, clock() - (starts()[step.id] ?? clock()));
    return 0;
  };

  const total = createMemo(() => props.steps.reduce((sum, step) => sum + timeOf(step), 0));
  const perKind = createMemo(() => {
    const map = new Map<string, number>();
    for (const step of props.steps) {
      map.set(step.kind, (map.get(step.kind) ?? 0) + timeOf(step));
    }
    return map;
  });
  const kindOrder = createMemo(() => [...perKind().keys()]);
  const brightest = createMemo(
    () => [...perKind().entries()].toSorted((left, right) => right[1] - left[1])[0]?.[0],
  );
  const stepsOfModel = (id: string) => props.steps.filter((step) => step.model === id);
  const timeOfModel = (id: string) => stepsOfModel(id).reduce((sum, step) => sum + timeOf(step), 0);
  const dominantKind = (id: string) => {
    const own = stepsOfModel(id);
    if (own.length === 0) return brightest();
    const tally = new Map<string, number>();
    for (const step of own) tally.set(step.kind, (tally.get(step.kind) ?? 0) + timeOf(step));
    return [...tally.entries()].toSorted((left, right) => right[1] - left[1])[0]?.[0];
  };
  const fill = createMemo(() =>
    Math.max(
      total(),
      props.estimate !== undefined && Number.isFinite(props.estimate) ? props.estimate : 0,
      counting() ? total() / 0.82 : 0,
      1,
    ),
  );
  const rest = createMemo(() => fill() - total());
  const sourceTotal = () => {
    const declared = props.sourceCount;
    return declared !== undefined && Number.isFinite(declared)
      ? Math.max(0, Math.round(declared))
      : sources().length;
  };
  const pixels = createMemo(() => pixelsOf(props.agent?.id ?? "agent"));
  let wasRunning = untrack(counting);
  const noteText = () =>
    counting() ? "" : `Reasoned for ${spanText(total())}, ${props.steps.length} steps`;

  createEffect(
    () => [counting(), noteText()] as const,
    ([isCounting, text]) => {
      if (wasRunning && !isCounting) setNote(() => text);
      wasRunning = isCounting;
      return undefined;
    },
  );

  const kindTabStop = () => kindTab() ?? kindOrder()[0] ?? null;
  const modelTabStop = () => modelTab() ?? models()[0]?.id ?? null;
  const barLabel = () =>
    kindOrder()
      .map((kind) => `${kindOf(kind).label} ${spanText(perKind().get(kind) ?? 0)}`)
      .join(", ");

  const selected = (step: ReasonStep): boolean =>
    kindFocus() === null && modelFocus() === null && stepFocus() === null
      ? true
      : (kindFocus() !== null && step.kind === kindFocus()) ||
        (modelFocus() !== null && step.model === modelFocus()) ||
        (stepFocus() !== null && step.id === stepFocus());

  const dimOfKind = (kind: string) => {
    const byKind = kindFocus();
    const byModel = modelFocus();
    const byStep = stepFocus();
    if (byKind !== null) return byKind !== kind;
    if (byModel !== null)
      return !props.steps.some((step) => step.model === byModel && step.kind === kind);
    if (byStep !== null)
      return !props.steps.some((step) => step.id === byStep && step.kind === kind);
    return false;
  };

  const dimOfModel = (id: string) => {
    if (openModel() === id) return false;
    const byModel = modelFocus();
    const byKind = kindFocus();
    const byStep = stepFocus();
    if (byModel !== null) return byModel !== id;
    if (byKind !== null)
      return !props.steps.some((step) => step.model === id && step.kind === byKind);
    if (byStep !== null)
      return !props.steps.some((step) => step.model === id && step.id === byStep);
    return false;
  };

  const walkKinds = (event: KeyboardEvent & { currentTarget: HTMLUListElement }) => {
    const order = kindOrder();
    if (order.length === 0) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const stop = kindTabStop();
    const index = stop === null ? -1 : order.indexOf(stop);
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
          ? order.length - 1
          : Math.max(0, Math.min(order.length - 1, index + delta));
    const next = order[nextIndex] ?? null;
    if (next === null) return;
    setKindTab(next);
    setKindFocus(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-kind="${CSS.escape(next)}"]`)?.focus();
  };

  const walkModels = (event: KeyboardEvent & { currentTarget: HTMLUListElement }) => {
    const list = models();
    if (list.length === 0) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = list.findIndex((entry) => entry.id === modelTabStop());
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
          ? list.length - 1
          : Math.max(0, Math.min(list.length - 1, index + forward));
    const next = list[nextIndex];
    if (!next) return;
    setModelTab(next.id);
    setModelFocus(next.id);
    event.currentTarget
      .querySelector<HTMLElement>(`[data-model="${CSS.escape(next.id)}"]`)
      ?.focus();
  };

  return (
    <section class={cn("ui-rsc", props.className)} aria-label="Reasoning summary">
      <div class="ui-rsc__block">
        <div class="ui-rsc__head">
          <p class="ui-rsc__title">
            <span
              class="ui-rsc__mark"
              data-busy={counting() ? "" : undefined}
              aria-hidden="true"
              style={
                props.agent?.color ? withVars({ "--ui-rsc-mark": props.agent.color }) : undefined
              }
            >
              <For each={PIXEL_SLOTS}>
                {(_slot, index) => (
                  <i
                    data-on={pixels()[index()] ? "" : undefined}
                    style={{
                      "animation-delay": `${(Math.floor(index() / 3) + (index() % 3)) * 120}ms`,
                    }}
                  />
                )}
              </For>
            </span>
            <span class="ui-rsc__label">
              <Show when={counting()} fallback={<span>Reasoned for</span>}>
                <span class="ui-rsc__live">Reasoning</span>
              </Show>
            </span>
          </p>
          <p class="ui-rsc__total">
            <b>{spanText(total())}</b>
          </p>
        </div>

        <div class="ui-rsc__bar" role="img" aria-label={barLabel() || "No steps yet"}>
          <For each={props.steps} keyed={(step) => step.id}>
            {(entry) => {
              const step = () => entry();
              return (
                <span
                  class="ui-rsc__seg"
                  data-fresh={!known().has(step().id) && !still ? "" : undefined}
                  data-dim={selected(step()) ? undefined : ""}
                  data-running={step().running === true ? "" : undefined}
                  title={`${step().label} · ${spanText(timeOf(step()))}`}
                  style={withVars({
                    "--ui-rsc-k": kindOf(step().kind).color,
                    "flex-grow": timeOf(step()),
                  })}
                  onPointerEnter={() => setStepFocus(step().id)}
                  onPointerLeave={() =>
                    setStepFocus((current) => (current === step().id ? null : current))
                  }
                />
              );
            }}
          </For>
          <Show when={rest() > 1 || props.steps.length === 0}>
            <span
              class="ui-rsc__rest"
              aria-hidden="true"
              style={{ "flex-grow": Math.max(1, rest()) }}
            />
          </Show>
        </div>

        <div
          class="ui-rsc__grow"
          style={{ height: growHeight() === null ? undefined : `${growHeight()}px` }}
        >
          <div
            ref={(node) => {
              growEl = node;
            }}
          >
            <Show when={kindOrder().length > 0}>
              <ul
                class="ui-rsc__kinds"
                aria-label="Time per kind"
                onKeyDown={walkKinds}
                onPointerLeave={() => setKindFocus(null)}
              >
                <For each={kindOrder()}>
                  {(kind) => {
                    const info = () => kindOf(kind);
                    return (
                      <li>
                        <Button
                          unstyled
                          type="button"
                          class="ui-rsc__kind"
                          data-kind={kind}
                          data-hover={kindFocus() === kind ? "" : undefined}
                          data-dim={dimOfKind(kind) ? "" : undefined}
                          tabindex={kind === kindTabStop() ? 0 : -1}
                          aria-pressed={kindFocus() === kind ? "true" : "false"}
                          onPointerEnter={() => setKindFocus(kind)}
                          onFocusIn={() => setKindFocus(kind)}
                          onFocusOut={() => setKindFocus(null)}
                          onClick={() => setKindFocus(kindFocus() === kind ? null : kind)}
                          style={withVars({ "--ui-rsc-k": info().color })}
                        >
                          <span class="ui-rsc__icon" aria-hidden="true">
                            {renderIcon(info().icon)}
                          </span>
                          <span class="ui-rsc__kind-name">{info().label}</span>
                          <span class="ui-rsc__kind-time">
                            {spanText(perKind().get(kind) ?? 0)}
                          </span>
                        </Button>
                      </li>
                    );
                  }}
                </For>
              </ul>
            </Show>
          </div>
        </div>
      </div>

      <Show when={models().length > 0}>
        <ul class="ui-rsc__block ui-rsc__models" aria-label="Models" onKeyDown={walkModels}>
          <For each={models()}>
            {(entry) => {
              const own = () => stepsOfModel(entry.id);
              const effort = () => entry.effort ?? "medium";
              const kind = () => dominantKind(entry.id);
              const colour = () => {
                const dominant = kind();
                return dominant === undefined ? undefined : kindOf(dominant).color;
              };
              const isRunning = () => own().some((step) => step.running === true);
              const open = () => openModel() === entry.id;
              const moreId = `${uid}-${entry.id}`;
              const selecting = () =>
                kindFocus() !== null || modelFocus() !== null || stepFocus() !== null;
              const lit = () => open() || (selecting() && own().some(selected));
              const tokenTotal = () => (entry.tokens?.input ?? 0) + (entry.tokens?.output ?? 0);
              const facts = () => {
                const tokenSum = tokenTotal();
                return [
                  entry.provider,
                  `${own().length} ${own().length === 1 ? "step" : "steps"}`,
                  tokenSum > 0
                    ? `${countText(tokenSum)} ${tokenSum === 1 ? "token" : "tokens"}`
                    : null,
                  entry.cost !== undefined && Number.isFinite(entry.cost)
                    ? `$${entry.cost < 0.01 ? entry.cost.toFixed(3) : entry.cost.toFixed(2)}`
                    : null,
                ].filter((fact): fact is string => fact !== undefined && fact !== null);
              };
              return (
                <li
                  class="ui-rsc__model"
                  data-on={isRunning() ? "" : undefined}
                  data-lit={lit() ? "" : undefined}
                  data-dim={dimOfModel(entry.id) ? "" : undefined}
                  style={colour() === undefined ? undefined : withVars({ "--ui-rsc-k": colour()! })}
                  onPointerEnter={() => setModelFocus(entry.id)}
                  onPointerLeave={() => setModelFocus(null)}
                >
                  <Button
                    unstyled
                    type="button"
                    class="ui-rsc__model-btn"
                    data-model={entry.id}
                    tabindex={entry.id === modelTabStop() ? 0 : -1}
                    aria-expanded={open() ? "true" : "false"}
                    aria-controls={moreId}
                    aria-label={`${entry.name}${entry.role ? `, ${entry.role}` : ""}, ${spanText(timeOfModel(entry.id))}${entry.effort ? `, ${entry.effort} effort` : ""}`}
                    onFocusIn={() => setModelFocus(entry.id)}
                    onFocusOut={() => setModelFocus(null)}
                    onClick={(event) => {
                      lastToggle = event.currentTarget;
                      setOpenModel(open() ? null : entry.id);
                    }}
                  >
                    <span class="ui-rsc__logo" aria-hidden="true">
                      {renderNode(entry.logo ?? <b>{entry.name.slice(0, 1)}</b>)}
                    </span>
                    <span class="ui-rsc__model-name" dir="auto" title={entry.name}>
                      {entry.name}
                    </span>
                    <span class="ui-rsc__effort" aria-hidden="true">
                      <For each={EFFORT_LEVELS}>
                        {(level) => (
                          <i
                            data-on={level <= EFFORT[effort()] ? "" : undefined}
                            style={{ height: `${4.5 + (level - 1) * 1.5}px` }}
                          />
                        )}
                      </For>
                    </span>
                    <span class="ui-rsc__role" dir="auto" title={entry.role}>
                      <Show when={isRunning()} fallback={<span>{entry.role}</span>}>
                        <span class="ui-rsc__live">{entry.role}</span>
                      </Show>
                    </span>
                    <b class="ui-rsc__mtime">{spanText(timeOfModel(entry.id))}</b>
                  </Button>
                  <div class="ui-rsc__more" id={moreId} data-open={open() ? "" : undefined}>
                    <div class="ui-rsc__more-in">
                      <Show when={open()}>
                        <div class="ui-rsc__md">
                          <Show when={own().length > 0}>
                            <div class="ui-rsc__md-bar" aria-hidden="true">
                              <For each={own()}>
                                {(step) => (
                                  <i
                                    style={withVars({
                                      "--ui-rsc-k": kindOf(step.kind).color,
                                      "flex-grow": Math.max(1, timeOf(step)),
                                    })}
                                  />
                                )}
                              </For>
                            </div>
                          </Show>
                          <p class="ui-rsc__md-facts">
                            <For each={facts()}>{(fact) => <span>{fact}</span>}</For>
                          </p>
                          <Show when={entry.note}>
                            <p class="ui-rsc__md-note">{entry.note}</p>
                          </Show>
                        </div>
                      </Show>
                    </div>
                  </div>
                </li>
              );
            }}
          </For>
        </ul>
      </Show>

      <div class="ui-rsc__block ui-rsc__foot">
        <Show
          when={sourceTotal() > 0}
          fallback={<span class="ui-rsc__sources ui-rsc__muted">No sources</span>}
        >
          <Button
            unstyled
            type="button"
            class="ui-rsc__sources"
            disabled={sources().length === 0}
            aria-expanded={openSources() ? "true" : "false"}
            aria-controls={sourcesId}
            onClick={() => {
              if (sources().length === 0) return;
              lastToggle = null;
              setOpenSources(!openSources());
            }}
          >
            <span class="ui-rsc__stack" aria-hidden="true">
              <For each={sources().slice(0, 4)}>
                {(source) => (
                  <span class="ui-rsc__src" title={source.name}>
                    {renderNode(source.logo ?? <b>{source.name.slice(0, 1)}</b>)}
                  </span>
                )}
              </For>
            </span>
            <span>
              Searched {sourceTotal().toLocaleString("en-US")}{" "}
              {sourceTotal() === 1 ? "source" : "sources"}
            </span>
          </Button>
        </Show>
        <Show when={props.steps.length > 0}>
          <Button
            unstyled
            type="button"
            class="ui-rsc__toggle"
            aria-label="Steps"
            title="Steps"
            aria-expanded={openSteps() ? "true" : "false"}
            aria-controls={stepsId}
            onClick={(event) => {
              lastToggle = event.currentTarget;
              setOpenSteps(!openSteps());
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" {...stroke} aria-hidden="true">
              <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
            </svg>
          </Button>
        </Show>
      </div>

      <div
        class="ui-rsc__more"
        id={stepsId}
        data-open={openSteps() ? "" : undefined}
        hidden={props.steps.length === 0 ? true : undefined}
      >
        <div class="ui-rsc__more-in">
          <ol class="ui-rsc__steps" aria-label="Steps">
            <For each={props.steps} keyed={(step) => step.id}>
              {(entry) => {
                const step = () => entry();
                return (
                  <li
                    class="ui-rsc__step"
                    data-running={step().running === true ? "" : undefined}
                    style={withVars({ "--ui-rsc-k": kindOf(step().kind).color })}
                  >
                    <span class="ui-rsc__icon" aria-hidden="true">
                      {renderIcon(kindOf(step().kind).icon)}
                    </span>
                    <span class="ui-rsc__step-label" dir="auto" title={step().label}>
                      <Show when={step().running === true} fallback={<span>{step().label}</span>}>
                        <span class="ui-rsc__live">{step().label}</span>
                      </Show>
                    </span>
                    <Show when={step().model}>
                      <span
                        class="ui-rsc__step-model"
                        title={
                          models().find((modelEntry) => modelEntry.id === step().model)?.name ??
                          step().model
                        }
                      >
                        {renderNode(
                          models().find((modelEntry) => modelEntry.id === step().model)?.logo,
                        )}
                      </span>
                    </Show>
                    <span class="ui-rsc__step-time">{spanText(timeOf(step()))}</span>
                  </li>
                );
              }}
            </For>
          </ol>
        </div>
      </div>

      <div
        class="ui-rsc__more"
        id={sourcesId}
        data-open={openSources() ? "" : undefined}
        hidden={sources().length === 0 ? true : undefined}
      >
        <div class="ui-rsc__more-in">
          <ul class="ui-rsc__steps" aria-label="Sources">
            <For each={sources()}>
              {(source) => (
                <li class="ui-rsc__step">
                  <span class="ui-rsc__src" aria-hidden="true">
                    {renderNode(source.logo ?? <b>{source.name.slice(0, 1)}</b>)}
                  </span>
                  <span class="ui-rsc__step-label" dir="auto" title={source.name}>
                    <Show when={source.href} fallback={<span>{source.name}</span>}>
                      {(href) => (
                        <a href={href()} target="_blank" rel="noreferrer">
                          {source.name}
                        </a>
                      )}
                    </Show>
                  </span>
                  <Show when={source.detail}>
                    <span class="ui-rsc__src-detail" dir="auto" title={source.detail}>
                      {source.detail}
                    </span>
                  </Show>
                </li>
              )}
            </For>
            <Show when={sourceTotal() > sources().length}>
              <li class="ui-rsc__step ui-rsc__src-more">
                +{(sourceTotal() - sources().length).toLocaleString("en-US")} more
              </li>
            </Show>
          </ul>
        </div>
      </div>

      <span class="ui-rsc__sr" aria-live="polite">
        {note()}
      </span>
    </section>
  );
}
