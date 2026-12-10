"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-router/model-router.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Switch } from "@danzatsu/agent-ui/switch";

export interface RouterModel {
  id: string;
  name: string;
  provider?: string;
  logo?: ReactNode;
  color?: string;
  p95: number;
  cost: number;
}

export interface RouterStrategy {
  id: string;
  label: string;
  shares: Record<string, number>;
}

export interface RouterPolicy {
  strategy: string;
  fallback: { enabled: boolean; from: string; to: string };
}

export interface ModelRouterProps {
  models: RouterModel[];
  strategies: RouterStrategy[];
  live: RouterPolicy;
  version?: number;
  environment?: string;
  onDeploy?: (policy: RouterPolicy) => void | Promise<void>;
  onChange?: (policy: RouterPolicy) => void;
  title?: string;
  className?: string;
}

const COLORS = [
  "var(--dz-red, #f04438)",
  "var(--dz-amber, #e8b000)",
  "var(--dz-green, #5fc88a)",
  "var(--dz-blue, #0190fe)",
];

const ROW = 30;
const FIRST = 15;
const LABEL = 22;
const SLACK = 34;
const STREAKS = 12;

function moneyOf(cost: number): string {
  return `$${cost >= 1 ? cost.toFixed(2) : cost >= 0.1 ? cost.toFixed(3) : cost.toFixed(4)}`;
}

function secondsOf(p95: number): string {
  return `${p95.toFixed(2)} s`;
}

function rounding(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((value) => (value / total) * 100);
  const rounded = raw.map((value) => Math.round(value));
  const drift = 100 - rounded.reduce((sum, value) => sum + value, 0);
  if (drift !== 0 && rounded.length > 0) {
    const index = raw.reduce((best, value, at) => (value < raw[best]! ? at : best), 0);
    rounded[index] = rounded[index]! + drift;
  }
  return rounded;
}

function pathOf(ground: number, lane: number, width: number): string {
  const stem = width * 0.1577;
  const bend = width * 0.3018;
  const end = width * 0.5811;
  return `M4 ${ground}H${stem}C${stem + (bend - stem) * 0.55} ${ground} ${stem + (bend - stem) * 0.45} ${lane} ${bend} ${lane}H${end}`;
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
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const key = (seq.current += 1);
    if (reduce) {
      setItems([{ text, k: key, out: false }]);
      return;
    }
    setItems((list) => [
      ...list
        .filter((item) => !item.out)
        .map((item) => ({ text: item.text, k: item.k, out: true })),
      { text, k: key, out: false },
    ]);
  }, [text]);

  useEffect(() => {
    if (!items.some((item) => item.out)) return undefined;
    const timer = window.setTimeout(
      () => setItems((list) => list.filter((item) => !item.out)),
      460,
    );
    return () => window.clearTimeout(timer);
  }, [items]);

  return (
    <span className="ui-mrc__roll">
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

const CHEVRON = (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);

const CHECK = (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

const ARROW = (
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
    <path d="M4 12h16M14 6l6 6-6 6" />
  </svg>
);

const SPINNER = (
  <svg
    className="ui-mrc__spinner"
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M12 3a9 9 0 0 1 9 9" />
  </svg>
);

export function ModelRouter({
  models,
  strategies,
  live,
  version = 1,
  environment,
  onDeploy,
  onChange,
  title = "Model router",
  className,
}: ModelRouterProps): ReactNode {
  const [strategy, setStrategy] = useChange<string>(undefined, live.strategy);
  const [fallback, setFallback] = useState(live.fallback);
  const [deployedPolicy, setDeployedPolicy] = useState<RouterPolicy>({
    strategy: live.strategy,
    fallback: live.fallback,
  });
  const [revision, setRevision] = useState(version);
  const [deployed, setDeployed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [menu, setMenu] = useState<"from" | "to" | null>(null);
  const [pickActive, setPickActive] = useState(0);
  const [width, setWidth] = useState(444);

  const flowRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const pickRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const deployRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const count = models.length;
  const height = count * ROW + SLACK;
  const activeIndex = Math.max(
    0,
    strategies.findIndex((entry) => entry.id === strategy),
  );
  const active = strategies[activeIndex];
  const rawShares = models.map((model) => Math.max(0, active?.shares[model.id] ?? 0));
  const evenShare = rawShares.some((value) => value > 0) ? null : models.map(() => 1);
  const percents = rounding(evenShare ?? rawShares);
  const blended = percents.reduce(
    (sum, percent, index) => sum + (percent / 100) * (models[index]?.cost ?? 0),
    0,
  );

  const liveStrategy = strategies.find((entry) => entry.id === deployedPolicy.strategy);
  const liveShares = models.map((model) => Math.max(0, liveStrategy?.shares[model.id] ?? 0));
  const livePercents = rounding(
    liveShares.some((value) => value > 0) ? liveShares : models.map(() => 1),
  );
  const liveBlended = livePercents.reduce(
    (sum, percent, index) => sum + (percent / 100) * (models[index]?.cost ?? 0),
    0,
  );

  const fromId = models.some((model) => model.id === fallback.from)
    ? fallback.from
    : (models[0]?.id ?? "");
  const toId = models.some((model) => model.id === fallback.to && model.id !== fromId)
    ? fallback.to
    : (models.find((model) => model.id !== fromId)?.id ?? "");
  const fromModel = models.find((model) => model.id === fromId);
  const toModel = models.find((model) => model.id === toId);

  const dirty =
    strategy !== deployedPolicy.strategy ||
    fallback.enabled !== deployedPolicy.fallback.enabled ||
    fromId !== deployedPolicy.fallback.from ||
    toId !== deployedPolicy.fallback.to;
  const policy: RouterPolicy = {
    strategy,
    fallback: { enabled: fallback.enabled, from: fromId, to: toId },
  };
  const total = strategies.length;

  const edit = (next: RouterPolicy): void => {
    setStrategy(next.strategy);
    setFallback(next.fallback);
    setDeployed(false);
    onChange?.(next);
  };

  const deploy = async (): Promise<void> => {
    if (!dirty || busy) return;
    setBusy(true);
    try {
      const reduce =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      await Promise.all([
        onDeploy?.(policy),
        new Promise<void>((resolve) => window.setTimeout(resolve, reduce ? 0 : 900)),
      ]);
      setDeployedPolicy(policy);
      setRevision((value) => value + 1);
      setDeployed(true);
    } finally {
      setBusy(false);
    }
  };

  const revert = (): void => {
    setStrategy(deployedPolicy.strategy);
    setFallback(deployedPolicy.fallback);
    setDeployed(false);
    onChange?.(deployedPolicy);
    deployRef.current?.focus();
  };

  useLayoutEffect(() => {
    const element = flowRef.current;
    if (!element) return undefined;
    const measure = (): void => {
      const next = Math.max(0, element.clientWidth);
      if (next > 0) setWidth(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || count === 0) return undefined;
    const groups = Array.from(svg.querySelectorAll<SVGGElement>(".ui-mrc__streak"));
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const paint = (offset: number): void => {
      groups.forEach((group, index) => {
        const model = index % Math.max(1, count);
        const share = (percents[model] ?? 0) / 100;
        const period = 4.2 - share * 2.4;
        const phase = (index / Math.max(1, count)) * 0.37;
        const head = ((offset / (period * 1000) + phase) % 1) * 328.563;
        const paths = group.querySelectorAll<SVGPathElement>("path");
        paths.forEach((path, layer) => {
          path.style.strokeDashoffset = `${-(head - layer * 1.5)}`;
        });
        group.style.opacity = `${0.12 + 0.88 * Math.min(1, share * 4)}`;
      });
    };
    if (reduce) {
      paint(0);
      return undefined;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (): void => {
      paint(performance.now() - start);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [count, percents]);

  useEffect(() => {
    if (menu === null) return undefined;
    const close = (event: PointerEvent): void => {
      const pick = pickRefs.current[menu];
      if (pick && event.target instanceof Node && pick.contains(event.target)) return;
      setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);

  useEffect(() => {
    if (menu === null) return;
    itemRefs.current[pickActive]?.focus();
  }, [menu, pickActive]);

  const ground = height / 2;
  const endX = width * 0.5811;
  const lanes = models.map((_, index) => FIRST + index * ROW + LABEL / 2);
  const busiest = models
    .map((model, index) => ({ index, share: percents[index] ?? 0 }))
    .toSorted((a, b) => b.share - a.share || a.index - b.index)
    .map((entry) => entry.index);

  const tabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (total === 0) return;
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % total;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + total) % total;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = total - 1;
    else return;
    event.preventDefault();
    tabRefs.current[next]?.focus();
    const entry = strategies[next];
    if (entry) edit({ strategy: entry.id, fallback });
  };

  const pickKey = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (models.length === 0) return;
    let next = index;
    if (event.key === "ArrowDown") next = (index + 1) % models.length;
    else if (event.key === "ArrowUp") next = (index - 1 + models.length) % models.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = models.length - 1;
    else return;
    event.preventDefault();
    setPickActive(next);
  };

  const choose = (side: "from" | "to", id: string): void => {
    const next =
      side === "from"
        ? { enabled: fallback.enabled, from: id, to: id === toId ? fromId : toId }
        : { enabled: fallback.enabled, from: id === fromId ? toId : fromId, to: id };
    edit({ strategy, fallback: next });
    setMenu(null);
    requestAnimationFrame(() => pickRefs.current[side]?.focus());
  };

  const pickMenu = (side: "from" | "to", current: string): ReactNode => {
    const label = side === "from" ? "If this model fails" : "Retry on";
    return (
      <div className="ui-mrc__menu" role="menu" aria-label={label}>
        <span className="ui-mrc__menu-label">{label}</span>
        {models.map((model, index) => (
          <Button
            unstyled
            key={model.id}
            ref={(element) => {
              itemRefs.current[index] = element;
            }}
            type="button"
            role="menuitemradio"
            aria-checked={model.id === current}
            tabIndex={index === pickActive ? 0 : -1}
            className="ui-mrc__item"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setMenu(null);
                requestAnimationFrame(() => pickRefs.current[side]?.focus());
                return;
              }
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                choose(side, model.id);
                return;
              }
              pickKey(event, index);
            }}
            onClick={() => choose(side, model.id)}
            onPointerMove={() => setPickActive(index)}
          >
            <span className="ui-mrc__logo">{model.logo ?? null}</span>
            <span className="ui-mrc__item-name">{model.name}</span>
            <em>{moneyOf(model.cost)}</em>
            <span className="ui-mrc__item-check">{model.id === current ? CHECK : null}</span>
          </Button>
        ))}
      </div>
    );
  };

  const pickButton = (
    side: "from" | "to",
    model: RouterModel | undefined,
    label: string,
  ): ReactNode => (
    <span className="ui-mrc__pick">
      <Button
        unstyled
        ref={(element) => {
          pickRefs.current[side] = element;
        }}
        type="button"
        className="ui-mrc__pick-btn"
        aria-label={`${label}: ${model?.name ?? ""}`}
        aria-haspopup="menu"
        aria-expanded={menu === side}
        disabled={!fallback.enabled || models.length < 2}
        onClick={() => {
          setPickActive(
            Math.max(
              0,
              models.findIndex((entry) => entry.id === model?.id),
            ),
          );
          setMenu(menu === side ? null : side);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setPickActive(
              Math.max(
                0,
                models.findIndex((entry) => entry.id === model?.id),
              ),
            );
            setMenu(side);
          }
          if (event.key === "Escape") setMenu(null);
          if (event.key === "Tab") setMenu(null);
        }}
      >
        <span className="ui-mrc__pick-logo">{model?.logo ?? null}</span>
        <span className="ui-mrc__pick-name">{model?.name ?? ""}</span>
        {CHEVRON}
      </Button>
      {menu === side ? pickMenu(side, model?.id ?? "") : null}
    </span>
  );

  return (
    <section className={cn("ui-mrc", className)} aria-label={title}>
      <div className="ui-mrc__head">
        <b className="ui-mrc__title">{title}</b>
        {environment ? (
          <span className="ui-mrc__env" title={`Live on ${environment}`}>
            <i aria-hidden="true" />
            <span>{environment}</span>
          </span>
        ) : null}
      </div>
      {count === 0 ? (
        <>
          <p className="ui-mrc__empty">No models to route to</p>
          <div className="ui-mrc__foot">
            <p className="ui-mrc__status" aria-live="polite">
              <i data-state="live" aria-hidden="true" />
              <span>{`Policy v${version}${environment ? ` · Live on ${environment}` : " · Live"}`}</span>
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="ui-mrc__summary">
            <div className="ui-mrc__cost">
              <p className="ui-mrc__label">
                Blended cost
                {(() => {
                  const delta = liveBlended
                    ? Math.round(((blended - liveBlended) / liveBlended) * 100)
                    : 0;
                  if (!dirty) return <span className="ui-mrc__quiet">Live policy</span>;
                  if (delta === 0) return <span className="ui-mrc__quiet">Same as live</span>;
                  return (
                    <>
                      <span className="ui-mrc__delta" data-up={delta > 0 ? "" : undefined}>
                        {`${delta > 0 ? "+" : "−"}${Math.abs(delta)}%`}
                      </span>{" "}
                      vs live
                    </>
                  );
                })()}
              </p>
              <p className="ui-mrc__price">
                <b>
                  <Roll text={moneyOf(blended)} />
                </b>
                <span>/ 1K tokens</span>
              </p>
            </div>
            <div className="ui-mrc__tabs" role="radiogroup" aria-label="Strategy">
              {strategies.map((entry, index) => {
                const checked = entry.id === strategy;
                const tabStop = checked ? 0 : index === activeIndex ? 0 : -1;
                return (
                  <Button
                    unstyled
                    key={entry.id}
                    ref={(element) => {
                      tabRefs.current[index] = element;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={checked || total === 1 ? 0 : tabStop}
                    className="ui-mrc__tab"
                    onClick={() => edit({ strategy: entry.id, fallback })}
                    onKeyDown={(event) => tabKey(event, index)}
                  >
                    <span title={entry.label}>{entry.label}</span>
                  </Button>
                );
              })}
            </div>
          </div>
          <div
            className="ui-mrc__flow"
            ref={flowRef}
            style={{ height: `${height}px` }}
            data-hover={hover !== null ? "" : undefined}
          >
            <svg
              ref={svgRef}
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              aria-hidden="true"
            >
              {models.map((model, index) => {
                const color = model.color ?? COLORS[index % COLORS.length]!;
                const lane = lanes[index] ?? ground;
                const percent = percents[index] ?? 0;
                const strokeWidth = Number((2 + percent * 0.16).toFixed(2));
                const d = pathOf(ground, lane, width);
                return (
                  <g
                    key={model.id}
                    className="ui-mrc__route"
                    style={withVars({ "--ui-mrc-c": color })}
                    data-on={hover === index ? "" : undefined}
                  >
                    <path d={d} className="ui-mrc__band" style={{ strokeWidth }} />
                    <path d={d} className="ui-mrc__line" />
                    <circle cx={endX} cy={lane} r="3.5" className="ui-mrc__end" />
                  </g>
                );
              })}
              {busiest.map((index) => {
                const model = models[index]!;
                const color = model.color ?? COLORS[index % COLORS.length]!;
                const lane = lanes[index] ?? ground;
                const d = pathOf(ground, lane, width);
                return (
                  <g
                    key={`${model.id}-streak`}
                    className="ui-mrc__streak"
                    style={{ opacity: 0, stroke: color, color }}
                  >
                    {Array.from({ length: STREAKS }, (_, layer) => (
                      <path
                        key={layer}
                        d={d}
                        style={{ strokeDasharray: `${3 * (layer + 1)}, 328.563` }}
                      />
                    ))}
                  </g>
                );
              })}
              <circle cx="4" cy={ground} r="3.5" className="ui-mrc__port" />
            </svg>
            <ul className="ui-mrc__ends" style={{ left: `${endX + 10}px` }}>
              {models.map((model, index) => (
                <li
                  key={model.id}
                  style={{ top: `${FIRST + index * ROW}px` }}
                  data-on={hover === index ? "" : undefined}
                >
                  <span className="ui-mrc__logo">{model.logo ?? null}</span>
                  <span className="ui-mrc__end-name" dir="auto" title={model.name}>
                    {model.name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <table
            className="ui-mrc__routes"
            data-hover={hover !== null ? "" : undefined}
            onMouseLeave={() => setHover(null)}
          >
            <thead>
              <tr>
                <th scope="col">Routes</th>
                <th scope="col">Share</th>
                <th scope="col" className="ui-mrc__lat">
                  p95
                </th>
                <th scope="col">$ / 1K</th>
              </tr>
            </thead>
            <tbody>
              {models.map((model, index) => {
                const color = model.color ?? COLORS[index % COLORS.length]!;
                const percent = percents[index] ?? 0;
                return (
                  <tr
                    key={model.id}
                    style={withVars({ "--ui-mrc-c": color })}
                    data-on={hover === index ? "" : undefined}
                    onMouseEnter={() => setHover(index)}
                  >
                    <th
                      scope="row"
                      aria-label={model.provider ? `${model.name}, ${model.provider}` : model.name}
                    >
                      <span className="ui-mrc__model">
                        <span className="ui-mrc__logo">{model.logo ?? null}</span>
                        <span
                          className="ui-mrc__name"
                          dir="auto"
                          title={model.provider ? `${model.name} · ${model.provider}` : model.name}
                        >
                          {model.name}
                        </span>
                      </span>
                    </th>
                    <td>
                      <span className="ui-mrc__share">
                        <span className="ui-mrc__bar" aria-hidden="true">
                          <i style={{ width: `${percent}%` }} />
                        </span>
                        <Roll text={`${percent}%`} />
                      </span>
                    </td>
                    <td className="ui-mrc__lat">{secondsOf(model.p95)}</td>
                    <td>{moneyOf(model.cost)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {models.length > 1 ? (
            <div className="ui-mrc__fallback" data-off={fallback.enabled ? undefined : ""}>
              <Switch
                unstyled
                className="ui-mrc__switch"
                aria-label="Fallback"
                style={{ colorScheme: "light" }}
                checked={fallback.enabled}
                onCheckedChange={(checked) =>
                  edit({
                    strategy,
                    fallback: { enabled: checked, from: fromId, to: toId },
                  })
                }
              >
                <i aria-hidden="true" />
              </Switch>
              <b>Fallback</b>
              <span className="ui-mrc__rule">
                {pickButton("from", fromModel, "If this model fails")}
                <span className="ui-mrc__arrow" aria-hidden="true">
                  {ARROW}
                </span>
                {pickButton("to", toModel, "Retry on")}
              </span>
            </div>
          ) : null}
          <div className="ui-mrc__foot">
            <p className="ui-mrc__status" aria-live="polite">
              <i data-state={busy ? "busy" : dirty ? "dirty" : "live"} aria-hidden="true" />
              <span>
                {`Policy v${revision}${busy ? " · Deploying…" : dirty ? " · Unsaved changes" : environment ? ` · ${deployed ? "Deployed to" : "Live on"} ${environment}` : " · Live"}`}
              </span>
            </p>
            {dirty && !busy ? (
              <Button unstyled type="button" className="ui-mrc__ghost" onClick={revert}>
                Revert
              </Button>
            ) : null}
            <Button
              unstyled
              type="button"
              ref={deployRef}
              className="ui-mrc__deploy"
              aria-disabled={!dirty || busy}
              onClick={() => void deploy()}
            >
              {busy ? (
                <>
                  {SPINNER}
                  Deploying
                </>
              ) : deployed && !dirty ? (
                <>
                  {CHECK}
                  Deployed
                </>
              ) : (
                "Deploy policy"
              )}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
