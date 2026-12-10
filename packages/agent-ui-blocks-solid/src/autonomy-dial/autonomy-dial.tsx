import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/autonomy-dial/autonomy-dial.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-solid/radio-group";

export type AutonomyLevel = 0 | 1 | 2;
export type AgentActionRisk = "safe" | "risky" | "destructive";

export interface AgentAction {
  id: string;
  label: string;
  detail?: string;
  risk: AgentActionRisk;
  icon?: JSX.Element;
}

export interface AutonomyDialProps {
  actions: AgentAction[];
  level?: AutonomyLevel;
  defaultLevel?: AutonomyLevel;
  onLevelChange?: (level: AutonomyLevel) => void;
  pinned?: string[];
  defaultPinned?: string[];
  onPinnedChange?: (pinned: string[]) => void;
  title?: string;
  subtitle?: string;
  className?: string;
}

const LEVELS = [
  { level: 0, label: "Always ask", note: "Nothing happens without your OK" },
  { level: 1, label: "If risky", note: "Safe actions run, risky ones wait for you" },
  { level: 2, label: "Full auto", note: "Everything runs, except what you locked" },
] as const;

const RISK_WORD: Record<AgentActionRisk, string> = {
  safe: "",
  risky: "Risky",
  destructive: "Destructive",
};

type RollDir = "up" | "down";

type KeyedAction = AgentAction & { key: string };

const ROW_EASE = "cubic-bezier(0.4, 0, 0.2, 1)";

function clampLevel(value: unknown, fallback: AutonomyLevel): AutonomyLevel {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  if (rounded <= 0) return 0;
  return rounded >= 2 ? 2 : 1;
}

function motionEnabled(root: HTMLElement | null): boolean {
  if (!root || root.closest('[data-motion="off"]')) return false;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function slideRow(node: HTMLLIElement, offset: number, delay: number, timers: Set<number>) {
  node.style.transition = "none";
  node.style.transform = `translateY(${offset}px)`;
  node.style.zIndex = "2";
  void node.getBoundingClientRect();
  node.style.transition = `transform 420ms ${ROW_EASE} ${delay}ms`;
  node.style.transform = "none";
  let timer = 0;
  let cleared = false;
  const clear = (event?: TransitionEvent) => {
    if (cleared) return;
    if (event && (event.propertyName !== "transform" || event.target !== node)) return;
    cleared = true;
    node.removeEventListener("transitionend", clear);
    window.clearTimeout(timer);
    timers.delete(timer);
    node.style.transition = "";
    node.style.transform = "";
    node.style.zIndex = "";
  };
  node.addEventListener("transitionend", clear);
  timer = window.setTimeout(clear, 420 + delay + 60);
  timers.add(timer);
}

export function asksFirst(
  action: AgentAction,
  level: AutonomyLevel,
  pinned: readonly string[],
): boolean {
  if (pinned.includes(action.id)) return true;
  if (level === 0) return true;
  if (level === 1) return action.risk !== "safe";
  return false;
}

function DefaultActionIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="2.4" fill="currentColor" />
    </svg>
  );
}

function SparkIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      />
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function RiskIcon(props: { risk: AgentActionRisk }): JSX.Element {
  return (
    <Show
      when={props.risk === "destructive"}
      fallback={
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
          />
          <path
            d="M12 9V13"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
          />
          <path
            d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
          />
        </svg>
      }
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5.92089 5.92089C8.15836 3.68342 9.2771 2.56468 10.5857 2.19562C11.5105 1.93479 12.4895 1.93479 13.4143 2.19562C14.7229 2.56468 15.8416 3.68342 18.0791 5.92089C20.3166 8.15836 21.4353 9.2771 21.8044 10.5857C22.0652 11.5105 22.0652 12.4895 21.8044 13.4143C21.4353 14.7229 20.3166 15.8416 18.0791 18.0791C15.8416 20.3166 14.7229 21.4353 13.4143 21.8044C12.4895 22.0652 11.5105 22.0652 10.5857 21.8044C9.2771 21.4353 8.15836 20.3166 5.92089 18.0791C3.68342 15.8416 2.56468 14.7229 2.19562 13.4143C1.93479 12.4895 1.93479 11.5105 2.19562 10.5857C2.56468 9.2771 3.68342 8.15836 5.92089 5.92089Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
        <path
          d="M12 8V12"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
        <path
          d="M12.125 15.75H12M12.25 15.75C12.25 15.8881 12.1381 16 12 16C11.8619 16 11.75 15.8881 11.75 15.75C11.75 15.6119 11.8619 15.5 12 15.5C12.1381 15.5 12.25 15.6119 12.25 15.75Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
      </svg>
    </Show>
  );
}

function LockIcon(props: { locked: boolean }): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 14.5V17.5M13 14.5C13 15.0523 12.5523 15.5 12 15.5C11.4477 15.5 11 15.0523 11 14.5C11 13.9477 11.4477 13.5 12 13.5C12.5523 13.5 13 13.9477 13 14.5Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
      <path
        d={
          props.locked
            ? "M7.5 9V6.5C7.5 4.01472 9.51472 2 12 2C13.9593 2 15.8664 3.25221 16.5 5"
            : "M16.5 9V6.5C16.5 4.01472 14.4853 2 12 2C9.51471 2 7.49999 4.01472 7.49999 6.5V9"
        }
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
      <path
        d="M4.26781 18.8447C4.49269 20.515 5.87613 21.8235 7.55966 21.9009C8.97627 21.966 10.4153 22 12 22C13.5847 22 15.0237 21.966 16.4403 21.9009C18.1239 21.8235 19.5073 20.515 19.7322 18.8447C19.879 17.7547 20 16.6376 20 15.5C20 14.3624 19.879 13.2453 19.7322 12.1553C19.5073 10.485 18.1239 9.17649 16.4403 9.09909C15.0237 9.03397 13.5847 9 12 9C10.4153 9 8.97627 9.03397 7.55966 9.09909C5.87613 9.17649 4.49269 10.485 4.26781 12.1553C4.12104 13.2453 4 14.3624 4 15.5C4 16.6376 4.12104 17.7547 4.26781 18.8447Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
    </svg>
  );
}

interface ActionRowProps {
  action: KeyedAction;
  asks: boolean;
  locked: boolean;
  rowRef: (key: string, node: HTMLLIElement | undefined) => void;
  onLock: (id: string) => void;
}

function ActionRow(props: ActionRowProps): JSX.Element {
  const key = untrack(() => props.action.key);
  onSettled(() => () => props.rowRef(key, undefined));

  return (
    <li
      ref={(element) => {
        props.rowRef(key, element);
      }}
      class="ui-adlc__row"
      data-asks={props.asks ? "" : undefined}
    >
      <span class="ui-adlc__icon">{props.action.icon ?? <DefaultActionIcon />}</span>
      <span class="ui-adlc__name">
        <span class="ui-adlc__line">
          <span class="ui-adlc__label" dir="auto" title={props.action.label}>
            {props.action.label}
          </span>
          <Show when={props.action.risk !== "safe"}>
            <span class="ui-adlc__risk" data-risk={props.action.risk}>
              <RiskIcon risk={props.action.risk} />
              {RISK_WORD[props.action.risk]}
            </span>
          </Show>
        </span>
        <Show when={props.action.detail}>
          <span class="ui-adlc__detail">{props.action.detail}</span>
        </Show>
      </span>
      <Button
        unstyled
        type="button"
        class="ui-adlc__pin"
        aria-pressed={props.locked ? "true" : "false"}
        aria-label={
          props.locked
            ? `${props.action.label}: always asks – unlock`
            : `Always ask before: ${props.action.label}`
        }
        title={
          props.locked
            ? "Always asks – click to follow the dial again"
            : "Always ask, whatever the dial says"
        }
        onClick={() => props.onLock(props.action.id)}
      >
        <LockIcon locked={props.locked} />
      </Button>
    </li>
  );
}

export function AutonomyDial(props: AutonomyDialProps): JSX.Element {
  const initialLevel = untrack(() =>
    clampLevel(props.level, props.defaultLevel === undefined ? 1 : props.defaultLevel),
  );
  const [picked, setPicked] = createSignal<AutonomyLevel>(initialLevel);
  const [locked, setLocked] = createSignal<string[]>(
    untrack(() =>
      Array.isArray(props.pinned)
        ? props.pinned
        : Array.isArray(props.defaultPinned)
          ? props.defaultPinned
          : [],
    ),
  );
  const base = createUniqueId();
  const hintId = `${base}-hint`;
  const ownHeadId = `${base}-own`;
  const askHeadId = `${base}-ask`;
  const title = () => (props.title === undefined ? "Agent permissions" : props.title);
  const subtitle = () =>
    props.subtitle === undefined ? "What it may do without asking you" : props.subtitle;

  const current = () => clampLevel(props.level, picked());
  const lockIds = () => (Array.isArray(props.pinned) ? props.pinned : locked());

  const list = createMemo<KeyedAction[]>(() => {
    const seen = new Map<string, number>();
    const keyed: KeyedAction[] = [];
    for (const action of Array.isArray(props.actions) ? props.actions : []) {
      if (!action) continue;
      const id = action.id;
      const repeat = seen.get(id) ?? 0;
      seen.set(id, repeat + 1);
      keyed.push({
        id,
        label: action.label,
        detail: action.detail,
        risk: action.risk === "safe" || action.risk === "destructive" ? action.risk : "risky",
        icon: action.icon,
        key: repeat ? `${id}#${repeat}` : id,
      });
    }
    return keyed;
  });

  const splits = createMemo(() => {
    const own: KeyedAction[] = [];
    const ask: KeyedAction[] = [];
    for (const action of list()) {
      (asksFirst(action, current(), lockIds()) ? ask : own).push(action);
    }
    return { own, ask };
  });

  const ownCount = () => splits().own.length;
  const askCount = () => splits().ask.length;
  const counts = { own: untrack(ownCount), ask: untrack(askCount) };
  const [rollDir, setRollDir] = createSignal<{ own?: RollDir; ask?: RollDir }>({});

  createEffect(
    () => [ownCount(), askCount()] as const,
    ([own, ask]) => {
      const prev = counts;
      if (prev.own === own && prev.ask === ask) return;
      setRollDir({
        own: prev.own === own ? undefined : own > prev.own ? "up" : "down",
        ask: prev.ask === ask ? undefined : ask > prev.ask ? "up" : "down",
      });
      prev.own = own;
      prev.ask = ask;
    },
  );

  let rootEl: HTMLDivElement | undefined;
  const rowNodes = new Map<string, HTMLLIElement>();
  let rowRects = new Map<string, DOMRect>();
  const registerRow = (key: string, node: HTMLLIElement | undefined) => {
    if (node) rowNodes.set(key, node);
    else rowNodes.delete(key);
  };

  const signature = createMemo(
    () =>
      `${splits()
        .own.map((action) => action.key)
        .join(",")}|${splits()
        .ask.map((action) => action.key)
        .join(",")}`,
  );
  let lastSignature = untrack(signature);
  const motionTimers = new Set<number>();

  createEffect(
    () => signature(),
    (next) => {
      const moved = lastSignature !== next;
      lastSignature = next;
      if (moved && motionEnabled(rootEl ?? null)) {
        let stagger = 0;
        for (const [key, node] of rowNodes) {
          const before = rowRects.get(key);
          if (!before) continue;
          const offset = before.top - node.getBoundingClientRect().top;
          if (!Number.isFinite(offset) || Math.abs(offset) < 1) continue;
          slideRow(node, offset, stagger * 20, motionTimers);
          stagger += 1;
        }
      }
      const rects = new Map<string, DOMRect>();
      for (const [key, node] of rowNodes) rects.set(key, node.getBoundingClientRect());
      rowRects = rects;
    },
  );

  onSettled(() => () => {
    for (const timer of motionTimers) window.clearTimeout(timer);
    motionTimers.clear();
  });

  const choose = (next: AutonomyLevel) => {
    if (next === current()) return;
    setPicked(next);
    props.onLevelChange?.(next);
  };

  const toggleLock = (id: string) => {
    const ids = lockIds();
    const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    setLocked(next);
    props.onPinnedChange?.(next);
  };

  return (
    <div
      ref={(element) => {
        rootEl = element;
      }}
      class={cn("ui-adlc", props.className)}
      data-level={current()}
    >
      <div class="ui-adlc__card">
        <header class="ui-adlc__head">
          <span class="ui-adlc__spark">
            <SparkIcon />
          </span>
          <span class="ui-adlc__heading">
            <span class="ui-adlc__title" dir="auto" title={title()}>
              {title()}
            </span>
            <span class="ui-adlc__sub" dir="auto" title={subtitle()}>
              {subtitle()}
            </span>
          </span>
        </header>

        <div class="ui-adlc__levels">
          <RadioGroup
            unstyled
            class="ui-adlc__segmented"
            aria-label="Autonomy"
            aria-describedby={hintId}
            loop={false}
            value={String(current())}
            onValueChange={(next) => choose(clampLevel(Number(next), current()))}
          >
            <For each={LEVELS}>
              {(entry) => (
                <RadioGroupItem
                  unstyled
                  value={String(entry.level)}
                  data-level={entry.level}
                  class="ui-adlc__level"
                  render={(radioProps) => (
                    <Button unstyled {...radioProps}>
                      {entry.label}
                    </Button>
                  )}
                />
              )}
            </For>
          </RadioGroup>
          <span class="ui-adlc__sr" id={hintId}>
            {LEVELS[current()].note}
          </span>
        </div>

        <div class="ui-adlc__groups">
          <section class="ui-adlc__group" aria-labelledby={ownHeadId}>
            <h4 class="ui-adlc__group-head" id={ownHeadId}>
              Runs on its own
              <span class="ui-adlc__count">
                <Show
                  when={ownCount()}
                  keyed
                  fallback={
                    <span class="ui-adlc__roll" data-dir={rollDir().own}>
                      0
                    </span>
                  }
                >
                  {(count) => (
                    <span class="ui-adlc__roll" data-dir={rollDir().own}>
                      {count}
                    </span>
                  )}
                </Show>
              </span>
            </h4>
            <ul class="ui-adlc__list">
              <Show
                when={ownCount() === 0}
                fallback={
                  <For each={splits().own} keyed={(action) => action.key}>
                    {(action) => (
                      <ActionRow
                        action={action()}
                        asks={false}
                        locked={lockIds().includes(action().id)}
                        rowRef={registerRow}
                        onLock={toggleLock}
                      />
                    )}
                  </For>
                }
              >
                <li class="ui-adlc__empty">Every action waits for you</li>
              </Show>
            </ul>
          </section>

          <section class="ui-adlc__group" aria-labelledby={askHeadId}>
            <h4 class="ui-adlc__group-head" id={askHeadId}>
              Asks you first
              <span class="ui-adlc__count">
                <Show
                  when={askCount()}
                  keyed
                  fallback={
                    <span class="ui-adlc__roll" data-dir={rollDir().ask}>
                      0
                    </span>
                  }
                >
                  {(count) => (
                    <span class="ui-adlc__roll" data-dir={rollDir().ask}>
                      {count}
                    </span>
                  )}
                </Show>
              </span>
            </h4>
            <ul class="ui-adlc__list">
              <Show
                when={askCount() === 0}
                fallback={
                  <For each={splits().ask} keyed={(action) => action.key}>
                    {(action) => (
                      <ActionRow
                        action={action()}
                        asks
                        locked={lockIds().includes(action().id)}
                        rowRef={registerRow}
                        onLock={toggleLock}
                      />
                    )}
                  </For>
                }
              >
                <li class="ui-adlc__empty">The agent runs everything itself</li>
              </Show>
            </ul>
          </section>
        </div>
      </div>

      <span class="ui-adlc__sr" aria-live="polite">
        {LEVELS[current()].label}: {ownCount()} on its own, {askCount()} ask first
      </span>
    </div>
  );
}
