import {
  For,
  Switch,
  Match,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-inbox/agent-inbox.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></rect>
      <rect
        x="8.9"
        y="2.2"
        width="3.2"
        height="6.4"
        rx="1"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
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
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></path>
    </svg>
  );
}

function StateIcon(props: { status: AgentTaskStatus }): JSX.Element {
  return (
    <Switch
      fallback={
        <svg width="12" height="12" viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="3.4" fill="currentColor"></circle>
        </svg>
      }
    >
      <Match when={props.status === "waiting"}>
        <svg width="12" height="12" viewBox="0 0 12 12">
          <path d="M6 1.6 11 10.2H1L6 1.6Z" fill="currentColor"></path>
        </svg>
      </Match>
      <Match when={props.status === "failed"}>
        <svg width="12" height="12" viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="4.8" fill="currentColor"></circle>
          <path
            d="M6 3.6v2.8M6 8.3v.1"
            stroke="#fff"
            stroke-width="1.5"
            stroke-linecap="round"
          ></path>
        </svg>
      </Match>
      <Match when={props.status === "running"}>
        <svg width="12" height="12" viewBox="0 0 12 12">
          <circle
            cx="6"
            cy="6"
            r="4.6"
            fill="none"
            stroke="currentColor"
            stroke-opacity="0.25"
            stroke-width="1.6"
          ></circle>
          <path
            d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          ></path>
        </svg>
      </Match>
    </Switch>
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
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></circle>
      <path
        d="m7.7 7.7 2.6 2.6"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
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
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></path>
    </svg>
  );
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function AgentInbox(props: AgentInboxProps): JSX.Element {
  const [layout, setLayout] = useChange<AgentInboxView>(
    () => props.view,
    untrack(() => (props.defaultView === undefined ? "board" : props.defaultView)),
    (next) => props.onViewChange?.(next),
  );
  const uid = createUniqueId();
  const [open, setOpen] = createSignal<string | null>(null);
  const [edits, setEdits] = createSignal<Record<string, Edit>>({});
  const mountedAt = Date.now();

  const cards = createMemo<Card[]>(() => {
    const seen = new Map<string, number>();
    const list: Card[] = [];
    for (const raw of Array.isArray(props.tasks) ? props.tasks : []) {
      if (!raw || typeof raw !== "object") continue;
      const id = raw.id ?? "";
      const duplicate = seen.get(id) ?? 0;
      seen.set(id, duplicate + 1);
      const key = duplicate ? `${id}#${duplicate}` : id;
      const edit = edits()[key];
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
  });

  const now = useNow(
    () => cards().some((card) => card.status === "running" || card.status === "waiting"),
    () => undefined,
  );

  const lanesOfCards = (list: Card[]): Record<string, AgentInboxLane> =>
    Object.fromEntries(list.map((card) => [card.key, laneOf(card.status)]));

  const [shown, setShown] = createSignal<Record<string, AgentInboxLane>>(
    untrack(() => lanesOfCards(cards())),
  );

  createEffect(
    () => [cards(), shown()] as const,
    ([list, current]) => {
      if (!list.some((card) => current[card.key] !== laneOf(card.status))) return undefined;
      const id = window.setTimeout(
        () => setShown(() => lanesOfCards(list)),
        motionAllowed() ? SETTLE_MS : 0,
      );
      return () => window.clearTimeout(id);
    },
  );

  const laneOfCard = (card: Card): AgentInboxLane => shown()[card.key] ?? laneOf(card.status);

  const cardNodes = new Map<string, HTMLLIElement>();
  let rects = new Map<string, DOMRect>();
  let flipState: string | null = null;

  createEffect(
    () => `${JSON.stringify(shown())}|${layout()}`,
    (flipKey) => {
      const next = new Map<string, DOMRect>();
      cardNodes.forEach((node, key) => next.set(key, node.getBoundingClientRect()));
      const previous = flipState;
      flipState = flipKey;
      const before = rects;
      rects = next;
      if (previous === null || previous === flipKey || !motionAllowed()) return undefined;
      cardNodes.forEach((node, key) => {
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
      return undefined;
    },
  );

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
    if (event.key !== "Escape" || open() === null) return;
    event.stopPropagation();
    const card = cardNodes.get(open()!);
    card?.querySelector<HTMLElement>(".ui-aic__card-main")?.focus({ preventScroll: true });
    setOpen(null);
  };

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

  function clockOf(card: Card): number | undefined {
    if (card.status === "done") return card.elapsed;
    if (card.status !== "running" && card.status !== "waiting") return undefined;
    const started = card.startedAt ?? mountedAt - (card.elapsed ?? 0);
    return now() - started;
  }

  const needs = () =>
    cards().filter((card) => card.status === "waiting" || card.status === "failed").length;
  const running = () => cards().filter((card) => card.status === "running").length;
  const heading = () => (props.title === undefined ? "Agent inbox" : props.title);
  const visibleLanes = () => LANES.filter((lane) => !props.lanes || props.lanes.includes(lane.id));

  function renderCard(task: () => Card, register: (node: HTMLLIElement) => void): JSX.Element {
    const expanded = () => open() === task().key;
    const clock = () => clockOf(task());
    const word = () => {
      const status = task().status;
      if (status === "done") return clock() === undefined ? STATUS_WORD.done : "Done in";
      if (status === "failed") return STATUS_WORD.failed;
      return `${STATUS_WORD[status]} ·`;
    };
    const foldId = () => `${uid}-${encodeURIComponent(task().key)}`;
    const steps = () => task().steps.slice(-LAST_STEPS);
    const approve = () => settle(task(), "running", "You approved – continuing", props.onApprove);
    const reject = () => settle(task(), "failed", "You rejected the request", props.onReject);
    const retry = () => settle(task(), "running", "Retrying", props.onRetry);
    return (
      <li
        data-id={task().id}
        class="ui-aic__card"
        data-status={task().status}
        data-open={expanded() ? "true" : undefined}
        data-faded={props.highlight && props.highlight !== task().id ? "" : undefined}
        ref={register}
      >
        <Button
          unstyled
          type="button"
          class="ui-aic__card-main"
          aria-expanded={expanded() ? "true" : "false"}
          aria-controls={foldId()}
          onClick={() => setOpen(expanded() ? null : task().key)}
        >
          <span class="ui-aic__title-row">
            <span class="ui-aic__spark">
              <SparkIcon />
            </span>
            <span class="ui-aic__title" dir="auto" title={task().title}>
              {task().title}
            </span>
          </span>
          {task().description && (
            <span class="ui-aic__desc" dir="auto">
              {task().description}
            </span>
          )}
          <span class="ui-aic__foot">
            <span
              class="ui-aic__state"
              data-status={task().status}
              data-bare={clock() === undefined ? "" : undefined}
            >
              <span class="ui-aic__state-icon" data-status={task().status} aria-hidden="true">
                <StateIcon status={task().status} />
              </span>
              <span class="ui-aic__state-word">{word()}</span>
              {clock() !== undefined && <span class="ui-aic__time">{formatClock(clock()!)}</span>}
            </span>
            <span class="ui-aic__meta">
              {task().sources !== undefined && (
                <span title={`Sources read: ${fullNumbers.format(task().sources!)}`}>
                  <SourcesIcon />
                  {compactNumbers.format(task().sources!)}
                </span>
              )}
              {task().tools !== undefined && (
                <span title={`Tool calls: ${fullNumbers.format(task().tools!)}`}>
                  <ToolsIcon />
                  {compactNumbers.format(task().tools!)}
                </span>
              )}
            </span>
          </span>
        </Button>
        <div
          id={foldId()}
          class="ui-aic__fold"
          data-open={expanded() ? "true" : undefined}
          inert={!expanded()}
        >
          <div class="ui-aic__clip">
            <div class="ui-aic__more">
              {task().agent && (
                <div class="ui-aic__agent" dir="auto">
                  {task().agent}
                </div>
              )}
              {steps().length > 0 && (
                <ol class="ui-aic__steps">
                  <For each={steps()}>
                    {(step, index) => (
                      <li data-last={index() === steps().length - 1 ? "" : undefined}>
                        <span dir="auto">{step.label}</span>
                        {step.time && <time dir="auto">{step.time}</time>}
                      </li>
                    )}
                  </For>
                </ol>
              )}
              <div class="ui-aic__actions">
                {task().status === "waiting" && (
                  <>
                    <Button unstyled type="button" class="ui-aic__btn" onClick={() => reject()}>
                      Reject
                    </Button>
                    <Button
                      unstyled
                      type="button"
                      class="ui-aic__btn ui-aic__btn--primary"
                      onClick={() => approve()}
                    >
                      Approve
                    </Button>
                  </>
                )}
                {task().status === "failed" && (
                  <Button
                    unstyled
                    type="button"
                    class="ui-aic__btn ui-aic__btn--primary"
                    onClick={() => retry()}
                  >
                    Retry
                  </Button>
                )}
                {(task().status === "running" || task().status === "done") && props.onOpen && (
                  <Button
                    unstyled
                    type="button"
                    class="ui-aic__btn"
                    onClick={() => props.onOpen?.(task().src)}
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

  return (
    <div class={cn("ui-aic", props.className)} data-view={layout()} onKeyDown={onKeyDown}>
      <div class="ui-aic__bar">
        <span class="ui-aic__heading">
          <span class="ui-aic__crumb">Agents</span>
          <span class="ui-aic__slash" aria-hidden="true">
            /
          </span>
          <span class="ui-aic__heading-title" title={heading()}>
            {heading()}
          </span>
        </span>
        {(props.view === undefined || props.onViewChange) && (
          <div class="ui-aic__views" role="radiogroup" aria-label="Layout">
            <Button
              unstyled
              type="button"
              role="radio"
              aria-checked={layout() === "board" ? "true" : "false"}
              class="ui-aic__view"
              onClick={() => setLayout("board")}
            >
              <BoardIcon />
              Board
            </Button>
            <Button
              unstyled
              type="button"
              role="radio"
              aria-checked={layout() === "list" ? "true" : "false"}
              class="ui-aic__view"
              onClick={() => setLayout("list")}
            >
              <ListIcon />
              List
            </Button>
          </div>
        )}
      </div>
      <div class="ui-aic__lanes">
        <For each={visibleLanes()}>
          {(lane) => {
            const items = () => cards().filter((task) => laneOfCard(task) === lane.id);
            return (
              <section class="ui-aic__lane" aria-label={lane.label}>
                <header class="ui-aic__lane-head">
                  <span class="ui-aic__lane-spark" aria-hidden="true">
                    <SparkIcon />
                  </span>
                  <span class="ui-aic__lane-name">{lane.label}</span>
                  <span
                    class="ui-aic__count"
                    title={
                      items().length > COUNT_CAP ? fullNumbers.format(items().length) : undefined
                    }
                  >
                    {laneCount(items().length)}
                  </span>
                </header>
                <ul class="ui-aic__cards">
                  <For each={items()} keyed={(task) => task.key}>
                    {(task) => {
                      const key = task().key;
                      let node: HTMLLIElement | undefined;
                      onSettled(() => () => {
                        if (cardNodes.get(key) === node) cardNodes.delete(key);
                      });
                      return renderCard(task, (element) => {
                        node = element;
                        cardNodes.set(key, element);
                      });
                    }}
                  </For>
                  {items().length === 0 && <li class="ui-aic__empty">Nothing here</li>}
                </ul>
              </section>
            );
          }}
        </For>
      </div>
      <span class="ui-aic__sr" aria-live="polite">
        {needs()} {needs() === 1 ? "needs" : "need"} you, {running()} running
      </span>
    </div>
  );
}
