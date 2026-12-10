import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/fallback-chain/fallback-chain.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type FallbackStatus = "waiting" | "trying" | "failed" | "answered" | "skipped";

export interface ChainDetail {
  label: string;
  value: string;
}

export interface FallbackAttempt {
  id: string;
  /** The model's name, as the model card shows it. */
  model: string;
  provider?: string;
  /** Logo for the provider, used in the hover card instead of the model's. */
  providerLogo?: JSX.Element;
  region?: string;
  logo?: JSX.Element;
  status: FallbackStatus;
  startedAt?: number;
  /** Time the attempt took, once it is over. */
  duration?: number;
  /** Time allowed before the next model is tried. */
  timeout?: number;
  /** Cost in USD. */
  cost?: number;
  /** Why the attempt failed, e.g. "Rate limited · 429". */
  reason?: string;
  note?: string;
  details?: ChainDetail[];
}

export interface ChainEnd {
  name: string;
  logo?: JSX.Element;
  text?: string;
  details?: ChainDetail[];
}

export interface FallbackChainProps {
  attempts: FallbackAttempt[];
  title?: string;
  route?: string;
  request?: ChainEnd;
  response?: ChainEnd;
  now?: number;
  onRetry?: () => void;
  className?: string;
}

const STATUS_WORD: Record<FallbackStatus, string> = {
  waiting: "Waiting",
  trying: "Trying",
  failed: "Failed",
  answered: "Answered",
  skipped: "Not needed",
};

const ROW = 60;
const GAP = 10;
const LINK = 48;
const DEFAULT_TIMEOUT = 10_000;
const ACTIVE: Record<FallbackStatus, boolean> = {
  waiting: false,
  trying: true,
  failed: true,
  answered: true,
  skipped: false,
};

function statusOf(attempt: FallbackAttempt): FallbackStatus {
  return attempt.status in STATUS_WORD ? attempt.status : "waiting";
}

function isActive(status: FallbackStatus): boolean {
  return ACTIVE[status];
}

function toMs(value: unknown): number {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  return NaN;
}

function clockOf(ms: number): string {
  const t = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (t < 1000) return `${Math.round(t / 10) * 10}ms`;
  if (t < 60_000) return `${(t / 1000).toFixed(1)}s`;
  const seconds = Math.round(t / 1000);
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  }
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60).toLocaleString("en-US")}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function moneyOf(usd: number): string {
  const t = Math.max(0, Number.isFinite(usd) ? usd : 0);
  if (t === 0) return "$0";
  if (t < 1e-4) return "<$0.0001";
  if (t < 0.01) return `$${t.toFixed(4)}`;
  if (t < 1) return `$${t.toFixed(3)}`;
  return `$${t.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function timeoutOf(attempt: FallbackAttempt): number {
  return typeof attempt.timeout === "number" &&
    Number.isFinite(attempt.timeout) &&
    attempt.timeout > 0
    ? attempt.timeout
    : DEFAULT_TIMEOUT;
}

function initialsOf(model: string): string {
  const words = model.trim().split(/\s+/).filter(Boolean);
  const letters = words.filter((word) => /^\p{L}/u.test(word));
  return (letters.length ? letters : words)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}

function elapsedOf(attempt: FallbackAttempt, now: number): number {
  const status = statusOf(attempt);
  const value =
    status === "trying"
      ? now - toMs(attempt.startedAt)
      : status === "failed" || status === "answered"
        ? Number(attempt.duration)
        : 0;
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function costOf(attempt: FallbackAttempt): number {
  return typeof attempt.cost === "number" && Number.isFinite(attempt.cost)
    ? Math.max(0, attempt.cost)
    : 0;
}

const CLOCK = (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <circle cx="6" cy="6" r="4.6" stroke="currentColor" stroke-width="1.2" />
    <path d="M6 3.6V6l1.6 1" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
  </svg>
);

const FROM_ICON = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="3.5" cy="3.5" r="1.75" fill="currentColor" opacity="0.45" />
    <circle cx="12.5" cy="8" r="1.75" fill="currentColor" opacity="0.45" />
    <circle cx="3.5" cy="12.5" r="2.25" fill="currentColor" />
    <path
      d="M5.2 3.5h4.3a3 3 0 0 1 0 6H6.3a1.5 1.5 0 0 0 0 3"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      opacity="0.7"
    />
  </svg>
);

function ToIcon(props: { filled: boolean }): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11h-.5A1.5 1.5 0 0 1 3 9.5v-5Z"
        fill={props.filled ? "currentColor" : "none"}
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linejoin="round"
      />
      <path
        d="M5.75 6.25h4.5M5.75 8.25h2.75"
        stroke={props.filled ? "var(--ui-fbkc-card)" : "currentColor"}
        stroke-width="1.3"
        stroke-linecap="round"
      />
    </svg>
  );
}

/** A caller-supplied logo is one live node and may land in the chip and the hover card, so each slot gets a copy. */
function logoNode(node: JSX.Element | undefined): JSX.Element | undefined {
  return node instanceof Node ? (node.cloneNode(true) as unknown as JSX.Element) : node;
}

function Mark(props: { logo?: JSX.Element; model: string }): JSX.Element {
  const [failed, setFailed] = createSignal(false);
  const show = (): boolean => Boolean(props.logo) && !failed();
  let markEl: HTMLSpanElement | undefined;
  onSettled(() => {
    const element = markEl;
    if (!element) return undefined;
    const listener = (): void => {
      setFailed(() => true);
    };
    element.addEventListener("error", listener, true);
    return () => element.removeEventListener("error", listener, true);
  });
  return (
    <span
      class="ui-fbkc__mark"
      data-logo={show() ? "" : undefined}
      ref={(element) => {
        markEl = element;
      }}
    >
      {show() ? logoNode(props.logo) : initialsOf(props.model)}
    </span>
  );
}

function Light(props: { id: string; d: string; size: number; vertical?: boolean }): JSX.Element {
  const a = (): number => Math.min(props.size * 0.7, 120);
  const from = (): string => (props.vertical ? `0 ${-a()}` : `${-a()} 0`);
  const to = (): string => (props.vertical ? `0 ${props.size}` : `${props.size} 0`);
  const gradient = (): JSX.Element =>
    props.vertical ? (
      <linearGradient id={props.id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={a()}>
        <stop offset={0} style={{ "stop-color": "var(--ui-fbkc-accent)", "stop-opacity": 0 }} />
        <stop offset={0.5} style={{ "stop-color": "var(--ui-fbkc-accent)", "stop-opacity": 1 }} />
        <stop offset={1} style={{ "stop-color": "var(--ui-fbkc-accent)", "stop-opacity": 0 }} />
        <animateTransform
          attributeName="gradientTransform"
          type="translate"
          from={from()}
          to={to()}
          dur="1.4s"
          repeatCount="indefinite"
          calcMode="spline"
          keyTimes="0;1"
          keySplines="0.45 0 0.55 1"
        />
      </linearGradient>
    ) : (
      <linearGradient id={props.id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={a()} y2={0}>
        <stop offset={0} style={{ "stop-color": "var(--ui-fbkc-accent)", "stop-opacity": 0 }} />
        <stop offset={0.5} style={{ "stop-color": "var(--ui-fbkc-accent)", "stop-opacity": 1 }} />
        <stop offset={1} style={{ "stop-color": "var(--ui-fbkc-accent)", "stop-opacity": 0 }} />
        <animateTransform
          attributeName="gradientTransform"
          type="translate"
          from={from()}
          to={to()}
          dur="1.4s"
          repeatCount="indefinite"
          calcMode="spline"
          keyTimes="0;1"
          keySplines="0.45 0 0.55 1"
        />
      </linearGradient>
    );
  return (
    <>
      <defs>{gradient()}</defs>
      <path class="ui-fbkc__light" d={props.d} stroke={`url(#${props.id})`} />
    </>
  );
}

type Overall = "waiting" | "trying" | "answered" | "failed";

function fromPath(y: number, to: number): string {
  return `M0 ${y}C${LINK * 0.55} ${y} ${LINK * 0.45} ${to} ${LINK} ${to}`;
}

function treePath(y: number, x: number): string {
  return `M${x} 0V${Math.max(0, y - GAP)}Q${x} ${y} ${x + 10} ${y}H${x + 22}`;
}

export function FallbackChain(props: FallbackChainProps): JSX.Element {
  const uid = "fcc" + createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "");
  const attempts = createMemo<FallbackAttempt[]>(() =>
    (Array.isArray(props.attempts) ? props.attempts : []).filter(Boolean),
  );
  const count = (): number => attempts().length;
  const rows = (): number => Math.max(1, count());
  const height = (): number => rows() * ROW + (rows() - 1) * GAP;
  const middle = (): number => height() / 2;
  const centre = (index: number): number => index * (ROW + GAP) + ROW / 2;

  const anyTrying = (): boolean =>
    attempts().some(
      (attempt) => statusOf(attempt) === "trying" && Number.isFinite(toMs(attempt.startedAt)),
    );

  let modelsEl: HTMLOListElement | undefined;
  const [blocks, setBlocks] = createSignal(30);
  createEffect(
    () => count(),
    () => {
      const element = modelsEl?.querySelector<HTMLElement>(".ui-fbkc__blocks");
      if (!element) return undefined;
      const measure = (): void => {
        setBlocks(() => Math.max(8, Math.floor((element.clientWidth + 2) / 7)));
      };
      measure();
      if (typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    },
  );

  const clock = useNow(anyTrying, () => props.now, 100);

  const active = (): FallbackAttempt[] =>
    attempts().filter((attempt) => isActive(statusOf(attempt)));
  const tryingIndex = (): number =>
    attempts().findIndex((attempt) => statusOf(attempt) === "trying");
  const answeredIndex = (): number =>
    attempts().findIndex((attempt) => statusOf(attempt) === "answered");
  const failedIndexes = (): FallbackAttempt[] =>
    attempts().filter((attempt) => statusOf(attempt) === "failed");
  const allBroke = (): boolean =>
    count() > 0 &&
    attempts().every((attempt) => ["failed", "skipped"].includes(statusOf(attempt))) &&
    failedIndexes().length > 0;

  const attempted = (): number => active().length;
  const totalTime = (): number =>
    active().reduce((sum, attempt) => sum + elapsedOf(attempt, clock()), 0);
  const totalCost = (): number => active().reduce((sum, attempt) => sum + costOf(attempt), 0);

  const answeredAttempt = (): FallbackAttempt | undefined => {
    const index = answeredIndex();
    return index >= 0 ? attempts()[index] : undefined;
  };
  const overall = (): Overall =>
    answeredAttempt() !== undefined
      ? "answered"
      : allBroke()
        ? "failed"
        : tryingIndex() >= 0
          ? "trying"
          : "waiting";

  const attemptWord = (attempt: FallbackAttempt, index: number): string => {
    const status = statusOf(attempt);
    if (status === "trying") return "Trying…";
    if (status === "failed") return attempt.reason || "Failed";
    if (status === "answered") return attempt.note ? `Answered · ${attempt.note}` : "Answered";
    if (status === "skipped") return "Not needed";
    if (attempted() === active().length && index === attempted() && overall() === "trying") {
      return "Up next";
    }
    return "Waiting";
  };

  const state = (): JSX.Element =>
    overall() === "answered" ? (
      <>Answered</>
    ) : overall() === "failed" ? (
      <>No model answered</>
    ) : overall() === "trying" ? (
      <>
        Attempt <b>{tryingIndex() + 1}</b> of {count()}
      </>
    ) : (
      <>Waiting</>
    );

  const responseSub = (): string | undefined =>
    overall() === "answered"
      ? answeredAttempt()?.note || answeredAttempt()?.model
      : overall() === "failed"
        ? `${failedIndexes().length.toLocaleString("en-US")} failed`
        : "Waiting…";
  const responseDrawerSub = (): string =>
    overall() === "answered"
      ? `from ${answeredAttempt()?.model}`
      : overall() === "failed"
        ? "No model answered"
        : "Waiting for an answer";
  const responseBadge = (): string =>
    overall() === "answered" ? "Delivered" : overall() === "failed" ? "Failed" : "Pending";

  return (
    <div class={cn("ui-fbkc", props.className)}>
      <header class="ui-fbkc__bar">
        <span class="ui-fbkc__title" title={props.title === undefined ? "Request" : props.title}>
          {props.title === undefined ? "Request" : props.title}
        </span>
        <span class="ui-fbkc__summary" data-state={overall()} role="status">
          <span class="ui-fbkc__state">{state()}</span>
          <span class="ui-fbkc__total" aria-label="Time so far">
            {CLOCK}
            {clockOf(totalTime())}
          </span>
          <span class="ui-fbkc__total" aria-label="Cost so far">
            {moneyOf(totalCost())}
          </span>
        </span>
        {overall() === "failed" && props.onRetry ? (
          <Button unstyled class="ui-fbkc__btn" type="button" onClick={() => props.onRetry?.()}>
            Retry
          </Button>
        ) : null}
      </header>
      <div class="ui-fbkc__card">
        <div class="ui-fbkc__flow">
          <div
            class="ui-fbkc__node ui-fbkc__node--from ui-fbkc__hov"
            tabindex={0}
            aria-describedby={`${uid}-req`}
          >
            <span class="ui-fbkc__node-icon">{FROM_ICON}</span>
            <span class="ui-fbkc__node-text">
              <span class="ui-fbkc__node-title">Request</span>
              <Show when={props.route}>
                {(route) => (
                  <span class="ui-fbkc__node-sub" title={route()}>
                    {route()}
                  </span>
                )}
              </Show>
            </span>
            <span class="ui-fbkc__pop" id={`${uid}-req`} role="tooltip" data-place="start">
              <span class="ui-fbkc__pop-head">
                <span class="ui-fbkc__pop-logo">{props.request?.logo ?? FROM_ICON}</span>
                <span class="ui-fbkc__pop-who">
                  <span class="ui-fbkc__pop-title">{props.request?.name ?? "Request"}</span>
                  <Show when={props.route}>
                    {(route) => <span class="ui-fbkc__pop-sub">{route()}</span>}
                  </Show>
                </span>
              </span>
              <Show when={props.request?.text}>
                {(text) => (
                  <span class="ui-fbkc__pop-quote">
                    <span>{text()}</span>
                  </span>
                )}
              </Show>
              <span class="ui-fbkc__pop-rows">
                <For each={props.request?.details ?? []}>
                  {(detail) => (
                    <span class="ui-fbkc__pop-row">
                      <span class="ui-fbkc__pop-label">{detail.label}</span>
                      <span class="ui-fbkc__pop-value">{detail.value}</span>
                    </span>
                  )}
                </For>
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Tried so far</span>
                  <span class="ui-fbkc__pop-value">
                    {attempted().toLocaleString("en-US")} of {count().toLocaleString("en-US")}
                  </span>
                </span>
              </span>
            </span>
          </div>
          <svg
            class="ui-fbkc__links ui-fbkc__links--wide"
            width={LINK}
            height={height()}
            viewBox={`0 0 ${LINK} ${height()}`}
            aria-hidden="true"
          >
            <For each={attempts()} keyed={(attempt) => attempt.id}>
              {(attempt, index) => {
                const d = (): string => fromPath(middle(), centre(index()));
                return (
                  <>
                    <path
                      class="ui-fbkc__link"
                      data-status={statusOf(attempt())}
                      d={d()}
                      pathLength={1}
                    />
                    <Show when={statusOf(attempt()) === "trying"}>
                      <Light id={`${uid}-w${index()}`} d={d()} size={LINK} />
                    </Show>
                  </>
                );
              }}
            </For>
          </svg>
          <svg
            class="ui-fbkc__links ui-fbkc__links--tree"
            width="44"
            height={height()}
            viewBox={`0 0 44 ${height()}`}
            aria-hidden="true"
          >
            <For each={attempts()} keyed={(attempt) => attempt.id}>
              {(attempt, index) => {
                const d = (): string => treePath(centre(index()), 20);
                return (
                  <>
                    <path
                      class="ui-fbkc__link"
                      data-status={statusOf(attempt())}
                      d={d()}
                      pathLength={1}
                    />
                    <Show when={statusOf(attempt()) === "trying"}>
                      <Light id={`${uid}-t${index()}`} d={d()} size={height()} vertical />
                    </Show>
                  </>
                );
              }}
            </For>
          </svg>
          <ol
            ref={(element) => {
              modelsEl = element;
            }}
            class="ui-fbkc__models"
            aria-label="Models, in the order they're tried"
          >
            <Show when={count() === 0}>
              <li class="ui-fbkc__empty">No models in this chain</li>
            </Show>
            <For each={attempts()} keyed={(attempt) => attempt.id}>
              {(attempt, index) => {
                const status = (): FallbackStatus => statusOf(attempt());
                const active0 = (): boolean => isActive(status());
                const ratio = (): number =>
                  Math.min(1, elapsedOf(attempt(), clock()) / timeoutOf(attempt()));
                const on = (): number => Math.round(ratio() * blocks());
                return (
                  <li
                    class="ui-fbkc__model ui-fbkc__hov"
                    data-status={status()}
                    tabindex={0}
                    aria-describedby={`${uid}-m${index()}`}
                  >
                    <span class="ui-fbkc__logo">
                      <Mark logo={attempt().logo} model={attempt().model} />
                      <span class="ui-fbkc__n">{index() + 1}</span>
                    </span>
                    <span class="ui-fbkc__who">
                      <span class="ui-fbkc__top">
                        <span class="ui-fbkc__name" title={attempt().model}>
                          {attempt().model}
                        </span>
                        <Show when={attempt().provider}>
                          {(provider) => <span class="ui-fbkc__provider">{provider()}</span>}
                        </Show>
                      </span>
                      <span class="ui-fbkc__status" title={attemptWord(attempt(), index())}>
                        {attemptWord(attempt(), index())}
                      </span>
                    </span>
                    <span class="ui-fbkc__meta">
                      <span>{active0() ? clockOf(elapsedOf(attempt(), clock())) : "–"}</span>
                      <span>{active0() ? moneyOf(costOf(attempt())) : ""}</span>
                    </span>
                    <span class="ui-fbkc__blocks" aria-hidden="true">
                      <For each={Array.from({ length: blocks() }, (_, block) => block)}>
                        {(block) => (
                          <i
                            data-on={block < on() ? "" : undefined}
                            data-head={status() === "trying" && block === on() - 1 ? "" : undefined}
                          />
                        )}
                      </For>
                    </span>
                    <span
                      class="ui-fbkc__pop"
                      id={`${uid}-m${index()}`}
                      role="tooltip"
                      data-place={index() < rows() / 2 ? "below" : "above"}
                    >
                      <span class="ui-fbkc__pop-head">
                        <Show when={attempt().providerLogo ?? attempt().logo}>
                          {(logo) => <span class="ui-fbkc__pop-logo">{logoNode(logo())}</span>}
                        </Show>
                        <span class="ui-fbkc__pop-who">
                          <span class="ui-fbkc__pop-title">
                            {attempt().provider ?? attempt().model}
                          </span>
                          <Show when={attempt().region}>
                            {(region) => <span class="ui-fbkc__pop-sub">{region()}</span>}
                          </Show>
                        </span>
                        <span class="ui-fbkc__pop-badge" data-tone={status()}>
                          {STATUS_WORD[status()]}
                        </span>
                      </span>
                      <span class="ui-fbkc__pop-rows">
                        <span class="ui-fbkc__pop-row">
                          <span class="ui-fbkc__pop-label">Model</span>
                          <span class="ui-fbkc__pop-value">{attempt().model}</span>
                        </span>
                        <span class="ui-fbkc__pop-row">
                          <span class="ui-fbkc__pop-label">Time</span>
                          <span class="ui-fbkc__pop-value">
                            {active0()
                              ? `${clockOf(elapsedOf(attempt(), clock()))} of ${clockOf(timeoutOf(attempt()))}`
                              : `up to ${clockOf(timeoutOf(attempt()))}`}
                          </span>
                        </span>
                        <Show when={active0()}>
                          <span class="ui-fbkc__pop-row">
                            <span class="ui-fbkc__pop-label">Cost</span>
                            <span class="ui-fbkc__pop-value">{moneyOf(costOf(attempt()))}</span>
                          </span>
                        </Show>
                        <For each={(attempt().details ?? []).filter(Boolean)}>
                          {(detail) => (
                            <span class="ui-fbkc__pop-row">
                              <span class="ui-fbkc__pop-label">{detail.label}</span>
                              <span class="ui-fbkc__pop-value">{detail.value}</span>
                            </span>
                          )}
                        </For>
                        <Show when={status() === "failed"}>
                          <span class="ui-fbkc__pop-row">
                            <span class="ui-fbkc__pop-label">Why</span>
                            <span class="ui-fbkc__pop-value ui-fbkc__pop-err">
                              {attempt().reason || "Failed"}
                            </span>
                          </span>
                        </Show>
                      </span>
                    </span>
                  </li>
                );
              }}
            </For>
          </ol>
          <svg
            class="ui-fbkc__links ui-fbkc__links--wide"
            width={LINK}
            height={height()}
            viewBox={`0 0 ${LINK} ${height()}`}
            aria-hidden="true"
          >
            <For each={attempts()} keyed={(attempt) => attempt.id}>
              {(attempt, index) => (
                <path
                  class="ui-fbkc__link ui-fbkc__link--out"
                  data-status={index() === answeredIndex() ? "answered" : "idle"}
                  d={fromPath(centre(index()), middle())}
                  pathLength={1}
                />
              )}
            </For>
          </svg>
          <div
            class="ui-fbkc__node ui-fbkc__node--to ui-fbkc__hov"
            data-state={overall()}
            tabindex={0}
            aria-describedby={`${uid}-res`}
          >
            <span class="ui-fbkc__node-icon">
              <ToIcon filled={overall() === "answered"} />
            </span>
            <span class="ui-fbkc__node-text">
              <span class="ui-fbkc__node-title">
                {overall() === "failed" ? "No answer" : "Response"}
              </span>
              <span class="ui-fbkc__node-sub" title={responseSub()}>
                {responseSub()}
              </span>
            </span>
            <span class="ui-fbkc__pop" id={`${uid}-res`} role="tooltip" data-place="end">
              <span class="ui-fbkc__pop-head">
                <Show
                  when={props.response?.logo}
                  fallback={
                    <span class="ui-fbkc__pop-logo">
                      <ToIcon filled={overall() === "answered"} />
                    </span>
                  }
                >
                  {(logo) => <span class="ui-fbkc__pop-logo">{logo()}</span>}
                </Show>
                <span class="ui-fbkc__pop-who">
                  <span class="ui-fbkc__pop-title">{props.response?.name ?? "Response"}</span>
                  <span class="ui-fbkc__pop-sub">{responseDrawerSub()}</span>
                </span>
                <span
                  class="ui-fbkc__pop-badge"
                  data-tone={
                    overall() === "answered"
                      ? "answered"
                      : overall() === "failed"
                        ? "failed"
                        : "waiting"
                  }
                >
                  {responseBadge()}
                </span>
              </span>
              <Show when={overall() === "answered" ? props.response?.text : undefined}>
                {(text) => (
                  <span class="ui-fbkc__pop-quote">
                    <span>{text()}</span>
                  </span>
                )}
              </Show>
              <span class="ui-fbkc__pop-rows">
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Total time</span>
                  <span class="ui-fbkc__pop-value">{clockOf(totalTime())}</span>
                </span>
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Total cost</span>
                  <span class="ui-fbkc__pop-value">{moneyOf(totalCost())}</span>
                </span>
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Attempts</span>
                  <span class="ui-fbkc__pop-value">
                    {attempted().toLocaleString("en-US")} of {count().toLocaleString("en-US")}
                  </span>
                </span>
                <Show when={overall() === "answered"}>
                  <For each={props.response?.details ?? []}>
                    {(detail) => (
                      <span class="ui-fbkc__pop-row">
                        <span class="ui-fbkc__pop-label">{detail.label}</span>
                        <span class="ui-fbkc__pop-value">{detail.value}</span>
                      </span>
                    )}
                  </For>
                </Show>
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
