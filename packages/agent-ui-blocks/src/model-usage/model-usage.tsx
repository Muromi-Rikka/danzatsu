"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-usage/model-usage.css";
import { Button } from "@danzatsu/agent-ui/button";

export type UsageMetric = "tokens" | "cost" | "requests";

export interface UsageModel {
  id: string;
  name: string;
  /** Usage per metric – tokens, cost in dollars, or a request count */
  usage?: Partial<Record<UsageMetric, number>>;
  /** Spend per task kind, per metric */
  tasks?: Record<string, Partial<Record<UsageMetric, number>>>;
}

export interface UsageCompany {
  id: string;
  name: string;
  color?: string;
  logo?: ReactNode;
  models?: UsageModel[];
}

export interface UsageKind {
  label: string;
  color: string;
  icon?: ReactNode;
}

export interface ModelUsageProps {
  companies: UsageCompany[];
  /** Measures to switch between, in order */
  metrics?: UsageMetric[];
  defaultMetric?: UsageMetric;
  title?: string;
  /** The same totals for the period before, for the change badge */
  previous?: Partial<Record<UsageMetric, number>>;
  since?: string;
  /** Extra task kinds beyond the built-in ones */
  kinds?: Record<string, UsageKind>;
  className?: string;
}

const COLORS = [
  "var(--dz-red, #f04438)",
  "var(--dz-amber, #e8b000)",
  "var(--dz-green, #5fc88a)",
  "var(--dz-blue, #0190fe)",
  "var(--dz-purple, #a651f0)",
  "var(--dz-teal, #13b3a0)",
  "var(--dz-pink, #ee3e9e)",
  "var(--dz-cyan, #14b3f0)",
];

const SHADES = [1, 0.5, 0.26, 0.14, 0.08];
const METRIC_LABELS: Record<UsageMetric, string> = {
  tokens: "Tokens",
  cost: "Cost",
  requests: "Requests",
};

function KindIcon({ d }: { d: string }): ReactNode {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const KIND_ICONS: Record<string, UsageKind> = {
  search: {
    label: "Search",
    color: "var(--dz-red, #f04438)",
    icon: <KindIcon d="M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z" />,
  },
  analyze: {
    label: "Analyze",
    color: "var(--dz-amber, #e8b000)",
    icon: <KindIcon d="M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6" />,
  },
  code: {
    label: "Code",
    color: "var(--dz-green, #5fc88a)",
    icon: <KindIcon d="M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16" />,
  },
  test: {
    label: "Test",
    color: "var(--dz-blue, #0190fe)",
    icon: (
      <KindIcon d="M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10" />
    ),
  },
  plan: {
    label: "Plan",
    color: "var(--dz-purple, #a651f0)",
    icon: <KindIcon d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  },
  read: {
    label: "Read",
    color: "var(--dz-teal, #13b3a0)",
    icon: (
      <KindIcon d="M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14" />
    ),
  },
  write: {
    label: "Write",
    color: "var(--dz-cyan, #14b3f0)",
    icon: (
      <KindIcon d="M15.2 5.3 18.7 8.8M4 20l1-4.5L16.1 4.4a2.5 2.5 0 0 1 3.5 3.5L8.5 19 4 20ZM13 20h7" />
    ),
  },
  check: {
    label: "Check",
    color: "var(--dz-pink, #ee3e9e)",
    icon: <KindIcon d="M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
  },
};

const positive = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

/** 12.4M / 830k / 61.2T … */
function big(value: number): string {
  if (value >= 1e12) return `${+(value / 1e12).toFixed(value >= 1e13 ? 0 : 1)}T`;
  if (value >= 1e9) return `${+(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  if (value >= 1e6) return `${+(value / 1e6).toFixed(value >= 1e7 ? 1 : 2)}M`;
  if (value >= 1e3) return `${+(value / 1e3).toFixed(value >= 1e4 ? 0 : 1)}k`;
  return String(value < 10 ? +value.toFixed(1) : Math.round(value));
}

function metricOf(value: number, metric: UsageMetric, compact = false): string {
  if (metric === "cost") {
    if (compact || value >= 1e5) return `$${big(value)}`;
    if (value >= 1e3) return `$${Math.round(value).toLocaleString("en-US")}`;
    return `$${value.toFixed(2)}`;
  }
  if (metric === "tokens" || compact || value >= 1e6) return big(value);
  return Math.round(value).toLocaleString("en-US");
}

function percentOf(part: number, total: number): string {
  if (!total || part <= 0) return "0%";
  const percent = Math.round((part / total) * 100);
  return percent < 1 ? "<1%" : `${percent}%`;
}

/** Smallest "nice" ceiling (1/1.2/1.6/2/2.4/3/4/5/6/8/10 × 10ⁿ) that fits the value. */
function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) {
    if (step * magnitude >= value) return step * magnitude;
  }
  return 10 * magnitude;
}

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface RollProps {
  text: string;
}

interface RollItem {
  text: string;
  k: number;
  out: boolean;
}

function Roll({ text }: RollProps): ReactNode {
  const [items, setItems] = useState<RollItem[]>([{ text, k: 0, out: false }]);
  const seq = useRef(0);
  const last = useRef(text);

  useLayoutEffect(() => {
    if (text === last.current) return;
    last.current = text;
    const key = (seq.current += 1);
    if (reducedMotion()) {
      setItems([{ text, k: key, out: false }]);
      return;
    }
    setItems((list) => [
      ...list.filter((item) => !item.out).map((item) => ({ ...item, out: true })),
      { text, k: key, out: false },
    ]);
  }, [text]);

  useEffect(() => {
    if (!items.some((item) => item.out)) return undefined;
    const timer = window.setTimeout(
      () => setItems((list) => list.filter((item) => !item.out)),
      520,
    );
    return () => window.clearTimeout(timer);
  }, [items]);

  return (
    <span className="ui-muc__roll">
      {items.map((item) => (
        <span
          key={item.k}
          data-out={item.out ? "" : undefined}
          data-in={item.k > 0 && !item.out ? "" : undefined}
          aria-hidden={item.out || undefined}
        >
          {item.text}
        </span>
      ))}
    </span>
  );
}

export function ModelUsage({
  companies,
  metrics = ["tokens", "cost", "requests"],
  defaultMetric,
  title = "This week",
  previous,
  since = "last week",
  kinds,
  className,
}: ModelUsageProps): ReactNode {
  const [metric, setMetric] = useState<UsageMetric>(
    defaultMetric && metrics.includes(defaultMetric) ? defaultMetric : (metrics[0] ?? "tokens"),
  );
  const [hovered, setHovered] = useState<number | null>(null);
  const [tight, setTight] = useState(false);
  const id = useId();

  const kindOf = (key: string): UsageKind =>
    kinds?.[key] ??
    KIND_ICONS[key] ?? {
      label: key.charAt(0).toUpperCase() + key.slice(1),
      color: "#8a8a8a",
    };
  const colorOf = (index: number): string =>
    companies[index]?.color ?? COLORS[index % COLORS.length]!;
  const usageOf = (model: UsageModel): number => positive(model.usage?.[metric]);
  const firstMetric: UsageMetric = metrics[0] ?? "tokens";

  const sorted = useMemo(
    () =>
      companies.map((company) =>
        [...(company.models ?? [])].sort(
          (left, right) =>
            positive(right.usage?.[firstMetric]) - positive(left.usage?.[firstMetric]),
        ),
      ),
    [companies, firstMetric],
  );
  const totals = sorted.map((models) => models.reduce((sum, model) => sum + usageOf(model), 0));
  const grand = totals.reduce((sum, total) => sum + total, 0);
  const top = niceCeil(Math.max(metric === "cost" ? 0 : grand ? 2 : 0, ...totals));
  const empty = grand <= 0;
  const before = positive(previous?.[metric]);
  const change = before ? Math.round(((grand - before) / before) * 100) : null;

  const taskKeys = useMemo(() => {
    const sums = new Map<string, number>();
    for (const company of companies) {
      for (const model of company.models ?? []) {
        for (const [key, value] of Object.entries(model.tasks ?? {})) {
          sums.set(key, (sums.get(key) ?? 0) + positive(value?.[firstMetric]));
        }
      }
    }
    return [...sums].sort((left, right) => right[1] - left[1]).map(([key]) => key);
  }, [companies, firstMetric]);

  const tasksTotal = (key: string, only: number | null): number =>
    companies.reduce(
      (sum, company, index) =>
        only !== null && index !== only
          ? sum
          : sum +
            (company.models ?? []).reduce(
              (inner, model) => inner + positive(model.tasks?.[key]?.[metric]),
              0,
            ),
      0,
    );
  const tasksGrand = taskKeys.reduce((sum, key) => sum + tasksTotal(key, hovered), 0);

  const colsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = colsRef.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const check = (): void => {
      const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 0;
      const buttons = [...element.querySelectorAll<HTMLElement>(":scope > button")];
      setTight(
        buttons.some(
          (button) =>
            (button.querySelector<HTMLElement>(".ui-muc__value")?.scrollWidth ?? 0) >
            button.clientWidth + gap - 2,
        ),
      );
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    element
      .querySelectorAll<HTMLElement>(".ui-muc__value")
      .forEach((value) => observer.observe(value));
    return () => observer.disconnect();
  }, [companies, metric]);

  const gridStyle = {
    gridTemplateColumns: `repeat(${Math.max(1, companies.length)}, minmax(0, 1fr))`,
  } as const;
  const hoveredCompany = hovered === null ? null : (companies[hovered] ?? null);
  const tipSide = hovered !== null && hovered >= companies.length / 2 ? "left" : "right";

  return (
    <section className={cn("ui-muc", className)} aria-label={`Model usage, ${title}`}>
      <div className="ui-muc__head">
        <div className="ui-muc__sum">
          <p className="ui-muc__title">{title}</p>
          <p className="ui-muc__total">
            <b>
              <Roll text={metricOf(grand, metric)} />
            </b>
            {change === null ? null : (
              <span className="ui-muc__change" data-down={change < 0 ? "" : undefined}>
                {change > 0 ? "+" : ""}
                <Roll text={`${change}%`} /> since {since}
              </span>
            )}
          </p>
        </div>
        {metrics.length > 1 ? (
          <div className="ui-muc__tabs" role="group" aria-label="Measure">
            {metrics.map((entry) => (
              <Button
                unstyled
                type="button"
                className="ui-muc__tab"
                aria-pressed={metric === entry}
                onClick={() => setMetric(entry)}
                key={entry}
              >
                {METRIC_LABELS[entry]}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="ui-muc__chart">
        <div className="ui-muc__grid" aria-hidden="true">
          {[1, 0.5, 0].map((level) => (
            <span style={{ bottom: `${level * 100}%` }} key={level}>
              <i>{empty ? "" : <Roll text={metricOf(top * level, metric, true)} />}</i>
            </span>
          ))}
        </div>
        {empty ? (
          <p className="ui-muc__empty">
            No usage {title.toLowerCase().startsWith("this") ? title.toLowerCase() : "yet"}
          </p>
        ) : null}
        <Toolbar
          ref={colsRef}
          className="ui-muc__cols"
          render={<div role="group" />}
          data-tight={tight ? "" : undefined}
          aria-label={`${METRIC_LABELS[metric]} per company`}
          style={gridStyle}
          onPointerLeave={() => setHovered(null)}
        >
          {companies.map((company, index) => {
            const total = totals[index] ?? 0;
            return (
              <ToolbarButton
                type="button"
                className="ui-muc__col"
                aria-describedby={hovered === index ? id : undefined}
                aria-label={`${company.name}: ${metricOf(total, metric)}`}
                data-on={hovered === index ? "" : undefined}
                data-dim={hovered !== null && hovered !== index ? "" : undefined}
                style={withVars({
                  "--ui-muc-c": colorOf(index),
                  "--ui-muc-h": `${(total / top) * 100}%`,
                  animationDelay: `${index * 60}ms`,
                })}
                onPointerEnter={() => setHovered(index)}
                onFocus={() => setHovered(index)}
                onBlur={() => setHovered((current) => (current === index ? null : current))}
                key={company.id}
              >
                <span className="ui-muc__value">
                  <Roll text={metricOf(total, metric, true)} />
                </span>
                <span className="ui-muc__stack">
                  {(sorted[index] ?? []).map((model, shade) =>
                    usageOf(model) > 0 ? (
                      <i
                        style={withVars({
                          "--ui-muc-s": SHADES[Math.min(shade, SHADES.length - 1)]!,
                          flexBasis: `${total ? (usageOf(model) / total) * 100 : 0}%`,
                        })}
                        key={model.id}
                      />
                    ) : null,
                  )}
                </span>
              </ToolbarButton>
            );
          })}
        </Toolbar>
        <div
          id={id}
          role="tooltip"
          className="ui-muc__tip"
          data-open={hoveredCompany ? "" : undefined}
          data-side={tipSide}
          style={
            hovered === null
              ? undefined
              : withVars({
                  "--ui-muc-x": `${((hovered + 0.5) / Math.max(1, companies.length)) * 100}%`,
                  "--ui-muc-c": colorOf(hovered),
                })
          }
        >
          {hoveredCompany && hovered !== null ? (
            <>
              <p className="ui-muc__tip-head">
                {hoveredCompany.logo ? (
                  <span className="ui-muc__tip-logo">{hoveredCompany.logo}</span>
                ) : null}
                <span dir="auto">{hoveredCompany.name}</span>
              </p>
              <ul>
                {(sorted[hovered] ?? []).map((model, shade) => {
                  const value = usageOf(model);
                  return (
                    <li
                      style={withVars({
                        "--ui-muc-s": SHADES[Math.min(shade, SHADES.length - 1)]!,
                      })}
                      key={model.id}
                    >
                      <i aria-hidden="true" />
                      <span dir="auto">{model.name}</span>
                      <em>{percentOf(value, totals[hovered] ?? 0)}</em>
                      <b>{metricOf(value, metric)}</b>
                    </li>
                  );
                })}
              </ul>
              <p className="ui-muc__tip-total">
                <span>Total</span>
                <b>{metricOf(totals[hovered] ?? 0, metric)}</b>
              </p>
            </>
          ) : null}
        </div>
      </div>
      <div className="ui-muc__axis" aria-hidden="true" style={gridStyle}>
        {companies.map((company, index) => (
          <span
            data-on={hovered === index ? "" : undefined}
            data-dim={hovered !== null && hovered !== index ? "" : undefined}
            key={company.id}
          >
            {company.logo ? <span className="ui-muc__axis-logo">{company.logo}</span> : null}
            <span className="ui-muc__axis-name" title={company.name}>
              {company.name}
            </span>
          </span>
        ))}
      </div>
      {taskKeys.length ? (
        <div className="ui-muc__tasks-wrap">
          <p className="ui-muc__tasks-title">
            {hoveredCompany ? (
              <>
                Tasks
                {hoveredCompany.logo ? (
                  <span className="ui-muc__tasks-logo">{hoveredCompany.logo}</span>
                ) : null}
                <b>{hoveredCompany.name}</b>
              </>
            ) : (
              "Tasks across all models"
            )}
          </p>
          <ul
            className="ui-muc__tasks"
            aria-label={
              hoveredCompany ? `Tasks, ${hoveredCompany.name}` : "Tasks across all models"
            }
          >
            {taskKeys.map((key) => {
              const value = tasksTotal(key, hovered);
              const kind = kindOf(key);
              return (
                <li
                  className="ui-muc__task"
                  data-none={value <= 0 ? "" : undefined}
                  title={`${kind.label}: ${metricOf(value, metric)}`}
                  style={withVars({ "--ui-muc-k": kind.color })}
                  key={key}
                >
                  <span className="ui-muc__icon" aria-hidden="true">
                    {kind.icon ?? <i />}
                  </span>
                  <span className="ui-muc__task-name">{kind.label}</span>
                  <span className="ui-muc__task-bar" aria-hidden="true">
                    <i style={{ width: `${tasksGrand ? (value / tasksGrand) * 100 : 0}%` }} />
                  </span>
                  <span className="ui-muc__task-pct">
                    <Roll text={percentOf(value, tasksGrand)} />
                  </span>
                  <span className="ui-muc__sr">{metricOf(value, metric)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
