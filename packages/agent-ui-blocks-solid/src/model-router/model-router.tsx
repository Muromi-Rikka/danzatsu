import { For, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-router/model-router.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Switch } from "@danzatsu/agent-ui-solid/switch";

export interface RouterModel {
  id: string;
  name: string;
  provider?: string;
  logo?: JSX.Element;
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

function Roll(props: RollProps): JSX.Element {
  const [items, setItems] = createSignal<RollItem[]>([
    { text: untrack(() => props.text), k: 0, out: false },
  ]);
  let seq = 0;
  let last = untrack(() => props.text);

  createEffect(
    () => props.text,
    (text) => {
      if (text === last) return;
      last = text;
      const reduce =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const key = (seq += 1);
      if (reduce) {
        setItems(() => [{ text, k: key, out: false }]);
        return;
      }
      setItems((list) => [
        ...list
          .filter((item) => !item.out)
          .map((item) => ({ text: item.text, k: item.k, out: true })),
        { text, k: key, out: false },
      ]);
    },
  );

  createEffect(
    () => items(),
    (list) => {
      if (!list.some((item) => item.out)) return;
      const timer = window.setTimeout(
        () => setItems((current) => current.filter((item) => !item.out)),
        460,
      );
      return () => window.clearTimeout(timer);
    },
  );

  return (
    <span class="ui-mrc__roll">
      <For each={items()}>
        {(item) => (
          <span
            data-out={item.out ? "" : undefined}
            data-in={item.k > 0 && !item.out ? "" : undefined}
            aria-hidden={item.out ? "true" : undefined}
          >
            {item.text}
          </span>
        )}
      </For>
    </span>
  );
}

function Chevron(): JSX.Element {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

function ArrowIcon(): JSX.Element {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}

function SpinnerIcon(): JSX.Element {
  return (
    <svg
      class="ui-mrc__spinner"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path d="M12 3a9 9 0 0 1 9 9" />
    </svg>
  );
}

export function ModelRouter(props: ModelRouterProps): JSX.Element {
  const [strategy, setStrategy] = createSignal(untrack(() => props.live.strategy));
  const [fallback, setFallback] = createSignal(untrack(() => props.live.fallback));
  const [deployedPolicy, setDeployedPolicy] = createSignal<RouterPolicy>(
    untrack(() => ({
      strategy: props.live.strategy,
      fallback: props.live.fallback,
    })),
  );
  const [revision, setRevision] = createSignal(
    untrack(() => (props.version === undefined ? 1 : props.version)),
  );
  const [deployed, setDeployed] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [hover, setHover] = createSignal<number | null>(null);
  const [menu, setMenu] = createSignal<"from" | "to" | null>(null);
  const [pickActive, setPickActive] = createSignal(0);
  const [width, setWidth] = createSignal(444);

  let flow: HTMLDivElement | undefined;
  let svg: SVGSVGElement | undefined;
  const pickRefs = new Map<string, HTMLButtonElement>();
  let deployEl: HTMLButtonElement | undefined;
  const itemRefs: (HTMLButtonElement | undefined)[] = [];
  const tabRefs: (HTMLButtonElement | undefined)[] = [];

  const title = (): string => (props.title === undefined ? "Model router" : props.title);
  const count = (): number => props.models.length;
  const height = (): number => count() * ROW + SLACK;

  const activeIndex = createMemo(() =>
    Math.max(
      0,
      props.strategies.findIndex((entry) => entry.id === strategy()),
    ),
  );
  const active = createMemo(() => props.strategies[activeIndex()]);
  const percents = createMemo(() => {
    const entry = active();
    const rawShares = props.models.map((model) => Math.max(0, entry?.shares[model.id] ?? 0));
    const evenShare = rawShares.some((value) => value > 0) ? null : props.models.map(() => 1);
    return rounding(evenShare ?? rawShares);
  });
  const blended = createMemo(() =>
    percents().reduce(
      (sum, percent, index) => sum + (percent / 100) * (props.models[index]?.cost ?? 0),
      0,
    ),
  );

  const liveStrategy = createMemo(() =>
    props.strategies.find((entry) => entry.id === deployedPolicy().strategy),
  );
  const livePercents = createMemo(() => {
    const entry = liveStrategy();
    const liveShares = props.models.map((model) => Math.max(0, entry?.shares[model.id] ?? 0));
    return rounding(liveShares.some((value) => value > 0) ? liveShares : props.models.map(() => 1));
  });
  const liveBlended = createMemo(() =>
    livePercents().reduce(
      (sum, percent, index) => sum + (percent / 100) * (props.models[index]?.cost ?? 0),
      0,
    ),
  );
  const delta = createMemo(() =>
    liveBlended() ? Math.round(((blended() - liveBlended()) / liveBlended()) * 100) : 0,
  );

  const fromId = createMemo(() =>
    props.models.some((model) => model.id === fallback().from)
      ? fallback().from
      : (props.models[0]?.id ?? ""),
  );
  const toId = createMemo(() =>
    props.models.some((model) => model.id === fallback().to && model.id !== fromId())
      ? fallback().to
      : (props.models.find((model) => model.id !== fromId())?.id ?? ""),
  );
  const fromModel = createMemo(() => props.models.find((model) => model.id === fromId()));
  const toModel = createMemo(() => props.models.find((model) => model.id === toId()));

  const dirty = createMemo(
    () =>
      strategy() !== deployedPolicy().strategy ||
      fallback().enabled !== deployedPolicy().fallback.enabled ||
      fromId() !== deployedPolicy().fallback.from ||
      toId() !== deployedPolicy().fallback.to,
  );
  const policy = (): RouterPolicy => ({
    strategy: strategy(),
    fallback: { enabled: fallback().enabled, from: fromId(), to: toId() },
  });
  const total = (): number => props.strategies.length;

  const edit = (next: RouterPolicy): void => {
    setStrategy(() => next.strategy);
    setFallback(() => next.fallback);
    setDeployed(false);
    props.onChange?.(next);
  };

  const deploy = async (): Promise<void> => {
    if (!dirty() || busy()) return;
    setBusy(true);
    const next = policy();
    try {
      const reduce =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      await Promise.all([
        props.onDeploy?.(next),
        new Promise<void>((resolve) => window.setTimeout(resolve, reduce ? 0 : 900)),
      ]);
      setDeployedPolicy(() => next);
      setRevision((value) => value + 1);
      setDeployed(true);
    } finally {
      setBusy(false);
    }
  };

  const revert = (): void => {
    const saved = deployedPolicy();
    setStrategy(() => saved.strategy);
    setFallback(() => saved.fallback);
    setDeployed(false);
    props.onChange?.(saved);
    deployEl?.focus();
  };

  onSettled(() => {
    const element = flow;
    if (!element) return undefined;
    const measure = (): void => {
      const next = Math.max(0, element.clientWidth);
      if (next > 0) setWidth(() => next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });

  createEffect(
    () => [count(), percents()] as const,
    ([size, shares]) => {
      const element = svg;
      if (!element || size === 0) return undefined;
      const groups = Array.from(element.querySelectorAll<SVGGElement>(".ui-mrc__streak"));
      const reduce =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const paint = (offset: number): void => {
        groups.forEach((group, index) => {
          const model = index % Math.max(1, size);
          const share = (shares[model] ?? 0) / 100;
          const period = 4.2 - share * 2.4;
          const phase = (index / Math.max(1, size)) * 0.37;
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
    },
  );

  createEffect(
    () => menu(),
    (side) => {
      if (side === null) return undefined;
      const close = (event: PointerEvent): void => {
        const pick = pickRefs.get(side);
        if (pick && event.target instanceof Node && pick.contains(event.target)) return;
        setMenu(null);
      };
      document.addEventListener("pointerdown", close);
      return () => document.removeEventListener("pointerdown", close);
    },
  );

  createEffect(
    () => [menu(), pickActive()] as const,
    ([side, at]) => {
      if (side === null) return;
      itemRefs[at]?.focus();
    },
  );

  const ground = (): number => height() / 2;
  const endX = (): number => width() * 0.5811;
  const lanes = createMemo(() => props.models.map((_, index) => FIRST + index * ROW + LABEL / 2));
  const busiest = createMemo(() =>
    props.models
      .map((model, index) => ({ index, share: percents()[index] ?? 0 }))
      .toSorted((a, b) => b.share - a.share || a.index - b.index)
      .map((entry) => entry.index),
  );

  const tabKey = (
    event: KeyboardEvent & { currentTarget: HTMLButtonElement },
    index: number,
  ): void => {
    if (total() === 0) return;
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % total();
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + total()) % total();
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = total() - 1;
    else return;
    event.preventDefault();
    tabRefs[next]?.focus();
    const entry = props.strategies[next];
    if (entry) edit({ strategy: entry.id, fallback: fallback() });
  };

  const pickKey = (
    event: KeyboardEvent & { currentTarget: HTMLButtonElement },
    index: number,
  ): void => {
    if (props.models.length === 0) return;
    let next = index;
    if (event.key === "ArrowDown") next = (index + 1) % props.models.length;
    else if (event.key === "ArrowUp")
      next = (index - 1 + props.models.length) % props.models.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = props.models.length - 1;
    else return;
    event.preventDefault();
    setPickActive(() => next);
  };

  const choose = (side: "from" | "to", id: string): void => {
    const current = fallback();
    const next =
      side === "from"
        ? { enabled: current.enabled, from: id, to: id === toId() ? fromId() : toId() }
        : { enabled: current.enabled, from: id === fromId() ? toId() : fromId(), to: id };
    edit({ strategy: strategy(), fallback: next });
    setMenu(null);
    requestAnimationFrame(() => pickRefs.get(side)?.focus());
  };

  const pickMenu = (side: "from" | "to", current: string): JSX.Element => {
    const label = side === "from" ? "If this model fails" : "Retry on";
    return (
      <div class="ui-mrc__menu" role="menu" aria-label={label}>
        <span class="ui-mrc__menu-label">{label}</span>
        <For each={props.models}>
          {(model, index) => (
            <Button
              unstyled
              ref={(element) => {
                itemRefs[index()] = element;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={model.id === current ? "true" : "false"}
              tabindex={index() === pickActive() ? 0 : -1}
              class="ui-mrc__item"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  setMenu(null);
                  requestAnimationFrame(() => pickRefs.get(side)?.focus());
                  return;
                }
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  choose(side, model.id);
                  return;
                }
                pickKey(event, index());
              }}
              onClick={() => choose(side, model.id)}
              onPointerMove={() => setPickActive(() => index())}
            >
              <span class="ui-mrc__logo">{model.logo ?? null}</span>
              <span class="ui-mrc__item-name">{model.name}</span>
              <em>{moneyOf(model.cost)}</em>
              <span class="ui-mrc__item-check">{model.id === current ? <CheckIcon /> : null}</span>
            </Button>
          )}
        </For>
      </div>
    );
  };

  const pickButton = (
    side: "from" | "to",
    model: RouterModel | undefined,
    label: string,
  ): JSX.Element => (
    <span class="ui-mrc__pick">
      <Button
        unstyled
        ref={(element) => {
          pickRefs.set(side, element);
        }}
        type="button"
        class="ui-mrc__pick-btn"
        aria-label={`${label}: ${model?.name ?? ""}`}
        aria-haspopup="menu"
        aria-expanded={menu() === side ? "true" : "false"}
        disabled={!fallback().enabled || props.models.length < 2}
        onClick={() => {
          setPickActive(() =>
            Math.max(
              0,
              props.models.findIndex((entry) => entry.id === model?.id),
            ),
          );
          setMenu(menu() === side ? null : side);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setPickActive(() =>
              Math.max(
                0,
                props.models.findIndex((entry) => entry.id === model?.id),
              ),
            );
            setMenu(side);
          }
          if (event.key === "Escape") setMenu(null);
          if (event.key === "Tab") setMenu(null);
        }}
      >
        <span class="ui-mrc__pick-logo">{model?.logo ?? null}</span>
        <span class="ui-mrc__pick-name">{model?.name ?? ""}</span>
        <Chevron />
      </Button>
      {menu() === side ? pickMenu(side, model?.id ?? "") : null}
    </span>
  );

  return (
    <section class={cn("ui-mrc", props.className)} aria-label={title()}>
      <div class="ui-mrc__head">
        <b class="ui-mrc__title">{title()}</b>
        {props.environment ? (
          <span class="ui-mrc__env" title={`Live on ${props.environment}`}>
            <i aria-hidden="true" />
            <span>{props.environment}</span>
          </span>
        ) : null}
      </div>
      {count() === 0 ? (
        <>
          <p class="ui-mrc__empty">No models to route to</p>
          <div class="ui-mrc__foot">
            <p class="ui-mrc__status" aria-live="polite">
              <i data-state="live" aria-hidden="true" />
              <span>{`Policy v${props.version ?? 1}${props.environment ? ` · Live on ${props.environment}` : " · Live"}`}</span>
            </p>
          </div>
        </>
      ) : (
        <>
          <div class="ui-mrc__summary">
            <div class="ui-mrc__cost">
              <p class="ui-mrc__label">
                Blended cost
                {dirty() ? (
                  delta() === 0 ? (
                    <span class="ui-mrc__quiet">Same as live</span>
                  ) : (
                    <>
                      <span class="ui-mrc__delta" data-up={delta() > 0 ? "" : undefined}>
                        {`${delta() > 0 ? "+" : "−"}${Math.abs(delta())}%`}
                      </span>{" "}
                      vs live
                    </>
                  )
                ) : (
                  <span class="ui-mrc__quiet">Live policy</span>
                )}
              </p>
              <p class="ui-mrc__price">
                <b>
                  <Roll text={moneyOf(blended())} />
                </b>
                <span>/ 1K tokens</span>
              </p>
            </div>
            <div class="ui-mrc__tabs" role="radiogroup" aria-label="Strategy">
              <For each={props.strategies}>
                {(entry, index) => (
                  <Button
                    unstyled
                    ref={(element) => {
                      tabRefs[index()] = element;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={entry.id === strategy() ? "true" : "false"}
                    tabindex={
                      entry.id === strategy() || total() === 1
                        ? 0
                        : index() === activeIndex()
                          ? 0
                          : -1
                    }
                    class="ui-mrc__tab"
                    onClick={() => edit({ strategy: entry.id, fallback: fallback() })}
                    onKeyDown={(event) => tabKey(event, index())}
                  >
                    <span title={entry.label}>{entry.label}</span>
                  </Button>
                )}
              </For>
            </div>
          </div>
          <div
            class="ui-mrc__flow"
            ref={(element) => {
              flow = element;
            }}
            style={{ height: `${height()}px` }}
            data-hover={hover() !== null ? "" : undefined}
          >
            <svg
              ref={(element) => {
                svg = element;
              }}
              width={width()}
              height={height()}
              viewBox={`0 0 ${width()} ${height()}`}
              aria-hidden="true"
            >
              <For each={props.models}>
                {(model, index) => (
                  <g
                    class="ui-mrc__route"
                    style={withVars({
                      "--ui-mrc-c": model.color ?? COLORS[index() % COLORS.length]!,
                    })}
                    data-on={hover() === index() ? "" : undefined}
                  >
                    <path
                      d={pathOf(ground(), lanes()[index()] ?? ground(), width())}
                      class="ui-mrc__band"
                      style={{
                        "stroke-width": Number((2 + (percents()[index()] ?? 0) * 0.16).toFixed(2)),
                      }}
                    />
                    <path
                      d={pathOf(ground(), lanes()[index()] ?? ground(), width())}
                      class="ui-mrc__line"
                    />
                    <circle
                      cx={endX()}
                      cy={lanes()[index()] ?? ground()}
                      r="3.5"
                      class="ui-mrc__end"
                    />
                  </g>
                )}
              </For>
              <For each={busiest()}>
                {(index) => (
                  <g
                    class="ui-mrc__streak"
                    style={{
                      opacity: 0,
                      stroke: props.models[index]?.color ?? COLORS[index % COLORS.length]!,
                      color: props.models[index]?.color ?? COLORS[index % COLORS.length]!,
                    }}
                  >
                    <For each={Array.from({ length: STREAKS }, (_, layer) => layer)}>
                      {(layer) => (
                        <path
                          d={pathOf(ground(), lanes()[index] ?? ground(), width())}
                          style={{ "stroke-dasharray": `${3 * (layer + 1)}, 328.563` }}
                        />
                      )}
                    </For>
                  </g>
                )}
              </For>
              <circle cx="4" cy={ground()} r="3.5" class="ui-mrc__port" />
            </svg>
            <ul class="ui-mrc__ends" style={{ left: `${endX() + 10}px` }}>
              <For each={props.models}>
                {(model, index) => (
                  <li
                    style={{ top: `${FIRST + index() * ROW}px` }}
                    data-on={hover() === index() ? "" : undefined}
                  >
                    <span class="ui-mrc__logo">{model.logo ?? null}</span>
                    <span class="ui-mrc__end-name" dir="auto" title={model.name}>
                      {model.name}
                    </span>
                  </li>
                )}
              </For>
            </ul>
          </div>
          <table
            class="ui-mrc__routes"
            data-hover={hover() !== null ? "" : undefined}
            onMouseLeave={() => setHover(() => null)}
          >
            <thead>
              <tr>
                <th scope="col">Routes</th>
                <th scope="col">Share</th>
                <th scope="col" class="ui-mrc__lat">
                  p95
                </th>
                <th scope="col">$ / 1K</th>
              </tr>
            </thead>
            <tbody>
              <For each={props.models}>
                {(model, index) => (
                  <tr
                    style={withVars({
                      "--ui-mrc-c": model.color ?? COLORS[index() % COLORS.length]!,
                    })}
                    data-on={hover() === index() ? "" : undefined}
                    onMouseEnter={() => setHover(() => index())}
                  >
                    <th
                      scope="row"
                      aria-label={model.provider ? `${model.name}, ${model.provider}` : model.name}
                    >
                      <span class="ui-mrc__model">
                        <span class="ui-mrc__logo">{model.logo ?? null}</span>
                        <span
                          class="ui-mrc__name"
                          dir="auto"
                          title={model.provider ? `${model.name} · ${model.provider}` : model.name}
                        >
                          {model.name}
                        </span>
                      </span>
                    </th>
                    <td>
                      <span class="ui-mrc__share">
                        <span class="ui-mrc__bar" aria-hidden="true">
                          <i style={{ width: `${percents()[index()] ?? 0}%` }} />
                        </span>
                        <Roll text={`${percents()[index()] ?? 0}%`} />
                      </span>
                    </td>
                    <td class="ui-mrc__lat">{secondsOf(model.p95)}</td>
                    <td>{moneyOf(model.cost)}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          {props.models.length > 1 ? (
            <div class="ui-mrc__fallback" data-off={fallback().enabled ? undefined : ""}>
              <Switch
                unstyled
                class="ui-mrc__switch"
                aria-label="Fallback"
                style={{ "color-scheme": "light" }}
                checked={fallback().enabled}
                onCheckedChange={(checked: boolean) =>
                  edit({
                    strategy: strategy(),
                    fallback: {
                      enabled: checked,
                      from: fromId(),
                      to: toId(),
                    },
                  })
                }
              >
                <i aria-hidden="true" />
              </Switch>
              <b>Fallback</b>
              <span class="ui-mrc__rule">
                {pickButton("from", fromModel(), "If this model fails")}
                <span class="ui-mrc__arrow" aria-hidden="true">
                  <ArrowIcon />
                </span>
                {pickButton("to", toModel(), "Retry on")}
              </span>
            </div>
          ) : null}
          <div class="ui-mrc__foot">
            <p class="ui-mrc__status" aria-live="polite">
              <i data-state={busy() ? "busy" : dirty() ? "dirty" : "live"} aria-hidden="true" />
              <span>
                {`Policy v${revision()}${busy() ? " · Deploying…" : dirty() ? " · Unsaved changes" : props.environment ? ` · ${deployed() ? "Deployed to" : "Live on"} ${props.environment}` : " · Live"}`}
              </span>
            </p>
            {dirty() && !busy() ? (
              <Button unstyled type="button" class="ui-mrc__ghost" onClick={revert}>
                Revert
              </Button>
            ) : null}
            <Button
              unstyled
              type="button"
              ref={(element) => {
                deployEl = element;
              }}
              class="ui-mrc__deploy"
              aria-disabled={!dirty() || busy() ? "true" : "false"}
              onClick={() => void deploy()}
            >
              {busy() ? (
                <>
                  <SpinnerIcon />
                  Deploying
                </>
              ) : deployed() && !dirty() ? (
                <>
                  <CheckIcon />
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
