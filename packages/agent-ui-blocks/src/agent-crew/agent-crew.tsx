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
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-crew/agent-crew.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";
import { Popover, PopoverContent } from "@danzatsu/agent-ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@danzatsu/agent-ui/select";

export type TeamStatus = "active" | "idle" | "paused" | "waiting" | "done" | "failed";

export interface TeamTool {
  logo?: ReactNode;
  name: string;
}

export interface TeamRelay {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface TeamAgent {
  id: string;
  name: string;
  status: TeamStatus;
  activity?: string;
  context?: number;
  contextLimit?: number;
  model?: string;
  modelLogo?: ReactNode;
  tools?: TeamTool[];
  last?: { from: string; text: string };
  task?: string;
  started?: number;
  ended?: number;
  cost?: number;
  logo?: ReactNode;
  children?: TeamAgent[];
}

export interface TeamProject {
  id: string;
  name: string;
  working?: number;
  attention?: number;
}

export type TeamSteerAction =
  | "message"
  | "pause"
  | "stop"
  | "resume"
  | "approve"
  | "decline"
  | "retry";

export interface AgentCrewProps {
  root: TeamAgent;
  relays?: TeamRelay[];
  title?: string;
  projects?: TeamProject[];
  project?: string;
  onProjectChange?: (id: string) => void;
  onSteer?: (agent: TeamAgent, action: TeamSteerAction, message?: string) => void;
  onSelect?: (agent: TeamAgent) => void;
  renderCost?: (amount: number) => string;
  className?: string;
}

const STATUS_LABEL: Record<TeamStatus, string> = {
  active: "Working",
  idle: "Idle",
  paused: "Paused",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
};

const STEER_ANNOUNCE: Record<TeamSteerAction, string> = {
  message: "Sent to",
  pause: "Paused",
  resume: "Resumed",
  stop: "Stopped",
  retry: "Retrying",
  approve: "Approved for",
  decline: "Declined for",
};

const NO_RELAYS: TeamRelay[] = [];
const NO_PROJECTS: TeamProject[] = [];

const LEAD = "var(--ui-acrc-blue)";
const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
] as const;
const MARK_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const RAIL = 44;
const LAYERS = 8;
const GLIDE_SCALE = 520;
const FLOOR_MS = 950;

function formatMoney(amount: number): string {
  if (amount > 0 && amount < 0.005) return "<$0.01";
  return `$${amount < 10 ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-US")}`;
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${Number((count / 1_000_000).toFixed(1))}M`;
  if (count >= 1000) return `${Math.round(count / 1000)}k`;
  return `${Math.round(count)}`;
}

function clampContext(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function usedTokens(agent: TeamAgent): number {
  return clampContext(agent.context) * (agent.contextLimit ?? 0);
}

function flatPct(context?: number): number {
  return Math.round(clampContext(context) * 100);
}

function resting(status: TeamStatus): boolean {
  return status === "idle" || status === "done" || status === "paused";
}

function flatten(agent: TeamAgent): TeamAgent[] {
  const out: TeamAgent[] = [agent];
  for (const child of agent.children ?? []) out.push(...flatten(child));
  return out;
}

function depthBelow(agent: TeamAgent): number {
  const children = agent.children ?? [];
  if (children.length === 0) return 0;
  return Math.max(...children.map((child) => depthBelow(child) + 1));
}

function requiredWidth(children: TeamAgent[], card: number, indent: number): number {
  return (
    children.reduce((sum, child) => sum + card + indent * Math.max(1, depthBelow(child)), 0) +
    Math.max(0, children.length - 1) * 8
  );
}

/** Pixel mark: a 3×3 grid whose lit cells twinkle while the agent works. */
function patternOf(id: string): boolean[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const bits = (seed >> (attempt % 26)) & 63;
    const row = [0, 1, 2].flatMap((cell) => {
      const bit = (bits >> (cell * 2)) & 1;
      const next = (bits >> (cell * 2 + 1)) & 1;
      return [bit, next, bit];
    });
    if (row.filter(Boolean).length >= 5) return row.map(Boolean);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1].map(Boolean);
}

function Mark({ id, busy }: { id: string; busy: boolean }) {
  return (
    <span className="ui-acrc__mark" data-busy={busy ? "" : undefined}>
      {patternOf(id).map((on, index) => (
        <i
          // Positional list whose rows never reorder.
          // eslint-disable-next-line react/no-array-index-key
          key={index}
          data-on={on ? "" : undefined}
          style={{ animationDelay: `${MARK_DELAY[index]}ms` }}
        />
      ))}
    </span>
  );
}

function StatusGlyph({ status }: { status: TeamStatus }) {
  if (status === "active") {
    return (
      <svg
        className="ui-acrc__spin"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="8.5"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="2.5"
        />
        <path
          d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2.5"
        />
      </svg>
    );
  }
  if (status === "done") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 14L8.5 17.5L19 6.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.4"
        />
      </svg>
    );
  }
  if (status === "failed") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
        <path
          d="M12 9V13"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.2"
        />
        <path
          d="M12 16.8V17"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.6"
        />
      </svg>
    );
  }
  if (status === "paused") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 6.5V17.5M15 6.5V17.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2.6"
        />
      </svg>
    );
  }
  if (status === "waiting") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M12 7.5V12L14.5 14.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2.5 7.5C2.5 6.12 3.62 5 5 5H8.9C9.5 5 10.07 5.27 10.45 5.74L11.6 7.2C11.98 7.67 12.55 7.94 13.15 7.94H19C20.38 7.94 21.5 9.06 21.5 10.44V16.5C21.5 17.88 20.38 19 19 19H5C3.62 19 2.5 17.88 2.5 16.5V7.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      className="ui-acrc__chev"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 14L8.5 17.5L19 6.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M18 6L6 18M6 6L18 18" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
    </svg>
  );
}

function ArrowIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 5V10.5C5 12.433 6.567 14 8.5 14H19M19 14L15 10M19 14L15 18"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 19V5M12 5L6 11M12 5L18 11"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
      />
    </svg>
  );
}

interface FloorShape {
  k: number;
  v1: [number, number];
  c: [number, number];
  l: [number, number];
  bottom: number;
  r: [number, number];
  v4: [number, number];
  v3: [number, number];
  m2: [number, number];
  m1: [number, number];
  v2: [number, number];
}

const FLOOR_BIG: FloorShape = {
  k: 1,
  v1: [926.8, 565.8],
  c: [302.1, 297.3],
  l: [291.3, 291.3],
  bottom: 1222.8,
  r: [3155.8, 361.3],
  v4: [2493.8, 565.8],
  v3: [2189.3, 565.8],
  m2: [1898.8, 428.8],
  m1: [1510.8, 428.8],
  v2: [1230.8, 565.8],
};

const FLOOR_SMALL: FloorShape = {
  k: 0.8427,
  v1: [781.039, 476.815],
  c: [254.588, 250.543],
  l: [245.486, 245.486],
  bottom: 1030.49,
  r: [2659.48, 304.477],
  v4: [2101.59, 476.815],
  v3: [1844.98, 476.815],
  m2: [1600.17, 361.361],
  m1: [1273.19, 361.361],
  v2: [1037.23, 476.815],
};

function floorPath(shape: FloorShape, phase: number): string {
  const wave = {
    l: 110 * Math.sin(phase),
    m: -110 * Math.sin(phase + 0.5),
    r: 110 * Math.sin(phase + 1),
    vL: 80 * Math.sin(phase + Math.PI / 2 + 0.25),
    vR: 80 * Math.sin(phase - Math.PI / 2 + 0.75),
  };
  const at = (point: [number, number], offset: number) => (point[1] + offset * shape.k).toFixed(1);
  return `M${shape.v1[0]} ${at(shape.v1, wave.vL)}C${shape.v1[0]} ${at(shape.v1, wave.vL)} ${shape.c[0]} ${at(shape.c, wave.l)} ${shape.l[0]} ${at(shape.l, wave.l)}V${shape.bottom}H${shape.r[0]}V${at(shape.r, wave.r)}L${shape.v4[0]} ${at(shape.v4, wave.vR)}H${shape.v3[0]}V${at(shape.v3, wave.vR)}L${shape.m2[0]} ${at(shape.m2, wave.m)}H${shape.m1[0]}V${at(shape.m1, wave.m)}L${shape.v2[0]} ${at(shape.v2, wave.vL)}H${shape.v1[0]}V${at(shape.v1, wave.vL)}Z`;
}

/** Gradient Floor: the colour bloom that rises through a card when a handoff lands on it. */
function GradientFloor({ side }: { side: "top" | "left" | "bottom" }) {
  const uid = useId().replace(/:/g, "");
  const colorRef = useRef<SVGPathElement>(null);
  const lightRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    if (typeof requestAnimationFrame !== "function") return undefined;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const phase = ((now - start) / 1100) * Math.PI * 2;
      colorRef.current?.setAttribute("d", floorPath(FLOOR_BIG, phase));
      lightRef.current?.setAttribute("d", floorPath(FLOOR_SMALL, phase));
      if (now - start < FLOOR_MS) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <span className="ui-acrc__got" data-side={side} aria-hidden="true">
      <span className="ui-acrc__floor">
        <span className="ui-acrc__floor-turn">
          <span className="ui-acrc__floor-rise">
            <span className="ui-acrc__gf ui-acrc__gf--color">
              <span className="ui-acrc__gf-bleed">
                <svg viewBox="0 0 3447.1 1514.1" preserveAspectRatio="none">
                  <defs>
                    <linearGradient
                      id={`${uid}-fill`}
                      x1="1723.8"
                      y1="423.3"
                      x2="1723.8"
                      y2="894.3"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop style={{ stopColor: "var(--ui-acrc-floor-1)" }} />
                      <stop offset="0.302885" style={{ stopColor: "var(--ui-acrc-floor-2)" }} />
                      <stop offset="0.673077" style={{ stopColor: "var(--ui-acrc-floor-3)" }} />
                    </linearGradient>
                  </defs>
                  <path ref={colorRef} d={floorPath(FLOOR_BIG, 0)} fill={`url(#${uid}-fill)`} />
                </svg>
              </span>
            </span>
            <span className="ui-acrc__gf ui-acrc__gf--light">
              <span className="ui-acrc__gf-bleed">
                <svg viewBox="0 0 2904.96 1275.97" preserveAspectRatio="none">
                  <path
                    ref={lightRef}
                    d={floorPath(FLOOR_SMALL, 0)}
                    fill="#fff"
                    fillOpacity="0.8"
                  />
                </svg>
              </span>
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

interface NodeCardProps {
  agent: TeamAgent;
  depth: number;
  color: string;
  open: string | null;
  roving: boolean;
  landing?: { n: number; side: "top" | "left" | "bottom" };
  onToggle: (agent: TeamAgent) => void;
  onFocusNode: (id: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>, agent: TeamAgent) => void;
  register: (id: string, el: HTMLDivElement | null) => void;
}

function NodeCard({
  agent,
  depth,
  color,
  open,
  roving,
  landing,
  onToggle,
  onFocusNode,
  onKeyDown,
  register,
}: NodeCardProps) {
  const pct = flatPct(agent.context);
  const tone = pct >= 95 ? "red" : pct >= 80 ? "orange" : undefined;
  const small = depth >= 2;
  const isOpen = open === agent.id;
  const tools = agent.tools ?? [];
  const shown = tools.length > 4 ? tools.slice(0, 3) : tools;
  const more = tools.length - shown.length;

  return (
    <div
      ref={(el) => register(agent.id, el)}
      className="ui-acrc__node"
      data-status={agent.status}
      data-rest={resting(agent.status) ? "" : undefined}
      data-small={small ? "" : undefined}
      data-open={isOpen ? "" : undefined}
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      tabIndex={roving ? 0 : -1}
      aria-label={`${agent.name}: ${STATUS_LABEL[agent.status]}${
        agent.activity ? `, ${agent.activity}` : ""
      }${agent.context === undefined ? "" : `, context ${pct}%`}`}
      style={withVars({ "--ui-acrc-c": color })}
      onClick={() => onToggle(agent)}
      onFocus={(event) => {
        if (event.target !== event.currentTarget) return;
        onFocusNode(agent.id);
      }}
      onKeyDown={(event) => onKeyDown(event, agent)}
    >
      {landing ? <GradientFloor key={landing.n} side={landing.side} /> : null}
      <div className="ui-acrc__top">
        <span className="ui-acrc__avatar" aria-hidden="true">
          {agent.logo ?? <Mark id={agent.id} busy={agent.status === "active"} />}
        </span>
        <span className="ui-acrc__who">
          <span className="ui-acrc__name" dir="auto" title={agent.name}>
            {agent.name}
          </span>
          {agent.model && !small ? (
            <span className="ui-acrc__model" title={agent.model}>
              {agent.model}
            </span>
          ) : null}
        </span>
        <span
          className="ui-acrc__status"
          data-status={agent.status}
          data-icon={small ? "" : undefined}
          title={small ? STATUS_LABEL[agent.status] : undefined}
        >
          <StatusGlyph status={agent.status} />
          {small ? null : STATUS_LABEL[agent.status]}
        </span>
      </div>
      <p
        className="ui-acrc__act"
        dir="auto"
        data-live={agent.status === "active" ? "" : undefined}
        title={agent.activity}
      >
        {agent.activity ?? "\u00a0"}
      </p>
      {agent.context === undefined ? null : (
        <div className="ui-acrc__ctx" data-tone={tone}>
          <span className="ui-acrc__meter" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </span>
          <span className="ui-acrc__num">
            {agent.contextLimit
              ? `${formatTokens(usedTokens(agent))} / ${formatTokens(agent.contextLimit)}`
              : `${pct}%`}
          </span>
        </div>
      )}
      {!small && (tools.length > 0 || agent.last) ? (
        <div className="ui-acrc__foot">
          {tools.length > 0 ? (
            <span className="ui-acrc__tools" aria-hidden="true">
              {shown.map((tool, index) => (
                // eslint-disable-next-line react/no-array-index-key -- tiles carry no id
                <span key={index} className="ui-acrc__tool">
                  {tool.logo}
                </span>
              ))}
              {more > 0 ? <span className="ui-acrc__tool ui-acrc__tool--more">+{more}</span> : null}
            </span>
          ) : null}
          {agent.last ? (
            <span
              className="ui-acrc__last"
              dir="auto"
              title={`${agent.last.from}: ${agent.last.text}`}
            >
              <ArrowIcon size={11} />
              <b>{agent.last.from}</b>
              <span>{agent.last.text}</span>
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface LinkGeometry {
  id: string;
  d: string;
  dot: [number, number];
  rest: boolean;
  color: string | undefined;
}

interface Geometry {
  w: number;
  h: number;
  links: LinkGeometry[];
  sig: string;
}

const EMPTY_GEOMETRY: Geometry = { w: 0, h: 0, links: [], sig: "" };

interface Hop {
  id: string;
  back: boolean;
}

interface Flight {
  key: string;
  hops: Hop[];
  to: string;
}

interface PathHop {
  d: string | undefined;
  back: boolean;
  color: string | undefined;
}

function RelayLight({
  hops,
  onArrive,
  onDone,
}: {
  hops: PathHop[];
  onArrive: () => void;
  onDone: () => void;
}) {
  const layers = useRef<(SVGPathElement | null)[][]>([]);
  const arrive = useRef(onArrive);
  const done = useRef(onDone);

  useLayoutEffect(() => {
    arrive.current = onArrive;
    done.current = onDone;
  });

  useEffect(() => {
    let elapsed = 0;
    const animations: Animation[] = [];
    let failed = false;
    hops.forEach((hop, hopIndex) => {
      const paths = (layers.current[hopIndex] ?? []).filter(
        (path): path is SVGPathElement => path !== null,
      );
      const first = paths[0];
      if (!first || !hop.d) return;
      let length = 0;
      try {
        length = first.getTotalLength();
      } catch {
        failed = true;
        return;
      }
      const duration = Math.max(380, Math.min(GLIDE_SCALE * 1.4, (length / 160) * GLIDE_SCALE));
      paths.forEach((path, layer) => {
        if (typeof path.animate !== "function") {
          failed = true;
          return;
        }
        const dash = (RAIL * (LAYERS - layer)) / LAYERS;
        path.style.strokeDasharray = `${dash} ${length + 88}`;
        const shift = (offset: number) => -(offset - dash / 2);
        const limit = length + RAIL / 2;
        animations.push(
          path.animate(
            [
              { strokeDashoffset: shift(hop.back ? limit : -22), opacity: 1 },
              { strokeDashoffset: shift(hop.back ? -22 : limit), opacity: 1 },
            ],
            { duration, delay: elapsed, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
          ),
        );
      });
      elapsed += duration - 80;
    });

    if (failed || animations.length === 0) {
      arrive.current();
      done.current();
      return undefined;
    }
    const last = animations[animations.length - 1];
    if (!last) {
      arrive.current();
      done.current();
      return undefined;
    }
    const timer = window.setTimeout(() => arrive.current(), Math.max(0, elapsed + 80 - 120));
    last.onfinish = () => done.current();
    return () => {
      window.clearTimeout(timer);
      for (const animation of animations) animation.cancel();
    };
    // The flight animates once on mount; later prop changes are the same flight.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies react-hooks/exhaustive-deps
  }, []);

  return (
    <g className="ui-acrc__light">
      {hops.map((hop, hopIndex) =>
        hop.d
          ? Array.from({ length: LAYERS }, (_, layer) => (
              <path
                // eslint-disable-next-line react/no-array-index-key -- layers share the hop path
                key={`${hopIndex}-${layer}`}
                ref={(path) => {
                  const row = layers.current[hopIndex] ?? [];
                  row[layer] = path;
                  layers.current[hopIndex] = row;
                }}
                d={hop.d}
                style={withVars({ "--ui-acrc-lc": hop.color })}
              />
            ))
          : null,
      )}
    </g>
  );
}

interface PanelProps {
  agent: TeamAgent;
  color: string;
  anchor: string | null;
  resolveNode: (id: string) => HTMLElement | null;
  renderCost: (amount: number) => string;
  onClose: () => void;
  onSteer?: (action: TeamSteerAction, message?: string) => void;
}

function TeamPanel({
  agent,
  color,
  anchor,
  resolveNode,
  renderCost,
  onClose,
  onSteer,
}: PanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number; up: boolean } | null>(null);
  const [compose, setCompose] = useState(false);
  const [draft, setDraft] = useState("");
  const [tick, setTick] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  const pct = flatPct(agent.context);
  const running =
    agent.started !== undefined && agent.ended === undefined && !resting(agent.status);
  const cost = Number.isFinite(agent.cost) ? agent.cost : undefined;
  const elapsed =
    agent.started === undefined
      ? undefined
      : formatClock((agent.ended ?? (running ? tick : agent.started)) - agent.started);

  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (compose) inputRef.current?.focus();
  }, [compose]);

  const actions =
    agent.status === "waiting"
      ? [
          { action: "decline" as const, label: "Decline", primary: false },
          { action: "approve" as const, label: "Approve", primary: true },
        ]
      : agent.status === "active"
        ? [
            { action: "pause" as const, label: "Pause", primary: false },
            { action: "stop" as const, label: "Stop", primary: false },
          ]
        : agent.status === "paused"
          ? [
              { action: "stop" as const, label: "Stop", primary: false },
              { action: "resume" as const, label: "Resume", primary: true },
            ]
          : agent.status === "failed"
            ? [{ action: "retry" as const, label: "Retry", primary: true }]
            : [];

  const place = () => {
    const el = panelRef.current;
    const node = anchor ? resolveNode(anchor) : null;
    if (!el || !node) return;
    if (typeof el.showPopover === "function") {
      try {
        if (!el.matches(":popover-open")) el.showPopover();
      } catch {
        // Already in the top layer.
      }
    } else {
      el.style.display = "grid";
    }
    const rect = node.getBoundingClientRect();
    const height = el.offsetHeight;
    const section = el.closest(".ui-acrc")?.getBoundingClientRect();
    const limitBottom = Math.min(window.innerHeight - 8, section ? section.bottom : Infinity);
    const limitTop = Math.max(8, section ? section.top : -Infinity);
    const fitsBelow = rect.bottom + 6 + height <= limitBottom;
    const fitsAbove = rect.top - 6 - height >= limitTop;
    const up = !fitsBelow && (fitsAbove || rect.bottom + 6 + height > window.innerHeight - 8);
    const next = {
      x: Math.round(rect.left),
      y: Math.round(up ? rect.top - 6 - height : rect.bottom + 6),
      w: Math.round(rect.width),
      up,
    };
    setAt((current) =>
      current &&
      current.x === next.x &&
      current.y === next.y &&
      current.w === next.w &&
      current.up === next.up
        ? current
        : next,
    );
  };

  const placeRef = useRef(place);
  useLayoutEffect(() => {
    placeRef.current = place;
    placeRef.current();
  });

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return undefined;
    const onPlace = () => placeRef.current();
    window.addEventListener("resize", onPlace);
    window.addEventListener("scroll", onPlace, true);
    return () => {
      window.removeEventListener("resize", onPlace);
      window.removeEventListener("scroll", onPlace, true);
    };
  }, []);

  return (
    <Popover
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <PopoverContent
        unstyled
        inline
        className="ui-acrc__panel"
        role="dialog"
        aria-label={`${agent.name} – details`}
        data-up={at?.up ? "" : undefined}
        style={withVars({
          left: at?.x ?? 0,
          top: at?.y ?? 0,
          width: at?.w,
          visibility: at ? undefined : "hidden",
          "--ui-acrc-c": color,
        })}
        render={<div ref={panelRef} />}
      >
        <div className="ui-acrc__panel-head">
          <span className="ui-acrc__panel-name" dir="auto">
            {agent.name}
          </span>
          <Button
            unstyled
            type="button"
            className="ui-acrc__panel-close"
            aria-label="Close"
            onClick={onClose}
          >
            <CloseIcon />
          </Button>
        </div>
        {agent.task ? (
          <p className="ui-acrc__panel-task" dir="auto" title={agent.task}>
            {agent.task}
          </p>
        ) : null}
        {agent.model ? (
          <div className="ui-acrc__panel-tools">
            <span className="ui-acrc__chip" title={agent.model}>
              {agent.modelLogo ? (
                <span className="ui-acrc__chip-logo" aria-hidden="true">
                  {agent.modelLogo}
                </span>
              ) : null}
              <span dir="auto">{agent.model}</span>
            </span>
          </div>
        ) : null}
        {elapsed || cost !== undefined || agent.context !== undefined ? (
          <dl className="ui-acrc__usage">
            {elapsed ? (
              <div>
                <dt>{running ? "Running" : "Time"}</dt>
                <dd>{elapsed}</dd>
              </div>
            ) : null}
            {cost !== undefined ? (
              <div>
                <dt>Cost</dt>
                <dd>{renderCost(cost)}</dd>
              </div>
            ) : null}
            {agent.context !== undefined ? (
              <div>
                <dt>Tokens</dt>
                <dd>{agent.contextLimit ? formatTokens(usedTokens(agent)) : `${pct}%`}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
        {(agent.tools?.length ?? 0) > 0 ? (
          <div className="ui-acrc__panel-tools">
            {(agent.tools ?? []).map((tool) => (
              <span key={tool.name} className="ui-acrc__chip">
                <span className="ui-acrc__chip-logo" aria-hidden="true">
                  {tool.logo}
                </span>
                <span dir="auto">{tool.name}</span>
              </span>
            ))}
          </div>
        ) : null}
        {agent.last ? (
          <p className="ui-acrc__panel-last" dir="auto">
            <ArrowIcon size={11} />
            <span>
              <b>{agent.last.from}</b> {agent.last.text}
            </span>
          </p>
        ) : null}
        {onSteer ? (
          compose ? (
            <form
              className="ui-acrc__say"
              onSubmit={(event) => {
                event.preventDefault();
                const text = draft.trim();
                if (!text) return;
                onSteer("message", text);
                setDraft("");
                setCompose(false);
              }}
            >
              <Input
                unstyled
                render={(partProps) => <input {...partProps} ref={inputRef} />}
                className="ui-acrc__say-input"
                value={draft}
                placeholder={`Tell ${agent.name}…`}
                aria-label={`Message to ${agent.name}`}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Escape") return;
                  event.stopPropagation();
                  setCompose(false);
                }}
              />
              <Button
                unstyled
                type="submit"
                className="ui-acrc__btn"
                data-primary=""
                data-icon=""
                aria-label="Send"
                disabled={!draft.trim()}
              >
                <SendIcon />
              </Button>
            </form>
          ) : (
            <div className="ui-acrc__acts">
              <Button
                unstyled
                type="button"
                className="ui-acrc__btn"
                onClick={() => setCompose(true)}
              >
                Message
              </Button>
              {actions.map((action) => (
                <Button
                  unstyled
                  key={action.action}
                  type="button"
                  className="ui-acrc__btn"
                  data-primary={action.primary ? "" : undefined}
                  onClick={() => onSteer(action.action)}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

interface ProjectPickerProps {
  projects: TeamProject[];
  value: string | undefined;
  onChange?: (id: string) => void;
}

function ProjectPicker({ projects, value, onChange }: ProjectPickerProps) {
  const selected = projects.find((item) => item.id === value) ?? projects[0];

  if (!selected) return null;

  return (
    <div className="ui-acrc__proj">
      <Select
        value={selected.id}
        items={projects.map((item) => ({ value: item.id, label: item.name }))}
        onValueChange={(id: string | null) => {
          if (id && id !== selected.id) onChange?.(id);
        }}
      >
        <SelectTrigger
          unstyled
          className="ui-acrc__proj-btn"
          aria-label={`Project: ${selected.name}`}
        >
          <FolderIcon />
          <span className="ui-acrc__proj-name" dir="auto">
            {selected.name}
          </span>
          <ChevronIcon />
        </SelectTrigger>
        <SelectContent unstyled className="ui-acrc__proj-menu" aria-label="Projects">
          {projects.map((item) => (
            <SelectItem unstyled key={item.id} value={item.id} className="ui-acrc__proj-item">
              <FolderIcon />
              <span className="ui-acrc__proj-label" dir="auto" title={item.name}>
                {item.name}
              </span>
              {item.attention ? (
                <span className="ui-acrc__proj-meta" data-wait="">
                  {item.attention} needs you
                </span>
              ) : item.working ? (
                <span className="ui-acrc__proj-meta">{item.working} working</span>
              ) : null}
              <span className="ui-acrc__proj-check">
                {item.id === selected.id ? <CheckIcon /> : null}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function AgentCrew({
  root,
  relays = NO_RELAYS,
  title = "Agents",
  projects = NO_PROJECTS,
  project,
  onProjectChange,
  onSteer,
  onSelect,
  renderCost = formatMoney,
  className,
}: AgentCrewProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [roving, setRoving] = useState(root.id);
  const [geometry, setGeometry] = useState<Geometry>(EMPTY_GEOMETRY);
  const [metrics, setMetrics] = useState<{ w: number; card: number; indent: number } | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [landings, setLandings] = useState<
    Record<string, { n: number; side: "top" | "left" | "bottom" }>
  >({});
  const [announcement, setAnnouncement] = useState("");

  const nodes = useRef(new Map<string, HTMLElement>());
  const treeRef = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const seenProject = useRef<string | undefined>(undefined);

  const info = useMemo(() => {
    const color = new Map<string, string>();
    const parent = new Map<string, string>();
    const name = new Map<string, string>();
    const byId = new Map<string, TeamAgent>();
    const assign = (agent: TeamAgent, hue: string, up: string | undefined) => {
      color.set(agent.id, hue);
      name.set(agent.id, agent.name);
      byId.set(agent.id, agent);
      if (up !== undefined) parent.set(agent.id, up);
      for (const child of agent.children ?? []) assign(child, hue, agent.id);
    };
    assign(root, LEAD, undefined);
    (root.children ?? []).forEach((child, index) => {
      assign(child, PALETTE[index % PALETTE.length] ?? LEAD, root.id);
    });
    return { color, parent, name, byId };
  }, [root]);

  const flat = useMemo(() => flatten(root), [root]);
  const rovingId = flat.some((agent) => agent.id === roving) ? roving : root.id;

  const counts = useMemo(() => {
    let working = 0;
    let needs = 0;
    for (const agent of flat) {
      if (agent.status === "active") working += 1;
      if (agent.status === "waiting") needs += 1;
    }
    return { working, needs, total: flat.length };
  }, [flat]);

  const wide =
    !metrics || metrics.w >= requiredWidth(root.children ?? [], metrics.card, metrics.indent);

  const register = useCallback((id: string, el: HTMLElement | null) => {
    if (el) nodes.current.set(id, el);
    else nodes.current.delete(id);
  }, []);

  const measure = useCallback(() => {
    const tree = treeRef.current;
    if (!tree) return;
    const box = tree.getBoundingClientRect();
    const scale = tree.offsetWidth ? box.width / tree.offsetWidth : 1;
    const rectOf = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return {
        x: (rect.left - box.left) / scale,
        y: (rect.top - box.top) / scale,
        w: rect.width / scale,
        h: rect.height / scale,
      };
    };
    const links: LinkGeometry[] = [];
    const level = tree.querySelector(":scope > .ui-acrc__level");
    const levelY = level ? rectOf(level).y : null;
    const walk = (agent: TeamAgent, depth: number) => {
      const parentEl = nodes.current.get(agent.id);
      for (const child of agent.children ?? []) {
        const childEl = nodes.current.get(child.id);
        if (parentEl && childEl) {
          const parentBox = rectOf(parentEl);
          const childBox = rectOf(childEl);
          if (wide && depth === 0) {
            const center = parentBox.x + parentBox.w / 2;
            const bottom = parentBox.y + parentBox.h;
            const targetX = childBox.x + childBox.w / 2;
            const targetY = childBox.y;
            const mid = Math.round(bottom + ((levelY ?? targetY) - bottom) / 2);
            const delta = targetX - center;
            const direction = Math.sign(delta);
            const radiusIn = Math.max(0, Math.min(8, Math.abs(delta) / 2, (targetY - mid) / 2));
            const radiusOut = Math.max(
              0,
              Math.min(8, Math.abs(delta) / 2 - radiusIn, (mid - bottom) / 2),
            );
            const d =
              Math.abs(delta) < 12
                ? `M${center} ${bottom}V${targetY}`
                : `M${center} ${bottom}V${mid - radiusOut}Q${center} ${mid} ${center + direction * radiusOut} ${mid}H${targetX - direction * radiusIn}Q${targetX} ${mid} ${targetX} ${mid + radiusIn}V${targetY}`;
            links.push({
              id: `${agent.id}>${child.id}`,
              d,
              dot: [center, bottom],
              rest: resting(child.status),
              color: info.color.get(agent.id),
            });
          } else {
            const sourceX = parentBox.x + 21;
            const sourceY = parentBox.y + parentBox.h;
            const targetX = childBox.x;
            const targetY = childBox.y + 21;
            const radius = Math.max(
              0,
              Math.min(8, (targetX - sourceX) / 2, (targetY - sourceY) / 2),
            );
            const d =
              targetX - sourceX < 2
                ? `M${sourceX} ${sourceY}V${childBox.y}`
                : `M${sourceX} ${sourceY}V${targetY - radius}Q${sourceX} ${targetY} ${sourceX + radius} ${targetY}H${targetX}`;
            links.push({
              id: `${agent.id}>${child.id}`,
              d,
              dot: [sourceX, sourceY],
              rest: resting(child.status),
              color: info.color.get(agent.id),
            });
          }
        }
        walk(child, depth + 1);
      }
    };
    walk(root, 0);

    const boxes = [...nodes.current.values()].map(rectOf);
    const w = Math.ceil(Math.max(tree.clientWidth, ...boxes.map((entry) => entry.x + entry.w)));
    const h = Math.ceil(Math.max(tree.clientHeight, ...boxes.map((entry) => entry.y + entry.h)));
    const sig = JSON.stringify([links, w, h]);
    setGeometry((current) => (current.sig === sig ? current : { w, h, links, sig }));
  }, [info, root, wide]);

  const measureRef = useRef(measure);
  useLayoutEffect(() => {
    measureRef.current = measure;
    measureRef.current();
  });

  useLayoutEffect(() => {
    const tree = treeRef.current;
    if (!tree || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(tree);
      setMetrics((current) => {
        const next = {
          w: tree.offsetWidth,
          card: parseFloat(style.getPropertyValue("--ui-acrc-card-w")) || 208,
          indent: parseFloat(style.getPropertyValue("--ui-acrc-indent")) || 28,
        };
        return current &&
          current.w === next.w &&
          current.card === next.card &&
          current.indent === next.indent
          ? current
          : next;
      });
      measureRef.current();
    });
    observer.observe(tree);
    void document.fonts?.ready.then(() => measureRef.current());
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- a new project has no open window
    setOpen(null);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- only a project change closes the window
  }, [project]);

  const closePanel = useCallback(() => {
    setOpen((current) => {
      if (current) nodes.current.get(current)?.focus();
      return null;
    });
  }, []);

  const toggle = useCallback(
    (agent: TeamAgent) => {
      onSelect?.(agent);
      setOpen((current) => (current === agent.id ? null : agent.id));
    },
    [onSelect],
  );

  const focusIndex = useCallback(
    (index: number) => {
      const length = flat.length;
      if (length === 0) return;
      const target = flat[((index % length) + length) % length];
      if (!target) return;
      setRoving(target.id);
      nodes.current.get(target.id)?.focus();
    },
    [flat],
  );

  const onNodeKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, agent: TeamAgent) => {
      if (event.target !== event.currentTarget) return;
      const index = flat.findIndex((item) => item.id === agent.id);
      if (event.key === "ArrowRight" || event.key === "ArrowDown") focusIndex(index + 1);
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") focusIndex(index - 1);
      else if (event.key === "Home") focusIndex(0);
      else if (event.key === "End") focusIndex(flat.length - 1);
      else if (event.key === "Enter" || event.key === " ") toggle(agent);
      else if (event.key === "Escape" && open) closePanel();
      else return;
      event.preventDefault();
    },
    [flat, focusIndex, toggle, open, closePanel],
  );

  const resolveNode = useCallback((id: string) => nodes.current.get(id) ?? null, []);

  useEffect(() => {
    const reduce =
      typeof window === "undefined"
        ? false
        : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!seen.current || seenProject.current !== project) {
      seenProject.current = project;
      seen.current = new Set(relays.map((relay) => relay.id));
      setFlights([]);
      setLandings({});
      return;
    }
    const fresh = relays.filter((relay) => !seen.current?.has(relay.id));
    if (fresh.length === 0) return;
    for (const relay of fresh) seen.current.add(relay.id);

    const chainOf = (id: string) => {
      const path = [id];
      let cursor = info.parent.get(id);
      while (cursor) {
        path.push(cursor);
        cursor = info.parent.get(cursor);
      }
      return path;
    };

    const next: Flight[] = [];
    for (const relay of fresh) {
      if (!info.byId.has(relay.from) || !info.byId.has(relay.to)) continue;
      const fromChain = chainOf(relay.from);
      const toChain = chainOf(relay.to);
      const common = fromChain.find((id) => toChain.includes(id)) ?? root.id;
      const hops: Hop[] = [];
      for (let index = 0; fromChain[index] !== common; index += 1) {
        hops.push({ id: `${fromChain[index + 1]}>${fromChain[index]}`, back: true });
      }
      const forward = toChain.slice(0, toChain.indexOf(common)).toReversed();
      let cursor = common;
      for (const id of forward) {
        hops.push({ id: `${cursor}>${id}`, back: false });
        cursor = id;
      }
      next.push({ key: relay.id, hops, to: relay.to });
    }
    if (next.length === 0) return;

    const last = fresh[fresh.length - 1];
    if (!last) return;
    setAnnouncement(
      `${info.name.get(last.from) ?? last.from} handed to ${info.name.get(last.to) ?? last.to}${
        last.label ? `: ${last.label}` : ""
      }`,
    );

    if (reduce) {
      setLandings((current) => {
        const lands = { ...current };
        for (const flight of next) {
          const previous = lands[flight.to];
          lands[flight.to] = { n: (previous?.n ?? 0) + 1, side: "bottom" };
        }
        return lands;
      });
      return;
    }
    setFlights((current) => [...current, ...next]);
  }, [relays, project, info, root.id]);

  const sideOf = (flight: Flight): "top" | "left" | "bottom" => {
    const last = flight.hops[flight.hops.length - 1];
    if (!last || last.back) return "bottom";
    const source = last.id.split(">")[0];
    return wide && source === root.id ? "top" : "left";
  };

  const arrive = (flight: Flight) => {
    const side = sideOf(flight);
    setLandings((current) => {
      const previous = current[flight.to];
      const next = { ...current };
      next[flight.to] = { n: (previous?.n ?? 0) + 1, side };
      return next;
    });
  };

  const finish = (flight: Flight) => {
    setFlights((current) => current.filter((item) => item.key !== flight.key));
  };

  const heading = title || "Agents";
  const openAgent = open ? info.byId.get(open) : undefined;
  const linksById = new Map(geometry.links.map((link) => [link.id, link]));

  const dots = new Map<
    string,
    { at: [number, number]; rest: boolean; color: string | undefined }
  >();
  for (const link of geometry.links) {
    const key = link.dot.join(",");
    const previous = dots.get(key);
    dots.set(key, {
      at: link.dot,
      rest: previous ? previous.rest && link.rest : link.rest,
      color: link.color,
    });
  }

  const renderNode = (agent: TeamAgent, depth: number): ReactNode => (
    <NodeCard
      agent={agent}
      depth={depth}
      color={info.color.get(agent.id) ?? LEAD}
      open={open}
      roving={rovingId === agent.id}
      landing={landings[agent.id]}
      onToggle={toggle}
      onFocusNode={setRoving}
      onKeyDown={onNodeKeyDown}
      register={register}
    />
  );

  const renderHang = (agent: TeamAgent, depth: number): ReactNode => (
    <div
      key={agent.id}
      className="ui-acrc__hang"
      role="treeitem"
      aria-label={agent.name}
      style={
        depth === 1 ? withVars({ "--ui-acrc-col": Math.max(1, depthBelow(agent)) }) : undefined
      }
    >
      {renderNode(agent, depth)}
      {(agent.children ?? []).length > 0 ? (
        <div className="ui-acrc__below" role="group">
          {(agent.children ?? []).map((child) => renderHang(child, depth + 1))}
        </div>
      ) : null}
    </div>
  );

  const steer =
    onSteer && openAgent
      ? (action: TeamSteerAction, message?: string) => {
          onSteer(openAgent, action, message);
          setAnnouncement(
            `${STEER_ANNOUNCE[action]} ${openAgent.name}${message ? `: ${message}` : ""}`,
          );
        }
      : undefined;

  return (
    <section
      className={cn("ui-acrc", className)}
      data-wide={wide ? "" : undefined}
      aria-label={heading}
    >
      <header className="ui-acrc__bar">
        {projects.length > 0 ? (
          <ProjectPicker
            projects={projects}
            value={project ?? projects[0]?.id}
            onChange={onProjectChange}
          />
        ) : (
          <span className="ui-acrc__title" dir="auto" title={heading}>
            {heading}
          </span>
        )}
        <span className="ui-acrc__sum">
          {counts.working > 0 ? (
            <span className="ui-acrc__sum-run">{counts.working} working</span>
          ) : null}
          {counts.needs > 0 ? (
            <span className="ui-acrc__sum-wait">{counts.needs} needs you</span>
          ) : null}
          <span>{counts.total === 1 ? "1 agent" : `${counts.total} agents`}</span>
        </span>
      </header>
      <div className="ui-acrc__tree" role="tree" aria-label={heading} ref={treeRef}>
        <svg className="ui-acrc__links" width={geometry.w} height={geometry.h} aria-hidden="true">
          {geometry.links.map((link) => (
            <path
              key={`${project ?? ""}:${link.id}`}
              d={link.d}
              pathLength={1}
              className="ui-acrc__link"
              data-rest={link.rest ? "" : undefined}
              style={withVars({ "--ui-acrc-lc": link.color })}
            />
          ))}
          {flights.map((flight) => (
            <RelayLight
              key={flight.key}
              hops={flight.hops.map((hop) => ({
                d: linksById.get(hop.id)?.d,
                back: hop.back,
                color: linksById.get(hop.id)?.color,
              }))}
              onArrive={() => arrive(flight)}
              onDone={() => finish(flight)}
            />
          ))}
        </svg>
        <svg
          className="ui-acrc__links ui-acrc__dots"
          width={geometry.w}
          height={geometry.h}
          aria-hidden="true"
        >
          {[...dots.values()].map((dot) => (
            <circle
              key={dot.at.join(",")}
              cx={dot.at[0]}
              cy={dot.at[1]}
              r="3"
              className="ui-acrc__dot"
              data-rest={dot.rest ? "" : undefined}
              style={withVars({ "--ui-acrc-lc": dot.color })}
            />
          ))}
        </svg>
        <div
          key={`root-${project ?? ""}`}
          className="ui-acrc__root"
          role="treeitem"
          aria-label={root.name}
        >
          {renderNode(root, 0)}
        </div>
        {(root.children ?? []).length > 0 ? (
          <div key={`level-${project ?? ""}`} className="ui-acrc__level" role="group">
            {(root.children ?? []).map((child) => renderHang(child, 1))}
          </div>
        ) : null}
        {openAgent ? (
          <TeamPanel
            key={openAgent.id}
            agent={openAgent}
            color={info.color.get(openAgent.id) ?? LEAD}
            anchor={open}
            resolveNode={resolveNode}
            renderCost={renderCost}
            onClose={closePanel}
            onSteer={steer}
          />
        ) : null}
      </div>
      <div className="ui-acrc__sr" aria-live="polite">
        {announcement}
      </div>
    </section>
  );
}
