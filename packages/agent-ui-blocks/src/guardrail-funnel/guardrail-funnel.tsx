"use client";

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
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
import { Button } from "@danzatsu/agent-ui/button";

export interface GuardrailExample {
  id: string;
  text: string;
  match?: string;
  replace?: string;
  rule?: string;
  at?: string;
  code?: boolean;
  logo?: ReactNode;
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

const ICONS: Record<GuardrailIcon, () => ReactNode> = {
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

function Mark({ id, busy }: { id: string; busy: boolean }) {
  const bits = fnv1a(id) & 0x1ff;
  return (
    <span className="ui-gdfc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {Array.from({ length: 9 }, (_, cell) => (
        <i
          key={cell}
          data-on={Math.floor(bits / 2 ** cell) % 2 ? "" : undefined}
          style={{ animationDelay: `${(Math.floor(cell / 3) + (cell % 3)) * 120}ms` }}
        />
      ))}
    </span>
  );
}

function CheckIcon() {
  return (
    <svg className="ui-gdfc__check" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M2.5 6.2L4.8 8.5L9.5 3.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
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
function textOf(example: GuardrailExample): ReactNode {
  const mark = example.replace ?? example.match;
  if (!mark || !example.match || !example.text.includes(example.match)) return example.text;
  const [before = "", ...rest] = example.text.split(example.match);
  return (
    <>
      {before}
      <mark className="ui-gdfc__hit" data-masked={example.replace !== undefined ? "" : undefined}>
        {mark}
      </mark>
      {rest.join(example.match)}
    </>
  );
}

/* Stages without an icon pick one by position; past the six glyphs they fall back to requests. */
const FALLBACK_ICONS: GuardrailIcon[] = ["requests", "input", "pii", "tool", "output", "delivered"];

/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- the stages are a listbox of options */
export function GuardrailFunnel({
  stages,
  title = "Guardrails",
  agent,
  ranges,
  range,
  onRangeChange,
  live = false,
  defaultStage,
  onStageChange,
  onAction,
  className,
}: GuardrailFunnelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const titleId = `${uid}-t`;
  const panelId = `${uid}-p`;

  const firstCaught = stages.find((stage) => (stage.blocked ?? 0) > 0 || (stage.changed ?? 0) > 0);
  const initial = defaultStage ?? firstCaught?.id ?? stages[0]?.id ?? null;

  const [picked, setPicked] = useState<string | null>(initial);
  const [shown, setShown] = useState<string | null>(initial);
  const [ownRange, setOwnRange] = useState<string | undefined>(range);
  const [rangeProp, setRangeProp] = useState(range);

  /* A new range prop wins over the one picked locally — adjust during render, not after paint. */
  if (range !== rangeProp) {
    setRangeProp(range);
    setOwnRange(range);
  }

  const rows = useRef(new Map<string, HTMLElement>());
  const listbox = useRef<HTMLUListElement>(null);

  const activeRange = ownRange ?? ranges?.[0];

  const pickRange = useCallback(
    (next: string) => {
      setOwnRange(next);
      onRangeChange?.(next);
    },
    [onRangeChange],
  );

  const moveRange = (delta: number | "first" | "last"): void => {
    if (!ranges || ranges.length === 0) return;
    const index = Math.max(0, ranges.indexOf(activeRange ?? ""));
    const nextIndex =
      delta === "first"
        ? 0
        : delta === "last"
          ? ranges.length - 1
          : (index + delta + ranges.length) % ranges.length;
    const next = ranges[nextIndex];
    if (next !== undefined) pickRange(next);
  };

  const stage = shown === null ? undefined : stages.find((entry) => entry.id === shown);

  const focusStage = (id: string | undefined): void => {
    if (id === undefined) return;
    setShown(id);
    rows.current.get(id)?.focus();
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    const ids = stages.map((entry) => entry.id);
    const index = shown === null ? -1 : ids.indexOf(shown);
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
      if (shown !== null) {
        setPicked(shown);
        onStageChange?.(shown);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setShown(picked);
      if (picked !== null) rows.current.get(picked)?.focus();
    }
  };

  const pickStage = (id: string): void => {
    setPicked(id);
    setShown(id);
    onStageChange?.(id);
  };

  const runAction = (stageId: string, example: GuardrailExample): void => {
    onAction?.(stageId, example.id);
  };

  const total = stages[0]?.passed ?? 0;
  const { inner, outer } = useMemo(() => widthsOf(stages), [stages]);
  const funnelHeight = stages.length * BAND_STEP;
  const last = stages.length - 1;

  const metaOf = (entry: GuardrailStage, index: number): string => {
    if (index === 0) return "Came in";
    if (index === last) return "Reached the user";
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
    const share = `${shareOf(entry.passed, total)} of all requests`;
    const drop =
      (entry.blocked ?? 0) > 0
        ? `, ${number.format(entry.blocked ?? 0)} ${entry.verb ?? "blocked"} (${shareOf(entry.blocked ?? 0, total)})`
        : (entry.changed ?? 0) > 0
          ? `, ${number.format(entry.changed ?? 0)} ${entry.changedVerb ?? "changed"} (${shareOf(entry.changed ?? 0, total)})`
          : "";
    const hint = entry.hint ? `, ${entry.hint}` : "";
    return `${entry.label}${hint}: ${through}${drop}, ${share}`;
  };

  const examples = stage?.examples ?? [];
  const parts = stage?.parts ?? [];

  return (
    <section className={cn("ui-gdfc", className)} aria-labelledby={titleId}>
      <header className="ui-gdfc__bar">
        <span className="ui-gdfc__title" id={titleId} dir="auto">
          {title}
        </span>
        {agent ? (
          <span className="ui-gdfc__agent" dir="auto" title={agent}>
            <Mark id={agent} busy={live} />
            <span className="ui-gdfc__agent-name">{agent}</span>
          </span>
        ) : null}
        <span className="ui-gdfc__state">
          {live ? (
            <span className="ui-gdfc__live">
              <span className="ui-gdfc__dot" aria-hidden="true" />
              <span className="ui-gdfc__live-word">Live</span>
            </span>
          ) : null}
          {ranges && ranges.length > 1 ? (
            <span
              className="ui-gdfc__ranges"
              role="radiogroup"
              aria-label="Time range"
              tabIndex={-1}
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
              {ranges.map((entry) => (
                <Button
                  unstyled
                  key={entry}
                  type="button"
                  role="radio"
                  aria-checked={entry === activeRange}
                  tabIndex={entry === activeRange ? 0 : -1}
                  className="ui-gdfc__range"
                  onClick={() => pickRange(entry)}
                >
                  {entry}
                </Button>
              ))}
            </span>
          ) : null}
        </span>
      </header>

      <div
        className="ui-gdfc__stages"
        style={{ gridTemplateRows: `repeat(${Math.max(1, stages.length)}, ${BAND_STEP}px)` }}
      >
        <ul
          ref={listbox}
          className="ui-gdfc__list"
          role="listbox"
          aria-label="Guardrail stages"
          aria-orientation="vertical"
          onKeyDown={onListKeyDown}
        >
          {stages.map((entry, index) => {
            const tone = entry.tone ?? TONES[index % TONES.length];
            const Icon = ICONS[entry.icon ?? FALLBACK_ICONS[index] ?? "requests"];
            const Glyph = Icon ?? RequestsGlyph;
            const isShown = entry.id === shown;
            return (
              // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the stages are options; Enter and Space are handled by the listbox keydown
              <li
                key={entry.id}
                ref={(element) => {
                  if (element) rows.current.set(entry.id, element);
                  else rows.current.delete(entry.id);
                }}
                role="option"
                aria-selected={isShown}
                aria-controls={panelId}
                aria-label={labelOf(entry)}
                tabIndex={isShown ? 0 : -1}
                className="ui-gdfc__row"
                data-on={isShown ? "" : undefined}
                style={withVars({ "--ui-gdfc-c": `var(--ui-gdfc-t-${tone})` })}
                onFocus={() => setShown(entry.id)}
                onMouseEnter={() => setShown(entry.id)}
                onClick={() => pickStage(entry.id)}
              >
                <span className="ui-gdfc__name">
                  <span className="ui-gdfc__head">
                    <span className="ui-gdfc__icon">
                      <Glyph />
                    </span>
                    <span className="ui-gdfc__label" dir="auto" title={entry.label}>
                      {entry.label}
                    </span>
                  </span>
                  <span className="ui-gdfc__meta" dir="auto">
                    {metaOf(entry, index)}
                  </span>
                </span>
                <span className="ui-gdfc__gap" aria-hidden="true" />
                <span className="ui-gdfc__nums">
                  <span className="ui-gdfc__count">{number.format(entry.passed)}</span>
                  <span className="ui-gdfc__pct">{shareOf(entry.passed, total)}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="ui-gdfc__funnel" aria-hidden="true">
          <svg
            className="ui-gdfc__svg"
            width={FUNNEL_WIDTH}
            height={funnelHeight}
            viewBox={`0 0 ${FUNNEL_WIDTH} ${funnelHeight}`}
          >
            <defs>
              <linearGradient id={`${uid}-core`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="ui-gdfc__g-core-a" />
                <stop offset="1" className="ui-gdfc__g-core-b" />
              </linearGradient>
              <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" className="ui-gdfc__g-sheen" stopOpacity="0" />
                <stop offset="0.5" className="ui-gdfc__g-sheen" />
                <stop offset="1" className="ui-gdfc__g-sheen" stopOpacity="0" />
              </linearGradient>
              {stages.map((entry, index) => {
                const width = outer[index] ?? FUNNEL_WIDTH;
                const x = (FUNNEL_WIDTH - width) / 2;
                return (
                  <clipPath id={`${uid}-c${index}`} key={`clip-${entry.id}`}>
                    <rect
                      className="ui-gdfc__clip"
                      x={x}
                      y={12 + index * BAND_STEP}
                      width={width}
                      height={BAND_HEIGHT}
                      rx="5"
                    />
                  </clipPath>
                );
              })}
            </defs>
            {stages.slice(1).map((entry, offset) => {
              const index = offset + 1;
              const width = outer[index] ?? FUNNEL_WIDTH;
              const x = (FUNNEL_WIDTH - width) / 2;
              const right = x + width;
              const top = 12 + (index - 1) * BAND_STEP + BAND_HEIGHT;
              const bottom = 12 + index * BAND_STEP;
              const middle = (top + bottom) / 2;
              const path = `M${round(x)} ${top}C${round(x)} ${middle} ${round(x)} ${middle} ${round(x)} ${bottom}H${round(right)}C${round(right)} ${middle} ${round(right)} ${middle} ${round(right)} ${top}Z`;
              const typed = `path("M ${round(x)} ${top} C ${round(x)} ${middle} ${round(x)} ${middle} ${round(x)} ${bottom} H ${round(right)} C ${round(right)} ${middle} ${round(right)} ${middle} ${round(right)} ${top} Z")`;
              return (
                <path
                  key={`taper-${entry.id}`}
                  className="ui-gdfc__taper"
                  d={path}
                  style={{ d: typed }}
                />
              );
            })}
            {stages.map((entry, index) => {
              const y = 12 + index * BAND_STEP;
              const core = inner[index] ?? FUNNEL_WIDTH;
              const outerWidth = outer[index] ?? core;
              const coreX = (FUNNEL_WIDTH - core) / 2;
              const outerX = (FUNNEL_WIDTH - outerWidth) / 2;
              const sheenWidth = outerWidth * 0.35;
              const sheenX = outerX - sheenWidth;
              const run = outerWidth + sheenWidth;
              const tone = entry.tone ?? TONES[index % TONES.length];
              const shrinks = outerWidth > core + 0.0001;
              return (
                <g
                  key={`stage-${entry.id}`}
                  className="ui-gdfc__stage"
                  style={withVars({
                    "--ui-gdfc-c": `var(--ui-gdfc-t-${tone})`,
                    "--ui-gdfc-i": index,
                  })}
                >
                  {shrinks ? (
                    <rect
                      className="ui-gdfc__end"
                      y={y}
                      height={BAND_HEIGHT}
                      rx="5"
                      x={round(outerX)}
                      width={round(outerWidth)}
                      style={{ x: `${round(outerX)}px`, width: `${round(outerWidth)}px` }}
                    />
                  ) : null}
                  <rect
                    className="ui-gdfc__core"
                    data-last={index === last ? "" : undefined}
                    y={y}
                    height={BAND_HEIGHT}
                    rx="5"
                    fill={`url(#${uid}-core)`}
                    x={round(coreX)}
                    width={round(core)}
                    style={{ x: `${round(coreX)}px`, width: `${round(core)}px` }}
                  />
                  {(() => {
                    const changed = entry.changed ?? 0;
                    if (changed <= 0 || entry.passed <= 0) return null;
                    const band = core * Math.min(1, changed / entry.passed);
                    const bandX = coreX + (core - band) / 2;
                    return (
                      <rect
                        className="ui-gdfc__band"
                        y={y + 3}
                        height={10}
                        rx="3"
                        x={round(bandX)}
                        width={round(band)}
                        style={{ x: `${round(bandX)}px`, width: `${round(band)}px` }}
                      />
                    );
                  })()}
                  <g clipPath={`url(#${uid}-c${index})`}>
                    <rect
                      className="ui-gdfc__sheen"
                      x={round(sheenX)}
                      y={y}
                      width={round(sheenWidth)}
                      height={BAND_HEIGHT}
                      fill={`url(#${uid}-sheen)`}
                      style={withVars({ "--ui-gdfc-run": `${round(run)}px` })}
                    />
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {stage ? (
        <div
          className="ui-gdfc__panel"
          id={panelId}
          role="region"
          aria-label={`Caught at ${stage.label}`}
          aria-live="polite"
          style={withVars({
            "--ui-gdfc-c": `var(--ui-gdfc-t-${stage.tone ?? TONES[stages.indexOf(stage) % TONES.length]})`,
          })}
        >
          <div className="ui-gdfc__panel-head">
            <span className="ui-gdfc__panel-title" dir="auto" title={stage.label}>
              {stage.label}
            </span>
            {stage.hint ? (
              <span className="ui-gdfc__panel-hint" dir="auto">
                {stage.hint}
              </span>
            ) : null}
          </div>
          {examples.length > 0 || parts.length > 0 ? (
            <ul className="ui-gdfc__examples" style={{ height: "156px" }}>
              {examples.map((example) => {
                return (
                  <li className="ui-gdfc__ex" key={example.id}>
                    {example.logo ? (
                      <span className="ui-gdfc__logo" aria-hidden="true">
                        {example.logo}
                      </span>
                    ) : null}
                    <span className="ui-gdfc__ex-body">
                      <span
                        className="ui-gdfc__ex-text"
                        data-code={example.code ? "" : undefined}
                        dir="auto"
                        title={example.replace ? undefined : example.text}
                      >
                        {textOf(example)}
                      </span>
                      <span className="ui-gdfc__ex-meta">
                        {example.rule ? (
                          <span className="ui-gdfc__rule" dir="auto" title={example.rule}>
                            {example.rule}
                          </span>
                        ) : null}
                        {example.at ? <span className="ui-gdfc__at">{example.at}</span> : null}
                      </span>
                    </span>
                    {example.resolved ? (
                      <span className="ui-gdfc__done">
                        <CheckIcon />
                        <span dir="auto">{example.resolved}</span>
                      </span>
                    ) : example.action && onAction ? (
                      <Button
                        unstyled
                        type="button"
                        className="ui-gdfc__act"
                        title={example.action}
                        onClick={() => runAction(stage.id, example)}
                      >
                        {example.action}
                      </Button>
                    ) : null}
                  </li>
                );
              })}
              {examples.length === 0
                ? parts.map((part) => (
                    <li className="ui-gdfc__part" key={part.id}>
                      <span className="ui-gdfc__part-line">
                        <span className="ui-gdfc__part-label">{part.label}</span>
                        {part.note ? <span className="ui-gdfc__part-note">{part.note}</span> : null}
                        <span className="ui-gdfc__part-value">
                          {typeof part.value === "number" ? number.format(part.value) : part.value}
                        </span>
                        {part.share !== undefined ? (
                          <span className="ui-gdfc__part-pct">{shareOf(part.share, 1)}</span>
                        ) : null}
                      </span>
                      {part.share !== undefined ? (
                        <span className="ui-gdfc__part-track">
                          <span
                            className="ui-gdfc__part-fill"
                            style={{ width: `${Math.max(0, Math.min(1, part.share)) * 100}%` }}
                          />
                        </span>
                      ) : null}
                    </li>
                  ))
                : null}
            </ul>
          ) : (
            <div className="ui-gdfc__empty">
              {stage.blocked || stage.changed
                ? "No examples kept for this range"
                : stage === stages[0] || stage === stages[last]
                  ? "Pick a check to see what it caught"
                  : "Nothing caught in this range"}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
