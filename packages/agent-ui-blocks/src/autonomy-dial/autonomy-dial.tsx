"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/autonomy-dial/autonomy-dial.css";
import { Button } from "@danzatsu/agent-ui/button";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui/radio-group";

export type AutonomyLevel = 0 | 1 | 2;
export type AgentActionRisk = "safe" | "risky" | "destructive";

export interface AgentAction {
  id: string;
  label: string;
  detail?: string;
  risk: AgentActionRisk;
  icon?: ReactNode;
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

function DefaultActionIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="2.4" fill="currentColor" />
    </svg>
  );
}

function SparkIcon() {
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

function RiskIcon({ risk }: { risk: AgentActionRisk }) {
  if (risk === "destructive") {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5.92089 5.92089C8.15836 3.68342 9.2771 2.56468 10.5857 2.19562C11.5105 1.93479 12.4895 1.93479 13.4143 2.19562C14.7229 2.56468 15.8416 3.68342 18.0791 5.92089C20.3166 8.15836 21.4353 9.2771 21.8044 10.5857C22.0652 11.5105 22.0652 12.4895 21.8044 13.4143C21.4353 14.7229 20.3166 15.8416 18.0791 18.0791C15.8416 20.3166 14.7229 21.4353 13.4143 21.8044C12.4895 22.0652 11.5105 22.0652 10.5857 21.8044C9.2771 21.4353 8.15836 20.3166 5.92089 18.0791C3.68342 15.8416 2.56468 14.7229 2.19562 13.4143C1.93479 12.4895 1.93479 11.5105 2.19562 10.5857C2.56468 9.2771 3.68342 8.15836 5.92089 5.92089Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M12 8V12"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M12.125 15.75H12M12.25 15.75C12.25 15.8881 12.1381 16 12 16C11.8619 16 11.75 15.8881 11.75 15.75C11.75 15.6119 11.8619 15.5 12 15.5C12.1381 15.5 12.25 15.6119 12.25 15.75Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d="M12 9V13"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 14.5V17.5M13 14.5C13 15.0523 12.5523 15.5 12 15.5C11.4477 15.5 11 15.0523 11 14.5C11 13.9477 11.4477 13.5 12 13.5C12.5523 13.5 13 13.9477 13 14.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d={
          locked
            ? "M7.5 9V6.5C7.5 4.01472 9.51472 2 12 2C13.9593 2 15.8664 3.25221 16.5 5"
            : "M16.5 9V6.5C16.5 4.01472 14.4853 2 12 2C9.51471 2 7.49999 4.01472 7.49999 6.5V9"
        }
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d="M4.26781 18.8447C4.49269 20.515 5.87613 21.8235 7.55966 21.9009C8.97627 21.966 10.4153 22 12 22C13.5847 22 15.0237 21.966 16.4403 21.9009C18.1239 21.8235 19.5073 20.515 19.7322 18.8447C19.879 17.7547 20 16.6376 20 15.5C20 14.3624 19.879 13.2453 19.7322 12.1553C19.5073 10.485 18.1239 9.17649 16.4403 9.09909C15.0237 9.03397 13.5847 9 12 9C10.4153 9 8.97627 9.03397 7.55966 9.09909C5.87613 9.17649 4.49269 10.485 4.26781 12.1553C4.12104 13.2453 4 14.3624 4 15.5C4 16.6376 4.12104 17.7547 4.26781 18.8447Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function AutonomyDial({
  actions,
  level,
  defaultLevel = 1,
  onLevelChange,
  pinned,
  defaultPinned,
  onPinnedChange,
  title = "Agent permissions",
  subtitle = "What it may do without asking you",
  className,
}: AutonomyDialProps) {
  const [picked, setPicked] = useState<AutonomyLevel>(() => clampLevel(level, defaultLevel));
  const [locked, setLocked] = useState<string[]>(() =>
    Array.isArray(pinned) ? pinned : Array.isArray(defaultPinned) ? defaultPinned : [],
  );
  const base = useId();
  const current = clampLevel(level, picked);
  const lockIds = Array.isArray(pinned) ? pinned : locked;
  const hintId = `${base}-hint`;
  const ownHeadId = `${base}-own`;
  const askHeadId = `${base}-ask`;

  const list = useMemo(() => {
    const seen = new Map<string, number>();
    const keyed: KeyedAction[] = [];
    for (const action of Array.isArray(actions) ? actions : []) {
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
  }, [actions]);

  const splits = useMemo(() => {
    const own: KeyedAction[] = [];
    const ask: KeyedAction[] = [];
    for (const action of list) {
      (asksFirst(action, current, lockIds) ? ask : own).push(action);
    }
    return { own, ask };
  }, [list, current, lockIds]);

  const ownCount = splits.own.length;
  const askCount = splits.ask.length;
  const counts = useRef({ own: ownCount, ask: askCount });
  const [rollDir, setRollDir] = useState<{ own?: RollDir; ask?: RollDir }>({});

  useEffect(() => {
    const prev = counts.current;
    if (prev.own === ownCount && prev.ask === askCount) return;
    setRollDir({
      own: prev.own === ownCount ? undefined : ownCount > prev.own ? "up" : "down",
      ask: prev.ask === askCount ? undefined : askCount > prev.ask ? "up" : "down",
    });
    counts.current = { own: ownCount, ask: askCount };
  }, [ownCount, askCount]);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const rowNodes = useRef(new Map<string, HTMLLIElement>());
  const rowRects = useRef(new Map<string, DOMRect>());
  const rowCallbacks = useCallback((key: string, node: HTMLLIElement | null) => {
    if (node) rowNodes.current.set(key, node);
    else rowNodes.current.delete(key);
  }, []);
  const signature = useMemo(
    () =>
      `${splits.own.map((action) => action.key).join(",")}|${splits.ask.map((action) => action.key).join(",")}`,
    [splits],
  );
  const signatureRef = useRef(signature);
  const motionTimers = useRef(new Set<number>());

  useLayoutEffect(() => {
    const moved = signatureRef.current !== signature;
    signatureRef.current = signature;
    if (moved && motionEnabled(rootRef.current)) {
      let stagger = 0;
      for (const [key, node] of rowNodes.current) {
        const before = rowRects.current.get(key);
        if (!before) continue;
        const offset = before.top - node.getBoundingClientRect().top;
        if (!Number.isFinite(offset) || Math.abs(offset) < 1) continue;
        slideRow(node, offset, stagger * 20, motionTimers.current);
        stagger += 1;
      }
    }
    const rects = new Map<string, DOMRect>();
    for (const [key, node] of rowNodes.current) rects.set(key, node.getBoundingClientRect());
    rowRects.current = rects;
  }, [signature]);

  useEffect(() => {
    const timers = motionTimers.current;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const choose = (next: AutonomyLevel) => {
    if (next === current) return;
    setPicked(next);
    onLevelChange?.(next);
  };

  const toggleLock = (id: string) => {
    const next = lockIds.includes(id) ? lockIds.filter((item) => item !== id) : [...lockIds, id];
    setLocked(next);
    onPinnedChange?.(next);
  };

  return (
    <div ref={rootRef} className={cn("ui-adlc", className)} data-level={current}>
      <div className="ui-adlc__card">
        <header className="ui-adlc__head">
          <span className="ui-adlc__spark">
            <SparkIcon />
          </span>
          <span className="ui-adlc__heading">
            <span className="ui-adlc__title" dir="auto" title={title}>
              {title}
            </span>
            <span className="ui-adlc__sub" dir="auto" title={subtitle}>
              {subtitle}
            </span>
          </span>
        </header>

        <div className="ui-adlc__levels">
          <RadioGroup
            unstyled
            className="ui-adlc__segmented"
            aria-label="Autonomy"
            aria-describedby={hintId}
            loop={false}
            value={String(current)}
            onValueChange={(next) => choose(clampLevel(Number(next), current))}
          >
            {LEVELS.map((entry) => (
              <RadioGroupItem
                unstyled
                key={entry.level}
                value={String(entry.level)}
                data-level={entry.level}
                className="ui-adlc__level"
                render={(props) => (
                  <Button unstyled {...props}>
                    {entry.label}
                  </Button>
                )}
              />
            ))}
          </RadioGroup>
          <span className="ui-adlc__sr" id={hintId}>
            {LEVELS[current].note}
          </span>
        </div>

        <div className="ui-adlc__groups">
          <section className="ui-adlc__group" aria-labelledby={ownHeadId}>
            <h4 className="ui-adlc__group-head" id={ownHeadId}>
              Runs on its own
              <span className="ui-adlc__count">
                <span className="ui-adlc__roll" data-dir={rollDir.own} key={`own-${ownCount}`}>
                  {ownCount}
                </span>
              </span>
            </h4>
            <ul className="ui-adlc__list">
              {ownCount === 0 ? (
                <li className="ui-adlc__empty">Every action waits for you</li>
              ) : (
                splits.own.map((action) => (
                  <ActionRow
                    key={action.key}
                    action={action}
                    asks={false}
                    locked={lockIds.includes(action.id)}
                    rowRef={rowCallbacks}
                    onLock={toggleLock}
                  />
                ))
              )}
            </ul>
          </section>

          <section className="ui-adlc__group" aria-labelledby={askHeadId}>
            <h4 className="ui-adlc__group-head" id={askHeadId}>
              Asks you first
              <span className="ui-adlc__count">
                <span className="ui-adlc__roll" data-dir={rollDir.ask} key={`ask-${askCount}`}>
                  {askCount}
                </span>
              </span>
            </h4>
            <ul className="ui-adlc__list">
              {askCount === 0 ? (
                <li className="ui-adlc__empty">The agent runs everything itself</li>
              ) : (
                splits.ask.map((action) => (
                  <ActionRow
                    key={action.key}
                    action={action}
                    asks
                    locked={lockIds.includes(action.id)}
                    rowRef={rowCallbacks}
                    onLock={toggleLock}
                  />
                ))
              )}
            </ul>
          </section>
        </div>
      </div>

      <span className="ui-adlc__sr" aria-live="polite">
        {LEVELS[current].label}: {ownCount} on its own, {askCount} ask first
      </span>
    </div>
  );
}

interface ActionRowProps {
  action: KeyedAction;
  asks: boolean;
  locked: boolean;
  rowRef?: (key: string, node: HTMLLIElement | null) => void;
  onLock: (id: string) => void;
}

function ActionRow({ action, asks, locked, rowRef, onLock }: ActionRowProps) {
  return (
    <li
      ref={(node) => rowRef?.(action.key, node)}
      className="ui-adlc__row"
      data-asks={asks ? "" : undefined}
    >
      <span className="ui-adlc__icon">{action.icon ?? <DefaultActionIcon />}</span>
      <span className="ui-adlc__name">
        <span className="ui-adlc__line">
          <span className="ui-adlc__label" dir="auto" title={action.label}>
            {action.label}
          </span>
          {action.risk === "safe" ? null : (
            <span className="ui-adlc__risk" data-risk={action.risk}>
              <RiskIcon risk={action.risk} />
              {RISK_WORD[action.risk]}
            </span>
          )}
        </span>
        {action.detail ? <span className="ui-adlc__detail">{action.detail}</span> : null}
      </span>
      <Button
        unstyled
        type="button"
        className="ui-adlc__pin"
        aria-pressed={locked}
        aria-label={
          locked ? `${action.label}: always asks – unlock` : `Always ask before: ${action.label}`
        }
        title={
          locked
            ? "Always asks – click to follow the dial again"
            : "Always ask, whatever the dial says"
        }
        onClick={() => onLock(action.id)}
      >
        <LockIcon locked={locked} />
      </Button>
    </li>
  );
}
