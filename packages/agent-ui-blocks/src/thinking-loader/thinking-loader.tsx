"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/thinking-loader/thinking-loader.css";

export interface ThinkingLoaderProps {
  /** Labels the pill rolls through while it works */
  phases?: string[];
  /** How long each label stays, in ms (floored at 200) */
  interval?: number;
  /** Controlled phase index – freezes the roll */
  phase?: number;
  /** Wraps around instead of stopping at the last label */
  loop?: boolean;
  /** The work finished: spinner swaps for a check and the label settles */
  done?: boolean;
  /** The settled label – a string or a function of the seconds spent */
  doneLabel?: string | ((seconds: number) => string);
  size?: "sm" | "md";
  variant?: "pill" | "plain";
  className?: string;
}

const DEFAULT_PHASES = ["Thinking", "Searching the web", "Reading sources", "Writing response"];
const RAYS = Array.from({ length: 8 }, (_, index) => index);

function secondsLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

interface RollState {
  key: number;
  text: string;
}

export function ThinkingLoader({
  phases = DEFAULT_PHASES,
  interval = 2200,
  phase,
  loop = false,
  done = false,
  doneLabel = (seconds) => `Thought for ${secondsLabel(seconds)}`,
  size = "md",
  variant = "pill",
  className,
}: ThinkingLoaderProps): ReactNode {
  const labels = Array.isArray(phases) ? phases.map((label) => String(label ?? "")) : [];
  const safe = labels.length ? labels : DEFAULT_PHASES.slice(0, 1);
  const step = Number.isFinite(interval) && interval > 0 ? Math.max(interval, 200) : 2200;
  const [index, setIndex] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [frozen, setFrozen] = useState<number | null>(null);
  const seconds = frozen ?? Math.max(1, Math.round((Date.now() - startedAt) / 1000));
  // Render-phase sync: freezing on done, restarting the clock when work resumes.
  if (done && frozen === null) setFrozen(seconds);
  if (!done && frozen !== null) {
    setFrozen(null);
    setStartedAt(Date.now());
    setIndex(0);
  }

  useEffect(() => {
    if (done || (phase !== undefined && Number.isFinite(phase)) || safe.length < 2)
      return undefined;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1 < safe.length ? current + 1 : loop ? 0 : current));
    }, step);
    return () => window.clearInterval(timer);
  }, [done, phase, safe.length, step, loop]);

  const active = Math.min(
    Math.max(phase !== undefined && Number.isFinite(phase) ? Math.floor(phase) : index, 0),
    Math.max(safe.length - 1, 0),
  );
  const text = String(
    (done ? (typeof doneLabel === "function" ? doneLabel(seconds) : doneLabel) : safe[active]) ??
      "",
  );
  const [current, setCurrent] = useState<RollState>({ key: 0, text });
  const [out, setOut] = useState<RollState | null>(null);
  if (text !== current.text) {
    setOut(current);
    setCurrent({ key: current.key + 1, text });
  }

  const pillRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const started = useRef(false);
  const measureRef = useRef<() => void>(() => {});

  // The text box glides to the incoming label's width, or cuts to what fits the row.
  // react-doctor-disable-next-line no-ref-current-in-render -- the measure closure reads the latest labels and width on every render, on every render.
  measureRef.current = () => {
    const pill = pillRef.current;
    const box = textRef.current;
    const label = labelRef.current;
    if (!pill || !box || !label) return;
    const natural = label.scrollWidth + 1;
    const parent = pill.parentElement;
    const saved = { width: box.style.width, transition: box.style.transition };
    box.style.transition = "none";
    box.style.width = `${natural}px`;
    const style = parent ? getComputedStyle(parent) : null;
    const contentWidth =
      parent && style
        ? parent.clientWidth -
          Number.parseFloat(style.paddingLeft) -
          Number.parseFloat(style.paddingRight)
        : 0;
    const available = parent
      ? Math.floor(contentWidth - (pill.offsetWidth - box.offsetWidth))
      : natural;
    box.style.width = saved.width;
    box.getBoundingClientRect();
    box.style.transition = saved.transition;
    const cut = available > 0 && natural > available;
    pill.toggleAttribute("data-cut", cut);
    box.style.width = `${cut ? available : natural}px`;
  };

  useLayoutEffect(() => {
    const box = textRef.current;
    if (!box) return;
    if (!started.current) box.style.transition = "none";
    measureRef.current();
    if (!started.current) {
      box.getBoundingClientRect();
      box.style.transition = "";
      started.current = true;
    }
  }, [current.key]);

  useEffect(() => {
    const parent = pillRef.current?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measureRef.current());
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      ref={pillRef}
      className={cn("ui-tlc", className)}
      data-size={size}
      data-variant={variant}
      data-done={done || undefined}
      role="status"
      aria-live="polite"
    >
      <span className="ui-tlc__icon" aria-hidden="true">
        <svg className="ui-tlc__spinner" viewBox="0 0 16 16">
          {RAYS.map((ray) => (
            <line
              x1="8"
              y1="1.75"
              x2="8"
              y2="4.75"
              transform={`rotate(${ray * 45} 8 8)`}
              style={{ animationDelay: `${(ray - 8) * 100}ms` }}
              key={ray}
            />
          ))}
        </svg>
        <svg className="ui-tlc__check" viewBox="0 0 16 16">
          <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength={1} />
        </svg>
      </span>
      <span ref={textRef} className="ui-tlc__text">
        {out ? (
          <span
            className="ui-tlc__label ui-tlc__label--out"
            aria-hidden="true"
            dir="auto"
            onAnimationEnd={() => setOut(null)}
            key={out.key}
          >
            {out.text}
          </span>
        ) : null}
        <span
          ref={labelRef}
          className={cn(
            "ui-tlc__label",
            current.key > 0 && "ui-tlc__label--in",
            !done && "ui-tlc__shine",
          )}
          data-text={current.text}
          title={current.text}
          dir="auto"
          key={current.key}
        >
          {current.text}
        </span>
      </span>
    </span>
  );
}
