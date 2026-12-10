"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/voice-session/voice-session.css";
import { Button } from "@danzatsu/agent-ui/button";

export type VoiceStatus = "connecting" | "listening" | "thinking" | "speaking" | "ended";
export type VoiceSpeaker = "person" | "agent";
export type VoiceTone = "blue" | "green" | "red";

export interface VoiceTurn {
  id: string;
  speaker: VoiceSpeaker;
  text: string;
  spoken?: number;
  interrupted?: boolean;
  responseMs?: number;
  latency?: VoiceLatencyPart[];
}

export interface VoiceSettingsItem {
  id: string;
  label: string;
  icon?: ReactNode;
  checked?: boolean;
  onSelect?: () => void;
}

export interface VoiceSettingsSection {
  title?: string;
  items: VoiceSettingsItem[];
}

export interface VoiceLatencyPart {
  id: string;
  label: string;
  ms: number;
  icon?: ReactNode;
}

export interface VoiceSessionProps {
  agent: { id: string; name: string; color?: string };
  title?: string;
  subtitle?: string;
  personName?: string;
  personAvatar?: string;
  status: VoiceStatus;
  turns: VoiceTurn[];
  levels?: { person?: number; agent?: number };
  initialLevels?: { person?: number; agent?: number }[];
  startedAt?: number;
  budgetMs?: number;
  paused?: boolean;
  onPauseChange?: (paused: boolean) => void;
  onBargeIn?: () => void;
  settings?: VoiceSettingsSection[];
  showTranscript?: boolean;
  className?: string;
}

const STATUS_WORD: Record<VoiceStatus, string> = {
  connecting: "Connecting",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Ended",
};

const STATUS_TONE: Record<VoiceStatus, VoiceTone | undefined> = {
  connecting: undefined,
  listening: "green",
  thinking: "blue",
  speaking: "blue",
  ended: "red",
};

/* The lanes: one band per voice, a gap between them that carries the measured pause. */
const LANES = 2;
const LANE_BAND = 30;
const LANE_GAP = 24;
const LANE_NAME_H = 16;
const TRACK_H = LANES * LANE_BAND + (LANES - 1) * LANE_GAP;
const BARS = 24;
const SAMPLE_MS = 90;
const BAR_W = 3;
const BAR_GAP = 2;
const COLORS = 5;

const laneTop = (index: number): number =>
  index * (LANE_BAND + LANE_GAP) + (LANE_BAND - LANE_NAME_H) / 2;
const laneCenter = (index: number): number => index * (LANE_BAND + LANE_GAP) + LANE_BAND / 2;

const pad2 = (value: number): string => String(value).padStart(2, "0");

const round4 = (value: number): number => Math.round(value * 10_000) / 10_000;

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2)
    : (sorted[middle] ?? 0);
}

/** Nine pixels lit from the agent id: a stable mark per agent. */
function pixelBits(id: string): boolean[] {
  let hash = 2_166_136_261;
  for (const char of id) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16_777_619);
  }
  return Array.from({ length: 9 }, (_, index) => ((hash >>> index) & 1) === 1 || index === 4);
}

function GearGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 7h3m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h11"></path>
      <path d="M3 17h11m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h3"></path>
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5"></path>
    </svg>
  );
}

function ClockGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"></path>
      <path d="M12 7.5V12l3 2"></path>
    </svg>
  );
}

function TurnsGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 9h8M8 13h5"></path>
      <path d="M12 20.5c4.7 0 8.5-3.6 8.5-8s-3.8-8-8.5-8-8.5 3.6-8.5 8c0 1.6.5 3.1 1.3 4.3L4 20l3.9-.9a8.9 8.9 0 0 0 4.1 1.4z"></path>
    </svg>
  );
}

function GaugeGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 15a8.5 8.5 0 1 1 17 0"></path>
      <path d="M12 15l3.5-4.5"></path>
      <path d="M12 16a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"></path>
    </svg>
  );
}

function PauseGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 5.5A1.5 1.5 0 0 1 7.5 4h1A1.5 1.5 0 0 1 10 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 6 18.5z"></path>
      <path d="M14 5.5A1.5 1.5 0 0 1 15.5 4h1A1.5 1.5 0 0 1 18 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5z"></path>
    </svg>
  );
}

function MicGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 6.5a4.5 4.5 0 0 1 9 0v5a4.5 4.5 0 0 1-9 0z"></path>
      <path d="M11.5 19h-.42C7.57 19 4.58 16.46 4 13m7.5 6h.42c3.51 0 6.5-2.54 7.08-6m-7.5 6v3"></path>
    </svg>
  );
}

function VoiceMark({ id, busy }: { id: string; busy?: boolean }) {
  const bits = useMemo(() => pixelBits(id), [id]);
  return (
    <span className="ui-vsnc__mark" aria-hidden="true" data-busy={busy ? "" : undefined}>
      {bits.map((on, index) => (
        <i
          key={`${String(index % 3)}:${String(Math.floor(index / 3))}`}
          data-on={on ? "" : undefined}
          style={{ animationDelay: `${(Math.floor(index / 3) + (index % 3)) * 120}ms` }}
        />
      ))}
    </span>
  );
}

function VoiceAvatar({ src, name }: { src?: string; name: string }) {
  if (src) return <img className="ui-vsnc__avatar" alt="" src={src} />;
  return (
    <span className="ui-vsnc__avatar" aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
  ctx.fill();
}

type PartStyle = CSSProperties & Record<"--ui-vsnc-c", string>;

/** A turn's voice-to-voice time: the number if given, else its latency breakdown. */
function measuredOf(turn: VoiceTurn | undefined): number | undefined {
  if (!turn) return undefined;
  if (
    typeof turn.responseMs === "number" &&
    Number.isFinite(turn.responseMs) &&
    turn.responseMs >= 0
  ) {
    return turn.responseMs;
  }
  return turn.latency && turn.latency.length > 0
    ? turn.latency.reduce((sum, part) => sum + part.ms, 0)
    : undefined;
}

export function VoiceSession({
  agent,
  title,
  subtitle,
  personName = "You",
  personAvatar,
  status,
  turns,
  levels,
  initialLevels,
  startedAt,
  budgetMs = 800,
  paused,
  onPauseChange,
  onBargeIn,
  settings,
  showTranscript = true,
  className,
}: VoiceSessionProps) {
  const face = title ?? agent.name;
  const sections = useMemo(() => settings ?? [], [settings]);
  const items = useMemo(() => sections.flatMap((section) => section.items), [sections]);
  /* Where each section's items start in the flat list, for the menu's item refs. */
  const sectionStarts = useMemo(() => {
    const starts: number[] = [];
    let total = 0;
    for (const section of sections) {
      starts.push(total);
      total += section.items.length;
    }
    return starts;
  }, [sections]);
  const menuId = useId();

  const [ownPaused, setOwnPaused] = useState(false);
  const still = paused ?? ownPaused;
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [hot, setHot] = useState<string | null>(null);
  const [height, setHeight] = useState<number>();
  const [resizing, setResizing] = useState(false);

  const bodyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const iconRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastHeight = useRef<number | undefined>(undefined);
  const resizeTimer = useRef<number | undefined>(undefined);
  const levelRef = useRef(levels);
  const [pauseAccount, setPauseAccount] = useState<{ total: number; since: number | undefined }>({
    total: 0,
    since: undefined,
  });

  const [samples, setSamples] = useState(() => (initialLevels ?? []).slice(-BARS));

  /* The card keeps one height for the whole call: measure the body and set it on the root. */
  // react-doctor-disable-next-line effect-needs-cleanup -- every handle is tracked and cleared on unmount.
  useEffect(() => {
    const node = bodyRef.current;
    if (!node) return undefined;
    const timers: number[] = [];
    const measure = (): void => {
      const next = Math.ceil(node.getBoundingClientRect().height);
      if (next <= 0) return;
      if (lastHeight.current !== undefined && Math.abs(lastHeight.current - next) > 0.5) {
        setResizing(true);
        window.clearTimeout(resizeTimer.current);
        resizeTimer.current = window.setTimeout(() => setResizing(false), 360);
        const arm = resizeTimer.current;
        if (arm !== undefined) timers.push(arm);
      }
      lastHeight.current = next;
      setHeight(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
      clearTimeout(resizeTimer.current);
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  /* The sampler reads the latest levels through a ref; keep it in step after each commit. */
  useEffect(() => {
    levelRef.current = levels;
  }, [levels]);

  /* Every 90ms the current levels become one more bar and the lanes glide on. */
  useEffect(() => {
    if (still || status === "ended") return undefined;
    const id = setInterval(() => {
      const current = levelRef.current;
      setSamples((previous) =>
        [...previous, { person: current?.person ?? 0, agent: current?.agent ?? 0 }].slice(-BARS),
      );
    }, SAMPLE_MS);
    return () => clearInterval(id);
  }, [still, status]);

  const liveSpeaking = status === "speaking" || status === "thinking";

  useEffect(() => {
    if (!open) return undefined;
    itemRefs.current[0]?.focus();
    return undefined;
  }, [open]);

  /* Draw both voices: the newest sample sits at the right edge. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;
    const width = canvas.clientWidth;
    const heightPx = canvas.clientHeight;
    if (!width || !heightPx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(heightPx * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, heightPx);
    const style = getComputedStyle(canvas);
    const ink = [
      style.getPropertyValue("--ui-vsnc-person").trim() || "#000",
      style.getPropertyValue("--ui-vsnc-agent").trim() || "#0060e2",
    ];
    const count = Math.max(1, Math.floor((width + BAR_GAP) / (BAR_W + BAR_GAP)));
    const visible = samples.slice(-count);
    for (let lane = 0; lane < LANES; lane += 1) {
      const center = laneCenter(lane);
      ctx.fillStyle = ink[lane] ?? "#000";
      for (let index = 0; index < count; index += 1) {
        const sample = visible[visible.length - count + index];
        const level = sample ? ((lane === 0 ? sample.person : sample.agent) ?? 0) : 0;
        const half = Math.max(1.5, Math.min(LANE_BAND / 2, level * (LANE_BAND / 2)));
        const x = width - (count - index) * (BAR_W + BAR_GAP) + BAR_GAP;
        roundRect(ctx, x, center - half, BAR_W, half * 2, 1.5);
      }
    }
  }, [samples]);

  const clock = useNow(!still && status !== "ended");

  /* Pause bookkeeping: a pause start and its accumulated total land on the render that sees them. */
  if (still && pauseAccount.since === undefined) {
    setPauseAccount({ total: pauseAccount.total, since: clock });
  } else if (!still && pauseAccount.since !== undefined) {
    setPauseAccount({
      total: pauseAccount.total + Math.max(0, clock - pauseAccount.since),
      since: undefined,
    });
  }

  const elapsed =
    startedAt === undefined
      ? 0
      : Math.max(
          0,
          clock -
            startedAt -
            pauseAccount.total -
            (pauseAccount.since === undefined ? 0 : Math.max(0, clock - pauseAccount.since)),
        );
  const callClock = `${pad2(Math.floor(elapsed / 60_000))}:${pad2(Math.floor(elapsed / 1000) % 60)}`;

  const agentTurns = turns.filter((turn) => turn.speaker === "agent");
  const lastAgent = agentTurns.at(-1);
  const turnCount = turns.filter((turn) => turn.speaker === "person").length;
  const p50 = median(
    agentTurns
      .map((turn) => measuredOf(turn))
      .filter((value): value is number => value !== undefined),
  );

  const partsList = lastAgent?.latency ?? [];
  const partsTotal = partsList.reduce((sum, part) => sum + part.ms, 0);
  const measured = measuredOf(lastAgent) ?? (partsTotal || undefined);
  const totalForPct = measured ?? (partsTotal || 1);
  const scale = Math.max(budgetMs * 1.25, measured ?? 0, 1);
  const budgetLeft = round4(Math.min(100, (budgetMs / scale) * 100));
  const gapShare = round4(
    partsList.length > 1 ? (BAR_GAP * (partsList.length - 1)) / partsList.length : 0,
  );
  const delta = measured === undefined ? undefined : Math.round(budgetMs - measured);
  const barLabel =
    measured === undefined || partsList.length === 0
      ? "Voice to voice latency not measured yet"
      : `${Math.round(measured)} ms of a ${Math.round(budgetMs)} ms budget: ${partsList
          .map((part) => `${part.label} ${Math.round(part.ms)} ms`)
          .join(", ")}`;

  const lastPersonIndex = turns.map((turn) => turn.speaker).lastIndexOf("person");
  const shown = showTranscript
    ? lastPersonIndex === -1
      ? turns.slice(-1)
      : turns.slice(lastPersonIndex, lastPersonIndex + 2)
    : [];

  const pauseMs = measured;
  const pauseLive = pauseMs === undefined && status === "thinking";
  const liveMs = Math.min(budgetMs * 1.25, Math.max(0, elapsed - (lastAgent ? 0 : 0)) || 0);
  const pauseWidth = pauseMs !== undefined ? round4((pauseMs / scale) * 100) : 0;
  const pauseSlow = pauseMs !== undefined && pauseMs > budgetMs;

  const tone = STATUS_TONE[status];

  const togglePause = (): void => {
    const next = !still;
    if (paused === undefined) setOwnPaused(next);
    onPauseChange?.(next);
  };

  const closeMenu = (): void => {
    setOpen(false);
    iconRef.current?.focus();
  };

  const choose = (item: VoiceSettingsItem, checked: boolean | undefined): void => {
    if (checked !== undefined) {
      setPicked((map) => ({ ...map, [item.id]: !(map[item.id] ?? checked) }));
    }
    item.onSelect?.();
    if (checked === undefined) setOpen(false);
  };

  const onMenuKey = (event: KeyboardEvent<HTMLSpanElement>): void => {
    if (items.length === 0) return;
    const buttons = itemRefs.current.filter((node): node is HTMLButtonElement => node !== null);
    if (buttons.length === 0) return;
    const active = buttons.findIndex((node) => node === document.activeElement);
    const focusAt = (index: number): void => {
      buttons[(index + buttons.length) % buttons.length]?.focus();
    };
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusAt(active < 0 ? 0 : active + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusAt(active <= 0 ? buttons.length - 1 : active - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusAt(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusAt(buttons.length - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
    }
  };

  const latest = turns.at(-1);

  return (
    <section
      className={cn("ui-vsnc", className)}
      data-status={status}
      data-resizing={resizing ? "" : undefined}
      aria-label={`Voice call with ${face}`}
      style={height === undefined ? undefined : { height: `${height}px` }}
    >
      <div className="ui-vsnc__body" ref={bodyRef}>
        <header className="ui-vsnc__head">
          <VoiceMark id={agent.id} busy={liveSpeaking} />
          <h3 className="ui-vsnc__title" dir="auto">
            {face}
          </h3>
          {subtitle ? (
            <span className="ui-vsnc__sub" dir="auto">
              {subtitle}
            </span>
          ) : null}
          <span className="ui-vsnc__settings" onKeyDown={onMenuKey}>
            <Button
              unstyled
              type="button"
              className="ui-vsnc__icon"
              aria-label="Call settings"
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={menuId}
              data-on={open ? "" : undefined}
              ref={iconRef}
              onClick={() => setOpen((value) => !value)}
            >
              <GearGlyph />
            </Button>
            <div
              className="ui-vsnc__menu"
              id={menuId}
              role="menu"
              aria-label="Call settings"
              hidden={!open}
            >
              {sections.map((section, sectionIndex) => (
                <div
                  className="ui-vsnc__menu-section"
                  role="group"
                  aria-label={section.title}
                  key={section.title ?? `section-${String(sectionIndex)}`}
                >
                  {section.title ? (
                    <div className="ui-vsnc__menu-title" aria-hidden="true">
                      {section.title}
                    </div>
                  ) : null}
                  {section.items.map((item, position) => {
                    const index = (sectionStarts[sectionIndex] ?? 0) + position;
                    const checked =
                      item.checked === undefined ? undefined : (picked[item.id] ?? item.checked);
                    return (
                      <Button
                        unstyled
                        type="button"
                        data-item=""
                        className="ui-vsnc__menu-item"
                        role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
                        aria-checked={checked === undefined ? undefined : checked}
                        tabIndex={-1}
                        key={item.id}
                        ref={(node) => {
                          itemRefs.current[index] = node;
                        }}
                        onClick={() => choose(item, checked)}
                      >
                        <span className="ui-vsnc__menu-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="ui-vsnc__menu-label" dir="auto">
                          {item.label}
                        </span>
                        {checked === undefined ? null : (
                          <span
                            className="ui-vsnc__menu-check"
                            data-on={checked ? "true" : undefined}
                            aria-hidden="true"
                          >
                            <CheckGlyph />
                          </span>
                        )}
                      </Button>
                    );
                  })}
                </div>
              ))}
            </div>
          </span>
        </header>

        <div className="ui-vsnc__panel">
          <div className="ui-vsnc__row">
            <b className="ui-vsnc__turn">{turnCount ? `Turn ${turnCount}` : "Waiting"}</b>
            <span className="ui-vsnc__badge" data-tone={tone} role="status">
              {still ? "Paused" : STATUS_WORD[status]}
            </span>
          </div>
          <div className="ui-vsnc__words">
            {shown.length === 0 ? (
              <p className="ui-vsnc__hint">{`${STATUS_WORD[status]}\u2026`}</p>
            ) : null}
            {shown.map((turn) => {
              const person = turn.speaker === "person";
              const words = turn.text.trim().split(/\s+/).filter(Boolean);
              const saidChars =
                typeof turn.spoken === "number" ? turn.spoken : Number.POSITIVE_INFINITY;
              const starts: number[] = [];
              let at = 0;
              for (const word of words) {
                starts.push(at);
                at += word.length + 1;
              }
              return (
                <p className="ui-vsnc__line" data-speaker={turn.speaker} key={turn.id}>
                  <span className="ui-vsnc__speaker" dir="auto">
                    {person ? (
                      <VoiceAvatar src={personAvatar} name={personName} />
                    ) : (
                      <VoiceMark id={agent.id} busy={liveSpeaking} />
                    )}
                    <span>{person ? personName : agent.name}</span>
                  </span>
                  <span className="ui-vsnc__text" dir="auto">
                    <span>
                      {words.map((word, index) => (
                        <span
                          className="ui-vsnc__w"
                          data-said={
                            turn.interrupted || (starts[index] ?? 0) < saidChars
                              ? "true"
                              : undefined
                          }
                          key={`${turn.id}-${String(index)}`}
                        >
                          {index < words.length - 1 ? `${word} ` : word}
                        </span>
                      ))}
                      {turn.interrupted ? <span className="ui-vsnc__cut">interrupted</span> : null}
                    </span>
                  </span>
                </p>
              );
            })}
          </div>
          <div className="ui-vsnc__lanes">
            <span className="ui-vsnc__lane-name" dir="auto" style={{ top: `${laneTop(0)}px` }}>
              <VoiceAvatar src={personAvatar} name={personName} />
              <span>{personName}</span>
            </span>
            <span className="ui-vsnc__lane-name" dir="auto" style={{ top: `${laneTop(1)}px` }}>
              <VoiceMark id={agent.id} busy={liveSpeaking} />
              <span>{agent.name}</span>
            </span>
            {pauseMs !== undefined || pauseLive ? (
              <div
                className="ui-vsnc__pause"
                data-live={pauseLive ? "" : undefined}
                data-slow={pauseSlow ? "" : undefined}
                style={{
                  top: `${LANE_BAND + LANE_GAP / 2 - 10}px`,
                  width: `${pauseLive ? round4((liveMs / scale) * 100) : pauseWidth}%`,
                }}
              >
                <Button
                  unstyled
                  type="button"
                  className="ui-vsnc__pause-label"
                  aria-label={`Pause ${pauseLive ? Math.round(liveMs) : Math.round(pauseMs ?? 0)} ms${
                    partsList.length
                      ? `: ${partsList.map((part) => `${part.label} ${Math.round(part.ms)} ms`).join(", ")}`
                      : ""
                  }`}
                  disabled={pauseLive}
                >
                  <b>{`${Math.round(pauseLive ? liveMs : (pauseMs ?? 0))} ms`}</b>
                  <span className="ui-vsnc__tag" aria-hidden="true">
                    <span className="ui-vsnc__tag-head">
                      <b>{`${Math.round(pauseLive ? liveMs : (pauseMs ?? 0))} ms`}</b>
                      {delta === undefined ? null : (
                        <span>{`${Math.abs(delta)} ms ${delta >= 0 ? "under" : "over"}`}</span>
                      )}
                    </span>
                    {partsList.length ? (
                      <span className="ui-vsnc__parts">
                        {partsList.map((part, index) => (
                          <span className="ui-vsnc__part" key={part.id}>
                            <i
                              style={{
                                background: `var(--ui-vsnc-p${String((index % COLORS) + 1)})`,
                              }}
                            />
                            <span className="ui-vsnc__part-label">{part.label}</span>
                            <span className="ui-vsnc__part-pct">
                              {`${Math.round((part.ms / totalForPct) * 100)}%`}
                            </span>
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </span>
                </Button>
              </div>
            ) : null}
            <div className="ui-vsnc__track" style={{ height: `${TRACK_H}px` }}>
              <canvas className="ui-vsnc__canvas" aria-hidden="true" ref={canvasRef} />
            </div>
          </div>
        </div>

        <div className="ui-vsnc__panel">
          <div className="ui-vsnc__big-row">
            <span className="ui-vsnc__big">
              <b>{Math.round(measured ?? 0)}</b>
              <span>ms</span>
              <span className="ui-vsnc__big-label">voice to voice</span>
            </span>
            {delta === undefined || delta === 0 ? null : (
              <span className="ui-vsnc__badge" data-tone={delta > 0 ? "green" : "red"}>
                {`${Math.abs(delta)} ms ${delta > 0 ? "under" : "over"}`}
              </span>
            )}
          </div>
          <div
            className="ui-vsnc__bar"
            role="img"
            aria-label={barLabel}
            data-waiting={measured === undefined ? "" : undefined}
          >
            {partsList.map((part, index) => (
              <span
                className="ui-vsnc__seg"
                key={part.id}
                data-dim={hot !== null && hot !== part.id ? "" : undefined}
                style={{
                  width: `calc(${round4((part.ms / scale) * 100)}% - ${gapShare}px)`,
                  background: `var(--ui-vsnc-p${String((index % COLORS) + 1)})`,
                }}
              />
            ))}
            {partsList.length ? (
              <i className="ui-vsnc__budget" style={{ left: `${budgetLeft}%` }} />
            ) : null}
          </div>
          {partsList.length ? (
            <dl className="ui-vsnc__legend" data-waiting={measured === undefined ? "" : undefined}>
              {partsList.map((part, index) => {
                const share = totalForPct;
                const pct = Math.round((part.ms / share) * 100);
                return (
                  <div
                    className="ui-vsnc__legend-item"
                    tabIndex={0}
                    key={part.id}
                    aria-label={`${part.label}: ${Math.round(part.ms)} ms, ${pct}% of the wait`}
                    data-hot={hot === part.id ? "" : undefined}
                    data-dim={hot !== null && hot !== part.id ? "" : undefined}
                    style={
                      {
                        "--ui-vsnc-c": `var(--ui-vsnc-p${String((index % COLORS) + 1)})`,
                      } as PartStyle
                    }
                    onMouseEnter={() => setHot(part.id)}
                    onMouseLeave={() => setHot(null)}
                    onFocus={() => setHot(part.id)}
                    onBlur={() => setHot(null)}
                  >
                    <dt dir="auto">
                      {part.icon ? (
                        <span className="ui-vsnc__legend-icon" aria-hidden="true">
                          {part.icon}
                        </span>
                      ) : (
                        <span className="ui-vsnc__swatch" aria-hidden="true" />
                      )}
                      <span className="ui-vsnc__legend-label">{part.label}</span>
                    </dt>
                    <dd>{`${Math.round(part.ms)} ms`}</dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p className="ui-vsnc__legend-wait" aria-hidden="true" />
          )}
        </div>

        <p className="ui-vsnc__sr" aria-live="polite">
          {latest ? `${latest.speaker === "person" ? personName : agent.name}: ${latest.text}` : ""}
        </p>

        <footer className="ui-vsnc__foot">
          <span className="ui-vsnc__stats">
            <span className="ui-vsnc__stat" title="Call time">
              <ClockGlyph />
              {callClock}
            </span>
            <span className="ui-vsnc__stat">
              <TurnsGlyph />
              {`${turnCount} ${turnCount === 1 ? "turn" : "turns"}`}
            </span>
            {p50 === undefined ? null : (
              <span className="ui-vsnc__stat" title="Median voice to voice">
                <GaugeGlyph />
                {`P50 ${p50} ms`}
              </span>
            )}
          </span>
          <span className="ui-vsnc__actions">
            <Button
              unstyled
              type="button"
              className="ui-vsnc__btn"
              aria-pressed={still}
              onClick={togglePause}
            >
              <PauseGlyph />
              {still ? "Resume" : "Pause"}
            </Button>
            <Button
              unstyled
              type="button"
              className="ui-vsnc__btn ui-vsnc__btn--main"
              disabled={status === "ended" || onBargeIn === undefined}
              onClick={() => onBargeIn?.()}
            >
              <MicGlyph />
              Barge in
            </Button>
          </span>
        </footer>
      </div>
    </section>
  );
}
