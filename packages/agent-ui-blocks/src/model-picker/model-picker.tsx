"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/model-picker/model-picker.css";

export interface PickerModel {
  id: string;
  name: string;
  description?: string;
  /** A rendered avatar; the name's first glyph is used without one */
  icon?: ReactNode;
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
function useAnimatedNumbers(target: Numbers, duration: number): Numbers {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  const key = JSON.stringify(target);
  useEffect(() => {
    const goal = JSON.parse(key) as Numbers;
    const from = { ...current.current };
    if (
      reducedMotion() ||
      Object.keys(goal).every((k) => from[k as keyof Numbers] === goal[k as keyof Numbers])
    ) {
      current.current = goal;
      setValue(goal);
      return undefined;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      const t = Math.min(1, (now - start) / duration);
      const eased = easeOutQuart(t);
      const next = {} as Numbers;
      for (const k of Object.keys(goal) as Array<keyof Numbers>) {
        next[k] = (from[k] ?? goal[k]) + (goal[k] - (from[k] ?? goal[k])) * eased;
      }
      current.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, duration]);
  return value;
}

interface SwapProps {
  id: string;
  children: ReactNode;
}

function Swap({ id, children }: SwapProps): ReactNode {
  const last = useRef({ id, node: children });
  const [current, setCurrent] = useState(id);
  const [out, setOut] = useState<{ id: string; node: ReactNode } | null>(null);
  if (current !== id) {
    setCurrent(id);
    setOut(last.current);
  }
  // react-doctor-disable-next-line no-ref-current-in-render -- render-phase snapshot for the trigger caption crossfade.
  last.current = { id, node: children };
  useEffect(() => {
    if (!out) return undefined;
    const timer = window.setTimeout(() => setOut(null), 260);
    return () => window.clearTimeout(timer);
  }, [out]);
  return (
    <span className="ui-mdpc__swap">
      {out ? (
        <span className="ui-mdpc__swap-item" data-out="" aria-hidden="true" key={`out-${out.id}`}>
          {out.node}
        </span>
      ) : null}
      <span className="ui-mdpc__swap-item" dir="auto" key={id}>
        {children}
      </span>
    </span>
  );
}

const STROKE = {
  stroke: "currentColor",
  strokeWidth: 1.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const Chevron = (): ReactNode => (
  <svg
    className="ui-mdpc__chevron"
    width="14"
    height="14"
    viewBox="0 0 12 12"
    fill="none"
    aria-hidden="true"
  >
    <path d="m3 4.5 3 3 3-3" {...STROKE} />
  </svg>
);

const Check = (): ReactNode => (
  <svg
    className="ui-mdpc__check"
    width="16"
    height="16"
    viewBox="0 0 14 14"
    fill="none"
    aria-hidden="true"
  >
    <path d="m3.4 7.3 2.4 2.4 4.8-5.2" {...STROKE} strokeWidth={1.3} />
  </svg>
);

const Bulb = (): ReactNode => (
  <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path
      d="M5.3 10.6h3.4M5.8 12.3h2.4M7 1.7a3.9 3.9 0 0 0-2.3 7c.4.3.6.7.6 1.1v.1h3.4v-.1c0-.4.2-.8.6-1.1A3.9 3.9 0 0 0 7 1.7Z"
      {...STROKE}
    />
  </svg>
);

const Globe = (): ReactNode => (
  <svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <circle cx="7" cy="7" r="5.3" {...STROKE} />
    <path
      d="M1.9 7h10.2M7 1.7c1.4 1.5 2 3.3 2 5.3s-.6 3.8-2 5.3c-1.4-1.5-2-3.3-2-5.3s.6-3.8 2-5.3Z"
      {...STROKE}
    />
  </svg>
);

function Glyph({ model }: { model: PickerModel }): ReactNode {
  return (
    <span className="ui-mdpc__glyph" aria-hidden="true">
      {model.icon ?? initialOf(model.name)}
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

const OptionRow = memo(function OptionRow({
  model,
  index,
  optionId,
  selected,
  active,
  lit,
  onPoint,
  onPick,
}: OptionRowProps): ReactNode {
  const metered =
    model.speed !== undefined || model.quality !== undefined || model.cost !== undefined;
  return (
    <div
      id={optionId}
      role="option"
      aria-selected={selected}
      aria-label={`${model.name}${model.description ? `, ${model.description}` : ""}${
        metered
          ? `. Speed ${clamp5(model.speed)}, quality ${clamp5(model.quality)}, cost ${clamp5(model.cost)} of 5`
          : ""
      }`}
      className="ui-mdpc__option"
      data-active={active ? "" : undefined}
      data-lit={lit ? "" : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") onPoint(index);
      }}
      onClick={() => onPick(index)}
    >
      <Glyph model={model} />
      <span className="ui-mdpc__text">
        <span className="ui-mdpc__title">
          <span className="ui-mdpc__title-name" dir="auto" title={model.name}>
            {model.name}
          </span>
          {selected ? <Check /> : null}
        </span>
        {model.description ? (
          <span className="ui-mdpc__desc" dir="auto" title={model.description}>
            {model.description}
          </span>
        ) : null}
      </span>
      {metered ? (
        <span className="ui-mdpc__bars" aria-hidden="true">
          {METERS.map((meter, column) => {
            const level = clamp5(model[meter.key]);
            return (
              <span
                className="ui-mdpc__meter"
                style={{ "--c": column } as React.CSSProperties}
                key={meter.key}
              >
                {[0, 1, 2, 3, 4].map((seg) => (
                  <span
                    className="ui-mdpc__seg"
                    data-on={seg < level ? "" : undefined}
                    style={{ "--s": seg } as React.CSSProperties}
                    key={seg}
                  />
                ))}
              </span>
            );
          })}
        </span>
      ) : (
        <span className="ui-mdpc__varies" aria-hidden="true">
          Varies
        </span>
      )}
    </div>
  );
});

export function ModelPicker({
  models,
  value,
  defaultValue,
  onChange,
  thinking,
  defaultThinking = false,
  onThinkingChange,
  webSearch,
  defaultWebSearch = false,
  onWebSearchChange,
  effort,
  defaultEffort = "medium",
  onEffortChange,
  open,
  defaultOpen = false,
  onOpenChange,
  align = "start",
  side = "bottom",
  className,
}: ModelPickerProps): ReactNode {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [innerValue, setInnerValue] = useState(defaultValue ?? models[0]?.id);
  const [innerThinking, setInnerThinking] = useState(defaultThinking);
  const [innerSearch, setInnerSearch] = useState(defaultWebSearch);
  const [innerEffort, setInnerEffort] = useState<PickerEffort>(defaultEffort);
  const [innerOpen, setInnerOpen] = useState(defaultOpen);

  const currentValue = value ?? innerValue;
  const thinkingOn = thinking ?? innerThinking;
  const searchOn = webSearch ?? innerSearch;
  const effortLevel = effort ?? innerEffort;
  const isOpen = open ?? innerOpen;
  const selectedAt = Math.max(
    0,
    models.findIndex((model) => model.id === currentValue),
  );
  const selected = models[selectedAt];
  const [activeAt, setActiveAt] = useState(selectedAt);
  const [pointing, setPointing] = useState(false);
  const [hint, setHint] = useState<"search" | null>(null);
  const active = models[pointing ? activeAt : selectedAt] ?? selected;

  const setOpen = (next: boolean, focus?: "list" | "trigger"): void => {
    if (next !== isOpen) {
      if (next) {
        setActiveAt(selectedAt);
        setPointing(false);
      } else {
        setHint(null);
      }
      setInnerOpen(next);
      onOpenChange?.(next);
    }
    if (focus === "list") {
      requestAnimationFrame(() => listRef.current?.focus({ preventScroll: true }));
    }
    if (focus === "trigger") triggerRef.current?.focus({ preventScroll: true });
  };

  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (isOpen && !wasOpen.current) {
      setActiveAt(selectedAt);
      setPointing(false);
    }
    wasOpen.current = isOpen;
  }, [isOpen, selectedAt]);

  const drawerRef = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const fit = (): void => {
      const rect = triggerRef.current?.getBoundingClientRect();
      const width = drawerRef.current?.offsetWidth ?? 0;
      if (!rect || !width) return;
      const viewport = document.documentElement.clientWidth;
      const left = align === "end" ? rect.right - width : rect.left;
      setShift(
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
  }, [isOpen, align]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const close = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  });

  const focusInPicker = (): boolean => rootRef.current?.contains(document.activeElement) ?? false;

  const pick = (at: number): void => {
    const model = models[at];
    if (!model) return;
    setInnerValue(model.id);
    if (model.id !== currentValue) onChange?.(model.id);
    setOpen(false, focusInPicker() ? "trigger" : undefined);
  };

  const toggleThinking = (): void => {
    setInnerThinking(!thinkingOn);
    onThinkingChange?.(!thinkingOn);
  };

  const toggleSearch = (): void => {
    setInnerSearch(!searchOn);
    onWebSearchChange?.(!searchOn);
  };

  const setEffort = (next: PickerEffort): void => {
    setInnerEffort(next);
    if (next !== effortLevel) onEffortChange?.(next);
  };

  const api = useRef({ point: (_at: number) => {}, pick: (_at: number) => {} });
  api.current.point = (at: number): void => {
    setActiveAt(at);
    setPointing(true);
  };
  api.current.pick = pick;
  const onPoint = useCallback((at: number) => api.current.point(at), []);
  const onPick = useCallback((at: number) => api.current.pick(at), []);

  useEffect(() => {
    const list = listRef.current;
    const option = list?.children[activeAt] as HTMLElement | undefined;
    if (isOpen && list && option) {
      if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
      else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
      }
    }
  }, [activeAt, isOpen]);

  const triggerKey = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true, "list");
    }
  };

  const listKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const count = models.length;
    if (!count) return;
    const move = (next: number): void => {
      event.preventDefault();
      setActiveAt(((next % count) + count) % count);
      setPointing(true);
    };
    if (event.key === "ArrowDown") move(activeAt + 1);
    else if (event.key === "ArrowUp") move(activeAt - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(count - 1);
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(activeAt);
    }
  };

  const segmentedRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const activeButton = segmentedRef.current?.querySelector(
      `[data-effort="${effortLevel}"]`,
    ) as HTMLElement | null;
    if (activeButton) setThumb({ x: activeButton.offsetLeft, w: activeButton.offsetWidth });
  }, [effortLevel, isOpen, thinkingOn]);

  const effortKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const at = EFFORTS.findIndex((entry) => entry.id === effortLevel);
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
    rootRef.current?.querySelector<HTMLElement>(`[data-effort="${next.id}"]`)?.focus();
  };

  const rootKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setOpen(false, "trigger");
    }
  };

  const latency = finite(active?.latencyMs);
  const price = finite(active?.pricePerM);
  const mult = thinkingOn ? EFFORT_MULT[effortLevel] : 1;
  const latencyWithEffort = (latency ?? 0) * mult;
  const pricePerM = price ?? 0;
  const animated = useAnimatedNumbers({ latency: latencyWithEffort, price: pricePerM }, 560);
  const metered = latency !== undefined || price !== undefined;

  let caption: ReactNode;
  let captionKey: string;
  let announced: string;
  if (hint === "search") {
    const text = searchOn
      ? "Looks things up on the web when it helps"
      : "Answers from what it already knows";
    caption = text;
    captionKey = `search-${searchOn}`;
    announced = text;
  } else if (!metered) {
    const text = active?.description ?? active?.name ?? "";
    caption = text;
    captionKey = `plain-${active?.id}`;
    announced = `${active?.name ?? ""}: ${text}`;
  } else {
    const parts: ReactNode[] = [];
    const spoken: string[] = [];
    if (latency !== undefined) {
      parts.push(
        <span key="l">
          ~<b>{latencyLabel(animated.latency ?? latencyWithEffort)}</b> first token
        </span>,
      );
      spoken.push(`about ${latencyLabel(latencyWithEffort)} to the first token`);
    }
    if (price !== undefined) {
      parts.push(
        <span key="p">
          <b>{priceLabel(animated.price ?? pricePerM, price)}</b> / M tokens
        </span>,
      );
      spoken.push(`${priceLabel(price, price)} per million tokens`);
    }
    caption = parts.flatMap((part, at) =>
      at
        ? [
            <span className="ui-mdpc__dot" key={`d${at}`}>
              {" "}
              ·{" "}
            </span>,
            part,
          ]
        : [part],
    );
    captionKey = "stats";
    announced = `${active?.name ?? ""}: ${spoken.join(", ")}`;
  }

  const activeId = models[activeAt] ? `${id}-opt-${activeAt}` : undefined;

  return (
    <div
      ref={rootRef}
      className={cn("ui-mdpc", className)}
      data-open={isOpen ? "" : undefined}
      data-align={align}
      data-side={side}
      onKeyDown={rootKey}
      onBlur={(event) => {
        if (
          isOpen &&
          event.relatedTarget &&
          !rootRef.current?.contains(event.relatedTarget as Node)
        )
          setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="ui-mdpc__trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={`${id}-menu`}
        aria-label={`Model: ${selected?.name ?? "none"}${thinkingOn ? ", extended thinking" : ""}`}
        onClick={() => setOpen(!isOpen, isOpen ? undefined : "list")}
        onKeyDown={triggerKey}
      >
        {selected ? <Glyph model={selected} /> : null}
        <span className="ui-mdpc__name" title={selected?.name}>
          <Swap id={selected?.id ?? "none"}>{selected?.name ?? "Choose a model"}</Swap>
        </span>
        <span className="ui-mdpc__flag" data-on={thinkingOn ? "" : undefined} aria-hidden="true">
          <span>
            <Bulb />
          </span>
        </span>
        <Chevron />
      </button>
      <div
        id={`${id}-menu`}
        ref={drawerRef}
        className="ui-mdpc__pop"
        style={shift ? { translate: `${shift}px 0` } : undefined}
        role="dialog"
        aria-label="Model settings"
        inert={!isOpen}
      >
        <div className="ui-mdpc__card">
          <div className="ui-mdpc__head" aria-hidden="true">
            <span>Model</span>
            <span className="ui-mdpc__cols">
              {METERS.map((meter) => (
                <span key={meter.key}>{meter.label}</span>
              ))}
            </span>
          </div>
          {models.length === 0 ? <div className="ui-mdpc__empty">No models available</div> : null}
          <div
            ref={listRef}
            className="ui-mdpc__list"
            role="listbox"
            aria-label="Model"
            tabIndex={0}
            aria-activedescendant={isOpen ? activeId : undefined}
            data-pointing={pointing ? "" : undefined}
            onKeyDown={listKey}
            onPointerLeave={() => setPointing(false)}
          >
            {models.map((model, at) => (
              <OptionRow
                model={model}
                index={at}
                optionId={`${id}-opt-${at}`}
                selected={at === selectedAt}
                active={at === activeAt}
                lit={model.id === active?.id}
                onPoint={onPoint}
                onPick={onPick}
                key={model.id}
              />
            ))}
          </div>
          <div className="ui-mdpc__settings">
            <button
              type="button"
              role="switch"
              aria-checked={thinkingOn}
              className="ui-mdpc__toggle"
              onClick={toggleThinking}
            >
              <span className="ui-mdpc__toggle-icon">
                <Bulb />
              </span>
              <span className="ui-mdpc__toggle-label">Extended thinking</span>
              <span className="ui-mdpc__switch" aria-hidden="true" />
            </button>
            <div
              className="ui-mdpc__fold"
              data-open={thinkingOn ? "" : undefined}
              inert={!thinkingOn}
            >
              <div className="ui-mdpc__clip">
                <div className="ui-mdpc__effort">
                  <span className="ui-mdpc__effort-label" id={`${id}-effort`}>
                    Effort
                  </span>
                  <div
                    ref={segmentedRef}
                    className="ui-mdpc__segmented"
                    role="radiogroup"
                    aria-labelledby={`${id}-effort`}
                    style={
                      thumb
                        ? ({ "--x": `${thumb.x}px`, "--w": `${thumb.w}px` } as React.CSSProperties)
                        : undefined
                    }
                    onKeyDown={effortKey}
                  >
                    <span className="ui-mdpc__thumb" aria-hidden="true" />
                    {EFFORTS.map((entry) => (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={entry.id === effortLevel}
                        tabIndex={entry.id === effortLevel ? 0 : -1}
                        data-effort={entry.id}
                        className="ui-mdpc__seg-btn"
                        onClick={() => setEffort(entry.id)}
                        key={entry.id}
                      >
                        {entry.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={searchOn}
              className="ui-mdpc__toggle"
              onClick={toggleSearch}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setHint("search");
              }}
              onPointerLeave={() => setHint(null)}
              onFocus={() => setHint("search")}
              onBlur={() => setHint(null)}
            >
              <span className="ui-mdpc__toggle-icon">
                <Globe />
              </span>
              <span className="ui-mdpc__toggle-label">Web search</span>
              <span className="ui-mdpc__switch" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="ui-mdpc__foot">
          <span className="ui-mdpc__caption" aria-hidden="true">
            <Swap id={captionKey}>{caption}</Swap>
          </span>
          <span className="ui-mdpc__keys" aria-hidden="true">
            <kbd>↑↓</kbd>
            <kbd>↵</kbd>
          </span>
          <span className="ui-mdpc__sr" aria-live="polite">
            {isOpen ? announced : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
