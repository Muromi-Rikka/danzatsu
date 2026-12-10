/* oxlint-disable jsx-a11y/click-events-have-key-events jsx-a11y/no-noninteractive-element-to-interactive-role -- the stages are a listbox of options */

import { For, createMemo, createSignal, createUniqueId, createEffect, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import {
  DeliveredGlyph,
  InputGlyph,
  OutputGlyph,
  PiiGlyph,
  RequestsGlyph,
  ToolGlyph,
} from "./guardrail-funnel-icons";
import "@danzatsu/agent-ui-core/css/guardrail-funnel/guardrail-funnel.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface GuardrailExample {
  id: string;
  text: string;
  match?: string;
  replace?: string;
  rule?: string;
  at?: string;
  code?: boolean;
  logo?: JSX.Element;
  action?: string;
  resolved?: string;
}

export interface GuardrailPart {
  id: string;
  label: string;
  value: string | number;
  note?: string;
  share?: number;
}

export type GuardrailIcon = "requests" | "input" | "pii" | "tool" | "output" | "delivered";

export interface GuardrailStage {
  id: string;
  label: string;
  hint?: string;
  passed: number;
  blocked?: number;
  changed?: number;
  verb?: string;
  changedVerb?: string;
  tone?: string;
  icon?: GuardrailIcon;
  examples?: GuardrailExample[];
  parts?: GuardrailPart[];
}

export interface GuardrailFunnelProps {
  stages: GuardrailStage[];
  title?: string;
  agent?: string;
  ranges?: string[];
  range?: string;
  onRangeChange?: (range: string) => void;
  live?: boolean;
  defaultStage?: string;
  onStageChange?: (id: string) => void;
  onAction?: (stageId: string, exampleId: string) => void;
  className?: string;
}

const ICONS: Record<GuardrailIcon, () => JSX.Element> = {
  requests: RequestsGlyph,
  input: InputGlyph,
  pii: PiiGlyph,
  tool: ToolGlyph,
  output: OutputGlyph,
  delivered: DeliveredGlyph,
};

const TONES = ["blue", "pink", "purple", "orange", "amber", "green"];

const FUNNEL_WIDTH = 229;
const BAND_HEIGHT = 16;
const BAND_STEP = 40;

const number = new Intl.NumberFormat("en-US");

const CELLS = Array.from({ length: 9 }, (_, cell) => cell);

function shareOf(part: number, whole: number): string {
  if (whole <= 0) return "0%";
  return `${Number(((part / whole) * 100).toFixed(1))}%`;
}

function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function Mark(props: { id: string; busy: boolean }) {
  const bits = () => fnv1a(props.id) & 0x1ff;
  return (
    <span class="ui-gdfc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      <For each={CELLS}>
        {(cell) => (
          <i
            data-on={Math.floor(bits() / 2 ** cell) % 2 ? "" : undefined}
            style={{ "animation-delay": `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` }}
          />
        )}
      </For>
    </span>
  );
}

function CheckIcon() {
  return (
    <svg class="ui-gdfc__check" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M2.5 6.2L4.8 8.5L9.5 3.8"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function round(value: number): number {
  return Number(value.toFixed(4));
}

/** The band of a stage is as wide as what reached it; the blocked part shows in a stage's colour at its ends. */
function widthsOf(stages: GuardrailStage[]): { inner: number[]; outer: number[] } {
  const total = stages[0]?.passed ?? 0;
  const inner = stages.map((stage) =>
    total > 0
      ? Math.min(FUNNEL_WIDTH, FUNNEL_WIDTH * (Math.max(0, stage.passed) / total) ** 2)
      : FUNNEL_WIDTH,
  );
  const outer = inner.map((width, index) =>
    index === 0 ? width : Math.max(width, inner[index - 1] ?? width),
  );
  return { inner, outer };
}

/* The example text with the matched span marked; a replacement shows the masked value. */
function textOf(example: GuardrailExample): JSX.Element {
  const mark = example.replace ?? example.match;
  if (!mark || !example.match || !example.text.includes(example.match)) return example.text;
  const [before = "", ...rest] = example.text.split(example.match);
  return (
    <>
      {before}
      <mark class="ui-gdfc__hit" data-masked={example.replace !== undefined ? "" : undefined}>
        {mark}
      </mark>
      {rest.join(example.match)}
    </>
  );
}

/* Stages without an icon pick one by position; past the six glyphs they fall back to requests. */
const FALLBACK_ICONS: GuardrailIcon[] = ["requests", "input", "pii", "tool", "output", "delivered"];

export function GuardrailFunnel(props: GuardrailFunnelProps): JSX.Element {
  const uid = createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "");
  const titleId = `${uid}-t`;
  const panelId = `${uid}-p`;

  const initial = untrack(() => {
    const firstCaught = props.stages.find(
      (stage) => (stage.blocked ?? 0) > 0 || (stage.changed ?? 0) > 0,
    );
    return props.defaultStage ?? firstCaught?.id ?? props.stages[0]?.id ?? null;
  });

  const [picked, setPicked] = createSignal<string | null>(initial);
  const [shown, setShown] = createSignal<string | null>(initial);
  const [ownRange, setOwnRange] = createSignal<string | undefined>(untrack(() => props.range));
  const [rangeProp, setRangeProp] = createSignal<string | undefined>(untrack(() => props.range));

  /* A new range prop wins over the one picked locally — adjust during render, not after paint. */
  createEffect(
    () => props.range,
    (next) => {
      if (next === rangeProp()) return;
      setRangeProp(() => next);
      setOwnRange(() => next);
    },
  );

  const rows = new Map<string, HTMLElement>();

  const ranges = createMemo(() => props.ranges ?? []);
  const activeRange = (): string | undefined => ownRange() ?? ranges()[0];

  const pickRange = (next: string): void => {
    setOwnRange(() => next);
    props.onRangeChange?.(next);
  };

  const moveRange = (delta: number | "first" | "last"): void => {
    const list = ranges();
    if (list.length === 0) return;
    const index = Math.max(0, list.indexOf(activeRange() ?? ""));
    const nextIndex =
      delta === "first"
        ? 0
        : delta === "last"
          ? list.length - 1
          : (index + delta + list.length) % list.length;
    const next = list[nextIndex];
    if (next !== undefined) pickRange(next);
  };

  const stage = createMemo(() => {
    const current = shown();
    return current === null ? undefined : props.stages.find((entry) => entry.id === current);
  });

  const focusStage = (id: string | undefined): void => {
    if (id === undefined) return;
    setShown(() => id);
    rows.get(id)?.focus();
  };

  const onListKeyDown = (event: KeyboardEvent & { currentTarget: HTMLUListElement }): void => {
    const ids = props.stages.map((entry) => entry.id);
    const current = shown();
    const index = current === null ? -1 : ids.indexOf(current);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusStage(ids[Math.min(ids.length - 1, index + 1)]);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusStage(ids[Math.max(0, index - 1)]);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusStage(ids[0]);
    } else if (event.key === "End") {
      event.preventDefault();
      focusStage(ids[ids.length - 1]);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (current !== null) {
        setPicked(() => current);
        props.onStageChange?.(current);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setShown(() => picked());
      const pickedId = picked();
      if (pickedId !== null) rows.get(pickedId)?.focus();
    }
  };

  const pickStage = (id: string): void => {
    setPicked(() => id);
    setShown(() => id);
    props.onStageChange?.(id);
  };

  const runAction = (stageId: string, example: GuardrailExample): void => {
    props.onAction?.(stageId, example.id);
  };

  const total = (): number => props.stages[0]?.passed ?? 0;
  const widths = createMemo(() => widthsOf(props.stages));
  const funnelHeight = (): number => props.stages.length * BAND_STEP;
  const last = (): number => props.stages.length - 1;

  const metaOf = (entry: GuardrailStage, index: number): string => {
    if (index === 0) return "Came in";
    if (index === last()) return "Reached the user";
    if ((entry.changed ?? 0) > 0) {
      return `${number.format(entry.changed ?? 0)} ${entry.changedVerb ?? "redacted"}`;
    }
    if ((entry.blocked ?? 0) > 0) {
      return `${number.format(entry.blocked ?? 0)} ${entry.verb ?? "blocked"}`;
    }
    return "";
  };

  const labelOf = (entry: GuardrailStage): string => {
    const through = `${number.format(entry.passed)} through`;
    const share = `${shareOf(entry.passed, total())} of all requests`;
    const drop =
      (entry.blocked ?? 0) > 0
        ? `, ${number.format(entry.blocked ?? 0)} ${entry.verb ?? "blocked"} (${shareOf(entry.blocked ?? 0, total())})`
        : (entry.changed ?? 0) > 0
          ? `, ${number.format(entry.changed ?? 0)} ${entry.changedVerb ?? "changed"} (${shareOf(entry.changed ?? 0, total())})`
          : "";
    const hint = entry.hint ? `, ${entry.hint}` : "";
    return `${entry.label}${hint}: ${through}${drop}, ${share}`;
  };

  const examples = (): GuardrailExample[] => stage()?.examples ?? [];
  const parts = (): GuardrailPart[] => stage()?.parts ?? [];
  const stageLabel = (): string => stage()?.label ?? "";
  const stageId = (): string => stage()?.id ?? "";
  const stageTone = (): string => {
    const current = stage();
    return `var(--ui-gdfc-t-${current?.tone ?? TONES[props.stages.indexOf(current!) % TONES.length]})`;
  };

  return (
    <section class={cn("ui-gdfc", props.className)} aria-labelledby={titleId}>
      <header class="ui-gdfc__bar">
        <span class="ui-gdfc__title" id={titleId} dir="auto">
          {props.title === undefined ? "Guardrails" : props.title}
        </span>
        {props.agent ? (
          <span class="ui-gdfc__agent" dir="auto" title={props.agent}>
            <Mark id={props.agent} busy={props.live ?? false} />
            <span class="ui-gdfc__agent-name">{props.agent}</span>
          </span>
        ) : null}
        <span class="ui-gdfc__state">
          {props.live ? (
            <span class="ui-gdfc__live">
              <span class="ui-gdfc__dot" aria-hidden="true" />
              <span class="ui-gdfc__live-word">Live</span>
            </span>
          ) : null}
          {ranges().length > 1 ? (
            <span
              class="ui-gdfc__ranges"
              role="radiogroup"
              aria-label="Time range"
              tabindex={-1}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                  event.preventDefault();
                  moveRange(1);
                } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                  event.preventDefault();
                  moveRange(-1);
                } else if (event.key === "Home") {
                  event.preventDefault();
                  moveRange("first");
                } else if (event.key === "End") {
                  event.preventDefault();
                  moveRange("last");
                }
              }}
            >
              <For each={ranges()}>
                {(entry) => (
                  <Button
                    unstyled
                    type="button"
                    role="radio"
                    aria-checked={entry === activeRange() ? "true" : "false"}
                    tabindex={entry === activeRange() ? 0 : -1}
                    class="ui-gdfc__range"
                    onClick={() => pickRange(entry)}
                  >
                    {entry}
                  </Button>
                )}
              </For>
            </span>
          ) : null}
        </span>
      </header>

      <div
        class="ui-gdfc__stages"
        style={{
          "grid-template-rows": `repeat(${Math.max(1, props.stages.length)}, ${BAND_STEP}px)`,
        }}
      >
        <ul
          class="ui-gdfc__list"
          role="listbox"
          aria-label="Guardrail stages"
          aria-orientation="vertical"
          onKeyDown={onListKeyDown}
        >
          <For each={props.stages} keyed={(entry) => entry.id}>
            {(entry, index) => {
              const Icon = ICONS[entry().icon ?? FALLBACK_ICONS[index()] ?? "requests"];
              const Glyph = Icon ?? RequestsGlyph;
              const tone = () => entry().tone ?? TONES[index() % TONES.length];
              const isShown = () => entry().id === shown();
              return (
                <li
                  ref={(element) => {
                    rows.set(entry().id, element);
                  }}
                  role="option"
                  aria-selected={isShown() ? "true" : "false"}
                  aria-controls={panelId}
                  aria-label={labelOf(entry())}
                  tabindex={isShown() ? 0 : -1}
                  class="ui-gdfc__row"
                  data-on={isShown() ? "" : undefined}
                  style={withVars({ "--ui-gdfc-c": `var(--ui-gdfc-t-${tone()})` })}
                  onFocusIn={() => setShown(() => entry().id)}
                  onMouseEnter={() => setShown(() => entry().id)}
                  onClick={() => pickStage(entry().id)}
                >
                  <span class="ui-gdfc__name">
                    <span class="ui-gdfc__head">
                      <span class="ui-gdfc__icon">
                        <Glyph />
                      </span>
                      <span class="ui-gdfc__label" dir="auto" title={entry().label}>
                        {entry().label}
                      </span>
                    </span>
                    <span class="ui-gdfc__meta" dir="auto">
                      {metaOf(entry(), index())}
                    </span>
                  </span>
                  <span class="ui-gdfc__gap" aria-hidden="true" />
                  <span class="ui-gdfc__nums">
                    <span class="ui-gdfc__count">{number.format(entry().passed)}</span>
                    <span class="ui-gdfc__pct">{shareOf(entry().passed, total())}</span>
                  </span>
                </li>
              );
            }}
          </For>
        </ul>

        <div class="ui-gdfc__funnel" aria-hidden="true">
          <svg
            class="ui-gdfc__svg"
            width={FUNNEL_WIDTH}
            height={funnelHeight()}
            viewBox={`0 0 ${FUNNEL_WIDTH} ${funnelHeight()}`}
          >
            <defs>
              <linearGradient id={`${uid}-core`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" class="ui-gdfc__g-core-a" />
                <stop offset="1" class="ui-gdfc__g-core-b" />
              </linearGradient>
              <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" class="ui-gdfc__g-sheen" stop-opacity="0" />
                <stop offset="0.5" class="ui-gdfc__g-sheen" />
                <stop offset="1" class="ui-gdfc__g-sheen" stop-opacity="0" />
              </linearGradient>
              <For each={props.stages} keyed={(entry) => entry.id}>
                {(entry, index) => {
                  const width = () => widths().outer[index()] ?? FUNNEL_WIDTH;
                  return (
                    <clipPath id={`${uid}-c${index()}`}>
                      <rect
                        class="ui-gdfc__clip"
                        x={(FUNNEL_WIDTH - width()) / 2}
                        y={12 + index() * BAND_STEP}
                        width={width()}
                        height={BAND_HEIGHT}
                        rx="5"
                      />
                    </clipPath>
                  );
                }}
              </For>
            </defs>
            <For each={props.stages.slice(1)} keyed={(entry) => entry.id}>
              {(entry, offset) => {
                const index = (): number => offset() + 1;
                const width = (): number => widths().outer[index()] ?? FUNNEL_WIDTH;
                const x = (): number => (FUNNEL_WIDTH - width()) / 2;
                const right = (): number => x() + width();
                const top = (): number => 12 + (index() - 1) * BAND_STEP + BAND_HEIGHT;
                const bottom = (): number => 12 + index() * BAND_STEP;
                const middle = (): number => (top() + bottom()) / 2;
                const path = (): string =>
                  `M${round(x())} ${top()}C${round(x())} ${middle()} ${round(x())} ${middle()} ${round(x())} ${bottom()}H${round(right())}C${round(right())} ${middle()} ${round(right())} ${middle()} ${round(right())} ${top()}Z`;
                const typed = (): string =>
                  `path("M ${round(x())} ${top()} C ${round(x())} ${middle()} ${round(x())} ${middle()} ${round(x())} ${bottom()} H ${round(right())} C ${round(right())} ${middle()} ${round(right())} ${middle()} ${round(right())} ${top()} Z")`;
                return <path class="ui-gdfc__taper" d={path()} style={{ d: typed() }} />;
              }}
            </For>
            <For each={props.stages} keyed={(entry) => entry.id}>
              {(entry, index) => {
                const y = (): number => 12 + index() * BAND_STEP;
                const core = (): number => widths().inner[index()] ?? FUNNEL_WIDTH;
                const outerWidth = (): number => widths().outer[index()] ?? core();
                const coreX = (): number => (FUNNEL_WIDTH - core()) / 2;
                const outerX = (): number => (FUNNEL_WIDTH - outerWidth()) / 2;
                const sheenWidth = (): number => outerWidth() * 0.35;
                const sheenX = (): number => outerX() - sheenWidth();
                const run = (): number => outerWidth() + sheenWidth();
                const tone = (): string => entry().tone ?? TONES[index() % TONES.length]!;
                const shrinks = (): boolean => outerWidth() > core() + 0.0001;
                return (
                  <g
                    class="ui-gdfc__stage"
                    style={withVars({
                      "--ui-gdfc-c": `var(--ui-gdfc-t-${tone()})`,
                      "--ui-gdfc-i": index(),
                    })}
                  >
                    {shrinks() ? (
                      <rect
                        class="ui-gdfc__end"
                        y={y()}
                        height={BAND_HEIGHT}
                        rx="5"
                        x={round(outerX())}
                        width={round(outerWidth())}
                        style={{ x: `${round(outerX())}px`, width: `${round(outerWidth())}px` }}
                      />
                    ) : null}
                    <rect
                      class="ui-gdfc__core"
                      data-last={index() === last() ? "" : undefined}
                      y={y()}
                      height={BAND_HEIGHT}
                      rx="5"
                      fill={`url(#${uid}-core)`}
                      x={round(coreX())}
                      width={round(core())}
                      style={{ x: `${round(coreX())}px`, width: `${round(core())}px` }}
                    />
                    {(() => {
                      const changed = entry().changed ?? 0;
                      if (changed <= 0 || entry().passed <= 0) return null;
                      const band = core() * Math.min(1, changed / entry().passed);
                      const bandX = coreX() + (core() - band) / 2;
                      return (
                        <rect
                          class="ui-gdfc__band"
                          y={y() + 3}
                          height={10}
                          rx="3"
                          x={round(bandX)}
                          width={round(band)}
                          style={{ x: `${round(bandX)}px`, width: `${round(band)}px` }}
                        />
                      );
                    })()}
                    <g clip-path={`url(#${uid}-c${index()})`}>
                      <rect
                        class="ui-gdfc__sheen"
                        x={round(sheenX())}
                        y={y()}
                        width={round(sheenWidth())}
                        height={BAND_HEIGHT}
                        fill={`url(#${uid}-sheen)`}
                        style={withVars({ "--ui-gdfc-run": `${round(run())}px` })}
                      />
                    </g>
                  </g>
                );
              }}
            </For>
          </svg>
        </div>
      </div>

      {stage() ? (
        <div
          class="ui-gdfc__panel"
          id={panelId}
          role="region"
          aria-label={`Caught at ${stageLabel()}`}
          aria-live="polite"
          style={withVars({
            "--ui-gdfc-c": stageTone(),
          })}
        >
          <div class="ui-gdfc__panel-head">
            <span class="ui-gdfc__panel-title" dir="auto" title={stageLabel()}>
              {stageLabel()}
            </span>
            {stage()?.hint ? (
              <span class="ui-gdfc__panel-hint" dir="auto">
                {stage()?.hint}
              </span>
            ) : null}
          </div>
          {examples().length > 0 || parts().length > 0 ? (
            <ul class="ui-gdfc__examples" style={{ height: "156px" }}>
              <For each={examples()} keyed={(example) => example.id}>
                {(example) => (
                  <li class="ui-gdfc__ex">
                    {example().logo ? (
                      <span class="ui-gdfc__logo" aria-hidden="true">
                        {example().logo}
                      </span>
                    ) : null}
                    <span class="ui-gdfc__ex-body">
                      <span
                        class="ui-gdfc__ex-text"
                        data-code={example().code ? "" : undefined}
                        dir="auto"
                        title={example().replace ? undefined : example().text}
                      >
                        {textOf(example())}
                      </span>
                      <span class="ui-gdfc__ex-meta">
                        {example().rule ? (
                          <span class="ui-gdfc__rule" dir="auto" title={example().rule}>
                            {example().rule}
                          </span>
                        ) : null}
                        {example().at ? <span class="ui-gdfc__at">{example().at}</span> : null}
                      </span>
                    </span>
                    {example().resolved ? (
                      <span class="ui-gdfc__done">
                        <CheckIcon />
                        <span dir="auto">{example().resolved}</span>
                      </span>
                    ) : example().action && props.onAction ? (
                      <Button
                        unstyled
                        type="button"
                        class="ui-gdfc__act"
                        title={example().action}
                        onClick={() => runAction(stageId(), example())}
                      >
                        {example().action}
                      </Button>
                    ) : null}
                  </li>
                )}
              </For>
              {examples().length === 0 ? (
                <For each={parts()} keyed={(part) => part.id}>
                  {(part) => {
                    const value = (): string | number => {
                      const shown = part().value;
                      return typeof shown === "number" ? number.format(shown) : shown;
                    };
                    return (
                      <li class="ui-gdfc__part">
                        <span class="ui-gdfc__part-line">
                          <span class="ui-gdfc__part-label">{part().label}</span>
                          {part().note ? (
                            <span class="ui-gdfc__part-note">{part().note}</span>
                          ) : null}
                          <span class="ui-gdfc__part-value">{value()}</span>
                          {part().share !== undefined ? (
                            <span class="ui-gdfc__part-pct">{shareOf(part().share!, 1)}</span>
                          ) : null}
                        </span>
                        {part().share !== undefined ? (
                          <span class="ui-gdfc__part-track">
                            <span
                              class="ui-gdfc__part-fill"
                              style={{ width: `${Math.max(0, Math.min(1, part().share!)) * 100}%` }}
                            />
                          </span>
                        ) : null}
                      </li>
                    );
                  }}
                </For>
              ) : null}
            </ul>
          ) : (
            <div class="ui-gdfc__empty">
              {stage()?.blocked || stage()?.changed
                ? "No examples kept for this range"
                : stage() === props.stages[0] || stage() === props.stages[last()]
                  ? "Pick a check to see what it caught"
                  : "Nothing caught in this range"}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
