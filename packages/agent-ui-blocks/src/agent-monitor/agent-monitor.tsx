"use client";

import {
  isValidElement,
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
import { formatCount, formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-monitor/agent-monitor.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";

export type AgentRunState =
  | "idle"
  | "running"
  | "waiting"
  | "paused"
  | "finished"
  | "failed"
  | "cancelled";

export type AgentRunStepState = "queued" | "running" | "done" | "failed";

export type AgentStepKind = "read" | "search" | "edit" | "run" | "think" | "web";

export interface AgentRunStep {
  id: string;
  label: string;
  kind?: AgentStepKind;
  icon?: ReactNode;
  state: AgentRunStepState;
  since?: number;
  took?: number;
  tool?: string;
  detail?: string;
  output?: string;
}

export interface AgentMonitorProps {
  state?: AgentRunState;
  agent?: { name: string; role?: string; mark?: ReactNode };
  steps?: AgentRunStep[];
  current?: { label: string; kind?: AgentStepKind; icon?: ReactNode };
  since?: number;
  until?: number;
  now?: number;
  pausedFor?: number;
  cost?: number;
  ask?: { title: string; command?: string; icon?: ReactNode };
  outcome?: { added?: number; removed?: number; files?: number; note?: string };
  error?: string;
  onAllow?: () => void;
  onDecline?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  onOpenLog?: () => void;
  defaultFolded?: boolean;
  className?: string;
}

const STATE_LABEL: Record<AgentRunState, string> = {
  idle: "Idle",
  running: "Running",
  waiting: "Needs you",
  paused: "Paused",
  finished: "Finished",
  failed: "Failed",
  cancelled: "Cancelled",
};

const DEFAULT_AGENT = { name: "Agent" };
const NO_STEPS: AgentRunStep[] = [];
const SWAP_MS = 420;

function renderCost(usd: number): string {
  if (!Number.isFinite(usd)) return "$0.00";
  if (usd > 0 && usd < 0.001) return "<$0.001";
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

const KIND_LABEL: Record<AgentStepKind, string> = {
  read: "Read",
  search: "Search",
  edit: "Edit",
  run: "Terminal",
  think: "Thinking",
  web: "Web",
};

/** Arrow keys scroll the finished-steps list the way a native scroll area does. */
function onStepsKeyDown(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  event.currentTarget.scrollBy({ top: event.key === "ArrowDown" ? 26 : -26 });
}

/** m:ss, or h:mm:ss past an hour, from a millisecond span. */
function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const rest = total % 3600;
  const mm = String(Math.floor(rest / 60)).padStart(2, "0");
  const ss = String(rest % 60).padStart(2, "0");
  return hours ? `${hours}:${mm}:${ss}` : `${Math.floor(rest / 60)}:${ss}`;
}

function PauseIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 4v8M10 4v8" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5.5 3.75v8.5L12 8z" />
    </svg>
  );
}

function CancelIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 5 6 6M11 5l-6 6" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5.5 10.5 10.75 5.25M6 5h4.75v4.75" />
    </svg>
  );
}

function FoldIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 3 3 3 3-3M5 13l3-3 3 3" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m3.75 8.25 2.75 2.75 5.75-6" />
    </svg>
  );
}

function WaitIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7.13 2.5a1 1 0 0 1 1.74 0l5.5 9.75a1 1 0 0 1-.87 1.5H2.5a1 1 0 0 1-.87-1.5z" />
      <path d="M8 6.25v3M8 11.5v.25" />
    </svg>
  );
}

function FailIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 5 6 6M11 5l-6 6" />
    </svg>
  );
}

function RetryIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.25 8a4.75 4.75 0 1 0 1.4-3.35M3.25 2.75v2.5h2.5" />
    </svg>
  );
}

function KindIcon({ kind }: { kind: AgentStepKind }) {
  let glyph: ReactNode;
  switch (kind) {
    case "read":
      glyph = (
        <>
          <path d="M4 1.75h5.25L12 4.5v9.75H4z" />
          <path d="M9 1.75V4.75h3M6.25 8h3.5M6.25 10.5h3.5" />
        </>
      );
      break;
    case "search":
      glyph = (
        <>
          <circle cx="7.25" cy="7.25" r="4.25" />
          <path d="m10.5 10.5 3.25 3.25" />
        </>
      );
      break;
    case "edit":
      glyph = (
        <>
          <path d="M10.75 2.75 13.25 5.25 6 12.5H3.5V10z" />
          <path d="m9.25 4.25 2.5 2.5" />
        </>
      );
      break;
    case "run":
      glyph = (
        <>
          <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" />
          <path d="m4.75 6.25 2 1.75-2 1.75M8.5 10h2.75" />
        </>
      );
      break;
    case "web":
      glyph = (
        <>
          <circle cx="8" cy="8" r="6.25" />
          <path d="M1.75 8h12.5M8 1.75c1.75 1.9 2.6 4 2.6 6.25S9.75 12.35 8 14.25C6.25 12.35 5.4 10.25 5.4 8S6.25 3.65 8 1.75z" />
        </>
      );
      break;
    default:
      glyph = (
        <path d="M8 1.75c.4 3.1 1.6 4.4 4.75 4.75-3.15.35-4.35 1.65-4.75 4.75-.4-3.1-1.6-4.4-4.75-4.75C6.4 6.15 7.6 4.85 8 1.75z" />
      );
  }
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {glyph}
    </svg>
  );
}

interface SwapLayer {
  id: number;
  value: string;
  node: ReactNode;
  state?: "leaving" | "coming";
}

/**
 * One soft swap: the old layer fades and shrinks away while the new one comes in.
 * When `measure` is set the host takes the incoming layer's measured width so the
 * room between the neighbours eases to the new size.
 */
function Swap({
  value,
  className,
  layerClassName,
  measure,
  children,
}: {
  value: string;
  className?: string;
  layerClassName: string;
  measure?: boolean;
  children: ReactNode;
}) {
  const [layers, setLayers] = useState<SwapLayer[]>([{ id: 0, value, node: children }]);
  const [width, setWidth] = useState<number | undefined>(undefined);
  const seq = useRef(0);
  const host = useRef<HTMLSpanElement>(null);
  const last = layers[layers.length - 1];

  useEffect(() => {
    const next = seq.current + 1;
    seq.current = next;
    setLayers((prev) => {
      const top = prev[prev.length - 1];
      if (top && Object.is(top.value, value)) return prev;
      return [
        ...prev.map((layer) =>
          layer.state === "leaving"
            ? layer
            : Object.assign({}, layer, { state: "leaving" as const }),
        ),
        { id: seq.current, value, node: children, state: "coming" as const },
      ];
    });
  }, [value, children]);

  useEffect(() => {
    if (!layers.some((layer) => layer.state !== undefined)) return undefined;
    const timer = setTimeout(() => {
      setLayers((prev) => {
        const retained = prev.length > 1 ? prev.filter((layer) => layer.state !== "leaving") : prev;
        return retained.map((layer) => Object.assign({}, layer, { state: undefined }));
      });
    }, SWAP_MS);
    return () => clearTimeout(timer);
  }, [layers]);

  useLayoutEffect(() => {
    if (!measure || !last) return undefined;
    const element = host.current;
    const target = element?.lastElementChild;
    if (!element || !(target instanceof HTMLElement)) return undefined;
    const read = () => {
      // The host's own width clamps the layer while it animates, and entry animations scale
      // the rect, so measure the layout box unconstrained and untransformed.
      const previous = element.style.width;
      element.style.width = "auto";
      const size = target.offsetWidth;
      element.style.width = previous;
      setWidth(size);
    };
    read();
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    const onFonts = () => read();
    fonts?.ready.then(onFonts).catch(() => {});
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(target);
    return () => observer.disconnect();
  }, [measure, last]);

  return (
    <span
      ref={host}
      className={className}
      style={measure && width !== undefined ? { width: `${width}px` } : undefined}
    >
      {layers.map((layer) => (
        <span
          key={layer.id}
          className={layerClassName}
          data-leaving={layer.state === "leaving" ? "" : undefined}
          data-coming={layer.state === "coming" ? "" : undefined}
          aria-hidden={layer.state === "leaving" ? true : undefined}
        >
          {layer.node}
        </span>
      ))}
    </span>
  );
}

export function AgentMonitor({
  state = "idle",
  agent = DEFAULT_AGENT,
  steps = NO_STEPS,
  current,
  since,
  until,
  now: fixedNow,
  pausedFor = 0,
  cost,
  ask,
  outcome,
  error,
  onAllow,
  onDecline,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onOpenLog,
  defaultFolded = false,
  className,
}: AgentMonitorProps) {
  const busy = state === "running";
  const now = useNow(busy || state === "waiting", fixedNow);
  const [folded, setFolded] = useChange<boolean>(undefined, defaultFolded);
  const [openInfo, setOpenInfo] = useState<{ id: string; from: "row" | "bar" } | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [infoTop, setInfoTop] = useState<number | undefined>(undefined);
  const [fade, setFade] = useState({ top: false, bottom: false });

  const cardId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const stepsRef = useRef<HTMLOListElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const foldRef = useRef<HTMLButtonElement>(null);
  const wasFolded = useRef(defaultFolded);
  const hitRefs = useRef(new Map<string, HTMLButtonElement>());
  const rowRefs = useRef(new Map<string, HTMLLIElement>());

  const running = steps.find((step) => step.state === "running");
  const nonQueued = steps.filter((step) => step.state !== "queued");
  const rows = nonQueued.filter((step) => step.state !== "running").toReversed();
  const started = Math.min(steps.length, nonQueued.length);
  const head = current ?? running;
  const end = until ?? now;
  const elapsed = since === undefined ? undefined : Math.max(0, end - since - pausedFor);

  const durationOf = (step: AgentRunStep): number =>
    step.state === "running"
      ? step.since === undefined
        ? 0
        : Math.max(0, end - step.since)
      : (step.took ?? 0);
  const totalDuration = nonQueued.reduce((sum, step) => sum + Math.max(durationOf(step), 1), 0);
  const startedOf = (step: AgentRunStep): number =>
    step.since !== undefined && since !== undefined
      ? Math.max(0, step.since - since)
      : nonQueued
          .slice(0, nonQueued.indexOf(step))
          .reduce((sum, previous) => sum + durationOf(previous), 0);

  const segments = nonQueued.map((step) => ({
    id: step.id,
    label: step.label,
    state: step.state,
    since: step.since,
    took: step.took,
    ms: durationOf(step),
  }));
  const segmentTotal = segments.reduce((sum, seg) => sum + Math.max(seg.ms, 1), 0);
  const stripSegments = segments.map((seg) => ({
    ...seg,
    grow: segmentTotal > 0 ? Math.max(seg.ms, 40) / segmentTotal : 1 / Math.max(segments.length, 1),
  }));

  const stripLabel = nonQueued
    .map((step) => `${step.label}, ${formatSpan(durationOf(step))}`)
    .join("; ");

  const label = `${agent.name}: ${STATE_LABEL[state]}${
    state === "running" && head ? ` – ${head.label}` : ""
  }${state === "waiting" && ask ? ` – ${ask.title}` : ""}`;
  const face = agent.mark ?? agent.name.trim().slice(0, 1).toUpperCase();
  const clock = elapsed === undefined ? undefined : formatClock(elapsed);
  const showClock =
    elapsed !== undefined &&
    (state === "running" || state === "paused" || state === "waiting" || state === "failed");
  const open = openInfo ? nonQueued.find((step) => step.id === openInfo.id) : undefined;
  const lit = hot ?? (open && openInfo ? openInfo.id : null);

  const syncFade = useCallback(() => {
    const element = stepsRef.current;
    if (!element) return;
    const top = element.scrollTop > 2;
    const bottom = element.scrollHeight - element.clientHeight - element.scrollTop > 2;
    setFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  useLayoutEffect(() => {
    if (rows.length === 0) return;
    syncFade();
  }, [syncFade, rows.length]);

  useEffect(() => {
    const element = stepsRef.current;
    if (!element || rows.length === 0 || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(syncFade);
    observer.observe(element);
    return () => observer.disconnect();
  }, [syncFade, rows.length]);

  useLayoutEffect(() => {
    if (!openInfo) return;
    const card = cardRef.current;
    const target = openInfo.from === "row" ? rowRefs.current.get(openInfo.id) : stripRef.current;
    if (!card || !target) return;
    const cardRect = card.getBoundingClientRect();
    setInfoTop(target.getBoundingClientRect().bottom - cardRect.top + 6);
  }, [openInfo]);

  useEffect(() => {
    if (openInfo) closeRef.current?.focus({ preventScroll: true });
  }, [openInfo]);

  useEffect(() => {
    if (folded) {
      wasFolded.current = true;
      return;
    }
    if (wasFolded.current) {
      wasFolded.current = false;
      foldRef.current?.focus();
    }
  }, [folded]);

  const closeInfo = useCallback(
    (returnFocus: boolean) => {
      const id = openInfo?.id;
      setOpenInfo(null);
      if (returnFocus && id) hitRefs.current.get(id)?.focus();
    },
    [openInfo],
  );

  function onCardKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      if (openInfo) {
        event.preventDefault();
        closeInfo(true);
        return;
      }
      if (state === "waiting" && event.target === event.currentTarget) {
        event.preventDefault();
        onDecline?.();
      }
      return;
    }
    if (
      event.key === "Enter" &&
      state === "waiting" &&
      event.target === event.currentTarget &&
      !openInfo
    ) {
      event.preventDefault();
      onAllow?.();
    }
  }

  function toggleInfo(id: string, from: "row" | "bar") {
    setOpenInfo((prev) => (prev?.id === id ? null : { id, from }));
  }

  function focusEntry(id: string, scroll = false) {
    setHot(id);
    if (!scroll) return;
    const list = stepsRef.current;
    const row = rowRefs.current.get(id);
    if (!list || !row) return;
    if (
      row.offsetTop >= list.scrollTop &&
      row.offsetTop + row.offsetHeight <= list.scrollTop + list.clientHeight
    ) {
      return;
    }
    list.scrollTo({
      top: row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2,
      behavior: "smooth",
    });
  }

  /* ---------------------------------------------------------------- folded */

  interface FoldedTool {
    id: string;
    icon: ReactNode;
    live?: "run" | "ask";
    tip: { title: string; sub: string };
  }

  const foldedTools: FoldedTool[] = [];
  const toolSlots = new Map<unknown, number>();
  for (const step of nonQueued) {
    const key = isValidElement(step.icon)
      ? step.icon.type
      : (step.icon ?? `kind-${step.kind ?? "think"}`);
    const live = step.state === "running" && state === "running" ? "run" : undefined;
    const tip = {
      title: step.label,
      sub: [
        step.tool ?? KIND_LABEL[step.kind ?? "think"],
        step.state === "failed" ? "Failed" : formatSpan(durationOf(step)),
      ].join(" · "),
    };
    const slot = toolSlots.get(key);
    const existing = slot === undefined ? undefined : foldedTools[slot];
    if (slot !== undefined && existing) {
      foldedTools[slot] = {
        ...existing,
        live: live ?? existing.live,
        tip,
      };
    } else {
      toolSlots.set(key, foldedTools.length);
      foldedTools.push({
        id: step.id,
        icon: step.icon ?? <KindIcon kind={step.kind ?? "think"} />,
        live,
        tip,
      });
    }
  }
  if (state === "waiting" && ask?.icon) {
    const key = isValidElement(ask.icon) ? ask.icon.type : ask.icon;
    const tip = { title: ask.title, sub: "Waiting on you" };
    const slot = toolSlots.get(key);
    const existing = slot === undefined ? undefined : foldedTools[slot];
    if (slot !== undefined && existing) {
      foldedTools[slot] = { ...existing, live: "ask", tip };
    } else {
      toolSlots.set(key, foldedTools.length);
      foldedTools.push({ id: "ask", icon: ask.icon, live: "ask", tip });
    }
  }
  const shownTools = foldedTools.slice(-4);
  const toolOverflow = foldedTools.length - shownTools.length;

  if (folded) {
    const endNode =
      state === "finished" ? (
        <span className="ui-agmc__done-tag" data-tone="done">
          <CheckIcon />
          {formatDuration(elapsed ?? 0)}
        </span>
      ) : state === "waiting" ? (
        <span className="ui-agmc__done-tag" data-tone="ask">
          <WaitIcon />
          Needs you
        </span>
      ) : state === "failed" ? (
        <span className="ui-agmc__done-tag" data-tone="fail">
          <FailIcon />
          Failed
        </span>
      ) : (
        <span
          className={cn("ui-agmc__icon-meta", state === "running" && "ui-agmc__shine")}
          data-status={state}
        >
          {state === "running" || state === "paused" ? clock : STATE_LABEL[state]}
        </span>
      );

    return (
      <div className={cn("ui-agmc", className)} data-status={state} data-folded="">
        <Button
          unstyled
          type="button"
          className="ui-agmc__icon"
          title={`${label} – open`}
          aria-label={`${label} – open`}
          aria-expanded={false}
          aria-controls={cardId}
          onClick={() => setFolded(false)}
        >
          <span className="ui-agmc__face" aria-hidden="true">
            {face}
          </span>
          <span className="ui-agmc__icon-name">{agent.name}</span>
          {shownTools.length > 0 && (
            <span className="ui-agmc__tools" aria-hidden="true">
              {toolOverflow > 0 && <span className="ui-agmc__tools-more">+{toolOverflow}</span>}
              {shownTools.map((tool) => (
                <span key={tool.id} className="ui-agmc__tool" data-live={tool.live}>
                  {tool.icon}
                  <span className="ui-agmc__tip">
                    <span className="ui-agmc__tip-title">{tool.tip.title}</span>
                    {tool.tip.sub && <span className="ui-agmc__tip-sub">{tool.tip.sub}</span>}
                  </span>
                </span>
              ))}
            </span>
          )}
          <Swap
            className="ui-agmc__morph ui-agmc__icon-end"
            layerClassName="ui-agmc__morph-layer"
            measure
            value={state === "running" || state === "paused" ? "clock" : state}
          >
            {endNode}
          </Swap>
        </Button>
      </div>
    );
  }

  /* ------------------------------------------------------------------ card */

  let well: ReactNode;
  if (state === "running" && head) {
    well = (
      <>
        <span className="ui-agmc__tile">
          {head.icon ?? <KindIcon kind={head.kind ?? "think"} />}
        </span>
        <span className="ui-agmc__task ui-agmc__shine">{head.label}</span>
      </>
    );
  } else if (state === "waiting") {
    well = (
      <>
        {ask?.icon && <span className="ui-agmc__tile">{ask.icon}</span>}
        <span className="ui-agmc__task">{ask?.title ?? "Waiting on you"}</span>
        {ask?.command && (
          <code className="ui-agmc__code" title={ask.command}>
            {ask.command}
          </code>
        )}
      </>
    );
  } else if (state === "paused") {
    well = (
      <span className="ui-agmc__task ui-agmc__task--quiet">
        Paused{head ? ` · ${head.label}` : ""}
      </span>
    );
  } else if (state === "finished") {
    well = (
      <>
        <span className="ui-agmc__task ui-agmc__task--quiet">
          Finished in {formatDuration(elapsed ?? 0)}
        </span>
        {outcome && (outcome.added != null || outcome.removed != null) && (
          <span className="ui-agmc__diff">
            <span className="ui-agmc__add">+{formatCount(outcome.added ?? 0)}</span>
            <span className="ui-agmc__del">−{formatCount(outcome.removed ?? 0)}</span>
          </span>
        )}
        {outcome?.files != null && (
          <span className="ui-agmc__note">
            {outcome.files === 1 ? "1 file" : `${outcome.files} files`}
          </span>
        )}
        {outcome?.note && <span className="ui-agmc__note">{outcome.note}</span>}
      </>
    );
  } else if (state === "failed") {
    well = (
      <>
        <span className="ui-agmc__flag" aria-hidden="true" />
        <span className="ui-agmc__task">{error ?? "Something went wrong"}</span>
      </>
    );
  } else if (state === "cancelled") {
    well = (
      <span className="ui-agmc__task ui-agmc__task--quiet">
        Cancelled after {formatDuration(elapsed ?? 0)}
      </span>
    );
  } else {
    well = <span className="ui-agmc__task ui-agmc__task--quiet">No task yet</span>;
  }

  const steer = state === "running" ? onPause : state === "paused" ? onResume : undefined;
  const controls =
    state === "waiting" ? (
      onDecline || onAllow ? (
        <span className="ui-agmc__group">
          {onDecline && (
            <Button unstyled type="button" className="ui-agmc__btn" onClick={onDecline}>
              Decline <kbd>Esc</kbd>
            </Button>
          )}
          {onAllow && (
            <Button
              unstyled
              type="button"
              className="ui-agmc__btn ui-agmc__btn--go"
              onClick={onAllow}
            >
              Allow <kbd>⏎</kbd>
            </Button>
          )}
        </span>
      ) : null
    ) : state === "failed" && onRetry ? (
      <Button unstyled type="button" className="ui-agmc__btn ui-agmc__btn--go" onClick={onRetry}>
        <RetryIcon /> Try again
      </Button>
    ) : (state === "running" || state === "paused") && (steer || onCancel) ? (
      <span className="ui-agmc__group">
        {steer && (
          <Button unstyled type="button" className="ui-agmc__seg-btn" onClick={steer}>
            <Swap
              className="ui-agmc__morph ui-agmc__seg-label"
              layerClassName="ui-agmc__morph-layer"
              measure
              value={state === "paused" ? "Resume" : "Pause"}
            >
              {state === "paused" ? <PlayIcon /> : <PauseIcon />}
              {state === "paused" ? "Resume" : "Pause"}
            </Swap>
          </Button>
        )}
        {onCancel && (
          <Button unstyled type="button" className="ui-agmc__seg-btn" onClick={onCancel}>
            <CancelIcon />
            Cancel
          </Button>
        )}
      </span>
    ) : null;

  return (
    <Popover
      open={openInfo !== null}
      onOpenChange={(next) => {
        if (!next) closeInfo(true);
      }}
    >
      <div
        className={cn("ui-agmc", className)}
        data-status={state}
        data-pointing={lit ? "" : undefined}
      >
        <section
          id={cardId}
          ref={cardRef}
          className="ui-agmc__card"
          aria-label={label}
          tabIndex={state === "waiting" ? 0 : undefined}
          onKeyDown={onCardKeyDown}
        >
          <div className="ui-agmc__top">
            <span className="ui-agmc__face" aria-hidden="true">
              {face}
            </span>
            <span className="ui-agmc__who">
              <span className="ui-agmc__name">{agent.name}</span>
              {agent.role && <span className="ui-agmc__role">{agent.role}</span>}
            </span>
            {cost !== undefined && state !== "idle" && (
              <span
                className="ui-agmc__cost"
                data-live={busy ? "" : undefined}
                aria-label={`Cost so far ${renderCost(cost)}`}
              >
                {renderCost(cost)}
              </span>
            )}
            <span className="ui-agmc__state" data-status={state}>
              <span className="ui-agmc__dot" />
              <Swap className="ui-agmc__roll" layerClassName="ui-agmc__roll-layer" value={state}>
                {STATE_LABEL[state]}
              </Swap>
            </span>
            <Button
              unstyled
              ref={foldRef}
              type="button"
              className="ui-agmc__fold"
              aria-label="Fold away"
              title="Fold away"
              aria-expanded
              aria-controls={cardId}
              onClick={() => setFolded(true)}
            >
              <FoldIcon />
            </Button>
          </div>

          <div className="ui-agmc__well" data-status={state}>
            <Swap
              className="ui-agmc__roll ui-agmc__well-line"
              layerClassName="ui-agmc__roll-layer"
              value={`${state}:${state === "waiting" ? (ask?.title ?? "") : state === "failed" ? (error ?? "") : state === "finished" ? (outcome?.note ?? "") : (head?.label ?? "")}`}
            >
              {well}
            </Swap>
            {showClock && (
              <span
                className="ui-agmc__clock"
                aria-label={`Running for ${formatDuration(elapsed ?? 0)}`}
              >
                {clock}
              </span>
            )}
          </div>

          {segments.length > 0 && (
            <div ref={stripRef} className="ui-agmc__strip-wrap" role="img" aria-label={stripLabel}>
              <span className="ui-agmc__strip" aria-hidden="true">
                {stripSegments.map((seg) => (
                  /* oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the strip is aria-hidden decoration; the same action has a focusable button per step below */
                  <span
                    key={seg.id}
                    className="ui-agmc__seg"
                    data-state={seg.state}
                    data-hot={lit === seg.id ? "" : undefined}
                    title={`${seg.label} · ${formatSpan(seg.ms)}`}
                    style={{ flexGrow: seg.grow }}
                    onMouseEnter={() => focusEntry(seg.id, true)}
                    onMouseLeave={() => setHot(null)}
                    onClick={() => toggleInfo(seg.id, "bar")}
                  />
                ))}
                {state === "waiting" && <span className="ui-agmc__seg" data-state="waiting" />}
              </span>
            </div>
          )}

          {rows.length > 0 && (
            <ol
              ref={stepsRef}
              className="ui-agmc__steps"
              aria-label={rows.length > 3 ? "Finished steps" : undefined}
              tabIndex={rows.length > 3 ? 0 : undefined}
              style={withVars({ "--ui-agmc-shown": Math.min(3, rows.length) })}
              data-fade-top={fade.top ? "" : undefined}
              data-fade-bottom={fade.bottom ? "" : undefined}
              onScroll={syncFade}
              onKeyDown={onStepsKeyDown}
            >
              {rows.map((step) => {
                const isOpen = openInfo?.id === step.id;
                return (
                  <li
                    key={step.id}
                    ref={(element) => {
                      if (element) rowRefs.current.set(step.id, element);
                      else rowRefs.current.delete(step.id);
                    }}
                    className="ui-agmc__step"
                    data-id={step.id}
                    data-state={step.state}
                    data-hot={lit === step.id ? "" : undefined}
                    onMouseEnter={() => focusEntry(step.id)}
                    onMouseLeave={() => setHot(null)}
                  >
                    <Button
                      unstyled
                      ref={(element) => {
                        if (element) hitRefs.current.set(step.id, element);
                        else hitRefs.current.delete(step.id);
                      }}
                      type="button"
                      className="ui-agmc__step-hit"
                      aria-expanded={isOpen}
                      aria-label={`${step.label} – details`}
                      onClick={() => toggleInfo(step.id, "row")}
                    />
                    <span className="ui-agmc__step-icon" aria-hidden="true">
                      {step.icon ?? <KindIcon kind={step.kind ?? "think"} />}
                    </span>
                    <span className="ui-agmc__step-label" title={step.label}>
                      {step.label}
                    </span>
                    <span className="ui-agmc__step-time">
                      {step.state === "failed" ? "Failed" : formatSpan(durationOf(step))}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="ui-agmc__foot">
            {controls && (
              <Swap
                className="ui-agmc__morph ui-agmc__controls"
                layerClassName="ui-agmc__morph-layer"
                measure
                value={state}
              >
                {controls}
              </Swap>
            )}
            {steps.length > 0 && state !== "idle" && (
              <span className="ui-agmc__where">
                {started}/{steps.length}
              </span>
            )}
            {onOpenLog && (
              <Button
                unstyled
                type="button"
                className="ui-agmc__btn ui-agmc__btn--quiet"
                onClick={onOpenLog}
              >
                Log
                <ArrowIcon />
              </Button>
            )}
          </div>

          {open && (
            <PopoverContent
              unstyled
              inline
              className="ui-agmc__info"
              role="dialog"
              aria-label={open.label}
              data-state={open.state}
              style={infoTop === undefined ? undefined : { top: `${infoTop}px` }}
            >
              <div className="ui-agmc__info-head">
                <span className="ui-agmc__tile" aria-hidden="true">
                  {open.icon ?? <KindIcon kind={open.kind ?? "think"} />}
                </span>
                <span className="ui-agmc__info-title">
                  <span className="ui-agmc__info-label">{open.label}</span>
                  <span className="ui-agmc__info-sub">
                    {open.tool ?? KIND_LABEL[open.kind ?? "think"]}
                  </span>
                </span>
                <Button
                  unstyled
                  ref={closeRef}
                  type="button"
                  className="ui-agmc__info-close"
                  aria-label="Close"
                  onClick={() => closeInfo(true)}
                >
                  <CloseIcon />
                </Button>
              </div>
              <dl className="ui-agmc__info-facts">
                <div>
                  <dt>Started</dt>
                  <dd>+{formatClock(startedOf(open))}</dd>
                </div>
                <div>
                  <dt>Took</dt>
                  <dd>{formatSpan(durationOf(open))}</dd>
                </div>
                <div>
                  <dt>Share</dt>
                  <dd>
                    {Math.max(1, Math.round((Math.max(durationOf(open), 1) / totalDuration) * 100))}
                    %
                  </dd>
                </div>
                <div>
                  <dt>State</dt>
                  <dd data-state={open.state}>
                    {open.state === "running"
                      ? "Running"
                      : open.state === "failed"
                        ? "Failed"
                        : "Done"}
                  </dd>
                </div>
              </dl>
              {open.detail && <p className="ui-agmc__info-detail">{open.detail}</p>}
              {open.output && (
                <code className="ui-agmc__info-output" title={open.output}>
                  {open.output}
                </code>
              )}
            </PopoverContent>
          )}
        </section>
      </div>
    </Popover>
  );
}
