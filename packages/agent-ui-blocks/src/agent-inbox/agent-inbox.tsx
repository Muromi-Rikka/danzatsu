"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-inbox/agent-inbox.css";
import { Button } from "@danzatsu/agent-ui/button";

export type AgentTaskStatus = "running" | "waiting" | "done" | "failed";
export type AgentInboxView = "board" | "list";
export type AgentInboxLane = "needs" | "running" | "done";

export interface AgentTaskStep {
  label: string;
  time?: string;
}

export interface AgentTask {
  id: string;
  title: string;
  description?: string;
  agent: string;
  status: AgentTaskStatus;
  startedAt?: number;
  elapsed?: number;
  tools?: number;
  sources?: number;
  steps?: AgentTaskStep[];
}

export interface AgentInboxProps {
  tasks: AgentTask[];
  onApprove?: (task: AgentTask) => void;
  onReject?: (task: AgentTask) => void;
  onRetry?: (task: AgentTask) => void;
  onOpen?: (task: AgentTask) => void;
  title?: string;
  view?: AgentInboxView;
  defaultView?: AgentInboxView;
  onViewChange?: (view: AgentInboxView) => void;
  lanes?: AgentInboxLane[];
  highlight?: string;
  className?: string;
}

const LANES: { id: AgentInboxLane; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "done", label: "Done" },
];

const STATUS_WORD: Record<AgentTaskStatus, string> = {
  running: "Running",
  waiting: "Waiting for you",
  done: "Done",
  failed: "Failed",
};

const SETTLE_MS = 900;
const GLIDE_MS = 560;
const ENTER_MS = 380;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";
const LAST_STEPS = 4;
const COUNT_CAP = 999;

const compactNumbers = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const fullNumbers = new Intl.NumberFormat("en");

interface Card {
  key: string;
  src: AgentTask;
  id: string;
  title: string;
  description: string;
  agent: string;
  status: AgentTaskStatus;
  startedAt?: number;
  elapsed?: number;
  tools?: number;
  sources?: number;
  steps: AgentTaskStep[];
}

interface Edit {
  status: AgentTaskStatus;
  startedAt: number;
  steps: AgentTaskStep[];
}

function laneOf(status: AgentTaskStatus): AgentInboxLane {
  if (status === "waiting" || status === "failed") return "needs";
  return status === "running" ? "running" : "done";
}

function coerceStatus(status: AgentTaskStatus): AgentTaskStatus {
  return status === "waiting" || status === "done" || status === "failed" ? status : "running";
}

function timeOf(value: unknown): number | undefined {
  const time =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : typeof value === "string"
          ? Date.parse(value)
          : Number.NaN;
  return Number.isFinite(time) ? time : undefined;
}

function amountOf(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function laneCount(count: number): string {
  return count > COUNT_CAP ? `${COUNT_CAP}+` : String(count);
}

function formatClock(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function SparkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      ></path>
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
    </svg>
  );
}

function BoardIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
      <rect
        x="1.8"
        y="2.2"
        width="3.2"
        height="9.6"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></rect>
      <rect
        x="8.9"
        y="2.2"
        width="3.2"
        height="6.4"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></rect>
    </svg>
  );
}

function ListIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M2.2 3.6h9.6M2.2 7h9.6M2.2 10.4h9.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
    </svg>
  );
}

function StateIcon({ status }: { status: AgentTaskStatus }) {
  if (status === "waiting") {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12">
        <path d="M6 1.6 11 10.2H1L6 1.6Z" fill="currentColor"></path>
      </svg>
    );
  }
  if (status === "failed") {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12">
        <circle cx="6" cy="6" r="4.8" fill="currentColor"></circle>
        <path d="M6 3.6v2.8M6 8.3v.1" stroke="#fff" strokeWidth="1.5" strokeLinecap="round"></path>
      </svg>
    );
  }
  if (status === "running") {
    return (
      <svg width="12" height="12" viewBox="0 0 12 12">
        <circle
          cx="6"
          cy="6"
          r="4.6"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1.6"
        ></circle>
        <path
          d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        ></path>
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 12 12">
      <circle cx="6" cy="6" r="3.4" fill="currentColor"></circle>
    </svg>
  );
}

function SourcesIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <circle
        cx="5.2"
        cy="5.2"
        r="3.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></circle>
      <path
        d="m7.7 7.7 2.6 2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
    </svg>
  );
}

function ToolsIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M7.6 1.6a2.6 2.6 0 0 0-2.4 3.5L1.7 8.6a1.1 1.1 0 0 0 1.6 1.6l3.5-3.5a2.6 2.6 0 0 0 3.5-2.4l-1.5 1.1-1.5-.4-.4-1.5 1.1-1.5c-.1 0-.3-.4-.4-.4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
    </svg>
  );
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function AgentInbox({
  tasks,
  onApprove,
  onReject,
  onRetry,
  onOpen,
  title = "Agent inbox",
  view,
  defaultView = "board",
  onViewChange,
  lanes,
  highlight,
  className,
}: AgentInboxProps) {
  const [layout, setLayout] = useChange<AgentInboxView>(view, defaultView, onViewChange);
  const uid = useId();
  const [open, setOpen] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [mountedAt] = useState(() => Date.now());

  const cards = useMemo(() => {
    const seen = new Map<string, number>();
    const list: Card[] = [];
    for (const raw of Array.isArray(tasks) ? tasks : []) {
      if (!raw || typeof raw !== "object") continue;
      const id = raw.id ?? "";
      const duplicate = seen.get(id) ?? 0;
      seen.set(id, duplicate + 1);
      const key = duplicate ? `${id}#${duplicate}` : id;
      const edit = edits[key];
      const merged = edit ? { ...raw, ...edit } : raw;
      const steps = (Array.isArray(merged.steps) ? merged.steps : [])
        .filter((step) => step && typeof step === "object" && (step.label ?? "").trim() !== "")
        .map((step) => ({
          label: step.label,
          time: step.time || undefined,
        }));
      list.push({
        key,
        src: raw,
        id,
        title: (merged.title ?? "").trim() || "Untitled task",
        description: typeof merged.description === "string" ? merged.description.trim() : "",
        agent: (merged.agent ?? "").trim(),
        status: coerceStatus(merged.status),
        startedAt: timeOf(merged.startedAt),
        elapsed: amountOf(merged.elapsed),
        tools: amountOf(merged.tools),
        sources: amountOf(merged.sources),
        steps,
      });
    }
    return list;
  }, [tasks, edits]);

  const now = useNow(cards.some((card) => card.status === "running" || card.status === "waiting"));

  const [shown, setShown] = useState<Record<string, AgentInboxLane>>(() =>
    Object.fromEntries(cards.map((card) => [card.key, laneOf(card.status)])),
  );

  useEffect(() => {
    if (!cards.some((card) => shown[card.key] !== laneOf(card.status))) return undefined;
    const id = window.setTimeout(
      () => setShown(Object.fromEntries(cards.map((card) => [card.key, laneOf(card.status)]))),
      motionAllowed() ? SETTLE_MS : 0,
    );
    return () => window.clearTimeout(id);
  }, [cards, shown]);

  const laneOfCard = (card: Card): AgentInboxLane => shown[card.key] ?? laneOf(card.status);

  const cardRefs = useRef(new Map<string, HTMLLIElement>());
  const rects = useRef(new Map<string, DOMRect>());
  const flipKey = `${JSON.stringify(shown)}|${layout}`;
  const flipState = useRef<string | null>(null);

  useLayoutEffect(() => {
    const nodes = cardRefs.current;
    const next = new Map<string, DOMRect>();
    nodes.forEach((node, key) => next.set(key, node.getBoundingClientRect()));
    const previous = flipState.current;
    flipState.current = flipKey;
    const before = rects.current;
    rects.current = next;
    if (previous === null || previous === flipKey || !motionAllowed()) return;
    nodes.forEach((node, key) => {
      const previousRect = before.get(key);
      if (!previousRect) {
        node.animate(
          [
            { opacity: 0, transform: "translateY(6px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: ENTER_MS, easing: EASE },
        );
        return;
      }
      const dx = previousRect.left - next.get(key)!.left;
      const dy = previousRect.top - next.get(key)!.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      node.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, zIndex: "2" },
          { transform: "none", zIndex: "2" },
        ],
        { duration: GLIDE_MS, easing: EASE },
      );
    });
  }, [flipKey]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Escape" || open === null) return;
      event.stopPropagation();
      const card = cardRefs.current.get(open);
      card?.querySelector<HTMLElement>(".ui-aic__card-main")?.focus({ preventScroll: true });
      setOpen(null);
    },
    [open],
  );

  function settle(
    card: Card,
    next: AgentTaskStatus,
    label: string,
    handler?: (task: AgentTask) => void,
  ) {
    if (handler) {
      handler(card.src);
      return;
    }
    setEdits((current) => ({
      ...current,
      [card.key]: {
        status: next,
        startedAt: Date.now(),
        steps: [...card.steps, { label, time: "now" }],
      },
    }));
  }

  const approve = (card: Card) => settle(card, "running", "You approved – continuing", onApprove);
  const reject = (card: Card) => settle(card, "failed", "You rejected the request", onReject);
  const retry = (card: Card) => settle(card, "running", "Retrying", onRetry);

  function clockOf(card: Card): number | undefined {
    if (card.status === "done") return card.elapsed;
    if (card.status !== "running" && card.status !== "waiting") return undefined;
    const started = card.startedAt ?? mountedAt - (card.elapsed ?? 0);
    return now - started;
  }

  const needs = cards.filter(
    (card) => card.status === "waiting" || card.status === "failed",
  ).length;
  const running = cards.filter((card) => card.status === "running").length;

  function renderCard(task: Card) {
    const expanded = open === task.key;
    const clock = clockOf(task);
    const word =
      task.status === "done"
        ? clock === undefined
          ? STATUS_WORD.done
          : "Done in"
        : task.status === "failed"
          ? STATUS_WORD.failed
          : `${STATUS_WORD[task.status]} ·`;
    const foldId = `${uid}-${encodeURIComponent(task.key)}`;
    const steps = task.steps.slice(-LAST_STEPS);
    const lastStep = steps.length - 1;
    return (
      <li
        key={task.key}
        data-id={task.id}
        className="ui-aic__card"
        data-status={task.status}
        data-open={expanded || undefined}
        data-faded={highlight && highlight !== task.id ? "" : undefined}
        ref={(node) => {
          if (node) cardRefs.current.set(task.key, node);
          else cardRefs.current.delete(task.key);
        }}
      >
        <Button
          unstyled
          type="button"
          className="ui-aic__card-main"
          aria-expanded={expanded}
          aria-controls={foldId}
          onClick={() => setOpen(expanded ? null : task.key)}
        >
          <span className="ui-aic__title-row">
            <span className="ui-aic__spark">
              <SparkIcon />
            </span>
            <span className="ui-aic__title" dir="auto" title={task.title}>
              {task.title}
            </span>
          </span>
          {task.description && (
            <span className="ui-aic__desc" dir="auto">
              {task.description}
            </span>
          )}
          <span className="ui-aic__foot">
            <span
              className="ui-aic__state"
              data-status={task.status}
              data-bare={clock === undefined ? "" : undefined}
            >
              <span className="ui-aic__state-icon" data-status={task.status} aria-hidden="true">
                <StateIcon status={task.status} />
              </span>
              <span className="ui-aic__state-word">{word}</span>
              {clock !== undefined && <span className="ui-aic__time">{formatClock(clock)}</span>}
            </span>
            <span className="ui-aic__meta">
              {task.sources !== undefined && (
                <span title={`Sources read: ${fullNumbers.format(task.sources)}`}>
                  <SourcesIcon />
                  {compactNumbers.format(task.sources)}
                </span>
              )}
              {task.tools !== undefined && (
                <span title={`Tool calls: ${fullNumbers.format(task.tools)}`}>
                  <ToolsIcon />
                  {compactNumbers.format(task.tools)}
                </span>
              )}
            </span>
          </span>
        </Button>
        <div
          id={foldId}
          className="ui-aic__fold"
          data-open={expanded || undefined}
          inert={!expanded}
        >
          <div className="ui-aic__clip">
            <div className="ui-aic__more">
              {task.agent && (
                <div className="ui-aic__agent" dir="auto">
                  {task.agent}
                </div>
              )}
              {steps.length > 0 && (
                <ol className="ui-aic__steps">
                  {steps.map((step, index) => {
                    // Steps can share a label; the index keeps the timeline stable.
                    // eslint-disable-next-line react/no-array-index-key
                    const key = `${task.key}-${index}-${step.label}`;
                    return (
                      <li key={key} data-last={index === lastStep ? "" : undefined}>
                        <span dir="auto">{step.label}</span>
                        {step.time && <time dir="auto">{step.time}</time>}
                      </li>
                    );
                  })}
                </ol>
              )}
              <div className="ui-aic__actions">
                {task.status === "waiting" && (
                  <>
                    <Button
                      unstyled
                      type="button"
                      className="ui-aic__btn"
                      onClick={() => reject(task)}
                    >
                      Reject
                    </Button>
                    <Button
                      unstyled
                      type="button"
                      className="ui-aic__btn ui-aic__btn--primary"
                      onClick={() => approve(task)}
                    >
                      Approve
                    </Button>
                  </>
                )}
                {task.status === "failed" && (
                  <Button
                    unstyled
                    type="button"
                    className="ui-aic__btn ui-aic__btn--primary"
                    onClick={() => retry(task)}
                  >
                    Retry
                  </Button>
                )}
                {(task.status === "running" || task.status === "done") && onOpen && (
                  <Button
                    unstyled
                    type="button"
                    className="ui-aic__btn"
                    onClick={() => onOpen(task.src)}
                  >
                    Open
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </li>
    );
  }

  const visibleLanes = LANES.filter((lane) => !lanes || lanes.includes(lane.id));
  const laneCards = (lane: AgentInboxLane) => cards.filter((task) => laneOfCard(task) === lane);

  return (
    <div className={cn("ui-aic", className)} data-view={layout} onKeyDown={onKeyDown}>
      <div className="ui-aic__bar">
        <span className="ui-aic__heading">
          <span className="ui-aic__crumb">Agents</span>
          <span className="ui-aic__slash" aria-hidden="true">
            /
          </span>
          <span className="ui-aic__heading-title" title={title}>
            {title}
          </span>
        </span>
        {(view === undefined || onViewChange) && (
          <div className="ui-aic__views" role="radiogroup" aria-label="Layout">
            <Button
              unstyled
              type="button"
              role="radio"
              aria-checked={layout === "board"}
              className="ui-aic__view"
              onClick={() => setLayout("board")}
            >
              <BoardIcon />
              Board
            </Button>
            <Button
              unstyled
              type="button"
              role="radio"
              aria-checked={layout === "list"}
              className="ui-aic__view"
              onClick={() => setLayout("list")}
            >
              <ListIcon />
              List
            </Button>
          </div>
        )}
      </div>
      <div className="ui-aic__lanes">
        {visibleLanes.map((lane) => {
          const items = laneCards(lane.id);
          return (
            <section key={lane.id} className="ui-aic__lane" aria-label={lane.label}>
              <header className="ui-aic__lane-head">
                <span className="ui-aic__lane-spark" aria-hidden="true">
                  <SparkIcon />
                </span>
                <span className="ui-aic__lane-name">{lane.label}</span>
                <span
                  className="ui-aic__count"
                  title={items.length > COUNT_CAP ? fullNumbers.format(items.length) : undefined}
                >
                  {laneCount(items.length)}
                </span>
              </header>
              <ul className="ui-aic__cards">
                {items.map(renderCard)}
                {items.length === 0 && <li className="ui-aic__empty">Nothing here</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <span className="ui-aic__sr" aria-live="polite">
        {needs} {needs === 1 ? "needs" : "need"} you, {running} running
      </span>
    </div>
  );
}
