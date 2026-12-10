"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/fallback-chain/fallback-chain.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  providerLogo?: ReactNode;
  region?: string;
  logo?: ReactNode;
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
  logo?: ReactNode;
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
    <circle cx="6" cy="6" r="4.6" stroke="currentColor" strokeWidth="1.2" />
    <path d="M6 3.6V6l1.6 1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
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
      strokeWidth="1.3"
      strokeLinecap="round"
      opacity="0.7"
    />
  </svg>
);

function ToIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11h-.5A1.5 1.5 0 0 1 3 9.5v-5Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M5.75 6.25h4.5M5.75 8.25h2.75"
        stroke={filled ? "var(--ui-fbkc-card)" : "currentColor"}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Mark({ logo, model }: { logo?: ReactNode; model: string }) {
  const [failed, setFailed] = useState(false);
  const show = Boolean(logo) && !failed;
  return (
    <span
      className="ui-fbkc__mark"
      data-logo={show ? "" : undefined}
      onErrorCapture={() => setFailed(true)}
    >
      {show ? logo : initialsOf(model)}
    </span>
  );
}

function Light({
  id,
  d,
  size,
  vertical,
}: {
  id: string;
  d: string;
  size: number;
  vertical?: boolean;
}) {
  const a = Math.min(size * 0.7, 120);
  const from = vertical ? `0 ${-a}` : `${-a} 0`;
  const to = vertical ? `0 ${size}` : `${size} 0`;
  return (
    <>
      <defs>
        {vertical ? (
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={a}>
            <stop offset={0} style={{ stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 }} />
            <stop offset={0.5} style={{ stopColor: "var(--ui-fbkc-accent)", stopOpacity: 1 }} />
            <stop offset={1} style={{ stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 }} />
            <animateTransform
              attributeName="gradientTransform"
              type="translate"
              from={from}
              to={to}
              dur="1.4s"
              repeatCount="indefinite"
              calcMode="spline"
              keyTimes="0;1"
              keySplines="0.45 0 0.55 1"
            />
          </linearGradient>
        ) : (
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={a} y2={0}>
            <stop offset={0} style={{ stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 }} />
            <stop offset={0.5} style={{ stopColor: "var(--ui-fbkc-accent)", stopOpacity: 1 }} />
            <stop offset={1} style={{ stopColor: "var(--ui-fbkc-accent)", stopOpacity: 0 }} />
            <animateTransform
              attributeName="gradientTransform"
              type="translate"
              from={from}
              to={to}
              dur="1.4s"
              repeatCount="indefinite"
              calcMode="spline"
              keyTimes="0;1"
              keySplines="0.45 0 0.55 1"
            />
          </linearGradient>
        )}
      </defs>
      <path className="ui-fbkc__light" d={d} stroke={`url(#${id})`} />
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

export function FallbackChain({
  attempts: input,
  title = "Request",
  route,
  request,
  response,
  now,
  onRetry,
  className,
}: FallbackChainProps) {
  const uid = "fcc" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const attempts = (Array.isArray(input) ? input : []).filter(Boolean);
  const count = attempts.length;
  const rows = Math.max(1, count);
  const height = rows * ROW + (rows - 1) * GAP;
  const middle = height / 2;
  const centre = (index: number) => index * (ROW + GAP) + ROW / 2;

  const anyTrying = attempts.some(
    (attempt) => statusOf(attempt) === "trying" && Number.isFinite(toMs(attempt.startedAt)),
  );

  const modelsRef = useRef<HTMLOListElement | null>(null);
  const [blocks, setBlocks] = useState(30);
  useLayoutEffect(() => {
    const element = modelsRef.current?.querySelector(".ui-fbkc__blocks");
    if (!element) return undefined;
    const measure = () => setBlocks(Math.max(8, Math.floor((element.clientWidth + 2) / 7)));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
    // Re-measure when the model list changes size: the blocks element belongs to the first row.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [attempts.length]);

  const [clockTick, setClockTick] = useState(() => Date.now());
  useEffect(() => {
    if (now !== undefined || !anyTrying) return undefined;
    const id = window.setInterval(() => setClockTick(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [now, anyTrying]);

  const clock = now ?? clockTick;

  const active = attempts.filter((attempt) => isActive(statusOf(attempt)));
  const tryingIndex = attempts.findIndex((attempt) => statusOf(attempt) === "trying");
  const answeredIndex = attempts.findIndex((attempt) => statusOf(attempt) === "answered");
  const failedIndexes = attempts.filter((attempt) => statusOf(attempt) === "failed");
  const allBroke =
    count > 0 &&
    attempts.every((attempt) => ["failed", "skipped"].includes(statusOf(attempt))) &&
    failedIndexes.length > 0;

  const attempted = active.length;
  const totalTime = active.reduce((sum, attempt) => sum + elapsedOf(attempt, clock), 0);
  const totalCost = active.reduce((sum, attempt) => sum + costOf(attempt), 0);

  const answeredAttempt = answeredIndex >= 0 ? attempts[answeredIndex] : undefined;
  const overall: Overall =
    answeredAttempt !== undefined
      ? "answered"
      : allBroke
        ? "failed"
        : tryingIndex >= 0
          ? "trying"
          : "waiting";

  const attemptWord = (attempt: FallbackAttempt, index: number): string => {
    const status = statusOf(attempt);
    if (status === "trying") return "Trying…";
    if (status === "failed") return attempt.reason || "Failed";
    if (status === "answered") return attempt.note ? `Answered · ${attempt.note}` : "Answered";
    if (status === "skipped") return "Not needed";
    if (attempted === active.length && index === attempted && overall === "trying") {
      return "Up next";
    }
    return "Waiting";
  };

  const state =
    overall === "answered" ? (
      <>Answered</>
    ) : overall === "failed" ? (
      <>No model answered</>
    ) : overall === "trying" ? (
      <>
        Attempt <b>{tryingIndex + 1}</b> of {count}
      </>
    ) : (
      <>Waiting</>
    );

  const responseSub =
    overall === "answered"
      ? answeredAttempt?.note || answeredAttempt?.model
      : overall === "failed"
        ? `${failedIndexes.length.toLocaleString("en-US")} failed`
        : "Waiting…";
  const responseDrawerSub =
    overall === "answered"
      ? `from ${answeredAttempt?.model}`
      : overall === "failed"
        ? "No model answered"
        : "Waiting for an answer";
  const responseBadge =
    overall === "answered" ? "Delivered" : overall === "failed" ? "Failed" : "Pending";

  return (
    <div className={cn("ui-fbkc", className)}>
      <header className="ui-fbkc__bar">
        <span className="ui-fbkc__title" title={title}>
          {title}
        </span>
        <span className="ui-fbkc__summary" data-state={overall} role="status">
          <span className="ui-fbkc__state">{state}</span>
          <span className="ui-fbkc__total" aria-label="Time so far">
            {CLOCK}
            {clockOf(totalTime)}
          </span>
          <span className="ui-fbkc__total" aria-label="Cost so far">
            {moneyOf(totalCost)}
          </span>
        </span>
        {overall === "failed" && onRetry ? (
          <Button unstyled className="ui-fbkc__btn" type="button" onClick={onRetry}>
            Retry
          </Button>
        ) : null}
      </header>
      <div className="ui-fbkc__card">
        <div className="ui-fbkc__flow">
          <div
            className="ui-fbkc__node ui-fbkc__node--from ui-fbkc__hov"
            tabIndex={0}
            aria-describedby={`${uid}-req`}
          >
            <span className="ui-fbkc__node-icon">{FROM_ICON}</span>
            <span className="ui-fbkc__node-text">
              <span className="ui-fbkc__node-title">Request</span>
              {route ? (
                <span className="ui-fbkc__node-sub" title={route}>
                  {route}
                </span>
              ) : null}
            </span>
            <span className="ui-fbkc__pop" id={`${uid}-req`} role="tooltip" data-place="start">
              <span className="ui-fbkc__pop-head">
                <span className="ui-fbkc__pop-logo">{request?.logo ?? FROM_ICON}</span>
                <span className="ui-fbkc__pop-who">
                  <span className="ui-fbkc__pop-title">{request?.name ?? "Request"}</span>
                  {route ? <span className="ui-fbkc__pop-sub">{route}</span> : null}
                </span>
              </span>
              {request?.text ? (
                <span className="ui-fbkc__pop-quote">
                  <span>{request.text}</span>
                </span>
              ) : null}
              <span className="ui-fbkc__pop-rows">
                {(request?.details ?? []).map((detail) => (
                  <span className="ui-fbkc__pop-row" key={detail.label}>
                    <span className="ui-fbkc__pop-label">{detail.label}</span>
                    <span className="ui-fbkc__pop-value">{detail.value}</span>
                  </span>
                ))}
                <span className="ui-fbkc__pop-row">
                  <span className="ui-fbkc__pop-label">Tried so far</span>
                  <span className="ui-fbkc__pop-value">
                    {attempted.toLocaleString("en-US")} of {count.toLocaleString("en-US")}
                  </span>
                </span>
              </span>
            </span>
          </div>
          <svg
            className="ui-fbkc__links ui-fbkc__links--wide"
            width={LINK}
            height={height}
            viewBox={`0 0 ${LINK} ${height}`}
            aria-hidden="true"
          >
            {attempts.map((attempt, index) => {
              const status = statusOf(attempt);
              const d = fromPath(middle, centre(index));
              return (
                <g key={attempt.id}>
                  <path className="ui-fbkc__link" data-status={status} d={d} pathLength={1} />
                  {status === "trying" ? <Light id={`${uid}-w${index}`} d={d} size={LINK} /> : null}
                </g>
              );
            })}
          </svg>
          <svg
            className="ui-fbkc__links ui-fbkc__links--tree"
            width="44"
            height={height}
            viewBox={`0 0 44 ${height}`}
            aria-hidden="true"
          >
            {attempts.map((attempt, index) => {
              const status = statusOf(attempt);
              const d = treePath(centre(index), 20);
              return (
                <g key={attempt.id}>
                  <path className="ui-fbkc__link" data-status={status} d={d} pathLength={1} />
                  {status === "trying" ? (
                    <Light id={`${uid}-t${index}`} d={d} size={height} vertical />
                  ) : null}
                </g>
              );
            })}
          </svg>
          <ol
            ref={modelsRef}
            className="ui-fbkc__models"
            aria-label="Models, in the order they're tried"
          >
            {count === 0 ? (
              <li className="ui-fbkc__empty">No models in this chain</li>
            ) : (
              attempts.map((attempt, index) => {
                const status = statusOf(attempt);
                const active0 = isActive(status);
                const ratio = Math.min(1, elapsedOf(attempt, clock) / timeoutOf(attempt));
                const on = Math.round(ratio * blocks);
                const place = index < rows / 2 ? "below" : "above";
                return (
                  <li
                    key={attempt.id}
                    className="ui-fbkc__model ui-fbkc__hov"
                    data-status={status}
                    tabIndex={0}
                    aria-describedby={`${uid}-m${index}`}
                  >
                    <span className="ui-fbkc__logo">
                      <Mark logo={attempt.logo} model={attempt.model} />
                      <span className="ui-fbkc__n">{index + 1}</span>
                    </span>
                    <span className="ui-fbkc__who">
                      <span className="ui-fbkc__top">
                        <span className="ui-fbkc__name" title={attempt.model}>
                          {attempt.model}
                        </span>
                        {attempt.provider ? (
                          <span className="ui-fbkc__provider">{attempt.provider}</span>
                        ) : null}
                      </span>
                      <span className="ui-fbkc__status" title={attemptWord(attempt, index)}>
                        {attemptWord(attempt, index)}
                      </span>
                    </span>
                    <span className="ui-fbkc__meta">
                      <span>{active0 ? clockOf(elapsedOf(attempt, clock)) : "–"}</span>
                      <span>{active0 ? moneyOf(costOf(attempt)) : ""}</span>
                    </span>
                    <span className="ui-fbkc__blocks" aria-hidden="true">
                      {Array.from({ length: blocks }, (_, block) => (
                        <i
                          key={block}
                          data-on={block < on ? "" : undefined}
                          data-head={status === "trying" && block === on - 1 ? "" : undefined}
                        />
                      ))}
                    </span>
                    <span
                      className="ui-fbkc__pop"
                      id={`${uid}-m${index}`}
                      role="tooltip"
                      data-place={place}
                    >
                      <span className="ui-fbkc__pop-head">
                        {(attempt.providerLogo ?? attempt.logo) ? (
                          <span className="ui-fbkc__pop-logo">
                            {attempt.providerLogo ?? attempt.logo}
                          </span>
                        ) : null}
                        <span className="ui-fbkc__pop-who">
                          <span className="ui-fbkc__pop-title">
                            {attempt.provider ?? attempt.model}
                          </span>
                          {attempt.region ? (
                            <span className="ui-fbkc__pop-sub">{attempt.region}</span>
                          ) : null}
                        </span>
                        <span className="ui-fbkc__pop-badge" data-tone={status}>
                          {STATUS_WORD[status]}
                        </span>
                      </span>
                      <span className="ui-fbkc__pop-rows">
                        <span className="ui-fbkc__pop-row">
                          <span className="ui-fbkc__pop-label">Model</span>
                          <span className="ui-fbkc__pop-value">{attempt.model}</span>
                        </span>
                        <span className="ui-fbkc__pop-row">
                          <span className="ui-fbkc__pop-label">Time</span>
                          <span className="ui-fbkc__pop-value">
                            {active0
                              ? `${clockOf(elapsedOf(attempt, clock))} of ${clockOf(timeoutOf(attempt))}`
                              : `up to ${clockOf(timeoutOf(attempt))}`}
                          </span>
                        </span>
                        {active0 ? (
                          <span className="ui-fbkc__pop-row">
                            <span className="ui-fbkc__pop-label">Cost</span>
                            <span className="ui-fbkc__pop-value">{moneyOf(costOf(attempt))}</span>
                          </span>
                        ) : null}
                        {(attempt.details ?? []).filter(Boolean).map((detail) => (
                          <span className="ui-fbkc__pop-row" key={detail.label}>
                            <span className="ui-fbkc__pop-label">{detail.label}</span>
                            <span className="ui-fbkc__pop-value">{detail.value}</span>
                          </span>
                        ))}
                        {status === "failed" ? (
                          <span className="ui-fbkc__pop-row">
                            <span className="ui-fbkc__pop-label">Why</span>
                            <span className="ui-fbkc__pop-value ui-fbkc__pop-err">
                              {attempt.reason || "Failed"}
                            </span>
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </li>
                );
              })
            )}
          </ol>
          <svg
            className="ui-fbkc__links ui-fbkc__links--wide"
            width={LINK}
            height={height}
            viewBox={`0 0 ${LINK} ${height}`}
            aria-hidden="true"
          >
            {attempts.map((attempt, index) => (
              <path
                key={attempt.id}
                className="ui-fbkc__link ui-fbkc__link--out"
                data-status={index === answeredIndex ? "answered" : "idle"}
                d={fromPath(centre(index), middle)}
                pathLength={1}
              />
            ))}
          </svg>
          <div
            className="ui-fbkc__node ui-fbkc__node--to ui-fbkc__hov"
            data-state={overall}
            tabIndex={0}
            aria-describedby={`${uid}-res`}
          >
            <span className="ui-fbkc__node-icon">
              <ToIcon filled={overall === "answered"} />
            </span>
            <span className="ui-fbkc__node-text">
              <span className="ui-fbkc__node-title">
                {overall === "failed" ? "No answer" : "Response"}
              </span>
              <span className="ui-fbkc__node-sub" title={responseSub}>
                {responseSub}
              </span>
            </span>
            <span className="ui-fbkc__pop" id={`${uid}-res`} role="tooltip" data-place="end">
              <span className="ui-fbkc__pop-head">
                {response?.logo ? (
                  <span className="ui-fbkc__pop-logo">{response.logo}</span>
                ) : (
                  <span className="ui-fbkc__pop-logo">
                    <ToIcon filled={overall === "answered"} />
                  </span>
                )}
                <span className="ui-fbkc__pop-who">
                  <span className="ui-fbkc__pop-title">{response?.name ?? "Response"}</span>
                  <span className="ui-fbkc__pop-sub">{responseDrawerSub}</span>
                </span>
                <span
                  className="ui-fbkc__pop-badge"
                  data-tone={
                    overall === "answered"
                      ? "answered"
                      : overall === "failed"
                        ? "failed"
                        : "waiting"
                  }
                >
                  {responseBadge}
                </span>
              </span>
              {overall === "answered" && response?.text ? (
                <span className="ui-fbkc__pop-quote">
                  <span>{response.text}</span>
                </span>
              ) : null}
              <span className="ui-fbkc__pop-rows">
                <span className="ui-fbkc__pop-row">
                  <span className="ui-fbkc__pop-label">Total time</span>
                  <span className="ui-fbkc__pop-value">{clockOf(totalTime)}</span>
                </span>
                <span className="ui-fbkc__pop-row">
                  <span className="ui-fbkc__pop-label">Total cost</span>
                  <span className="ui-fbkc__pop-value">{moneyOf(totalCost)}</span>
                </span>
                <span className="ui-fbkc__pop-row">
                  <span className="ui-fbkc__pop-label">Attempts</span>
                  <span className="ui-fbkc__pop-value">
                    {attempted.toLocaleString("en-US")} of {count.toLocaleString("en-US")}
                  </span>
                </span>
                {overall === "answered"
                  ? (response?.details ?? []).map((detail) => (
                      <span className="ui-fbkc__pop-row" key={detail.label}>
                        <span className="ui-fbkc__pop-label">{detail.label}</span>
                        <span className="ui-fbkc__pop-value">{detail.value}</span>
                      </span>
                    ))
                  : null}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
