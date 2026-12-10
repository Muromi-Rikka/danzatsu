/* oxlint-disable typescript/no-unnecessary-type-assertion typescript/no-unsafe-type-assertion */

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
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import { PoolMark, SparkIcon, StatusGlyph } from "./agent-fleet-icons";
import "@danzatsu/agent-ui-core/css/agent-fleet/agent-fleet.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";

export type PoolStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";
export type PoolResolveAction = "approve" | "reject" | "retry" | "dismiss";
export type PoolStepStatus =
  | "queued"
  | "running"
  | "waiting"
  | "done"
  | "failed"
  | "stopped"
  | "skipped";

export interface PoolStep {
  title: string;
  status?: PoolStepStatus;
  tool?: string;
  took?: number;
}

export interface PoolAgent {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: JSX.Element;
  tools?: readonly string[];
  status: PoolStatus;
  steps?: readonly PoolStep[];
  cost?: number;
  started?: number;
  ended?: number;
  ask?: string;
  error?: string;
  children?: readonly PoolAgent[];
}

export interface AgentFleetProps {
  agents: readonly PoolAgent[];
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  now?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  highlight?: string;
  className?: string;
}

const STATUS_LABEL: Record<PoolStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
  stopped: "Stopped",
};

const STEP_LABEL: Record<PoolStepStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
  stopped: "Skipped",
  skipped: "Skipped",
};

const MAIN_W = 288;
const GAP = 56;
const CARD_W = 240;
const INDENT = 32;
const EXIT_BASE = 220;
const EXIT_STAGGER = 50;
const MAX_STAGGER = 8;
const STAGGER_MS = 50;
const CARD_DELAY = 90;
const CENTER_MS = 420;
const STEP_STAGGER = 30;
const STEP_DELAY = 60;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

function costText(amount: number): string {
  if (!Number.isFinite(amount)) return "$0.00";
  if (amount < 0) return `-${costText(-amount)}`;
  if (amount > 0 && amount < 0.005) return "<$0.01";
  return `$${amount < 10 ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-US")}`;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word.replace(/^[^\p{L}\p{N}]+/u, ""))[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function childrenOf(agent: PoolAgent): readonly PoolAgent[] {
  return agent.children ?? [];
}

function descendantsOf(agent: PoolAgent, out: PoolAgent[] = []): PoolAgent[] {
  for (const child of childrenOf(agent)) {
    out.push(child);
    descendantsOf(child, out);
  }
  return out;
}

function flattenOf(agent: PoolAgent, out: PoolAgent[] = []): PoolAgent[] {
  out.push(agent);
  return descendantsOf(agent, out);
}

function branchCost(agent: PoolAgent): number {
  let total = agent.cost ?? 0;
  for (const child of childrenOf(agent)) total += branchCost(child);
  return total;
}

function mutedStatus(status: PoolStatus): boolean {
  return status === "queued" || status === "stopped";
}

function exitMs(count: number): number {
  return EXIT_BASE + Math.min(Math.max(0, count - 1), MAX_STAGGER) * EXIT_STAGGER;
}

function maxDepthOf(agent: PoolAgent): number {
  let depth = 0;
  const walk = (node: PoolAgent, level: number) => {
    depth = Math.max(depth, level);
    for (const child of childrenOf(node)) walk(child, level + 1);
  };
  walk(agent, 0);
  return depth;
}

function prefersReduced(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function pathTo(agent: PoolAgent, id: string, track: string[]): string[] | null {
  if (agent.id === id) return [...track, agent.id];
  for (const child of childrenOf(agent)) {
    const hit = pathTo(child, id, [...track, agent.id]);
    if (hit) return hit;
  }
  return null;
}

type PhraseKind = "waiting" | "failed" | "running";

interface Phrase {
  text: string;
  kind?: PhraseKind;
}

/** The most urgent thing first: needs you, then failed, then running, then done. */
function phraseOf(agent: PoolAgent): Phrase {
  const subs = descendantsOf(agent);
  if (subs.length === 0) return { text: "No sub-agents" };
  let needs = 0;
  let failed = 0;
  let running = 0;
  let done = 0;
  for (const sub of subs) {
    if (sub.status === "waiting") needs += 1;
    if (sub.status === "failed") failed += 1;
    if (sub.status === "running") running += 1;
    if (sub.status === "done") done += 1;
  }
  if (needs > 0) return { text: `${formatCount(needs)} needs you`, kind: "waiting" };
  if (failed > 0) return { text: `${formatCount(failed)} failed`, kind: "failed" };
  if (running > 0) {
    return { text: `${formatCount(running)}/${formatCount(subs.length)} running`, kind: "running" };
  }
  if (done === subs.length) {
    return { text: subs.length === 1 ? "Done" : `All ${formatCount(subs.length)} done` };
  }
  return { text: subs.length === 1 ? "1 sub-agent" : `${formatCount(subs.length)} sub-agents` };
}

/** Share of the branch that is through — the pie inside the ring. */
function shareOf(agent: PoolAgent): number {
  const subs = descendantsOf(agent);
  if (subs.length === 0) return 0;
  let through = 0;
  for (const sub of subs) {
    if (sub.status === "done" || sub.status === "failed" || sub.status === "stopped") through += 1;
  }
  return through / subs.length;
}

/** A caller-supplied avatar is a node; it may land in more than one card, so each slot gets a copy. */
function avatarNode(node: JSX.Element | undefined): JSX.Element | undefined {
  if (node === undefined || node === null || typeof node !== "object") return node;
  return (node as Node).cloneNode(true) as unknown as JSX.Element;
}

function ToolMarks(props: { tools: readonly string[] }): JSX.Element {
  const shown = (): readonly string[] =>
    props.tools.length > 4 ? props.tools.slice(0, 3) : props.tools;
  const overflow = (): number => (props.tools.length > 4 ? props.tools.length - 3 : 0);

  return (
    <Show when={props.tools.length > 0}>
      <span class="ui-agfc__tools" aria-hidden="true">
        <For each={shown()}>
          {(tool) => (
            <span class="ui-agfc__tool">
              <PoolMark name={tool} />
            </span>
          )}
        </For>
        <Show when={overflow() > 0}>
          <span class="ui-agfc__tool ui-agfc__tool--more">{`+${overflow()}`}</span>
        </Show>
      </span>
    </Show>
  );
}

function CardHead(props: { agent: PoolAgent }): JSX.Element {
  // A caller-supplied avatar may be a slot; insert it once instead of cloning a new
  // svg on every tick, which would restart its DOM identity and flicker.
  const avatar = untrack(() => {
    const value = avatarNode(props.agent.avatar);
    return typeof value === "function" ? (value as unknown as () => JSX.Element)() : value;
  });
  return (
    <span class="ui-agfc__top">
      <span class="ui-agfc__avatar" data-logo={props.agent.avatar ? "" : undefined}>
        {avatar ?? initialsOf(props.agent.name)}
      </span>
      <span class="ui-agfc__who">
        <span class="ui-agfc__name" dir="auto" title={props.agent.name}>
          {props.agent.name}
        </span>
        <Show when={props.agent.model}>
          <span class="ui-agfc__model" title={props.agent.model}>
            {props.agent.model}
          </span>
        </Show>
      </span>
      <span class="ui-agfc__status" data-status={props.agent.status}>
        <StatusGlyph status={props.agent.status} />
        {STATUS_LABEL[props.agent.status]}
      </span>
    </span>
  );
}

interface CostProps {
  agent: PoolAgent;
  now: number;
  renderCost: (amount: number) => string;
}

function CostLine(props: CostProps): JSX.Element {
  const live = (): boolean => flattenOf(props.agent).some((node) => node.status === "running");
  const until = (): number | undefined =>
    props.agent.ended ??
    (props.agent.status === "running" || props.agent.status === "waiting"
      ? undefined
      : props.agent.started);

  return (
    <span
      class="ui-agfc__cost"
      title={childrenOf(props.agent).length > 0 ? "With its sub-agents" : undefined}
    >
      <span class="ui-agfc__amount" data-live={live() ? "" : undefined}>
        {props.renderCost(branchCost(props.agent))}
      </span>
      <Show when={props.agent.started !== undefined}>
        <span class="ui-agfc__time">
          {` · ${formatDuration((until() ?? props.now) - (props.agent.started ?? 0))}`}
        </span>
      </Show>
    </span>
  );
}

interface SubCardProps {
  agent: PoolAgent;
  now: number;
  renderCost: (amount: number) => string;
  leaving: boolean;
  faded: string | undefined;
  delay: number;
  windowId: string | null;
  keyboardOpen: boolean;
  onOpenWindow: (agent: PoolAgent, keyboard: boolean, force?: boolean) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  register: (id: string, element: HTMLDivElement) => () => void;
}

function SubCard(props: SubCardProps): JSX.Element {
  const steps = (): readonly PoolStep[] => props.agent.steps ?? [];
  const status = (): PoolStatus => props.agent.status;
  const waiting = (): boolean => status() === "waiting";
  const canResolve = (): boolean =>
    Boolean(props.onResolve) && (waiting() || status() === "failed");
  const hasWindow = (): boolean => steps().length > 0 || canResolve();
  const clickable = (): boolean => !props.leaving && (Boolean(props.onSelect) || hasWindow());
  const windowOpen = (): boolean => props.windowId === props.agent.id && !props.leaving;
  const doneCount = (): number =>
    steps().filter((step) => (step.status ?? "done") === "done").length;

  const toggle = (keyboard: boolean): void => {
    props.onSelect?.(props.agent);
    if (hasWindow()) props.onOpenWindow(props.agent, keyboard);
  };

  let unregister: (() => void) | undefined;
  let surface: HTMLDivElement | undefined;

  onSettled(() => () => unregister?.());

  return (
    <Popover
      open={windowOpen()}
      onOpenChange={(open) => {
        if (!open) props.onOpenWindow(props.agent, false);
      }}
    >
      <div
        class="ui-agfc__sub"
        ref={(element) => {
          surface = element;
          unregister = props.register(props.agent.id, element);
        }}
        data-status={status()}
        data-faded={props.faded}
        data-leaving={props.leaving ? "" : undefined}
        data-popped={windowOpen() ? "" : undefined}
        data-clickable={clickable() ? "" : undefined}
        tabindex={clickable() ? 0 : undefined}
        aria-haspopup={hasWindow() ? "dialog" : undefined}
        aria-expanded={hasWindow() ? (windowOpen() ? "true" : "false") : undefined}
        onClick={() => {
          if (!clickable()) return;
          toggle(false);
        }}
        onKeyDown={(event) => {
          if (!clickable()) return;
          if (event.target !== event.currentTarget) return;
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          toggle(true);
        }}
        style={{ "animation-delay": `${props.leaving ? props.delay : props.delay + CARD_DELAY}ms` }}
      >
        <CardHead agent={props.agent} />
        <span class="ui-agfc__task" title={props.agent.task}>
          <ToolMarks tools={props.agent.tools ?? []} />
          <span class="ui-agfc__task-text" dir="auto">
            {props.agent.task}
          </span>
        </span>
        <div class="ui-agfc__meta">
          <CostLine agent={props.agent} now={props.now} renderCost={props.renderCost} />
          <Show when={canResolve()}>
            <Button
              unstyled
              type="button"
              class="ui-agfc__review"
              tabindex={-1}
              aria-hidden="true"
              onClick={(event) => {
                event.stopPropagation();
                props.onOpenWindow(props.agent, false, true);
              }}
            >
              {waiting() ? "Answer" : "Resolve"}
            </Button>
          </Show>
          <Show when={!canResolve() && steps().length > 0}>
            <span class="ui-agfc__count">
              {steps().length === 1 ? "1 task" : `${formatCount(steps().length)} tasks`}
            </span>
          </Show>
        </div>

        <Show when={windowOpen()}>
          <PopoverContent
            unstyled
            inline
            class="ui-agfc__pop"
            role="dialog"
            aria-label={
              canResolve()
                ? `${props.agent.name}: ${STATUS_LABEL[status()]}`
                : `Tasks of ${props.agent.name}`
            }
            onClick={(event) => event.stopPropagation()}
            initialFocus={props.keyboardOpen ? "auto" : "none"}
            finalFocus={() => surface}
            render={(partProps) => <div {...partProps} />}
          >
            <Show when={canResolve()}>
              <div class="ui-agfc__ask">
                <span class="ui-agfc__ask-label">{waiting() ? "Needs your answer" : "Failed"}</span>
                <p class="ui-agfc__ask-text" dir="auto">
                  {(waiting() ? props.agent.ask : props.agent.error) ??
                    (waiting() ? "It waits for your go-ahead." : "It stopped with an error.")}
                </p>
                <span class="ui-agfc__ask-actions">
                  <Button
                    unstyled
                    type="button"
                    class="ui-agfc__btn"
                    onClick={() => props.onResolve?.(props.agent, waiting() ? "reject" : "dismiss")}
                  >
                    {waiting() ? "Reject" : "Dismiss"}
                  </Button>
                  <Button
                    unstyled
                    type="button"
                    class="ui-agfc__btn ui-agfc__btn--primary"
                    onClick={() => props.onResolve?.(props.agent, waiting() ? "approve" : "retry")}
                  >
                    {waiting() ? "Approve" : "Retry"}
                  </Button>
                </span>
              </div>
            </Show>

            <Show when={steps().length > 0}>
              <div class="ui-agfc__pop-head">
                <span>Tasks</span>
                <span>{`${formatCount(doneCount())}/${formatCount(steps().length)} done`}</span>
              </div>
              <ol class="ui-agfc__steps">
                <For each={steps()} keyed={false}>
                  {(step, index) => {
                    const stepStatus = (): PoolStepStatus => step().status ?? "done";
                    return (
                      <li
                        class="ui-agfc__step"
                        data-status={stepStatus()}
                        style={{
                          "animation-delay": `${STEP_DELAY + Math.min(index, MAX_STAGGER) * STEP_STAGGER}ms`,
                        }}
                      >
                        <Show when={step().tool}>
                          <span class="ui-agfc__tool" aria-hidden="true">
                            <PoolMark name={step().tool ?? ""} />
                          </span>
                        </Show>
                        <span class="ui-agfc__step-title" dir="auto" title={step().title}>
                          {step().title}
                        </span>
                        <span class="ui-agfc__step-end">
                          {stepStatus() === "done" ? (
                            <>
                              <span class="ui-agfc__sr">Done, </span>
                              {step().took === undefined
                                ? "Done"
                                : formatDuration(step().took ?? 0)}
                            </>
                          ) : stepStatus() === "running" ? (
                            <span class="ui-agfc__amount" data-live="">
                              Running
                            </span>
                          ) : stepStatus() === "stopped" ? (
                            "Skipped"
                          ) : (
                            STEP_LABEL[stepStatus()]
                          )}
                        </span>
                      </li>
                    );
                  }}
                </For>
              </ol>
            </Show>
          </PopoverContent>
        </Show>
      </div>
    </Popover>
  );
}

interface HangProps {
  agent: PoolAgent;
  now: number;
  renderCost: (amount: number) => string;
  leaving: boolean;
  fadedOf: (id: string) => string | undefined;
  enteringDelayOf: (id: string) => number;
  leavingDelayOf: (id: string) => number;
  windowId: string | null;
  keyboardOpen: boolean;
  onOpenWindow: (agent: PoolAgent, keyboard: boolean, force?: boolean) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  register: (id: string, element: HTMLDivElement) => () => void;
}

function Hang(props: HangProps): JSX.Element {
  const kids = (): readonly PoolAgent[] => childrenOf(props.agent);

  return (
    <div
      class="ui-agfc__hang"
      role="treeitem"
      aria-expanded={kids().length > 0 ? "true" : undefined}
      aria-label={`${props.agent.name}: ${STATUS_LABEL[props.agent.status]}`}
    >
      <SubCard
        agent={props.agent}
        now={props.now}
        renderCost={props.renderCost}
        leaving={props.leaving}
        faded={props.fadedOf(props.agent.id)}
        delay={
          props.leaving
            ? props.leavingDelayOf(props.agent.id)
            : props.enteringDelayOf(props.agent.id)
        }
        windowId={props.windowId}
        keyboardOpen={props.keyboardOpen}
        onOpenWindow={props.onOpenWindow}
        onResolve={props.onResolve}
        onSelect={props.onSelect}
        register={props.register}
      />
      <Show when={kids().length > 0}>
        <div class="ui-agfc__below" role="group">
          <For each={kids()} keyed={(child) => child.id}>
            {(child) => (
              <Hang
                agent={child()}
                now={props.now}
                renderCost={props.renderCost}
                leaving={props.leaving}
                fadedOf={props.fadedOf}
                enteringDelayOf={props.enteringDelayOf}
                leavingDelayOf={props.leavingDelayOf}
                windowId={props.windowId}
                keyboardOpen={props.keyboardOpen}
                onOpenWindow={props.onOpenWindow}
                onResolve={props.onResolve}
                onSelect={props.onSelect}
                register={props.register}
              />
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

interface BranchProps {
  agent: PoolAgent;
  exit: number;
  leaving: boolean;
  now: number;
  renderCost: (amount: number) => string;
  treeId: string;
  fadedOf: (id: string) => string | undefined;
  enteringDelayOf: (id: string) => number;
  leavingDelayOf: (id: string) => number;
  windowId: string | null;
  keyboardOpen: boolean;
  onOpenWindow: (agent: PoolAgent, keyboard: boolean, force?: boolean) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  register: (id: string, element: HTMLDivElement) => () => void;
  branchRef: (element: HTMLDivElement | null) => void;
}

function Branch(props: BranchProps): JSX.Element {
  const kids = (): readonly PoolAgent[] => childrenOf(props.agent);

  return (
    <div
      class="ui-agfc__branch"
      ref={(element) => props.branchRef(element)}
      id={props.treeId}
      role="tree"
      aria-label={`Sub-agents of ${props.agent.name}`}
      data-leaving={props.leaving ? "" : undefined}
      style={withVars({ "--ui-agfc-exit": `${props.exit}ms` })}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && !props.leaving) {
          event.currentTarget.dataset.settled = "";
        }
      }}
    >
      <div class="ui-agfc__branch-in">
        <Show when={kids().length > 0} fallback={<p class="ui-agfc__empty">No sub-agents yet</p>}>
          <For each={kids()} keyed={(child) => child.id}>
            {(child) => (
              <Hang
                agent={child()}
                now={props.now}
                renderCost={props.renderCost}
                leaving={props.leaving}
                fadedOf={props.fadedOf}
                enteringDelayOf={props.enteringDelayOf}
                leavingDelayOf={props.leavingDelayOf}
                windowId={props.windowId}
                keyboardOpen={props.keyboardOpen}
                onOpenWindow={props.onOpenWindow}
                onResolve={props.onResolve}
                onSelect={props.onSelect}
                register={props.register}
              />
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}

interface Link {
  id: string;
  d: string;
  muted: boolean;
}

interface Dot {
  id: string;
  at: readonly [number, number];
  muted: boolean;
}

interface Geometry {
  key: string | null;
  links: Link[];
  dots: Dot[];
  w: number;
  h: number;
}

interface DelayBook {
  key: string | null;
  values: Map<string, number>;
  settled: boolean;
}

const NO_GEOMETRY: Geometry = { key: null, links: [], dots: [], w: 0, h: 0 };

export function AgentFleet(props: AgentFleetProps): JSX.Element {
  const uid = createUniqueId();
  const [open, setOpen] = useChange<string | null>(
    () => props.open,
    untrack(() =>
      props.defaultOpen === undefined ? (props.agents[0]?.id ?? null) : props.defaultOpen,
    ),
    props.onOpenChange,
  );

  const highlightPath = createMemo<string[] | null>(() => {
    const target = props.highlight;
    if (!target) return null;
    return props.agents.reduce<string[] | null>(
      (found, agent) => found ?? pathTo(agent, target, []),
      null,
    );
  });
  const highlightRoot = createMemo<PoolAgent | undefined>(() => {
    if (!highlightPath()) return undefined;
    return props.agents.find((agent) => pathTo(agent, props.highlight ?? "", []));
  });
  const fadedOf = (id: string): string | undefined =>
    highlightRoot() && !highlightPath()?.includes(id) ? "" : undefined;
  const wantedOpen = (): string | null => {
    const root = highlightRoot();
    return root ? root.id : open();
  };

  const [committedId, setCommittedId] = createSignal<string | null>(untrack(() => wantedOpen()));
  const [leaving, setLeaving] = createSignal(false);
  const [windowId, setWindowId] = createSignal<string | null>(null);
  const [keyboardOpen, setKeyboardOpen] = createSignal(false);
  const [focusedId, setFocusedId] = createSignal<string | null>(null);
  const [wide, setWide] = createSignal(true);
  const [geometry, setGeometry] = createSignal<Geometry>(NO_GEOMETRY);
  const [delayBook, setDelayBook] = createSignal<DelayBook>({
    key: null,
    values: new Map(),
    settled: false,
  });

  let rootEl: HTMLDivElement | undefined;
  let bodyEl: HTMLDivElement | undefined;
  let branchEl: HTMLDivElement | null = null;
  const mainNodes = new Map<string, HTMLButtonElement>();
  const subNodes = new Map<string, HTMLDivElement>();
  let signature = "";
  let settleUntil = 0;
  let frame = 0;
  let measureRef: () => void = () => {};

  const depth = createMemo(() => Math.max(1, ...props.agents.map(maxDepthOf)));

  const totals = createMemo(() => {
    const next = { running: 0, needs: 0, subs: 0, cost: 0 };
    for (const agent of props.agents) {
      for (const node of flattenOf(agent)) {
        if (node.status === "running") next.running += 1;
        if (node.status === "waiting") next.needs += 1;
      }
      next.cost += branchCost(agent);
      next.subs += descendantsOf(agent).length;
    }
    return next;
  });
  const live = (): boolean => totals().running > 0;
  const now = useNow(live, () => props.now);

  const committed = createMemo<PoolAgent | null>(
    () => props.agents.find((agent) => agent.id === committedId()) ?? null,
  );
  const cards = createMemo<PoolAgent[]>(() =>
    committed() ? descendantsOf(committed() as PoolAgent) : [],
  );
  const exit = createMemo(() => exitMs(cards().length));
  const cardIndex = createMemo(() => new Map(cards().map((card, index) => [card.id, index])));
  const enteringDelayOf = (id: string): number => {
    const book = delayBook();
    const index = cardIndex().get(id) ?? 0;
    if (book.key !== committedId()) return Math.min(index, MAX_STAGGER) * STAGGER_MS;
    const known = book.values.get(id);
    if (known !== undefined) return known;
    return book.settled ? 0 : Math.min(index, MAX_STAGGER) * STAGGER_MS;
  };
  const leavingDelayOf = (id: string): number =>
    Math.min(cards().length - 1 - (cardIndex().get(id) ?? 0), MAX_STAGGER) * STAGGER_MS;

  const hasFocused = (): boolean =>
    focusedId() !== null && props.agents.some((agent) => agent.id === focusedId());
  const tabStop = (): string | null =>
    hasFocused()
      ? focusedId()
      : wantedOpen() !== null && props.agents.some((agent) => agent.id === wantedOpen())
        ? wantedOpen()
        : (props.agents[0]?.id ?? null);

  const kick = (duration: number): void => {
    settleUntil = Math.max(settleUntil, performance.now() + duration);
    if (frame) return;
    const loop = () => {
      measureRef();
      frame = performance.now() < settleUntil ? requestAnimationFrame(loop) : 0;
    };
    frame = requestAnimationFrame(loop);
  };

  const setMain = (id: string, element: HTMLButtonElement | null): (() => void) => {
    if (element) mainNodes.set(id, element);
    return () => {
      if (mainNodes.get(id) === element) mainNodes.delete(id);
    };
  };

  const registerSub = (id: string, element: HTMLDivElement): (() => void) => {
    subNodes.set(id, element);
    return () => {
      if (subNodes.get(id) === element) subNodes.delete(id);
    };
  };

  const setBranch = (element: HTMLDivElement | null): void => {
    branchEl = element;
  };

  // The tree that was open leaves first — bottom card first — then the next one rises in.
  // Key off values: agents arrive as fresh objects each tick, so tracking cards()
  // identity would restart the exit timer every tick and the tree never swaps.
  const leaveKey = createMemo(
    () => `${wantedOpen()}\u0000${committedId()}\u0000${cards().length}\u0000${exit()}`,
  );
  createEffect(leaveKey, () => {
    const wanted = untrack(wantedOpen);
    const shown = untrack(committedId);
    const count = untrack(() => cards().length);
    const ms = untrack(exit);
    if (wanted === shown) {
      setLeaving(() => false);
      return;
    }
    if (count === 0 || prefersReduced()) {
      setCommittedId(() => wanted);
      setLeaving(() => false);
      return;
    }
    setLeaving(() => true);
    const timer = window.setTimeout(() => {
      setCommittedId(() => wanted);
      setLeaving(() => false);
    }, ms + 40);
    return () => window.clearTimeout(timer);
  });

  createEffect(
    () => [wantedOpen(), committedId()] as const,
    ([wanted, shown]) => {
      if (wanted === null && shown === null) return undefined;
      setWindowId(() => null);
      setKeyboardOpen(() => false);
      return undefined;
    },
  );

  // Enter delays persist per open tree: the first batch staggers, later arrivals rise at once.
  createEffect(
    () => [props.agents, committedId()] as const,
    ([agents, id]) => {
      const agent = agents.find((item) => item.id === id);
      const ids = agent ? descendantsOf(agent).map((item) => item.id) : [];
      setDelayBook((previous) => {
        if (previous.key !== id) {
          const values = new Map<string, number>();
          ids.forEach((value, index) =>
            values.set(value, Math.min(index, MAX_STAGGER) * STAGGER_MS),
          );
          return { key: id, values, settled: true };
        }
        const missing = ids.filter((value) => !previous.values.has(value));
        if (missing.length === 0)
          return previous.settled ? previous : { ...previous, settled: true };
        const values = new Map(previous.values);
        for (const value of missing) values.set(value, 0);
        return { key: previous.key, values, settled: true };
      });
      return undefined;
    },
  );

  onSettled(() => () => {
    if (frame) cancelAnimationFrame(frame);
  });

  // Geometry and the tree's centered place, re-measured after every commit while anything moves.
  const measure = (input: {
    agents: readonly PoolAgent[];
    committedId: string | null;
    depth: number;
  }): void => {
    const body = bodyEl;
    const root = rootEl;
    if (!body || !root) return;

    const offsetOf = (element: HTMLElement) => {
      let x = 0;
      let y = 0;
      let current: HTMLElement | null = element;
      while (current && current !== body) {
        x += current.offsetLeft;
        y += current.offsetTop;
        current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null;
      }
      return { x, y, w: element.offsetWidth, h: element.offsetHeight };
    };

    const style = getComputedStyle(root);
    const px = (name: string, fallback: number) => {
      const value = parseFloat(style.getPropertyValue(name));
      return Number.isFinite(value) ? value : fallback;
    };
    const threshold =
      px("--ui-agfc-main-w", MAIN_W) +
      px("--ui-agfc-gap", GAP) +
      px("--ui-agfc-card-w", CARD_W) +
      px("--ui-agfc-indent", INDENT) * (input.depth - 1);
    const isWide = root.offsetWidth >= threshold;
    setWide((previous) => (previous === isWide ? previous : isWide));

    const agent = input.agents.find((item) => item.id === input.committedId) ?? null;
    const links: Link[] = [];
    const dots: Dot[] = [];

    if (agent) {
      const main = mainNodes.get(agent.id);
      const branch = branchEl;
      if (isWide && main && branch) {
        const center = main.offsetTop + main.offsetHeight / 2 - branch.offsetHeight / 2;
        const top = Math.round(
          Math.max(0, Math.min(center, body.offsetHeight - branch.offsetHeight)),
        );
        if (branch.style.marginTop !== `${top}px`) {
          const animate = branch.style.marginTop !== "" && !prefersReduced();
          branch.style.transition = animate ? `margin-top ${CENTER_MS}ms ${EASE}` : "none";
          branch.style.marginTop = `${top}px`;
          if (animate) kick(460);
        }
      } else if (branch && branch.style.marginTop !== "") {
        branch.style.transition = "none";
        branch.style.marginTop = "";
      }

      const walk = (node: PoolAgent, element: HTMLElement, top: boolean) => {
        const kids = childrenOf(node);
        if (kids.length === 0) return;
        const from = offsetOf(element);
        let anyLive = false;
        for (const kid of kids) {
          const kidElement = subNodes.get(kid.id);
          if (!kidElement) continue;
          const to = offsetOf(kidElement);
          if (!mutedStatus(kid.status)) anyLive = true;
          let d: string;
          if (top) {
            const sx = from.x + from.w;
            const sy = from.y + from.h / 2;
            const tx = to.x;
            const ty = to.y + 21;
            const dy = ty - sy;
            if (Math.abs(dy) < 1) {
              d = `M${sx} ${sy}H${tx}`;
            } else {
              const mid = Math.round(sx + (tx - sx) / 2);
              const bend = Math.max(0, Math.min(8, Math.abs(dy) / 2, (tx - sx) / 4));
              const dir = Math.sign(dy);
              d =
                `M${sx} ${sy}H${mid - bend}` +
                `Q${mid} ${sy} ${mid} ${sy + dir * bend}` +
                `V${ty - dir * bend}` +
                `Q${mid} ${ty} ${mid + bend} ${ty}` +
                `H${tx}`;
            }
          } else {
            const sx = from.x + 21;
            const sy = from.y + from.h;
            const tx = to.x;
            const ty = to.y + 21;
            if (tx - sx < 2) {
              d = `M${sx} ${sy}V${to.y}`;
            } else {
              const bend = Math.max(0, Math.min(8, (tx - sx) / 2, (ty - sy) / 2));
              d = `M${sx} ${sy}V${ty - bend}Q${sx} ${ty} ${sx + bend} ${ty}H${tx}`;
            }
          }
          links.push({ id: kid.id, d, muted: mutedStatus(kid.status) });
          walk(kid, kidElement, false);
        }
        dots.push({
          id: node.id,
          at: [from.x + (top ? from.w : 21), from.y + (top ? from.h / 2 : from.h)],
          muted: !anyLive,
        });
      };
      if (main) walk(agent, main, isWide);
    }

    const measured = {
      key: input.committedId,
      links,
      dots,
      w: body.offsetWidth,
      h: body.offsetHeight,
    };
    const next = JSON.stringify(measured);
    if (next !== signature) {
      signature = next;
      setGeometry(() => measured);
    }
  };

  const measureNow = (): void => {
    untrack(() => measure({ agents: props.agents, committedId: committedId(), depth: depth() }));
  };
  measureRef = measureNow;

  createEffect(
    () => [props.agents, committedId(), depth(), wide()] as const,
    ([agents, id, levels]) => {
      measure({ agents, committedId: id, depth: levels });
      return undefined;
    },
  );

  onSettled(() => {
    const root = rootEl;
    const body = bodyEl;
    if (!root || !body || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measureRef());
    observer.observe(root);
    observer.observe(body);
    return () => observer.disconnect();
  });

  const toggleOpen = (id: string): void => {
    setWindowId(() => null);
    setOpen(wantedOpen() === id ? null : id);
  };

  const moveFocus = (
    event: KeyboardEvent & { currentTarget: HTMLButtonElement },
    index: number,
  ): void => {
    const step =
      event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowUp"
          ? -1
          : event.key === "Home"
            ? -index
            : event.key === "End"
              ? props.agents.length - 1 - index
              : 0;
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const target = props.agents[index + step];
    if (!target || step === 0) return;
    event.preventDefault();
    mainNodes.get(target.id)?.focus();
  };

  const openWindow = (agent: PoolAgent, keyboard: boolean, force = false): void => {
    setKeyboardOpen(() => keyboard);
    setWindowId((current) => (force ? agent.id : current === agent.id ? null : agent.id));
  };

  const subtitle = (): string =>
    totals().subs > 0
      ? totals().subs === 1
        ? " / 1 sub-agent"
        : ` / ${formatCount(totals().subs)} sub-agents`
      : "";

  const renderCost = (): ((amount: number) => string) =>
    props.renderCost === undefined ? costText : props.renderCost;

  const shownLinks = (): Link[] => (geometry().key === committedId() ? geometry().links : []);
  const shownDots = (): Dot[] => (geometry().key === committedId() ? geometry().dots : []);

  const branchProps = (_agent: PoolAgent) => ({
    exit: exit(),
    leaving: leaving(),
    now: now(),
    renderCost: renderCost(),
    treeId: `${uid}-tree`,
    fadedOf,
    enteringDelayOf,
    leavingDelayOf,
    windowId: windowId(),
    keyboardOpen: keyboardOpen(),
    onOpenWindow: openWindow,
    onResolve: props.onResolve,
    onSelect: props.onSelect,
    register: registerSub,
    branchRef: setBranch,
  });

  return (
    <div
      class={cn("ui-agfc", props.className)}
      ref={(node) => {
        rootEl = node;
      }}
      data-wide={wide() ? "" : undefined}
      style={withVars({ "--ui-agfc-depth": depth() })}
    >
      <header class="ui-agfc__bar">
        <span class="ui-agfc__spark">
          <SparkIcon />
        </span>
        <span
          class="ui-agfc__title"
          dir="auto"
          title={props.title === undefined ? "Agents" : props.title}
        >
          {props.title === undefined ? "Agents" : props.title}
        </span>
        <span class="ui-agfc__sum" aria-live="polite">
          <span>
            {props.agents.length === 1 ? "1 agent" : `${formatCount(props.agents.length)} agents`}
            {subtitle()}
          </span>
          <Show when={totals().running > 0}>
            <span>{`${formatCount(totals().running)} running`}</span>
          </Show>
          <Show when={totals().needs > 0}>
            <span>{`${formatCount(totals().needs)} needs you`}</span>
          </Show>
          <span class="ui-agfc__sum-cost">
            <span class="ui-agfc__amount" data-live={live() ? "" : undefined}>
              {renderCost()(totals().cost)}
            </span>
          </span>
        </span>
      </header>

      <div
        class="ui-agfc__body"
        ref={(node) => {
          bodyEl = node;
        }}
        data-pop={windowId() ? "" : undefined}
      >
        <svg class="ui-agfc__links" width={geometry().w} height={geometry().h} aria-hidden="true">
          <For each={shownLinks()} keyed={(link) => link.id}>
            {(link) => (
              <path
                d={link().d}
                pathLength={1}
                class="ui-agfc__link"
                data-muted={link().muted ? "" : undefined}
                data-leaving={leaving() ? "" : undefined}
                style={{
                  "animation-delay": `${
                    leaving() ? leavingDelayOf(link().id) : enteringDelayOf(link().id)
                  }ms`,
                }}
              />
            )}
          </For>
        </svg>

        <div class="ui-agfc__list" data-picked={wantedOpen() ? "" : undefined}>
          <Show when={props.agents.length === 0}>
            <p class="ui-agfc__none">No agents at work</p>
          </Show>
          <For each={props.agents} keyed={(agent) => agent.id}>
            {(agent, index) => {
              const isOpen = (): boolean => agent().id === wantedOpen();
              const hasSubs = (): boolean => childrenOf(agent()).length > 0;
              const phrase = (): Phrase => phraseOf(agent());
              const share = (): number => shareOf(agent());
              let unregisterMain: (() => void) | undefined;
              onSettled(() => () => unregisterMain?.());
              return (
                <>
                  <Button
                    unstyled
                    type="button"
                    class="ui-agfc__main"
                    ref={(element) => {
                      unregisterMain = setMain(agent().id, element);
                    }}
                    data-status={agent().status}
                    data-faded={fadedOf(agent().id)}
                    data-open={isOpen() ? "" : undefined}
                    aria-expanded={isOpen() ? "true" : "false"}
                    aria-controls={agent().id === committedId() ? `${uid}-tree` : undefined}
                    tabindex={agent().id === tabStop() ? 0 : -1}
                    onClick={() => toggleOpen(agent().id)}
                    onKeyDown={(event) => moveFocus(event, index())}
                    onFocusIn={() => setFocusedId(() => agent().id)}
                  >
                    <CardHead agent={agent()} />
                    <span class="ui-agfc__task" title={agent().task}>
                      <ToolMarks tools={agent().tools ?? []} />
                      <span class="ui-agfc__task-text" dir="auto">
                        {agent().task}
                      </span>
                    </span>
                    <span class="ui-agfc__foot">
                      <span class="ui-agfc__say" data-kind={phrase().kind}>
                        <Show when={hasSubs()}>
                          <svg
                            class="ui-agfc__ring"
                            width="10"
                            height="10"
                            viewBox="0 0 12 12"
                            aria-hidden="true"
                          >
                            <circle cx="6" cy="6" r="5.25" class="ui-agfc__ring-edge" />
                            <circle
                              cx="6"
                              cy="6"
                              r="1.75"
                              pathLength={1}
                              class="ui-agfc__ring-pie"
                              style={{ "stroke-dashoffset": Math.max(0, 1 - share()) }}
                            />
                          </svg>
                        </Show>
                        <span class="ui-agfc__say-text">{phrase().text}</span>
                      </span>
                      <CostLine agent={agent()} now={now()} renderCost={renderCost()} />
                    </span>
                  </Button>
                  <Show when={!wide() && agent().id === committedId() ? committed() : null}>
                    {(card) => (
                      <Branch agent={card() ?? agent()} {...branchProps(card() ?? agent())} />
                    )}
                  </Show>
                </>
              );
            }}
          </For>
        </div>

        <Show when={wide()}>
          <div class="ui-agfc__side">
            <Show when={committed()}>
              {(card) => (
                <Branch agent={card() as PoolAgent} {...branchProps(card() as PoolAgent)} />
              )}
            </Show>
          </div>
        </Show>

        <svg
          class="ui-agfc__links ui-agfc__dots"
          width={geometry().w}
          height={geometry().h}
          aria-hidden="true"
        >
          <For each={shownDots()} keyed={(dot) => dot.id}>
            {(dot) => (
              <circle
                cx={dot().at[0]}
                cy={dot().at[1]}
                r={3.25}
                class="ui-agfc__dot"
                data-muted={dot().muted ? "" : undefined}
                data-leaving={leaving() ? "" : undefined}
                style={leaving() ? { "animation-delay": `${exit() - EXIT_BASE}ms` } : undefined}
              />
            )}
          </For>
        </svg>
      </div>
    </div>
  );
}
