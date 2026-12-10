/* oxlint-disable typescript/no-unsafe-type-assertion jsx-a11y/interactive-supports-focus jsx-a11y/click-events-have-key-events */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  untrack,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/model-picker/model-picker.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface PickerModel {
  id: string;
  name: string;
  description?: string;
  /** A rendered avatar; the name's first glyph is used without one */
  icon?: JSX.Element;
  /** 0–5, shown as the three meters in the menu */
  speed?: number;
  quality?: number;
  cost?: number;
  /** Typical time to the first token, in ms */
  latencyMs?: number;
  /** Dollars per million tokens */
  pricePerM?: number;
}

export type PickerEffort = "low" | "medium" | "high";

export interface ModelPickerProps {
  models: PickerModel[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  thinking?: boolean;
  defaultThinking?: boolean;
  onThinkingChange?: (on: boolean) => void;
  webSearch?: boolean;
  defaultWebSearch?: boolean;
  onWebSearchChange?: (on: boolean) => void;
  effort?: PickerEffort;
  defaultEffort?: PickerEffort;
  onEffortChange?: (effort: PickerEffort) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  side?: "bottom" | "top";
  className?: string;
}

interface Numbers {
  latency: number;
  price: number;
}

const EFFORTS: Array<{ id: PickerEffort; label: string }> = [
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
];

const EFFORT_MULT: Record<PickerEffort, number> = { low: 1.6, medium: 2.5, high: 4 };

const METERS = [
  { key: "speed" as const, label: "Speed" },
  { key: "quality" as const, label: "Quality" },
  { key: "cost" as const, label: "Cost" },
];

const easeOutQuart = (t: number): number => 1 - (1 - t) ** 4;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const clamp5 = (value: number | undefined): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(5, Math.round(value as number))) : 0;

const pad2 = (value: number): string => String(value).padStart(2, "0");

function latencyLabel(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${pad2(Math.floor(seconds % 60))}s`;
  return `${Math.floor(minutes / 60)}h ${pad2(minutes % 60)}m`;
}

function priceLabel(value: number, exact: number): string {
  if (exact > 0 && exact < 0.01) return "<$0.01";
  const digits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

const finite = (value: number | undefined): number | undefined =>
  value !== undefined && Number.isFinite(value) ? value : undefined;

const initialOf = (name: string): string => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase();

/** Tweens a record of numbers whenever its keys change. */
function useAnimatedNumbers(target: Accessor<Numbers>, duration: number): Accessor<Numbers> {
  const start = untrack(target);
  const [value, setValue] = createSignal<Numbers>(start);
  let current = start;
  createEffect(
    () => [target().latency, target().price] as const,
    ([latency, price]) => {
      const goal: Numbers = { latency, price };
      const from = { ...current };
      if (reducedMotion() || (from.latency === goal.latency && from.price === goal.price)) {
        current = goal;
        setValue(() => goal);
        return undefined;
      }
      const startedAt = performance.now();
      let frame = 0;
      const tick = (now: number): void => {
        const t = Math.min(1, (now - startedAt) / duration);
        const eased = easeOutQuart(t);
        const next: Numbers = {
          latency: from.latency + (goal.latency - from.latency) * eased,
          price: from.price + (goal.price - from.price) * eased,
        };
        current = next;
        setValue(() => next);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    },
  );
  return value;
}

interface SwapProps {
  id: string;
  children: JSX.Element;
}

function Swap(props: SwapProps): JSX.Element {
  const [out, setOut] = createSignal<{ id: string; node: JSX.Element } | null>(null);
  // A text child is a value, so it is kept as text and only DOM children are cloned.
  const snapshotOf = (node: JSX.Element): JSX.Element => {
    if (Array.isArray(node)) return node.map((entry) => snapshotOf(entry)) as JSX.Element;
    return typeof Node !== "undefined" && node instanceof Node
      ? (node.cloneNode(true) as unknown as JSX.Element)
      : node;
  };
  let last: { id: string; node: JSX.Element } | null = null;
  createEffect(
    () => ({ id: props.id, node: props.children }),
    (next) => {
      if (last !== null && last.id !== next.id) {
        setOut(() => ({ id: last!.id, node: snapshotOf(last!.node) }));
      }
      last = next;
      return undefined;
    },
  );
  createEffect(
    () => out(),
    (previous) => {
      if (!previous) return undefined;
      const timer = window.setTimeout(() => setOut(() => null), 260);
      return () => window.clearTimeout(timer);
    },
  );
  return (
    <span class="ui-mdpc__swap">
      <Show when={out()} keyed>
        {(previous) => (
          <span class="ui-mdpc__swap-item" data-out="" aria-hidden="true">
            {previous.node}
          </span>
        )}
      </Show>
      <Show when={props.id} keyed>
        {(_id) => (
          <span class="ui-mdpc__swap-item" dir="auto">
            {props.children}
          </span>
        )}
      </Show>
    </span>
  );
}

const STROKE = {
  stroke: "currentColor",
  "stroke-width": 1.2,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
} as const;

const Chevron = (): JSX.Element => (
  <svg
    class="ui-mdpc__chevron"
    width="14"
    height="14"
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
  >
    <path d="m3 4.5 3 3 3-3" {...STROKE} />
  </svg>
);

const Check = (): JSX.Element => (
  <svg
    class="ui-mdpc__check"
    width="16"
    height="16"
    viewBox="0 0 14 14"
    fill="none"
    aria-hidden="true"
  >
    <path d="m3.4 7.3 2.4 2.4 4.8-5.2" {...STROKE} stroke-width={1.3} />
  </svg>
);

const Bulb = (): JSX.Element => (
  <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path
      d="M5.3 10.6h3.4M5.8 12.3h2.4M7 1.7a3.9 3.9 0 0 0-2.3 7c.4.3.6.7.6 1.1v.1h3.4v-.1c0-.4.2-.8.6-1.1A3.9 3.9 0 0 0 7 1.7Z"
      {...STROKE}
    />
  </svg>
);

const Globe = (): JSX.Element => (
  <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <circle cx="7" cy="7" r="5.3" {...STROKE} />
    <path
      d="M1.9 7h10.2M7 1.7c1.4 1.5 2 3.3 2 5.3s-.6 3.8-2 5.3c-1.4-1.5-2-3.3-2-5.3s.6-3.8 2-5.3Z"
      {...STROKE}
    />
  </svg>
);

/** A passed icon is one live node: clone it wherever it is inserted, like React does. */
function copyOf(node: JSX.Element | undefined): JSX.Element | undefined {
  return node instanceof Node ? node.cloneNode(true) : node;
}

function Glyph(props: { model: PickerModel }): JSX.Element {
  return (
    <span class="ui-mdpc__glyph" aria-hidden="true">
      {copyOf(props.model.icon) ?? initialOf(props.model.name)}
    </span>
  );
}

interface OptionRowProps {
  model: PickerModel;
  index: number;
  optionId: string;
  selected: boolean;
  active: boolean;
  lit: boolean;
  onPoint: (index: number) => void;
  onPick: (index: number) => void;
}

function OptionRow(props: OptionRowProps): JSX.Element {
  const metered = (): boolean =>
    props.model.speed !== undefined ||
    props.model.quality !== undefined ||
    props.model.cost !== undefined;
  return (
    <div
      id={props.optionId}
      role="option"
      aria-selected={props.selected ? "true" : "false"}
      aria-label={`${props.model.name}${props.model.description ? `, ${props.model.description}` : ""}${
        metered()
          ? `. Speed ${clamp5(props.model.speed)}, quality ${clamp5(props.model.quality)}, cost ${clamp5(props.model.cost)} of 5`
          : ""
      }`}
      class="ui-mdpc__option"
      data-active={props.active ? "" : undefined}
      data-lit={props.lit ? "" : undefined}
      onPointerOver={(event) => {
        const from = event.relatedTarget;
        if (
          event.pointerType === "mouse" &&
          !(from instanceof Node && event.currentTarget.contains(from))
        ) {
          props.onPoint(props.index);
        }
      }}
      onClick={() => props.onPick(props.index)}
    >
      <Glyph model={props.model} />
      <span class="ui-mdpc__text">
        <span class="ui-mdpc__title">
          <span class="ui-mdpc__title-name" dir="auto" title={props.model.name}>
            {props.model.name}
          </span>
          {props.selected ? <Check /> : null}
        </span>
        {props.model.description ? (
          <span class="ui-mdpc__desc" dir="auto" title={props.model.description}>
            {props.model.description}
          </span>
        ) : null}
      </span>
      <Show
        when={metered()}
        fallback={
          <span class="ui-mdpc__varies" aria-hidden="true">
            Varies
          </span>
        }
      >
        <span class="ui-mdpc__bars" aria-hidden="true">
          <For each={METERS}>
            {(meter, column) => {
              const level = (): number => clamp5(props.model[meter.key]);
              return (
                <span class="ui-mdpc__meter" style={withVars({ "--c": column() })}>
                  <For each={[0, 1, 2, 3, 4]}>
                    {(seg) => (
                      <span
                        class="ui-mdpc__seg"
                        data-on={seg < level() ? "" : undefined}
                        style={withVars({ "--s": seg })}
                      />
                    )}
                  </For>
                </span>
              );
            }}
          </For>
        </span>
      </Show>
    </div>
  );
}

export function ModelPicker(props: ModelPickerProps): JSX.Element {
  const id = createUniqueId();
  let rootEl: HTMLDivElement | undefined;
  let triggerEl: HTMLButtonElement | undefined;
  let listEl: HTMLDivElement | undefined;
  let drawerEl: HTMLDivElement | undefined;
  let segmentedEl: HTMLDivElement | undefined;
  const [innerValue, setInnerValue] = createSignal<string | undefined>(
    untrack(() => props.defaultValue ?? props.models[0]?.id),
  );
  const [innerThinking, setInnerThinking] = createSignal(
    untrack(() => props.defaultThinking === true),
  );
  const [innerSearch, setInnerSearch] = createSignal(
    untrack(() => props.defaultWebSearch === true),
  );
  const [innerEffort, setInnerEffort] = createSignal<PickerEffort>(
    untrack(() => props.defaultEffort ?? "medium"),
  );
  const [innerOpen, setInnerOpen] = createSignal(untrack(() => props.defaultOpen === true));

  const currentValue = (): string | undefined => props.value ?? innerValue();
  const thinkingOn = (): boolean =>
    props.thinking === undefined ? innerThinking() : props.thinking;
  const searchOn = (): boolean => (props.webSearch === undefined ? innerSearch() : props.webSearch);
  const effortLevel = (): PickerEffort => props.effort ?? innerEffort();
  const isOpen = (): boolean => props.open ?? innerOpen();
  const align = (): "start" | "end" => props.align ?? "start";
  const side = (): "bottom" | "top" => props.side ?? "bottom";
  const selectedAt = (): number =>
    Math.max(
      0,
      props.models.findIndex((model) => model.id === currentValue()),
    );
  const selected = (): PickerModel | undefined => props.models[selectedAt()];
  const [activeAt, setActiveAt] = createSignal(untrack(selectedAt));
  const [pointing, setPointing] = createSignal(false);
  const [hint, setHint] = createSignal<"search" | null>(null);
  const active = (): PickerModel | undefined =>
    props.models[pointing() ? activeAt() : selectedAt()] ?? selected();

  const setOpen = (next: boolean, focus?: "list" | "trigger"): void => {
    if (next !== isOpen()) {
      if (next) {
        setActiveAt(() => selectedAt());
        setPointing(() => false);
      } else {
        setHint(() => null);
      }
      setInnerOpen(() => next);
      props.onOpenChange?.(next);
    }
    if (focus === "list") {
      requestAnimationFrame(() => listEl?.focus({ preventScroll: true }));
    }
    if (focus === "trigger") triggerEl?.focus({ preventScroll: true });
  };

  let wasOpen = false;
  createEffect(
    () => [isOpen(), selectedAt()] as const,
    ([open, at]) => {
      if (open && !wasOpen) {
        setActiveAt(() => at);
        setPointing(() => false);
      }
      wasOpen = open;
    },
  );

  const [shift, setShift] = createSignal(0);
  createEffect(
    () => [isOpen(), align()] as const,
    ([open, alignment]) => {
      if (!open) return undefined;
      const fit = (): void => {
        const rect = triggerEl?.getBoundingClientRect();
        const width = drawerEl?.offsetWidth ?? 0;
        if (!rect || !width) return;
        const viewport = document.documentElement.clientWidth;
        const left = alignment === "end" ? rect.right - width : rect.left;
        setShift(() =>
          left < 12
            ? 12 - left
            : left + width > viewport - 12
              ? Math.min(0, viewport - 12 - (left + width))
              : 0,
        );
      };
      fit();
      window.addEventListener("resize", fit);
      return () => window.removeEventListener("resize", fit);
    },
  );

  createEffect(
    () => isOpen(),
    (open) => {
      if (!open) return undefined;
      const close = (event: PointerEvent): void => {
        if (!rootEl?.contains(event.target as Node)) setOpen(false);
      };
      document.addEventListener("pointerdown", close);
      return () => document.removeEventListener("pointerdown", close);
    },
  );

  const focusInPicker = (): boolean => rootEl?.contains(document.activeElement) ?? false;

  const pick = (at: number): void => {
    const model = props.models[at];
    if (!model) return;
    setInnerValue(() => model.id);
    if (model.id !== currentValue()) props.onChange?.(model.id);
    setOpen(false, focusInPicker() ? "trigger" : undefined);
  };

  const toggleThinking = (): void => {
    setInnerThinking(() => !thinkingOn());
    props.onThinkingChange?.(!thinkingOn());
  };

  const toggleSearch = (): void => {
    setInnerSearch(() => !searchOn());
    props.onWebSearchChange?.(!searchOn());
  };

  const setEffort = (next: PickerEffort): void => {
    setInnerEffort(() => next);
    if (next !== effortLevel()) props.onEffortChange?.(next);
  };

  createEffect(
    () => [activeAt(), isOpen()] as const,
    ([at, open]) => {
      const list = listEl;
      const option = list?.children[at] as HTMLElement | undefined;
      if (open && list && option) {
        if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
        else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
        }
      }
      return undefined;
    },
  );

  const triggerKey = (event: KeyboardEvent & { currentTarget: HTMLButtonElement }): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true, "list");
    }
  };

  const listKey = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const count = props.models.length;
    if (!count) return;
    const move = (next: number): void => {
      event.preventDefault();
      setActiveAt(() => ((next % count) + count) % count);
      setPointing(() => true);
    };
    const at = activeAt();
    if (event.key === "ArrowDown") move(at + 1);
    else if (event.key === "ArrowUp") move(at - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(count - 1);
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(at);
    }
  };

  const [thumb, setThumb] = createSignal<{ x: number; w: number } | null>(null);
  createEffect(
    () => [effortLevel(), isOpen(), thinkingOn()] as const,
    ([effort]) => {
      const activeButton = segmentedEl?.querySelector(
        `[data-effort="${effort}"]`,
      ) as HTMLElement | null;
      if (activeButton)
        setThumb(() => ({ x: activeButton.offsetLeft, w: activeButton.offsetWidth }));
      return undefined;
    },
  );

  const effortKey = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const at = EFFORTS.findIndex((entry) => entry.id === effortLevel());
    const direction =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!direction) return;
    event.preventDefault();
    const next = EFFORTS[(at + direction + EFFORTS.length) % EFFORTS.length]!;
    setEffort(next.id);
    rootEl?.querySelector<HTMLElement>(`[data-effort="${next.id}"]`)?.focus();
  };

  const rootKey = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    if (event.key === "Escape" && isOpen()) {
      event.stopPropagation();
      setOpen(false, "trigger");
    }
  };

  const latency = (): number | undefined => finite(active()?.latencyMs);
  const price = (): number | undefined => finite(active()?.pricePerM);
  const mult = (): number => (thinkingOn() ? EFFORT_MULT[effortLevel()] : 1);
  const latencyWithEffort = (): number => (latency() ?? 0) * mult();
  const pricePerM = (): number => price() ?? 0;
  const animated = useAnimatedNumbers(
    () => ({ latency: latencyWithEffort(), price: pricePerM() }),
    560,
  );
  const metered = (): boolean => latency() !== undefined || price() !== undefined;

  const caption = createMemo(() => {
    if (hint() === "search") {
      const text = searchOn()
        ? "Looks things up on the web when it helps"
        : "Answers from what it already knows";
      return { node: text as JSX.Element, key: `search-${searchOn()}`, announced: text };
    }
    const current = active();
    if (!metered()) {
      const text = current?.description ?? current?.name ?? "";
      return {
        node: text as JSX.Element,
        key: `plain-${current?.id}`,
        announced: `${current?.name ?? ""}: ${text}`,
      };
    }
    const parts: JSX.Element[] = [];
    const spoken: string[] = [];
    const numbers = animated();
    if (latency() !== undefined) {
      parts.push(
        <span>
          ~<b>{latencyLabel(numbers.latency ?? latencyWithEffort())}</b> first token
        </span>,
      );
      spoken.push(`about ${latencyLabel(latencyWithEffort())} to the first token`);
    }
    if (price() !== undefined) {
      parts.push(
        <span>
          <b>{priceLabel(numbers.price ?? pricePerM(), price()!)}</b> / M tokens
        </span>,
      );
      spoken.push(`${priceLabel(price()!, price()!)} per million tokens`);
    }
    return {
      node: parts.flatMap((part, at) =>
        at ? [<span class="ui-mdpc__dot"> · </span>, part] : [part],
      ) as JSX.Element,
      key: "stats",
      announced: `${current?.name ?? ""}: ${spoken.join(", ")}`,
    };
  });

  const activeId = (): string | undefined =>
    props.models[activeAt()] ? `${id}-opt-${activeAt()}` : undefined;

  return (
    <div
      ref={(element) => {
        rootEl = element;
      }}
      class={cn("ui-mdpc", props.className)}
      data-open={isOpen() ? "" : undefined}
      data-align={align()}
      data-side={side()}
      onKeyDown={rootKey}
      onFocusOut={(event) => {
        if (isOpen() && event.relatedTarget && !rootEl?.contains(event.relatedTarget as Node))
          setOpen(false);
      }}
    >
      <Button
        unstyled
        ref={(element) => {
          triggerEl = element;
        }}
        type="button"
        class="ui-mdpc__trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen() ? "true" : "false"}
        aria-controls={`${id}-menu`}
        aria-label={`Model: ${selected()?.name ?? "none"}${thinkingOn() ? ", extended thinking" : ""}`}
        onClick={() => setOpen(!isOpen(), isOpen() ? undefined : "list")}
        onKeyDown={triggerKey}
      >
        <Show when={selected()}>{(model) => <Glyph model={model()} />}</Show>
        <span class="ui-mdpc__name" title={selected()?.name}>
          <Swap id={selected()?.id ?? "none"}>{selected()?.name ?? "Choose a model"}</Swap>
        </span>
        <span class="ui-mdpc__flag" data-on={thinkingOn() ? "" : undefined} aria-hidden="true">
          <span>
            <Bulb />
          </span>
        </span>
        <Chevron />
      </Button>
      <div
        id={`${id}-menu`}
        ref={(element) => {
          drawerEl = element;
        }}
        class="ui-mdpc__pop"
        style={shift() ? { translate: `${shift()}px 0` } : undefined}
        role="dialog"
        aria-label="Model settings"
        inert={!isOpen()}
      >
        <div class="ui-mdpc__card">
          <div class="ui-mdpc__head" aria-hidden="true">
            <span>Model</span>
            <span class="ui-mdpc__cols">
              <For each={METERS}>{(meter) => <span>{meter.label}</span>}</For>
            </span>
          </div>
          <Show when={props.models.length === 0}>
            <div class="ui-mdpc__empty">No models available</div>
          </Show>
          <div
            ref={(element) => {
              listEl = element;
            }}
            class="ui-mdpc__list"
            role="listbox"
            aria-label="Model"
            tabindex={0}
            aria-activedescendant={isOpen() ? activeId() : undefined}
            data-pointing={pointing() ? "" : undefined}
            onKeyDown={listKey}
            onPointerOut={(event) => {
              const to = event.relatedTarget;
              if (!(to instanceof Node && event.currentTarget.contains(to))) {
                setPointing(() => false);
              }
            }}
          >
            <For each={props.models}>
              {(model, at) => (
                <OptionRow
                  model={model}
                  index={at()}
                  optionId={`${id}-opt-${at()}`}
                  selected={at() === selectedAt()}
                  active={at() === activeAt()}
                  lit={model.id === active()?.id}
                  onPoint={(index) => {
                    setActiveAt(() => index);
                    setPointing(() => true);
                  }}
                  onPick={pick}
                />
              )}
            </For>
          </div>
          <div class="ui-mdpc__settings">
            <Button
              unstyled
              type="button"
              role="switch"
              aria-checked={thinkingOn() ? "true" : "false"}
              class="ui-mdpc__toggle"
              onClick={toggleThinking}
            >
              <span class="ui-mdpc__toggle-icon">
                <Bulb />
              </span>
              <span class="ui-mdpc__toggle-label">Extended thinking</span>
              <span class="ui-mdpc__switch" aria-hidden="true" />
            </Button>
            <div
              class="ui-mdpc__fold"
              data-open={thinkingOn() ? "" : undefined}
              inert={!thinkingOn()}
            >
              <div class="ui-mdpc__clip">
                <div class="ui-mdpc__effort">
                  <span class="ui-mdpc__effort-label" id={`${id}-effort`}>
                    Effort
                  </span>
                  <div
                    ref={(element) => {
                      segmentedEl = element;
                    }}
                    class="ui-mdpc__segmented"
                    role="radiogroup"
                    aria-labelledby={`${id}-effort`}
                    style={
                      thumb()
                        ? withVars({ "--x": `${thumb()!.x}px`, "--w": `${thumb()!.w}px` })
                        : undefined
                    }
                    onKeyDown={effortKey}
                  >
                    <span class="ui-mdpc__thumb" aria-hidden="true" />
                    <For each={EFFORTS}>
                      {(entry) => (
                        <Button
                          unstyled
                          type="button"
                          role="radio"
                          aria-checked={entry.id === effortLevel() ? "true" : "false"}
                          tabindex={entry.id === effortLevel() ? 0 : -1}
                          data-effort={entry.id}
                          class="ui-mdpc__seg-btn"
                          onClick={() => setEffort(entry.id)}
                        >
                          {entry.label}
                        </Button>
                      )}
                    </For>
                  </div>
                </div>
              </div>
            </div>
            <Button
              unstyled
              type="button"
              role="switch"
              aria-checked={searchOn() ? "true" : "false"}
              class="ui-mdpc__toggle"
              onClick={toggleSearch}
              onPointerOver={(event) => {
                const from = event.relatedTarget;
                if (
                  event.pointerType === "mouse" &&
                  !(from instanceof Node && event.currentTarget.contains(from))
                ) {
                  setHint(() => "search");
                }
              }}
              onPointerOut={(event) => {
                const to = event.relatedTarget;
                if (!(to instanceof Node && event.currentTarget.contains(to))) {
                  setHint(() => null);
                }
              }}
              onFocusIn={() => setHint(() => "search")}
              onFocusOut={() => setHint(() => null)}
            >
              <span class="ui-mdpc__toggle-icon">
                <Globe />
              </span>
              <span class="ui-mdpc__toggle-label">Web search</span>
              <span class="ui-mdpc__switch" aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div class="ui-mdpc__foot">
          <span class="ui-mdpc__caption" aria-hidden="true">
            <Swap id={caption().key}>{caption().node}</Swap>
          </span>
          <span class="ui-mdpc__keys" aria-hidden="true">
            <kbd>↑↓</kbd>
            <kbd>↵</kbd>
          </span>
          <span class="ui-mdpc__sr" aria-live="polite">
            {isOpen() ? caption().announced : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
