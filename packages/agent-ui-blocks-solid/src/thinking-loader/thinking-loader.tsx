/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import { For, Show, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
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

const defaultDoneLabel = (seconds: number): string => `Thought for ${secondsLabel(seconds)}`;

export function ThinkingLoader(props: ThinkingLoaderProps): JSX.Element {
  const labels = createMemo(() => {
    const source = props.phases;
    return Array.isArray(source) ? source.map((label) => label ?? "") : [];
  });
  const safe = createMemo(() => (labels().length > 0 ? labels() : DEFAULT_PHASES.slice(0, 1)));
  const step = createMemo(() => {
    const value = props.interval;
    return value !== undefined && Number.isFinite(value) && value > 0 ? Math.max(value, 200) : 2200;
  });
  const done = (): boolean => (props.done === undefined ? false : props.done);
  const loop = (): boolean => (props.loop === undefined ? false : props.loop);
  const size = (): "sm" | "md" => (props.size === undefined ? "md" : props.size);
  const variant = (): "pill" | "plain" => (props.variant === undefined ? "pill" : props.variant);
  const doneLabel = (): string | ((seconds: number) => string) =>
    props.doneLabel === undefined ? defaultDoneLabel : props.doneLabel;

  const [index, setIndex] = createSignal(0);
  const [startedAt, setStartedAt] = createSignal(Date.now());
  const [frozen, setFrozen] = createSignal<number | null>(null);
  const seconds = (): number => {
    const fixed = frozen();
    if (fixed !== null) return fixed;
    return Math.max(1, Math.round((Date.now() - startedAt()) / 1000));
  };

  // Freezing on done, restarting the clock when work resumes.
  createEffect(
    () => [done(), frozen(), startedAt()] as const,
    ([finished, fixed, began]) => {
      if (finished && fixed === null) {
        setFrozen(() => Math.max(1, Math.round((Date.now() - began) / 1000)));
      } else if (!finished && fixed !== null) {
        setFrozen(() => null);
        setStartedAt(Date.now());
        setIndex(() => 0);
      }
      return undefined;
    },
  );

  createEffect(
    () => [done(), props.phase, safe().length, step(), loop()] as const,
    ([finished, controlled, count, every, wrap]) => {
      if (finished || (controlled !== undefined && Number.isFinite(controlled)) || count < 2) {
        return undefined;
      }
      const timer = window.setInterval(() => {
        setIndex((current) => (current + 1 < count ? current + 1 : wrap ? 0 : current));
      }, every);
      return () => window.clearInterval(timer);
    },
  );

  const active = createMemo(() => {
    const controlled = props.phase;
    const base =
      controlled !== undefined && Number.isFinite(controlled) ? Math.floor(controlled) : index();
    return Math.min(Math.max(base, 0), Math.max(safe().length - 1, 0));
  });

  const doneText = createMemo(() => {
    const label = doneLabel();
    return typeof label === "function" ? label(seconds()) : label;
  });

  const text = createMemo(() => (done() ? doneText() : safe()[active()]) ?? "");

  const [current, setCurrent] = createSignal<RollState>(untrack(() => ({ key: 0, text: text() })));
  const [out, setOut] = createSignal<RollState | null>(null);

  createEffect(
    () => [text(), current()] as const,
    ([next, shown]) => {
      if (next !== shown.text) {
        setOut(shown);
        setCurrent({ key: shown.key + 1, text: next });
      }
      return undefined;
    },
  );

  let pill: HTMLSpanElement | undefined;
  let textBox: HTMLSpanElement | undefined;
  let label: HTMLSpanElement | undefined;
  let started = false;

  // The text box glides to the incoming label's width, or cuts to what fits the row.
  const measure = (): void => {
    const pillNode = pill;
    const box = textBox;
    const labelNode = label;
    if (!pillNode || !box || !labelNode) return;
    const natural = labelNode.scrollWidth + 1;
    const parent = pillNode.parentElement;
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
      ? Math.floor(contentWidth - (pillNode.offsetWidth - box.offsetWidth))
      : natural;
    box.style.width = saved.width;
    box.getBoundingClientRect();
    box.style.transition = saved.transition;
    const cut = available > 0 && natural > available;
    pillNode.toggleAttribute("data-cut", cut);
    box.style.width = `${cut ? available : natural}px`;
  };

  createEffect(
    () => [current().key] as const,
    () => {
      const box = textBox;
      if (!box) return undefined;
      if (!started) box.style.transition = "none";
      measure();
      if (!started) {
        box.getBoundingClientRect();
        box.style.transition = "";
        started = true;
      }
      return undefined;
    },
  );

  onSettled(() => {
    const parent = pill?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measure());
    observer.observe(parent);
    return () => observer.disconnect();
  });

  return (
    <span
      ref={(node) => {
        pill = node;
      }}
      class={cn("ui-tlc", props.className)}
      data-size={size()}
      data-variant={variant()}
      data-done={done() ? "true" : undefined}
      role="status"
      aria-live="polite"
    >
      <span class="ui-tlc__icon" aria-hidden="true">
        <svg class="ui-tlc__spinner" viewBox="0 0 16 16">
          <For each={RAYS}>
            {(ray) => (
              <line
                x1="8"
                y1="1.75"
                x2="8"
                y2="4.75"
                transform={`rotate(${ray * 45} 8 8)`}
                style={{ "animation-delay": `${(ray - 8) * 100}ms` }}
              />
            )}
          </For>
        </svg>
        <svg class="ui-tlc__check" viewBox="0 0 16 16">
          <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength={1} />
        </svg>
      </span>
      <span
        ref={(node) => {
          textBox = node;
        }}
        class="ui-tlc__text"
      >
        <Show when={out()} keyed>
          {(entry) => (
            <span
              class="ui-tlc__label ui-tlc__label--out"
              aria-hidden="true"
              dir="auto"
              onAnimationEnd={() => setOut(null)}
            >
              {entry.text}
            </span>
          )}
        </Show>
        <Show when={current()} keyed>
          {(entry) => (
            <span
              ref={(node) => {
                label = node;
              }}
              class={cn(
                "ui-tlc__label",
                entry.key > 0 && "ui-tlc__label--in",
                !done() && "ui-tlc__shine",
              )}
              data-text={entry.text}
              title={entry.text}
              dir="auto"
            >
              {entry.text}
            </span>
          )}
        </Show>
      </span>
    </span>
  );
}
