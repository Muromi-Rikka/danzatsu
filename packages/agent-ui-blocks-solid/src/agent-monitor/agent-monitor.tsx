/* oxlint-disable oxc/no-map-spread */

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
import { formatCount, formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-monitor/agent-monitor.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";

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
  state: AgentRunStepState;
  kind?: AgentStepKind;
  icon?: JSX.Element;
  since?: number;
  took?: number;
  tool?: string;
  detail?: string;
  output?: string;
}

export interface AgentMonitorProps {
  state?: AgentRunState;
  agent?: { name: string; role?: string; mark?: JSX.Element };
  steps?: AgentRunStep[];
  current?: { label: string; kind?: AgentStepKind; icon?: JSX.Element };
  since?: number;
  until?: number;
  now?: number;
  pausedFor?: number;
  cost?: number;
  ask?: { title: string; command?: string; icon?: JSX.Element };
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

const DEFAULT_AGENT: NonNullable<AgentMonitorProps["agent"]> = { name: "Agent" };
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
function onStepsKeyDown(event: KeyboardEvent & { currentTarget: HTMLElement }) {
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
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
      stroke-width="1.4"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M3.25 8a4.75 4.75 0 1 0 1.4-3.35M3.25 2.75v2.5h2.5" />
    </svg>
  );
}

function KindIcon(props: { kind: AgentStepKind }) {
  const glyph = (): JSX.Element => {
    switch (props.kind) {
      case "read":
        return (
          <>
            <path d="M4 1.75h5.25L12 4.5v9.75H4z" />
            <path d="M9 1.75V4.75h3M6.25 8h3.5M6.25 10.5h3.5" />
          </>
        );
      case "search":
        return (
          <>
            <circle cx="7.25" cy="7.25" r="4.25" />
            <path d="m10.5 10.5 3.25 3.25" />
          </>
        );
      case "edit":
        return (
          <>
            <path d="M10.75 2.75 13.25 5.25 6 12.5H3.5V10z" />
            <path d="m9.25 4.25 2.5 2.5" />
          </>
        );
      case "run":
        return (
          <>
            <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" />
            <path d="m4.75 6.25 2 1.75-2 1.75M8.5 10h2.75" />
          </>
        );
      case "web":
        return (
          <>
            <circle cx="8" cy="8" r="6.25" />
            <path d="M1.75 8h12.5M8 1.75c1.75 1.9 2.6 4 2.6 6.25S9.75 12.35 8 14.25C6.25 12.35 5.4 10.25 5.4 8S6.25 3.65 8 1.75z" />
          </>
        );
      default:
        return (
          <path d="M8 1.75c.4 3.1 1.6 4.4 4.75 4.75-3.15.35-4.35 1.65-4.75 4.75-.4-3.1-1.6-4.4-4.75-4.75C6.4 6.15 7.6 4.85 8 1.75z" />
        );
    }
  };
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {glyph()}
    </svg>
  );
}

interface SwapLayer {
  id: number;
  value: string;
  node: JSX.Element;
  state?: "leaving" | "coming";
}

interface SwapProps {
  value: string;
  class?: string;
  layerClassName: string;
  measure?: boolean;
  children: JSX.Element;
}

/**
 * One soft swap: the old layer fades and shrinks away while the new one comes in.
 * When `measure` is set the host takes the incoming layer's measured width so the
 * room between the neighbours eases to the new size.
 */
function Swap(props: SwapProps): JSX.Element {
  const [layers, setLayers] = createSignal<SwapLayer[]>(
    untrack(() => [{ id: 0, value: props.value, node: props.children }]),
  );
  const [width, setWidth] = createSignal<number | undefined>(undefined);
  let seq = 0;
  let host: HTMLSpanElement | undefined;

  createEffect(
    () => [props.value, props.children] as const,
    ([value, node]) => {
      const prev = layers();
      const top = prev[prev.length - 1];
      if (top && Object.is(top.value, value)) return undefined;
      seq += 1;
      setLayers(() => [
        ...prev.map((layer) =>
          layer.state === "leaving" ? layer : { ...layer, state: "leaving" as const },
        ),
        { id: seq, value, node, state: "coming" as const },
      ]);
      return undefined;
    },
  );

  createEffect(
    () => layers(),
    (list) => {
      if (!list.some((layer) => layer.state !== undefined)) return undefined;
      const timer = setTimeout(() => {
        setLayers((prev) => {
          const retained =
            prev.length > 1 ? prev.filter((layer) => layer.state !== "leaving") : prev;
          return retained.map((layer) =>
            layer.state === undefined ? layer : { ...layer, state: undefined },
          );
        });
      }, SWAP_MS);
      return () => clearTimeout(timer);
    },
  );

  createEffect(
    () => [props.measure, layers()] as const,
    ([measure, list]) => {
      if (!measure) return undefined;
      const last = list[list.length - 1];
      if (!last) return undefined;
      const element = host;
      const target = element?.lastElementChild;
      if (!element || !(target instanceof HTMLElement)) return undefined;
      let alive = true;
      const read = () => {
        if (!alive) return;
        // The host's own width clamps the layer while it animates, and entry animations scale
        // the rect, so measure the layout box unconstrained and untransformed.
        const previous = element.style.width;
        element.style.width = "auto";
        const size = target.offsetWidth;
        element.style.width = previous;
        setWidth(() => size);
      };
      read();
      const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
      const onFonts = () => read();
      fonts?.ready.then(onFonts).catch(() => {});
      if (typeof ResizeObserver === "undefined")
        return () => {
          alive = false;
        };
      const observer = new ResizeObserver(read);
      observer.observe(target);
      return () => {
        alive = false;
        observer.disconnect();
      };
    },
  );

  return (
    <span
      ref={(node) => {
        host = node;
      }}
      class={props.class}
      style={props.measure && width() !== undefined ? { width: `${width()}px` } : undefined}
    >
      <For each={layers()} keyed={(layer) => layer.id}>
        {(layer) => (
          <span
            class={props.layerClassName}
            data-leaving={layer().state === "leaving" ? "" : undefined}
            data-coming={layer().state === "coming" ? "" : undefined}
            aria-hidden={layer().state === "leaving" ? "true" : undefined}
          >
            {layer().node}
          </span>
        )}
      </For>
    </span>
  );
}

interface FoldedTool {
  id: string;
  icon: JSX.Element;
  live?: "run" | "ask";
  tip: { title: string; sub: string };
}

export function AgentMonitor(props: AgentMonitorProps): JSX.Element {
  const state = (): AgentRunState => (props.state === undefined ? "idle" : props.state);
  const agent = () => props.agent ?? DEFAULT_AGENT;
  const steps = (): AgentRunStep[] => props.steps ?? NO_STEPS;
  const pausedFor = (): number => (props.pausedFor === undefined ? 0 : props.pausedFor);
  const busy = (): boolean => state() === "running";
  const now = useNow(
    () => busy() || state() === "waiting",
    () => props.now,
  );
  const initialFolded = untrack(() =>
    props.defaultFolded === undefined ? false : props.defaultFolded,
  );
  const [folded, setFolded] = useChange<boolean>(() => undefined, initialFolded);
  const [openInfo, setOpenInfo] = createSignal<{ id: string; from: "row" | "bar" } | null>(null);
  const [hot, setHot] = createSignal<string | null>(null);
  const [infoTop, setInfoTop] = createSignal<number | undefined>(undefined);
  const [fade, setFade] = createSignal({ top: false, bottom: false });

  const cardId = createUniqueId();
  let cardEl: HTMLElement | undefined;
  let stepsEl: HTMLOListElement | undefined;
  let stripEl: HTMLDivElement | undefined;
  let closeEl: HTMLButtonElement | undefined;
  let foldEl: HTMLButtonElement | undefined;
  let wasFolded = props.defaultFolded === undefined ? false : props.defaultFolded;
  const hitRefs = new Map<string, HTMLButtonElement>();
  const rowRefs = new Map<string, HTMLLIElement>();

  const runningStep = createMemo(() => steps().find((step) => step.state === "running"));
  const nonQueued = createMemo(() => steps().filter((step) => step.state !== "queued"));
  const rows = createMemo(() =>
    nonQueued()
      .filter((step) => step.state !== "running")
      .toReversed(),
  );
  const started = createMemo(() => Math.min(steps().length, nonQueued().length));
  const head = () => props.current ?? runningStep();
  const end = (): number => (props.until === undefined ? now() : props.until);
  const elapsed = (): number | undefined =>
    props.since === undefined ? undefined : Math.max(0, end() - props.since - pausedFor());

  const durationOf = (step: AgentRunStep): number =>
    step.state === "running"
      ? step.since === undefined
        ? 0
        : Math.max(0, end() - step.since)
      : (step.took ?? 0);
  const totalDuration = createMemo(() =>
    nonQueued().reduce((sum, step) => sum + Math.max(durationOf(step), 1), 0),
  );
  const startedOf = (step: AgentRunStep): number =>
    step.since !== undefined && props.since !== undefined
      ? Math.max(0, step.since - props.since)
      : nonQueued()
          .slice(0, nonQueued().indexOf(step))
          .reduce((sum, previous) => sum + durationOf(previous), 0);

  const segments = createMemo(() =>
    nonQueued().map((step) => ({
      id: step.id,
      label: step.label,
      state: step.state,
      since: step.since,
      took: step.took,
      ms: durationOf(step),
    })),
  );
  const segmentTotal = createMemo(() =>
    segments().reduce((sum, seg) => sum + Math.max(seg.ms, 1), 0),
  );
  const stripSegments = createMemo(() =>
    segments().map((seg) => ({
      ...seg,
      grow:
        segmentTotal() > 0
          ? Math.max(seg.ms, 40) / segmentTotal()
          : 1 / Math.max(segments().length, 1),
    })),
  );

  const stripLabel = createMemo(() =>
    nonQueued()
      .map((step) => `${step.label}, ${formatSpan(durationOf(step))}`)
      .join("; "),
  );

  const label = createMemo(() => {
    const ask = props.ask;
    return `${agent().name}: ${STATE_LABEL[state()]}${
      state() === "running" && head() ? ` – ${head()!.label}` : ""
    }${state() === "waiting" && ask ? ` – ${ask.title}` : ""}`;
  });
  const face = createMemo(() => agent().mark ?? agent().name.trim().slice(0, 1).toUpperCase());
  const clock = createMemo(() => {
    const span = elapsed();
    return span === undefined ? undefined : formatClock(span);
  });
  const showClock = createMemo(() => {
    const span = elapsed();
    return (
      span !== undefined &&
      (state() === "running" ||
        state() === "paused" ||
        state() === "waiting" ||
        state() === "failed")
    );
  });
  const openStep = createMemo(() => {
    const info = openInfo();
    return info ? nonQueued().find((step) => step.id === info.id) : undefined;
  });
  const lit = (): string | null => {
    const hotId = hot();
    if (hotId !== null) return hotId;
    const info = openInfo();
    return info ? info.id : null;
  };

  const syncFade = () => {
    const element = stepsEl;
    if (!element) return;
    const top = element.scrollTop > 2;
    const bottom = element.scrollHeight - element.clientHeight - element.scrollTop > 2;
    setFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  };

  createEffect(
    () => rows().length,
    (count) => {
      if (count === 0) return undefined;
      syncFade();
      return undefined;
    },
  );

  createEffect(
    () => rows().length,
    (count) => {
      const element = stepsEl;
      if (!element || count === 0 || typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(syncFade);
      observer.observe(element);
      return () => observer.disconnect();
    },
  );

  createEffect(
    () => openInfo(),
    (info) => {
      if (!info) return undefined;
      const cardNode = cardEl;
      const target = info.from === "row" ? rowRefs.get(info.id) : stripEl;
      if (!cardNode || !target) return undefined;
      const cardRect = cardNode.getBoundingClientRect();
      setInfoTop(() => target.getBoundingClientRect().bottom - cardRect.top + 6);
      return undefined;
    },
  );

  createEffect(
    () => openInfo(),
    (info) => {
      if (info) closeEl?.focus({ preventScroll: true });
    },
  );

  createEffect(
    () => folded(),
    (value) => {
      if (value) {
        wasFolded = true;
        return;
      }
      if (wasFolded) {
        wasFolded = false;
        foldEl?.focus();
      }
    },
  );

  const closeInfo = (returnFocus: boolean) => {
    const info = openInfo();
    const id = info?.id;
    setOpenInfo(() => null);
    if (returnFocus && id) hitRefs.get(id)?.focus();
  };

  function onCardKeyDown(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    if (event.key === "Escape") {
      if (openInfo()) {
        event.preventDefault();
        closeInfo(true);
        return;
      }
      if (state() === "waiting" && event.target === event.currentTarget) {
        event.preventDefault();
        props.onDecline?.();
      }
      return;
    }
    if (
      event.key === "Enter" &&
      state() === "waiting" &&
      event.target === event.currentTarget &&
      !openInfo()
    ) {
      event.preventDefault();
      props.onAllow?.();
    }
  }

  function toggleInfo(id: string, from: "row" | "bar") {
    setOpenInfo((prev) => (prev?.id === id ? null : { id, from }));
  }

  function focusEntry(id: string, scroll = false) {
    setHot(() => id);
    if (!scroll) return;
    const list = stepsEl;
    const row = rowRefs.get(id);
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

  const foldedTools = createMemo(() => {
    const tools: FoldedTool[] = [];
    const toolSlots = new Map<unknown, number>();
    for (const step of nonQueued()) {
      const key = step.icon ?? `kind-${step.kind ?? "think"}`;
      const live = step.state === "running" && state() === "running" ? "run" : undefined;
      const tip = {
        title: step.label,
        sub: [
          step.tool ?? KIND_LABEL[step.kind ?? "think"],
          step.state === "failed" ? "Failed" : formatSpan(durationOf(step)),
        ].join(" · "),
      };
      const slot = toolSlots.get(key);
      const existing = slot === undefined ? undefined : tools[slot];
      if (slot !== undefined && existing) {
        tools[slot] = {
          ...existing,
          live: live ?? existing.live,
          tip,
        };
      } else {
        toolSlots.set(key, tools.length);
        tools.push({
          id: step.id,
          icon: step.icon ?? <KindIcon kind={step.kind ?? "think"} />,
          live,
          tip,
        });
      }
    }
    const ask = props.ask;
    if (state() === "waiting" && ask?.icon) {
      const key = ask.icon;
      const tip = { title: ask.title, sub: "Waiting on you" };
      const slot = toolSlots.get(key);
      const existing = slot === undefined ? undefined : tools[slot];
      if (slot !== undefined && existing) {
        tools[slot] = { ...existing, live: "ask", tip };
      } else {
        toolSlots.set(key, tools.length);
        tools.push({ id: "ask", icon: ask.icon, live: "ask", tip });
      }
    }
    const shown = tools.slice(-4);
    return { shown, overflow: tools.length - shown.length };
  });

  /* ------------------------------------------------------------------ well */

  const renderWell = (): JSX.Element => {
    if (state() === "running" && head()) {
      const h = head()!;
      return (
        <>
          <span class="ui-agmc__tile">{h.icon ?? <KindIcon kind={h.kind ?? "think"} />}</span>
          <span class="ui-agmc__task ui-agmc__shine">{h.label}</span>
        </>
      );
    }
    if (state() === "waiting") {
      const ask = props.ask;
      return (
        <>
          {ask?.icon && <span class="ui-agmc__tile">{ask.icon}</span>}
          <span class="ui-agmc__task">{ask?.title ?? "Waiting on you"}</span>
          {ask?.command && (
            <code class="ui-agmc__code" title={ask.command}>
              {ask.command}
            </code>
          )}
        </>
      );
    }
    if (state() === "paused") {
      const h = head();
      return (
        <span class="ui-agmc__task ui-agmc__task--quiet">Paused{h ? ` · ${h.label}` : ""}</span>
      );
    }
    if (state() === "finished") {
      const outcome = props.outcome;
      return (
        <>
          <span class="ui-agmc__task ui-agmc__task--quiet">
            Finished in {formatDuration(elapsed() ?? 0)}
          </span>
          {outcome && (outcome.added != null || outcome.removed != null) && (
            <span class="ui-agmc__diff">
              <span class="ui-agmc__add">+{formatCount(outcome.added ?? 0)}</span>
              <span class="ui-agmc__del">−{formatCount(outcome.removed ?? 0)}</span>
            </span>
          )}
          {outcome?.files != null && (
            <span class="ui-agmc__note">
              {outcome.files === 1 ? "1 file" : `${outcome.files} files`}
            </span>
          )}
          {outcome?.note && <span class="ui-agmc__note">{outcome.note}</span>}
        </>
      );
    }
    if (state() === "failed") {
      return (
        <>
          <span class="ui-agmc__flag" aria-hidden="true" />
          <span class="ui-agmc__task">{props.error ?? "Something went wrong"}</span>
        </>
      );
    }
    if (state() === "cancelled") {
      return (
        <span class="ui-agmc__task ui-agmc__task--quiet">
          Cancelled after {formatDuration(elapsed() ?? 0)}
        </span>
      );
    }
    return <span class="ui-agmc__task ui-agmc__task--quiet">No task yet</span>;
  };

  const wellValue = (): string =>
    `${state()}:${
      state() === "waiting"
        ? (props.ask?.title ?? "")
        : state() === "failed"
          ? (props.error ?? "")
          : state() === "finished"
            ? (props.outcome?.note ?? "")
            : (head()?.label ?? "")
    }`;

  const endNode = (): JSX.Element => {
    if (state() === "finished") {
      return (
        <span class="ui-agmc__done-tag" data-tone="done">
          <CheckIcon />
          {formatDuration(elapsed() ?? 0)}
        </span>
      );
    }
    if (state() === "waiting") {
      return (
        <span class="ui-agmc__done-tag" data-tone="ask">
          <WaitIcon />
          Needs you
        </span>
      );
    }
    if (state() === "failed") {
      return (
        <span class="ui-agmc__done-tag" data-tone="fail">
          <FailIcon />
          Failed
        </span>
      );
    }
    return (
      <span
        class={cn("ui-agmc__icon-meta", state() === "running" && "ui-agmc__shine")}
        data-status={state()}
      >
        {state() === "running" || state() === "paused" ? clock() : STATE_LABEL[state()]}
      </span>
    );
  };

  const controls = (): JSX.Element => {
    if (state() === "waiting") {
      if (!props.onDecline && !props.onAllow) return null;
      return (
        <span class="ui-agmc__group">
          {props.onDecline && (
            <Button unstyled type="button" class="ui-agmc__btn" onClick={() => props.onDecline?.()}>
              Decline <kbd>Esc</kbd>
            </Button>
          )}
          {props.onAllow && (
            <Button
              unstyled
              type="button"
              class="ui-agmc__btn ui-agmc__btn--go"
              onClick={() => props.onAllow?.()}
            >
              Allow <kbd>⏎</kbd>
            </Button>
          )}
        </span>
      );
    }
    if (state() === "failed" && props.onRetry) {
      return (
        <Button
          unstyled
          type="button"
          class="ui-agmc__btn ui-agmc__btn--go"
          onClick={() => props.onRetry?.()}
        >
          <RetryIcon /> Try again
        </Button>
      );
    }
    if (state() === "running" || state() === "paused") {
      const steer = state() === "running" ? props.onPause : props.onResume;
      if (!steer && !props.onCancel) return null;
      return (
        <span class="ui-agmc__group">
          {steer && (
            <Button unstyled type="button" class="ui-agmc__seg-btn" onClick={() => steer()}>
              <Swap
                class="ui-agmc__morph ui-agmc__seg-label"
                layerClassName="ui-agmc__morph-layer"
                measure
                value={state() === "paused" ? "Resume" : "Pause"}
              >
                {state() === "paused" ? <PlayIcon /> : <PauseIcon />}
                {state() === "paused" ? "Resume" : "Pause"}
              </Swap>
            </Button>
          )}
          {props.onCancel && (
            <Button
              unstyled
              type="button"
              class="ui-agmc__seg-btn"
              onClick={() => props.onCancel?.()}
            >
              <CancelIcon />
              Cancel
            </Button>
          )}
        </span>
      );
    }
    return null;
  };

  const foldedBar = (): JSX.Element => {
    const tools = foldedTools();
    return (
      <div class={cn("ui-agmc", props.className)} data-status={state()} data-folded="">
        <Button
          unstyled
          type="button"
          class="ui-agmc__icon"
          title={`${label()} – open`}
          aria-label={`${label()} – open`}
          aria-expanded="false"
          aria-controls={cardId}
          onClick={() => setFolded(false)}
        >
          <span class="ui-agmc__face" aria-hidden="true">
            {face()}
          </span>
          <span class="ui-agmc__icon-name">{agent().name}</span>
          {tools.shown.length > 0 && (
            <span class="ui-agmc__tools" aria-hidden="true">
              {tools.overflow > 0 && <span class="ui-agmc__tools-more">+{tools.overflow}</span>}
              <For each={tools.shown}>
                {(tool) => (
                  <span class="ui-agmc__tool" data-live={tool.live}>
                    {tool.icon}
                    <span class="ui-agmc__tip">
                      <span class="ui-agmc__tip-title">{tool.tip.title}</span>
                      {tool.tip.sub && <span class="ui-agmc__tip-sub">{tool.tip.sub}</span>}
                    </span>
                  </span>
                )}
              </For>
            </span>
          )}
          <Swap
            class="ui-agmc__morph ui-agmc__icon-end"
            layerClassName="ui-agmc__morph-layer"
            measure
            value={state() === "running" || state() === "paused" ? "clock" : state()}
          >
            {endNode()}
          </Swap>
        </Button>
      </div>
    );
  };

  return (
    <Show when={folded()} fallback={card()}>
      {foldedBar()}
    </Show>
  );

  function card(): JSX.Element {
    return (
      <Popover
        open={openInfo() !== null}
        onOpenChange={(next) => {
          if (!next) closeInfo(true);
        }}
      >
        <div
          class={cn("ui-agmc", props.className)}
          data-status={state()}
          data-pointing={lit() ? "" : undefined}
        >
          <section
            id={cardId}
            ref={(node) => {
              cardEl = node;
            }}
            class="ui-agmc__card"
            aria-label={label()}
            tabindex={state() === "waiting" ? 0 : undefined}
            onKeyDown={(event) => onCardKeyDown(event)}
          >
            <div class="ui-agmc__top">
              <span class="ui-agmc__face" aria-hidden="true">
                {face()}
              </span>
              <span class="ui-agmc__who">
                <span class="ui-agmc__name">{agent().name}</span>
                {agent().role && <span class="ui-agmc__role">{agent().role}</span>}
              </span>
              {props.cost !== undefined && state() !== "idle" && (
                <span
                  class="ui-agmc__cost"
                  data-live={busy() ? "" : undefined}
                  aria-label={`Cost so far ${renderCost(props.cost)}`}
                >
                  {renderCost(props.cost)}
                </span>
              )}
              <span class="ui-agmc__state" data-status={state()}>
                <span class="ui-agmc__dot" />
                <Swap class="ui-agmc__roll" layerClassName="ui-agmc__roll-layer" value={state()}>
                  {STATE_LABEL[state()]}
                </Swap>
              </span>
              <Button
                unstyled
                ref={(node) => {
                  foldEl = node;
                }}
                type="button"
                class="ui-agmc__fold"
                aria-label="Fold away"
                title="Fold away"
                aria-expanded="true"
                aria-controls={cardId}
                onClick={() => setFolded(true)}
              >
                <FoldIcon />
              </Button>
            </div>

            <div class="ui-agmc__well" data-status={state()}>
              <Swap
                class="ui-agmc__roll ui-agmc__well-line"
                layerClassName="ui-agmc__roll-layer"
                value={wellValue()}
              >
                {renderWell()}
              </Swap>
              {showClock() && (
                <span
                  class="ui-agmc__clock"
                  aria-label={`Running for ${formatDuration(elapsed() ?? 0)}`}
                >
                  {clock()}
                </span>
              )}
            </div>

            {segments().length > 0 && (
              <div
                ref={(node) => {
                  stripEl = node;
                }}
                class="ui-agmc__strip-wrap"
                role="img"
                aria-label={stripLabel()}
              >
                <span class="ui-agmc__strip" aria-hidden="true">
                  <For each={stripSegments()} keyed={(seg) => seg.id}>
                    {(seg) => (
                      /* oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the strip is aria-hidden decoration; the same action has a focusable button per step below */
                      <span
                        class="ui-agmc__seg"
                        data-state={seg().state}
                        data-hot={lit() === seg().id ? "" : undefined}
                        title={`${seg().label} · ${formatSpan(seg().ms)}`}
                        style={{ "flex-grow": seg().grow }}
                        onMouseEnter={() => focusEntry(seg().id, true)}
                        onMouseLeave={() => setHot(null)}
                        onClick={() => toggleInfo(seg().id, "bar")}
                      />
                    )}
                  </For>
                  {state() === "waiting" && <span class="ui-agmc__seg" data-state="waiting" />}
                </span>
              </div>
            )}

            {rows().length > 0 && (
              <ol
                ref={(node) => {
                  stepsEl = node;
                }}
                class="ui-agmc__steps"
                aria-label={rows().length > 3 ? "Finished steps" : undefined}
                tabindex={rows().length > 3 ? 0 : undefined}
                style={withVars({ "--ui-agmc-shown": Math.min(3, rows().length) })}
                data-fade-top={fade().top ? "" : undefined}
                data-fade-bottom={fade().bottom ? "" : undefined}
                onScroll={syncFade}
                onKeyDown={onStepsKeyDown}
              >
                <For each={rows()} keyed={(step) => step.id}>
                  {(step) => {
                    const id = step().id;
                    let rowEl: HTMLLIElement | undefined;
                    onSettled(() => {
                      if (rowEl) rowRefs.set(id, rowEl);
                      return () => rowRefs.delete(id);
                    });
                    return (
                      <li
                        ref={(node) => {
                          rowEl = node;
                          rowRefs.set(id, node);
                        }}
                        class="ui-agmc__step"
                        data-id={id}
                        data-state={step().state}
                        data-hot={lit() === id ? "" : undefined}
                        onMouseEnter={() => focusEntry(id)}
                        onMouseLeave={() => setHot(null)}
                      >
                        <Button
                          unstyled
                          ref={(node) => {
                            hitRefs.set(id, node);
                          }}
                          type="button"
                          class="ui-agmc__step-hit"
                          aria-expanded={openInfo()?.id === id ? "true" : "false"}
                          aria-label={`${step().label} – details`}
                          onClick={() => toggleInfo(id, "row")}
                        />
                        <span class="ui-agmc__step-icon" aria-hidden="true">
                          {step().icon ?? <KindIcon kind={step().kind ?? "think"} />}
                        </span>
                        <span class="ui-agmc__step-label" title={step().label}>
                          {step().label}
                        </span>
                        <span class="ui-agmc__step-time">
                          {step().state === "failed" ? "Failed" : formatSpan(durationOf(step()))}
                        </span>
                      </li>
                    );
                  }}
                </For>
              </ol>
            )}

            <div class="ui-agmc__foot">
              <Show when={controls()}>
                <Swap
                  class="ui-agmc__morph ui-agmc__controls"
                  layerClassName="ui-agmc__morph-layer"
                  measure
                  value={state()}
                >
                  {controls()}
                </Swap>
              </Show>
              {steps().length > 0 && state() !== "idle" && (
                <span class="ui-agmc__where">
                  {started()}/{steps().length}
                </span>
              )}
              {props.onOpenLog && (
                <Button
                  unstyled
                  type="button"
                  class="ui-agmc__btn ui-agmc__btn--quiet"
                  onClick={() => props.onOpenLog?.()}
                >
                  Log
                  <ArrowIcon />
                </Button>
              )}
            </div>

            {openStep() && (
              <PopoverContent
                unstyled
                inline
                class="ui-agmc__info"
                role="dialog"
                aria-label={openStep()!.label}
                data-state={openStep()!.state}
                style={infoTop() === undefined ? undefined : { top: `${infoTop()}px` }}
              >
                <div class="ui-agmc__info-head">
                  <span class="ui-agmc__tile" aria-hidden="true">
                    {openStep()!.icon ?? <KindIcon kind={openStep()!.kind ?? "think"} />}
                  </span>
                  <span class="ui-agmc__info-title">
                    <span class="ui-agmc__info-label">{openStep()!.label}</span>
                    <span class="ui-agmc__info-sub">
                      {openStep()!.tool ?? KIND_LABEL[openStep()!.kind ?? "think"]}
                    </span>
                  </span>
                  <Button
                    unstyled
                    ref={(node) => {
                      closeEl = node;
                    }}
                    type="button"
                    class="ui-agmc__info-close"
                    aria-label="Close"
                    onClick={() => closeInfo(true)}
                  >
                    <CloseIcon />
                  </Button>
                </div>
                <dl class="ui-agmc__info-facts">
                  <div>
                    <dt>Started</dt>
                    <dd>+{formatClock(startedOf(openStep()!))}</dd>
                  </div>
                  <div>
                    <dt>Took</dt>
                    <dd>{formatSpan(durationOf(openStep()!))}</dd>
                  </div>
                  <div>
                    <dt>Share</dt>
                    <dd>
                      {Math.max(
                        1,
                        Math.round((Math.max(durationOf(openStep()!), 1) / totalDuration()) * 100),
                      )}
                      %
                    </dd>
                  </div>
                  <div>
                    <dt>State</dt>
                    <dd data-state={openStep()!.state}>
                      {openStep()!.state === "running"
                        ? "Running"
                        : openStep()!.state === "failed"
                          ? "Failed"
                          : "Done"}
                    </dd>
                  </div>
                </dl>
                {openStep()!.detail && <p class="ui-agmc__info-detail">{openStep()!.detail}</p>}
                {openStep()!.output && (
                  <code class="ui-agmc__info-output" title={openStep()!.output}>
                    {openStep()!.output}
                  </code>
                )}
              </PopoverContent>
            )}
          </section>
        </div>
      </Popover>
    );
  }
}
