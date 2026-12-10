"use client";

import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import { PoolMark, SparkIcon, StatusGlyph } from "./agent-fleet-icons";
import "@danzatsu/agent-ui-core/css/agent-fleet/agent-fleet.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";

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
  avatar?: ReactNode;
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

function ToolMarks({ tools }: { tools: readonly string[] }) {
  if (tools.length === 0) return null;
  const shown = tools.length > 4 ? tools.slice(0, 3) : tools;
  const overflow = tools.length > 4 ? tools.length - 3 : 0;
  return (
    <span className="ui-agfc__tools" aria-hidden="true">
      {shown.map((tool, index) => {
        // A run can call the same tool twice, so the slot is part of the key.
        const toolKey = `${tool}:${index}`;
        return (
          <span className="ui-agfc__tool" key={toolKey}>
            <PoolMark name={tool} />
          </span>
        );
      })}
      {overflow > 0 && <span className="ui-agfc__tool ui-agfc__tool--more">{`+${overflow}`}</span>}
    </span>
  );
}

function CardHead({ agent }: { agent: PoolAgent }) {
  return (
    <span className="ui-agfc__top">
      <span className="ui-agfc__avatar" data-logo={agent.avatar ? "" : undefined}>
        {agent.avatar ?? initialsOf(agent.name)}
      </span>
      <span className="ui-agfc__who">
        <span className="ui-agfc__name" dir="auto" title={agent.name}>
          {agent.name}
        </span>
        {agent.model && (
          <span className="ui-agfc__model" title={agent.model}>
            {agent.model}
          </span>
        )}
      </span>
      <span className="ui-agfc__status" data-status={agent.status}>
        <StatusGlyph status={agent.status} />
        {STATUS_LABEL[agent.status]}
      </span>
    </span>
  );
}

interface CostProps {
  agent: PoolAgent;
  now: number;
  renderCost: (amount: number) => string;
}

function CostLine({ agent, now, renderCost }: CostProps) {
  const live = flattenOf(agent).some((node) => node.status === "running");
  const until =
    agent.ended ??
    (agent.status === "running" || agent.status === "waiting" ? undefined : agent.started);
  return (
    <span
      className="ui-agfc__cost"
      title={childrenOf(agent).length > 0 ? "With its sub-agents" : undefined}
    >
      <span className="ui-agfc__amount" data-live={live ? "" : undefined}>
        {renderCost(branchCost(agent))}
      </span>
      {agent.started !== undefined && (
        <span className="ui-agfc__time">{` · ${formatDuration((until ?? now) - agent.started)}`}</span>
      )}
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
  register: (id: string, element: HTMLDivElement | null) => void;
}

function SubCard({
  agent,
  now,
  renderCost,
  leaving,
  faded,
  delay,
  windowId,
  keyboardOpen,
  onOpenWindow,
  onResolve,
  onSelect,
  register,
}: SubCardProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const steps = agent.steps ?? [];
  const status = agent.status;
  const waiting = status === "waiting";
  const canResolve = Boolean(onResolve) && (waiting || status === "failed");
  const hasWindow = steps.length > 0 || canResolve;
  const clickable = !leaving && (Boolean(onSelect) || hasWindow);
  const windowOpen = windowId === agent.id && !leaving;

  const toggle = (keyboard: boolean) => {
    onSelect?.(agent);
    if (hasWindow) onOpenWindow(agent, keyboard);
  };

  const doneCount = steps.filter((step) => (step.status ?? "done") === "done").length;

  return (
    <Popover
      open={windowOpen}
      onOpenChange={(open) => {
        if (!open) onOpenWindow(agent, false);
      }}
    >
      {/* The card is a pointer shortcut for keyboard users: the treeitem above it carries the name. */}
      <div
        className="ui-agfc__sub"
        ref={(element) => {
          surfaceRef.current = element;
          register(agent.id, element);
        }}
        data-status={status}
        data-faded={faded}
        data-leaving={leaving ? "" : undefined}
        data-popped={windowOpen ? "" : undefined}
        data-clickable={clickable ? "" : undefined}
        tabIndex={clickable ? 0 : undefined}
        aria-haspopup={hasWindow ? "dialog" : undefined}
        aria-expanded={hasWindow ? windowOpen : undefined}
        onClick={clickable ? () => toggle(false) : undefined}
        onKeyDown={
          clickable
            ? (event: ReactKeyboardEvent<HTMLDivElement>) => {
                if (event.target !== event.currentTarget) return;
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                toggle(true);
              }
            : undefined
        }
        style={{ animationDelay: `${leaving ? delay : delay + CARD_DELAY}ms` }}
      >
        <CardHead agent={agent} />
        <span className="ui-agfc__task" title={agent.task}>
          <ToolMarks tools={agent.tools ?? []} />
          <span className="ui-agfc__task-text" dir="auto">
            {agent.task}
          </span>
        </span>
        <div className="ui-agfc__meta">
          <CostLine agent={agent} now={now} renderCost={renderCost} />
          {canResolve ? (
            <Button
              unstyled
              type="button"
              className="ui-agfc__review"
              tabIndex={-1}
              aria-hidden="true"
              onClick={(event) => {
                event.stopPropagation();
                onOpenWindow(agent, false, true);
              }}
            >
              {waiting ? "Answer" : "Resolve"}
            </Button>
          ) : steps.length > 0 ? (
            <span className="ui-agfc__count">
              {steps.length === 1 ? "1 task" : `${formatCount(steps.length)} tasks`}
            </span>
          ) : null}
        </div>

        {windowOpen && (
          <PopoverContent
            unstyled
            inline
            className="ui-agfc__pop"
            role="dialog"
            aria-label={
              canResolve ? `${agent.name}: ${STATUS_LABEL[status]}` : `Tasks of ${agent.name}`
            }
            onClick={(event) => event.stopPropagation()}
            initialFocus={keyboardOpen ? "auto" : "none"}
            finalFocus={() => surfaceRef.current}
            render={<div />}
          >
            {canResolve && (
              <div className="ui-agfc__ask">
                <span className="ui-agfc__ask-label">
                  {waiting ? "Needs your answer" : "Failed"}
                </span>
                <p className="ui-agfc__ask-text" dir="auto">
                  {(waiting ? agent.ask : agent.error) ??
                    (waiting ? "It waits for your go-ahead." : "It stopped with an error.")}
                </p>
                <span className="ui-agfc__ask-actions">
                  <Button
                    unstyled
                    type="button"
                    className="ui-agfc__btn"
                    onClick={() => onResolve?.(agent, waiting ? "reject" : "dismiss")}
                  >
                    {waiting ? "Reject" : "Dismiss"}
                  </Button>
                  <Button
                    unstyled
                    type="button"
                    className="ui-agfc__btn ui-agfc__btn--primary"
                    onClick={() => onResolve?.(agent, waiting ? "approve" : "retry")}
                  >
                    {waiting ? "Approve" : "Retry"}
                  </Button>
                </span>
              </div>
            )}

            {steps.length > 0 && (
              <>
                <div className="ui-agfc__pop-head">
                  <span>Tasks</span>
                  <span>{`${formatCount(doneCount)}/${formatCount(steps.length)} done`}</span>
                </div>
                <ol className="ui-agfc__steps">
                  {steps.map((step, index) => {
                    const stepStatus = step.status ?? "done";
                    // Steps can repeat a title, so the slot is part of the key.
                    const stepKey = `${step.title}:${index}`;
                    return (
                      <li
                        className="ui-agfc__step"
                        key={stepKey}
                        data-status={stepStatus}
                        style={{
                          animationDelay: `${STEP_DELAY + Math.min(index, MAX_STAGGER) * STEP_STAGGER}ms`,
                        }}
                      >
                        {step.tool && (
                          <span className="ui-agfc__tool" aria-hidden="true">
                            <PoolMark name={step.tool} />
                          </span>
                        )}
                        <span className="ui-agfc__step-title" dir="auto" title={step.title}>
                          {step.title}
                        </span>
                        <span className="ui-agfc__step-end">
                          {stepStatus === "done" ? (
                            <>
                              <span className="ui-agfc__sr">Done, </span>
                              {step.took === undefined ? "Done" : formatDuration(step.took)}
                            </>
                          ) : stepStatus === "running" ? (
                            <span className="ui-agfc__amount" data-live="">
                              Running
                            </span>
                          ) : stepStatus === "stopped" ? (
                            "Skipped"
                          ) : (
                            STEP_LABEL[stepStatus]
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </PopoverContent>
        )}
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
  register: (id: string, element: HTMLDivElement | null) => void;
}

function Hang({
  agent,
  now,
  renderCost,
  leaving,
  fadedOf,
  enteringDelayOf,
  leavingDelayOf,
  windowId,
  keyboardOpen,
  onOpenWindow,
  onResolve,
  onSelect,
  register,
}: HangProps) {
  const kids = childrenOf(agent);
  return (
    <div
      className="ui-agfc__hang"
      role="treeitem"
      aria-expanded={kids.length > 0 ? true : undefined}
      aria-label={`${agent.name}: ${STATUS_LABEL[agent.status]}`}
    >
      <SubCard
        agent={agent}
        now={now}
        renderCost={renderCost}
        leaving={leaving}
        faded={fadedOf(agent.id)}
        delay={leaving ? leavingDelayOf(agent.id) : enteringDelayOf(agent.id)}
        windowId={windowId}
        keyboardOpen={keyboardOpen}
        onOpenWindow={onOpenWindow}
        onResolve={onResolve}
        onSelect={onSelect}
        register={register}
      />
      {kids.length > 0 && (
        <div className="ui-agfc__below" role="group">
          {kids.map((child) => (
            <Hang
              key={child.id}
              agent={child}
              now={now}
              renderCost={renderCost}
              leaving={leaving}
              fadedOf={fadedOf}
              enteringDelayOf={enteringDelayOf}
              leavingDelayOf={leavingDelayOf}
              windowId={windowId}
              keyboardOpen={keyboardOpen}
              onOpenWindow={onOpenWindow}
              onResolve={onResolve}
              onSelect={onSelect}
              register={register}
            />
          ))}
        </div>
      )}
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
  register: (id: string, element: HTMLDivElement | null) => void;
  branchRef: (element: HTMLDivElement | null) => void;
}

function Branch({
  agent,
  exit,
  leaving,
  now,
  renderCost,
  treeId,
  fadedOf,
  enteringDelayOf,
  leavingDelayOf,
  windowId,
  keyboardOpen,
  onOpenWindow,
  onResolve,
  onSelect,
  register,
  branchRef,
}: BranchProps) {
  const kids = childrenOf(agent);
  return (
    <div
      className="ui-agfc__branch"
      ref={branchRef}
      id={treeId}
      role="tree"
      aria-label={`Sub-agents of ${agent.name}`}
      data-leaving={leaving ? "" : undefined}
      style={withVars({ "--ui-agfc-exit": `${exit}ms` })}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && !leaving) {
          event.currentTarget.dataset.settled = "";
        }
      }}
    >
      <div className="ui-agfc__branch-in">
        {kids.length > 0 ? (
          kids.map((child) => (
            <Hang
              key={child.id}
              agent={child}
              now={now}
              renderCost={renderCost}
              leaving={leaving}
              fadedOf={fadedOf}
              enteringDelayOf={enteringDelayOf}
              leavingDelayOf={leavingDelayOf}
              windowId={windowId}
              keyboardOpen={keyboardOpen}
              onOpenWindow={onOpenWindow}
              onResolve={onResolve}
              onSelect={onSelect}
              register={register}
            />
          ))
        ) : (
          <p className="ui-agfc__empty">No sub-agents yet</p>
        )}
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

export function AgentFleet({
  agents,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onResolve,
  onSelect,
  now: fixedNow,
  renderCost = costText,
  title = "Agents",
  highlight,
  className,
}: AgentFleetProps) {
  const uid = useId();
  const [open, setOpen] = useChange<string | null>(
    openProp,
    defaultOpen === undefined ? (agents[0]?.id ?? null) : defaultOpen,
    onOpenChange,
  );
  const highlightPath = highlight
    ? agents.reduce<string[] | null>((found, agent) => found ?? pathTo(agent, highlight, []), null)
    : null;
  const highlightRoot = highlightPath
    ? agents.find((agent) => pathTo(agent, highlight ?? "", []))
    : undefined;
  const fadedOf = (id: string): string | undefined =>
    highlightRoot && !highlightPath?.includes(id) ? "" : undefined;
  const wantedOpen = highlightRoot ? highlightRoot.id : open;

  const [committedId, setCommittedId] = useState<string | null>(wantedOpen);
  const [leaving, setLeaving] = useState(false);
  const [windowId, setWindowId] = useState<string | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [wide, setWide] = useState(true);
  const [geometry, setGeometry] = useState<Geometry>(NO_GEOMETRY);
  const [delayBook, setDelayBook] = useState<DelayBook>({
    key: null,
    values: new Map(),
    settled: false,
  });

  const rootRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const branchRef = useRef<HTMLDivElement | null>(null);
  const mainNodes = useRef(new Map<string, HTMLButtonElement>());
  const subNodes = useRef(new Map<string, HTMLDivElement>());
  const signature = useRef("");
  const settleUntil = useRef(0);
  const frame = useRef(0);
  const measureRef = useRef<() => void>(() => {});

  const depth = Math.max(1, ...agents.map(maxDepthOf));

  const totals = { running: 0, needs: 0, subs: 0, cost: 0 };
  for (const agent of agents) {
    for (const node of flattenOf(agent)) {
      if (node.status === "running") totals.running += 1;
      if (node.status === "waiting") totals.needs += 1;
    }
    totals.cost += branchCost(agent);
    totals.subs += descendantsOf(agent).length;
  }
  const live = totals.running > 0;
  const now = useNow(live, fixedNow);

  const committed = agents.find((agent) => agent.id === committedId) ?? null;
  const cards = committed ? descendantsOf(committed) : [];
  const exit = exitMs(cards.length);
  const cardIndex = new Map(cards.map((card, index) => [card.id, index]));
  const enteringDelayOf = (id: string): number => {
    const index = cardIndex.get(id) ?? 0;
    if (delayBook.key !== committedId) return Math.min(index, MAX_STAGGER) * STAGGER_MS;
    const known = delayBook.values.get(id);
    if (known !== undefined) return known;
    return delayBook.settled ? 0 : Math.min(index, MAX_STAGGER) * STAGGER_MS;
  };
  const leavingDelayOf = (id: string): number =>
    Math.min(cards.length - 1 - (cardIndex.get(id) ?? 0), MAX_STAGGER) * STAGGER_MS;

  const hasFocused = focusedId !== null && agents.some((agent) => agent.id === focusedId);
  const tabStop = hasFocused
    ? focusedId
    : wantedOpen !== null && agents.some((agent) => agent.id === wantedOpen)
      ? wantedOpen
      : (agents[0]?.id ?? null);

  const kick = (duration: number) => {
    settleUntil.current = Math.max(settleUntil.current, performance.now() + duration);
    if (frame.current) return;
    const loop = () => {
      measureRef.current();
      frame.current = performance.now() < settleUntil.current ? requestAnimationFrame(loop) : 0;
    };
    frame.current = requestAnimationFrame(loop);
  };

  const setMain = (id: string, element: HTMLButtonElement | null) => {
    if (element) mainNodes.current.set(id, element);
    else mainNodes.current.delete(id);
  };

  const registerSub = (id: string, element: HTMLDivElement | null) => {
    if (element) subNodes.current.set(id, element);
    else subNodes.current.delete(id);
  };

  const setBranch = (element: HTMLDivElement | null) => {
    branchRef.current = element;
  };

  // The tree that was open leaves first — bottom card first — then the next one rises in.
  useEffect(() => {
    if (wantedOpen === committedId) {
      // oxlint-disable-next-line react/set-state-in-effect -- clearing an already-clear exit flag
      setLeaving(false);
      return undefined;
    }
    if (cards.length === 0 || prefersReduced()) {
      // oxlint-disable-next-line react/set-state-in-effect -- the swap is this effect's job
      setCommittedId(wantedOpen);
      // oxlint-disable-next-line react/set-state-in-effect -- the swap is this effect's job
      setLeaving(false);
      return undefined;
    }
    // oxlint-disable-next-line react/set-state-in-effect -- starts the exit beat
    setLeaving(true);
    const timer = window.setTimeout(() => {
      setCommittedId(wantedOpen);
      setLeaving(false);
    }, exit + 40);
    return () => window.clearTimeout(timer);
    // The exit beat keys off the old tree's size, not on the agents array's new identity.
  }, [wantedOpen, committedId, cards.length, exit]);

  useEffect(() => {
    if (wantedOpen === null && committedId === null) return undefined;
    // oxlint-disable-next-line react/set-state-in-effect -- a new tree has no open window
    setWindowId(null);
    // oxlint-disable-next-line react/set-state-in-effect -- a new tree has no open window
    setKeyboardOpen(false);
    return undefined;
  }, [wantedOpen, committedId]);

  // Enter delays persist per open tree: the first batch staggers, later arrivals rise at once.
  useLayoutEffect(() => {
    const agent = agents.find((item) => item.id === committedId);
    const ids = agent ? descendantsOf(agent).map((item) => item.id) : [];
    // oxlint-disable-next-line react/set-state-in-effect -- the delays are recorded before the next paint
    setDelayBook((previous) => {
      if (previous.key !== committedId) {
        const values = new Map<string, number>();
        ids.forEach((id, index) => values.set(id, Math.min(index, MAX_STAGGER) * STAGGER_MS));
        return { key: committedId, values, settled: true };
      }
      const missing = ids.filter((id) => !previous.values.has(id));
      if (missing.length === 0) return previous.settled ? previous : { ...previous, settled: true };
      const values = new Map(previous.values);
      for (const id of missing) values.set(id, 0);
      return { key: previous.key, values, settled: true };
    });
  }, [agents, committedId]);

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- cleanup of a frame id ref
    [],
  );

  // Geometry and the tree's centered place, re-measured after every commit while anything moves.
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- it reads the DOM after every commit by design
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const root = rootRef.current;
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

    const measure = () => {
      const style = getComputedStyle(root);
      const px = (name: string, fallback: number) => {
        const value = parseFloat(style.getPropertyValue(name));
        return Number.isFinite(value) ? value : fallback;
      };
      const threshold =
        px("--ui-agfc-main-w", MAIN_W) +
        px("--ui-agfc-gap", GAP) +
        px("--ui-agfc-card-w", CARD_W) +
        px("--ui-agfc-indent", INDENT) * (depth - 1);
      const isWide = root.offsetWidth >= threshold;
      setWide((previous) => (previous === isWide ? previous : isWide));

      const agent = agents.find((item) => item.id === committedId) ?? null;
      const links: Link[] = [];
      const dots: Dot[] = [];

      if (agent) {
        const main = mainNodes.current.get(agent.id);
        const branch = branchRef.current;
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
            const kidElement = subNodes.current.get(kid.id);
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
        key: committedId,
        links,
        dots,
        w: body.offsetWidth,
        h: body.offsetHeight,
      };
      const next = JSON.stringify(measured);
      if (next !== signature.current) {
        signature.current = next;
        setGeometry(measured);
      }
    };

    measureRef.current = measure;
    measure();

    const observer = new ResizeObserver(() => measureRef.current());
    observer.observe(root);
    observer.observe(body);
    return () => observer.disconnect();
  });

  const toggleOpen = (id: string) => {
    setWindowId(null);
    setOpen(wantedOpen === id ? null : id);
  };

  const moveFocus = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const step =
      event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowUp"
          ? -1
          : event.key === "Home"
            ? -index
            : event.key === "End"
              ? agents.length - 1 - index
              : 0;
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const target = agents[index + step];
    if (!target || step === 0) return;
    event.preventDefault();
    mainNodes.current.get(target.id)?.focus();
  };

  const openWindow = (agent: PoolAgent, keyboard: boolean, force = false) => {
    setKeyboardOpen(keyboard);
    setWindowId((current) => (force ? agent.id : current === agent.id ? null : agent.id));
  };

  const subtitle =
    totals.subs > 0
      ? totals.subs === 1
        ? " / 1 sub-agent"
        : ` / ${formatCount(totals.subs)} sub-agents`
      : "";

  return (
    <div
      className={cn("ui-agfc", className)}
      ref={rootRef}
      data-wide={wide ? "" : undefined}
      style={withVars({ "--ui-agfc-depth": depth })}
    >
      <header className="ui-agfc__bar">
        <span className="ui-agfc__spark">
          <SparkIcon />
        </span>
        <span className="ui-agfc__title" dir="auto" title={title}>
          {title}
        </span>
        <span className="ui-agfc__sum" aria-live="polite">
          <span>
            {agents.length === 1 ? "1 agent" : `${formatCount(agents.length)} agents`}
            {subtitle}
          </span>
          {totals.running > 0 && <span>{`${formatCount(totals.running)} running`}</span>}
          {totals.needs > 0 && <span>{`${formatCount(totals.needs)} needs you`}</span>}
          <span className="ui-agfc__sum-cost">
            <span className="ui-agfc__amount" data-live={live ? "" : undefined}>
              {renderCost(totals.cost)}
            </span>
          </span>
        </span>
      </header>

      <div className="ui-agfc__body" ref={bodyRef} data-pop={windowId ? "" : undefined}>
        <svg className="ui-agfc__links" width={geometry.w} height={geometry.h} aria-hidden="true">
          {geometry.key === committedId &&
            geometry.links.map((link) => {
              const delayed = enteringDelayOf(link.id);
              return (
                <path
                  key={`${geometry.key}:${link.id}`}
                  d={link.d}
                  pathLength={1}
                  className="ui-agfc__link"
                  data-muted={link.muted ? "" : undefined}
                  data-leaving={leaving ? "" : undefined}
                  style={{ animationDelay: `${leaving ? leavingDelayOf(link.id) : delayed}ms` }}
                />
              );
            })}
        </svg>

        <div className="ui-agfc__list" data-picked={wantedOpen ? "" : undefined}>
          {agents.length === 0 && <p className="ui-agfc__none">No agents at work</p>}
          {agents.map((agent, index) => {
            const isOpen = agent.id === wantedOpen;
            const phrase = phraseOf(agent);
            const share = shareOf(agent);
            const hasSubs = childrenOf(agent).length > 0;
            return (
              <Fragment key={agent.id}>
                <Button
                  unstyled
                  type="button"
                  className="ui-agfc__main"
                  ref={(element) => setMain(agent.id, element)}
                  data-status={agent.status}
                  data-faded={fadedOf(agent.id)}
                  data-open={isOpen ? "" : undefined}
                  aria-expanded={isOpen}
                  aria-controls={agent.id === committedId ? `${uid}-tree` : undefined}
                  tabIndex={agent.id === tabStop ? 0 : -1}
                  onClick={() => toggleOpen(agent.id)}
                  onKeyDown={(event) => moveFocus(event, index)}
                  onFocus={() => setFocusedId(agent.id)}
                >
                  <CardHead agent={agent} />
                  <span className="ui-agfc__task" title={agent.task}>
                    <ToolMarks tools={agent.tools ?? []} />
                    <span className="ui-agfc__task-text" dir="auto">
                      {agent.task}
                    </span>
                  </span>
                  <span className="ui-agfc__foot">
                    <span className="ui-agfc__say" data-kind={phrase.kind}>
                      {hasSubs && (
                        <svg
                          className="ui-agfc__ring"
                          width="10"
                          height="10"
                          viewBox="0 0 12 12"
                          aria-hidden="true"
                        >
                          <circle cx="6" cy="6" r="5.25" className="ui-agfc__ring-edge" />
                          <circle
                            cx="6"
                            cy="6"
                            r="1.75"
                            pathLength={1}
                            className="ui-agfc__ring-pie"
                            style={{ strokeDashoffset: Math.max(0, 1 - share) }}
                          />
                        </svg>
                      )}
                      <span className="ui-agfc__say-text">{phrase.text}</span>
                    </span>
                    <CostLine agent={agent} now={now} renderCost={renderCost} />
                  </span>
                </Button>
                {!wide && agent.id === committedId && committed && (
                  <Branch
                    agent={committed}
                    exit={exit}
                    leaving={leaving}
                    now={now}
                    renderCost={renderCost}
                    treeId={`${uid}-tree`}
                    fadedOf={fadedOf}
                    enteringDelayOf={enteringDelayOf}
                    leavingDelayOf={leavingDelayOf}
                    windowId={windowId}
                    keyboardOpen={keyboardOpen}
                    onOpenWindow={openWindow}
                    onResolve={onResolve}
                    onSelect={onSelect}
                    register={registerSub}
                    branchRef={setBranch}
                  />
                )}
              </Fragment>
            );
          })}
        </div>

        {wide && (
          <div className="ui-agfc__side">
            {committed && (
              <Branch
                agent={committed}
                exit={exit}
                leaving={leaving}
                now={now}
                renderCost={renderCost}
                treeId={`${uid}-tree`}
                fadedOf={fadedOf}
                enteringDelayOf={enteringDelayOf}
                leavingDelayOf={leavingDelayOf}
                windowId={windowId}
                keyboardOpen={keyboardOpen}
                onOpenWindow={openWindow}
                onResolve={onResolve}
                onSelect={onSelect}
                register={registerSub}
                branchRef={setBranch}
              />
            )}
          </div>
        )}

        <svg
          className="ui-agfc__links ui-agfc__dots"
          width={geometry.w}
          height={geometry.h}
          aria-hidden="true"
        >
          {geometry.key === committedId &&
            geometry.dots.map((dot) => (
              <circle
                key={`${geometry.key}:${dot.id}`}
                cx={dot.at[0]}
                cy={dot.at[1]}
                r={3.25}
                className="ui-agfc__dot"
                data-muted={dot.muted ? "" : undefined}
                data-leaving={leaving ? "" : undefined}
                style={leaving ? { animationDelay: `${exit - EXIT_BASE}ms` } : undefined}
              />
            ))}
        </svg>
      </div>
    </div>
  );
}
