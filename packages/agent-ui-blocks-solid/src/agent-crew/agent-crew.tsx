/* oxlint-disable typescript/no-unnecessary-type-assertion typescript/no-unsafe-type-assertion */

import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-crew/agent-crew.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-solid/popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@danzatsu/agent-ui-solid/select";

export type TeamStatus = "active" | "idle" | "paused" | "waiting" | "done" | "failed";

export interface TeamTool {
  logo?: JSX.Element;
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
  modelLogo?: JSX.Element;
  tools?: TeamTool[];
  last?: { from: string; text: string };
  task?: string;
  started?: number;
  ended?: number;
  cost?: number;
  logo?: JSX.Element;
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

/** A caller-supplied logo is a node; it may land in several places at once, so each slot gets a copy. */
function logoNode(node: JSX.Element | undefined): JSX.Element | undefined {
  if (node === undefined || node === null || typeof node !== "object") return node;
  return (node as Node).cloneNode(true) as unknown as JSX.Element;
}

function Mark(props: { id: string; busy: boolean }): JSX.Element {
  return (
    <span class="ui-acrc__mark" data-busy={props.busy ? "" : undefined}>
      {patternOf(props.id).map((on, index) => (
        <i data-on={on ? "" : undefined} style={{ "animation-delay": `${MARK_DELAY[index]}ms` }} />
      ))}
    </span>
  );
}

function StatusGlyph(props: { status: TeamStatus }): JSX.Element {
  return (
    <Switch
      fallback={
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        </svg>
      }
    >
      <Match when={props.status === "active"}>
        <svg
          class="ui-acrc__spin"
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
            stroke-opacity="0.25"
            stroke-width="2.5"
          />
          <path
            d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="2.5"
          />
        </svg>
      </Match>
      <Match when={props.status === "done"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 14L8.5 17.5L19 6.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2.4"
          />
        </svg>
      </Match>
      <Match when={props.status === "failed"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
          />
          <path
            d="M12 9V13"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2.2"
          />
          <path
            d="M12 16.8V17"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2.6"
          />
        </svg>
      </Match>
      <Match when={props.status === "paused"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M9 6.5V17.5M15 6.5V17.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="2.6"
          />
        </svg>
      </Match>
      <Match when={props.status === "waiting"}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
            stroke="currentColor"
            stroke-width="2"
          />
          <path
            d="M12 7.5V12L14.5 14.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
          />
        </svg>
      </Match>
    </Switch>
  );
}

function FolderIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2.5 7.5C2.5 6.12 3.62 5 5 5H8.9C9.5 5 10.07 5.27 10.45 5.74L11.6 7.2C11.98 7.67 12.55 7.94 13.15 7.94H19C20.38 7.94 21.5 9.06 21.5 10.44V16.5C21.5 17.88 20.38 19 19 19H5C3.62 19 2.5 17.88 2.5 16.5V7.5Z"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function ChevronIcon(): JSX.Element {
  return (
    <svg
      class="ui-acrc__chev"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 14L8.5 17.5L19 6.5"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2.2"
      />
    </svg>
  );
}

function CloseIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 6L6 18M6 6L18 18"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="2"
      />
    </svg>
  );
}

function ArrowIcon(props: { size: number }): JSX.Element {
  return (
    <svg width={props.size} height={props.size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 5V10.5C5 12.433 6.567 14 8.5 14H19M19 14L15 10M19 14L15 18"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

function SendIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 19V5M12 5L6 11M12 5L18 11"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2.2"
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
function GradientFloor(props: { side: "top" | "left" | "bottom" }): JSX.Element {
  const uid = createUniqueId().replace(/:/g, "");
  let colorPath: SVGPathElement | undefined;
  let lightPath: SVGPathElement | undefined;

  onSettled(() => {
    if (typeof requestAnimationFrame !== "function") return undefined;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const phase = ((now - start) / 1100) * Math.PI * 2;
      colorPath?.setAttribute("d", floorPath(FLOOR_BIG, phase));
      lightPath?.setAttribute("d", floorPath(FLOOR_SMALL, phase));
      if (now - start < FLOOR_MS) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  });

  return (
    <span class="ui-acrc__got" data-side={props.side} aria-hidden="true">
      <span class="ui-acrc__floor">
        <span class="ui-acrc__floor-turn">
          <span class="ui-acrc__floor-rise">
            <span class="ui-acrc__gf ui-acrc__gf--color">
              <span class="ui-acrc__gf-bleed">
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
                      <stop style={{ "stop-color": "var(--ui-acrc-floor-1)" }} />
                      <stop offset="0.302885" style={{ "stop-color": "var(--ui-acrc-floor-2)" }} />
                      <stop offset="0.673077" style={{ "stop-color": "var(--ui-acrc-floor-3)" }} />
                    </linearGradient>
                  </defs>
                  <path
                    ref={(node) => {
                      colorPath = node;
                    }}
                    d={floorPath(FLOOR_BIG, 0)}
                    fill={`url(#${uid}-fill)`}
                  />
                </svg>
              </span>
            </span>
            <span class="ui-acrc__gf ui-acrc__gf--light">
              <span class="ui-acrc__gf-bleed">
                <svg viewBox="0 0 2904.96 1275.97" preserveAspectRatio="none">
                  <path
                    ref={(node) => {
                      lightPath = node;
                    }}
                    d={floorPath(FLOOR_SMALL, 0)}
                    fill="#fff"
                    fill-opacity="0.8"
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
  onKeyDown: (event: KeyboardEvent & { currentTarget: HTMLDivElement }, agent: TeamAgent) => void;
  register: (id: string, el: HTMLDivElement) => () => void;
}

function NodeCard(props: NodeCardProps): JSX.Element {
  const pct = () => flatPct(props.agent.context);
  const tone = (): string | undefined => {
    const value = pct();
    return value >= 95 ? "red" : value >= 80 ? "orange" : undefined;
  };
  const small = (): boolean => props.depth >= 2;
  const isOpen = (): boolean => props.open === props.agent.id;
  const tools = (): TeamTool[] => props.agent.tools ?? [];
  const shown = (): TeamTool[] => {
    const list = tools();
    return list.length > 4 ? list.slice(0, 3) : list;
  };
  const more = (): number => tools().length - shown().length;
  // One stable component element: rebuilding the fallback getter each status tick
  // remounted Mark and restarted all of its <i> entry animations.
  const markFallback = <Mark id={props.agent.id} busy={props.agent.status === "active"} />;

  let unregister: (() => void) | undefined;

  onSettled(() => () => unregister?.());

  return (
    <div
      ref={(el) => {
        unregister = props.register(props.agent.id, el);
      }}
      class="ui-acrc__node"
      data-status={props.agent.status}
      data-rest={resting(props.agent.status) ? "" : undefined}
      data-small={small() ? "" : undefined}
      data-open={isOpen() ? "" : undefined}
      aria-expanded={isOpen() ? "true" : "false"}
      aria-haspopup="dialog"
      tabindex={props.roving ? 0 : -1}
      aria-label={`${props.agent.name}: ${STATUS_LABEL[props.agent.status]}${
        props.agent.activity ? `, ${props.agent.activity}` : ""
      }${props.agent.context === undefined ? "" : `, context ${pct()}%`}`}
      style={withVars({ "--ui-acrc-c": props.color })}
      onClick={() => props.onToggle(props.agent)}
      onFocusIn={(event) => {
        if (event.target !== event.currentTarget) return;
        props.onFocusNode(props.agent.id);
      }}
      onKeyDown={(event) => props.onKeyDown(event, props.agent)}
    >
      <Show when={props.landing} keyed>
        {(landing) => <GradientFloor side={landing.side} />}
      </Show>
      <div class="ui-acrc__top">
        <span class="ui-acrc__avatar" aria-hidden="true">
          <Show when={props.agent.logo} fallback={markFallback}>
            {(logo) => logoNode(logo())}
          </Show>
        </span>
        <span class="ui-acrc__who">
          <span class="ui-acrc__name" dir="auto" title={props.agent.name}>
            {props.agent.name}
          </span>
          <Show when={props.agent.model && !small()}>
            <span class="ui-acrc__model" title={props.agent.model}>
              {props.agent.model}
            </span>
          </Show>
        </span>
        <span
          class="ui-acrc__status"
          data-status={props.agent.status}
          data-icon={small() ? "" : undefined}
          title={small() ? STATUS_LABEL[props.agent.status] : undefined}
        >
          <StatusGlyph status={props.agent.status} />
          {small() ? null : STATUS_LABEL[props.agent.status]}
        </span>
      </div>
      <p
        class="ui-acrc__act"
        dir="auto"
        data-live={props.agent.status === "active" ? "" : undefined}
        title={props.agent.activity}
      >
        {props.agent.activity ?? "\u00a0"}
      </p>
      <Show when={props.agent.context !== undefined}>
        <div class="ui-acrc__ctx" data-tone={tone()}>
          <span class="ui-acrc__meter" aria-hidden="true">
            <i style={{ width: `${pct()}%` }} />
          </span>
          <span class="ui-acrc__num">
            {props.agent.contextLimit
              ? `${formatTokens(usedTokens(props.agent))} / ${formatTokens(props.agent.contextLimit)}`
              : `${pct()}%`}
          </span>
        </div>
      </Show>
      <Show when={!small() && (tools().length > 0 || props.agent.last)}>
        <div class="ui-acrc__foot">
          <Show when={tools().length > 0}>
            <span class="ui-acrc__tools" aria-hidden="true">
              <For each={shown()}>
                {(tool) => <span class="ui-acrc__tool">{logoNode(tool.logo)}</span>}
              </For>
              <Show when={more() > 0}>
                <span class="ui-acrc__tool ui-acrc__tool--more">{`+${more()}`}</span>
              </Show>
            </span>
          </Show>
          <Show when={props.agent.last}>
            {(last) => (
              <span class="ui-acrc__last" dir="auto" title={`${last().from}: ${last().text}`}>
                <ArrowIcon size={11} />
                <b>{last().from}</b>
                <span>{last().text}</span>
              </span>
            )}
          </Show>
        </div>
      </Show>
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

const LAYER_SLOTS = Array.from({ length: LAYERS }, (_, layer) => layer);

/** Every hop × layer of a flight, flattened so the DOM order matches the layered paths React keyed. */
function flightPaths(hops: PathHop[]): Array<{ hop: PathHop; index: number; layer: number }> {
  return hops.flatMap((hop, index) =>
    hop.d ? LAYER_SLOTS.map((layer) => ({ hop, index, layer })) : [],
  );
}

function RelayLight(props: {
  hops: PathHop[];
  onArrive: () => void;
  onDone: () => void;
}): JSX.Element {
  const paths = flightPaths(props.hops);
  const drawn = new Map<string, SVGPathElement>();

  onSettled(() => {
    let elapsed = 0;
    const animations: Animation[] = [];
    let failed = false;
    props.hops.forEach((hop, hopIndex) => {
      const layers = LAYER_SLOTS.map((layer) => drawn.get(`${hopIndex}-${layer}`)).filter(
        (path): path is SVGPathElement => path !== undefined,
      );
      const first = layers[0];
      if (!first || !hop.d) return;
      let length = 0;
      try {
        length = first.getTotalLength();
      } catch {
        failed = true;
        return;
      }
      const duration = Math.max(380, Math.min(GLIDE_SCALE * 1.4, (length / 160) * GLIDE_SCALE));
      layers.forEach((path, layer) => {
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
      props.onArrive();
      props.onDone();
      return undefined;
    }
    const last = animations[animations.length - 1];
    if (!last) {
      props.onArrive();
      props.onDone();
      return undefined;
    }
    const timer = window.setTimeout(() => props.onArrive(), Math.max(0, elapsed + 80 - 120));
    last.onfinish = () => props.onDone();
    return () => {
      window.clearTimeout(timer);
      for (const animation of animations) animation.cancel();
    };
  });

  return (
    <g class="ui-acrc__light">
      <For each={paths}>
        {(path) => {
          onSettled(() => () => drawn.delete(`${path.index}-${path.layer}`));
          return (
            <path
              ref={(node) => {
                drawn.set(`${path.index}-${path.layer}`, node);
              }}
              d={path.hop.d}
              style={withVars({ "--ui-acrc-lc": path.hop.color })}
            />
          );
        }}
      </For>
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

interface PanelAction {
  action: TeamSteerAction;
  label: string;
  primary: boolean;
}

function actionsFor(status: TeamStatus): PanelAction[] {
  if (status === "waiting") {
    return [
      { action: "decline", label: "Decline", primary: false },
      { action: "approve", label: "Approve", primary: true },
    ];
  }
  if (status === "active") {
    return [
      { action: "pause", label: "Pause", primary: false },
      { action: "stop", label: "Stop", primary: false },
    ];
  }
  if (status === "paused") {
    return [
      { action: "stop", label: "Stop", primary: false },
      { action: "resume", label: "Resume", primary: true },
    ];
  }
  if (status === "failed") return [{ action: "retry", label: "Retry", primary: true }];
  return [];
}

function TeamPanel(props: PanelProps): JSX.Element {
  let panel: HTMLDivElement | undefined;
  let input: HTMLInputElement | undefined;

  const [at, setAt] = createSignal<{ x: number; y: number; w: number; up: boolean } | null>(null);
  const [compose, setCompose] = createSignal(false);
  const [draft, setDraft] = createSignal("");
  const [tick, setTick] = createSignal(Date.now());

  const pct = (): number => flatPct(props.agent.context);
  const running = (): boolean =>
    props.agent.started !== undefined &&
    props.agent.ended === undefined &&
    !resting(props.agent.status);
  const cost = (): number | undefined =>
    Number.isFinite(props.agent.cost) ? props.agent.cost : undefined;
  const elapsed = (): string | undefined =>
    props.agent.started === undefined
      ? undefined
      : formatClock(
          (props.agent.ended ?? (running() ? tick() : props.agent.started)) - props.agent.started,
        );
  const actions = (): PanelAction[] => actionsFor(props.agent.status);

  createEffect(
    () => [running()] as const,
    ([live]) => {
      if (!live) return undefined;
      const id = window.setInterval(() => setTick(Date.now()), 1000);
      return () => window.clearInterval(id);
    },
  );

  createEffect(
    () => [compose()] as const,
    ([on]) => {
      if (on) input?.focus();
      return undefined;
    },
  );

  const place = (anchor: string | null): void => {
    const el = panel;
    const node = anchor ? props.resolveNode(anchor) : null;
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

  createEffect(
    () => [props.agent, props.anchor, at(), compose(), draft(), tick()] as const,
    ([, anchor]) => {
      place(anchor);
      return undefined;
    },
  );

  onSettled(() => {
    const onPlace = () => place(props.anchor);
    window.addEventListener("resize", onPlace);
    window.addEventListener("scroll", onPlace, true);
    return () => {
      window.removeEventListener("resize", onPlace);
      window.removeEventListener("scroll", onPlace, true);
    };
  });

  return (
    <Popover
      open
      onOpenChange={(next) => {
        if (!next) props.onClose();
      }}
    >
      <PopoverContent
        unstyled
        class="ui-acrc__panel"
        role="dialog"
        aria-label={`${props.agent.name} – details`}
        data-up={at()?.up ? "" : undefined}
        style={withVars({
          left: `${at()?.x ?? 0}px`,
          top: `${at()?.y ?? 0}px`,
          width: at()?.w === undefined ? undefined : `${at()!.w}px`,
          visibility: at() ? undefined : "hidden",
          "--ui-acrc-c": props.color,
        })}
        render={(partProps) => (
          <div
            {...partProps}
            ref={(node) => {
              panel = node;
            }}
          />
        )}
      >
        <div class="ui-acrc__panel-head">
          <span class="ui-acrc__panel-name" dir="auto">
            {props.agent.name}
          </span>
          <Button
            unstyled
            type="button"
            class="ui-acrc__panel-close"
            aria-label="Close"
            onClick={props.onClose}
          >
            <CloseIcon />
          </Button>
        </div>
        <Show when={props.agent.task}>
          {(task) => (
            <p class="ui-acrc__panel-task" dir="auto" title={task()}>
              {task()}
            </p>
          )}
        </Show>
        <Show when={props.agent.model}>
          {(model) => (
            <div class="ui-acrc__panel-tools">
              <span class="ui-acrc__chip" title={model()}>
                <Show when={props.agent.modelLogo}>
                  <span class="ui-acrc__chip-logo" aria-hidden="true">
                    {logoNode(props.agent.modelLogo)}
                  </span>
                </Show>
                <span dir="auto">{model()}</span>
              </span>
            </div>
          )}
        </Show>
        <Show when={elapsed() || cost() !== undefined || props.agent.context !== undefined}>
          <dl class="ui-acrc__usage">
            <Show when={elapsed()}>
              {(time) => (
                <div>
                  <dt>{running() ? "Running" : "Time"}</dt>
                  <dd>{time()}</dd>
                </div>
              )}
            </Show>
            <Show when={cost() !== undefined}>
              <div>
                <dt>Cost</dt>
                <dd>{props.renderCost(cost() ?? 0)}</dd>
              </div>
            </Show>
            <Show when={props.agent.context !== undefined}>
              <div>
                <dt>Tokens</dt>
                <dd>
                  {props.agent.contextLimit ? formatTokens(usedTokens(props.agent)) : `${pct()}%`}
                </dd>
              </div>
            </Show>
          </dl>
        </Show>
        <Show when={(props.agent.tools?.length ?? 0) > 0}>
          <div class="ui-acrc__panel-tools">
            <For each={props.agent.tools ?? []}>
              {(tool) => (
                <span class="ui-acrc__chip">
                  <span class="ui-acrc__chip-logo" aria-hidden="true">
                    {logoNode(tool.logo)}
                  </span>
                  <span dir="auto">{tool.name}</span>
                </span>
              )}
            </For>
          </div>
        </Show>
        <Show when={props.agent.last}>
          {(last) => (
            <p class="ui-acrc__panel-last" dir="auto">
              <ArrowIcon size={11} />
              <span>
                <b>{last().from}</b> {last().text}
              </span>
            </p>
          )}
        </Show>
        <Show when={props.onSteer}>
          {(steer) => (
            <Show
              when={compose()}
              fallback={
                <div class="ui-acrc__acts">
                  <Button
                    unstyled
                    type="button"
                    class="ui-acrc__btn"
                    onClick={() => setCompose(() => true)}
                  >
                    Message
                  </Button>
                  <For each={actions()}>
                    {(action) => (
                      <Button
                        unstyled
                        type="button"
                        class="ui-acrc__btn"
                        data-primary={action.primary ? "" : undefined}
                        onClick={() => steer()(action.action)}
                      >
                        {action.label}
                      </Button>
                    )}
                  </For>
                </div>
              }
            >
              <form
                class="ui-acrc__say"
                onSubmit={(event) => {
                  event.preventDefault();
                  const text = draft().trim();
                  if (!text) return;
                  steer()("message", text);
                  setDraft(() => "");
                  setCompose(() => false);
                }}
              >
                <Input
                  unstyled
                  ref={(node) => {
                    input = node;
                  }}
                  class="ui-acrc__say-input"
                  value={draft()}
                  placeholder={`Tell ${props.agent.name}…`}
                  aria-label={`Message to ${props.agent.name}`}
                  onValueChange={(value) => setDraft(() => value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape") return;
                    event.stopPropagation();
                    setCompose(() => false);
                  }}
                />
                <Button
                  unstyled
                  type="submit"
                  class="ui-acrc__btn"
                  data-primary=""
                  data-icon=""
                  aria-label="Send"
                  disabled={!draft().trim()}
                >
                  <SendIcon />
                </Button>
              </form>
            </Show>
          )}
        </Show>
      </PopoverContent>
    </Popover>
  );
}

interface ProjectPickerProps {
  projects: TeamProject[];
  value: string | undefined;
  onChange?: (id: string) => void;
}

function ProjectPicker(props: ProjectPickerProps): JSX.Element {
  const selected = (): TeamProject | undefined =>
    props.projects.find((item) => item.id === props.value) ?? props.projects[0];

  return (
    <Show when={selected()}>
      {(sel) => (
        <div class="ui-acrc__proj">
          <Select
            value={sel().id}
            items={props.projects.map((item) => ({ value: item.id, label: item.name }))}
            onValueChange={(id: string | null) => {
              if (id && id !== sel().id) props.onChange?.(id);
            }}
          >
            <SelectTrigger unstyled class="ui-acrc__proj-btn" aria-label={`Project: ${sel().name}`}>
              <FolderIcon />
              <span class="ui-acrc__proj-name" dir="auto">
                {sel().name}
              </span>
              <ChevronIcon />
            </SelectTrigger>
            <SelectContent unstyled class="ui-acrc__proj-menu" aria-label="Projects">
              <For each={props.projects}>
                {(item) => (
                  <SelectItem unstyled value={item.id} class="ui-acrc__proj-item">
                    <FolderIcon />
                    <span class="ui-acrc__proj-label" dir="auto" title={item.name}>
                      {item.name}
                    </span>
                    <Show when={item.attention}>
                      <span class="ui-acrc__proj-meta" data-wait="">
                        {item.attention} needs you
                      </span>
                    </Show>
                    <Show when={item.attention ? false : item.working}>
                      <span class="ui-acrc__proj-meta">{item.working} working</span>
                    </Show>
                    <span class="ui-acrc__proj-check">
                      <Show when={item.id === sel().id}>
                        <CheckIcon />
                      </Show>
                    </span>
                  </SelectItem>
                )}
              </For>
            </SelectContent>
          </Select>
        </div>
      )}
    </Show>
  );
}

interface TeamInfo {
  color: Map<string, string>;
  parent: Map<string, string>;
  name: Map<string, string>;
  byId: Map<string, TeamAgent>;
}

interface HangProps {
  agent: TeamAgent;
  depth: number;
  color: string;
  open: string | null;
  roving: boolean;
  landingFor: (id: string) => { n: number; side: "top" | "left" | "bottom" } | undefined;
  onToggle: (agent: TeamAgent) => void;
  onFocusNode: (id: string) => void;
  onKeyDown: (event: KeyboardEvent & { currentTarget: HTMLDivElement }, agent: TeamAgent) => void;
  register: (id: string, el: HTMLDivElement) => () => void;
}

function Hang(props: HangProps): JSX.Element {
  const kids = (): TeamAgent[] => props.agent.children ?? [];

  return (
    <div
      class="ui-acrc__hang"
      role="treeitem"
      aria-label={props.agent.name}
      style={
        props.depth === 1
          ? withVars({ "--ui-acrc-col": Math.max(1, depthBelow(props.agent)) })
          : undefined
      }
    >
      <NodeCard
        agent={props.agent}
        depth={props.depth}
        color={props.color}
        open={props.open}
        roving={props.roving}
        landing={props.landingFor(props.agent.id)}
        onToggle={props.onToggle}
        onFocusNode={props.onFocusNode}
        onKeyDown={props.onKeyDown}
        register={props.register}
      />
      <Show when={kids().length > 0}>
        <div class="ui-acrc__below" role="group">
          {(() => {
            const color = untrack(() => props.color);
            return (
              <For each={kids()} keyed={(agent) => agent.id}>
                {(child) => (
                  <Hang
                    agent={child()}
                    depth={props.depth + 1}
                    color={color}
                    open={props.open}
                    roving={props.roving}
                    landingFor={props.landingFor}
                    onToggle={props.onToggle}
                    onFocusNode={props.onFocusNode}
                    onKeyDown={props.onKeyDown}
                    register={props.register}
                  />
                )}
              </For>
            );
          })()}
        </div>
      </Show>
    </div>
  );
}

export function AgentCrew(props: AgentCrewProps): JSX.Element {
  const [open, setOpen] = createSignal<string | null>(null);
  const [roving, setRoving] = createSignal(untrack(() => props.root.id));
  const [geometry, setGeometry] = createSignal<Geometry>(EMPTY_GEOMETRY);
  const [metrics, setMetrics] = createSignal<{ w: number; card: number; indent: number } | null>(
    null,
  );
  const [flights, setFlights] = createSignal<Flight[]>([]);
  const [landings, setLandings] = createSignal<
    Record<string, { n: number; side: "top" | "left" | "bottom" }>
  >({});
  const [announcement, setAnnouncement] = createSignal("");

  const nodes = new Map<string, HTMLElement>();
  let tree: HTMLDivElement | undefined;
  let seen: Set<string> | null = null;
  let seenProject: string | undefined;

  const info = createMemo<TeamInfo>(() => {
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
    const root = props.root;
    assign(root, LEAD, undefined);
    (root.children ?? []).forEach((child, index) => {
      assign(child, PALETTE[index % PALETTE.length] ?? LEAD, root.id);
    });
    return { color, parent, name, byId };
  });

  const flat = createMemo(() => flatten(props.root));

  const rovingId = (): string =>
    flat().some((agent) => agent.id === roving()) ? roving() : props.root.id;

  const counts = createMemo(() => {
    let working = 0;
    let needs = 0;
    for (const agent of flat()) {
      if (agent.status === "active") working += 1;
      if (agent.status === "waiting") needs += 1;
    }
    return { working, needs, total: flat().length };
  });

  const wide = (): boolean => {
    const measured = metrics();
    return (
      !measured ||
      measured.w >= requiredWidth(props.root.children ?? [], measured.card, measured.indent)
    );
  };

  const register = (id: string, el: HTMLElement): (() => void) => {
    nodes.set(id, el);
    return () => {
      if (nodes.get(id) === el) nodes.delete(id);
    };
  };

  const measure = (input: { info: TeamInfo; root: TeamAgent; wide: boolean }): void => {
    const treeEl = tree;
    if (!treeEl) return;
    const box = treeEl.getBoundingClientRect();
    const scale = treeEl.offsetWidth ? box.width / treeEl.offsetWidth : 1;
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
    const level = treeEl.querySelector(":scope > .ui-acrc__level");
    const levelY = level ? rectOf(level).y : null;
    const walk = (agent: TeamAgent, depth: number) => {
      const parentEl = nodes.get(agent.id);
      for (const child of agent.children ?? []) {
        const childEl = nodes.get(child.id);
        if (parentEl && childEl) {
          const parentBox = rectOf(parentEl);
          const childBox = rectOf(childEl);
          if (input.wide && depth === 0) {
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
              color: input.info.color.get(agent.id),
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
              color: input.info.color.get(agent.id),
            });
          }
        }
        walk(child, depth + 1);
      }
    };
    walk(input.root, 0);

    const boxes = [...nodes.values()].map(rectOf);
    const w = Math.ceil(Math.max(treeEl.clientWidth, ...boxes.map((entry) => entry.x + entry.w)));
    const h = Math.ceil(Math.max(treeEl.clientHeight, ...boxes.map((entry) => entry.y + entry.h)));
    const sig = JSON.stringify([links, w, h]);
    setGeometry((current) => (current.sig === sig ? current : { w, h, links, sig }));
  };

  createEffect(
    () => [props.root, info(), wide(), metrics(), open(), landings(), flights()] as const,
    ([root, team, isWide]) => {
      measure({ info: team, root, wide: isWide });
      return undefined;
    },
  );

  onSettled(() => {
    const treeEl = tree;
    if (!treeEl || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(treeEl);
      setMetrics((current) => {
        const next = {
          w: treeEl.offsetWidth,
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
      untrack(() => measure({ info: info(), root: props.root, wide: wide() }));
    });
    observer.observe(treeEl);
    void document.fonts?.ready.then(() =>
      untrack(() => measure({ info: info(), root: props.root, wide: wide() })),
    );
    return () => observer.disconnect();
  });

  createEffect(
    () => [props.project] as const,
    () => {
      setOpen(() => null);
      return undefined;
    },
  );

  const closePanel = (): void => {
    const current = open();
    if (current) nodes.get(current)?.focus();
    setOpen(() => null);
  };

  const toggle = (agent: TeamAgent): void => {
    props.onSelect?.(agent);
    setOpen((current) => (current === agent.id ? null : agent.id));
  };

  const focusIndex = (index: number): void => {
    const list = flat();
    const length = list.length;
    if (length === 0) return;
    const target = list[((index % length) + length) % length];
    if (!target) return;
    setRoving(() => target.id);
    nodes.get(target.id)?.focus();
  };

  const onNodeKeyDown = (
    event: KeyboardEvent & { currentTarget: HTMLDivElement },
    agent: TeamAgent,
  ): void => {
    if (event.target !== event.currentTarget) return;
    const list = flat();
    const index = list.findIndex((item) => item.id === agent.id);
    if (event.key === "ArrowRight" || event.key === "ArrowDown") focusIndex(index + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") focusIndex(index - 1);
    else if (event.key === "Home") focusIndex(0);
    else if (event.key === "End") focusIndex(list.length - 1);
    else if (event.key === "Enter" || event.key === " ") toggle(agent);
    else if (event.key === "Escape" && open()) closePanel();
    else return;
    event.preventDefault();
  };

  const resolveNode = (id: string): HTMLElement | null => nodes.get(id) ?? null;

  const relays = (): TeamRelay[] => props.relays ?? NO_RELAYS;

  createEffect(
    () => [relays(), props.project, info(), props.root.id] as const,
    ([list, project, team, rootId]) => {
      const reduce =
        typeof window === "undefined"
          ? false
          : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!seen || seenProject !== project) {
        seenProject = project;
        seen = new Set(list.map((relay) => relay.id));
        setFlights(() => []);
        setLandings(() => ({}));
        return undefined;
      }
      const fresh = list.filter((relay) => !seen?.has(relay.id));
      if (fresh.length === 0) return undefined;
      for (const relay of fresh) seen.add(relay.id);

      const chainOf = (id: string) => {
        const path = [id];
        let cursor = team.parent.get(id);
        while (cursor) {
          path.push(cursor);
          cursor = team.parent.get(cursor);
        }
        return path;
      };

      const next: Flight[] = [];
      for (const relay of fresh) {
        if (!team.byId.has(relay.from) || !team.byId.has(relay.to)) continue;
        const fromChain = chainOf(relay.from);
        const toChain = chainOf(relay.to);
        const common = fromChain.find((id) => toChain.includes(id)) ?? rootId;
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
      if (next.length === 0) return undefined;

      const last = fresh[fresh.length - 1];
      if (!last) return undefined;
      setAnnouncement(
        `${team.name.get(last.from) ?? last.from} handed to ${team.name.get(last.to) ?? last.to}${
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
        return undefined;
      }
      setFlights((current) => [...current, ...next]);
      return undefined;
    },
  );

  const sideOf = (flight: Flight): "top" | "left" | "bottom" => {
    const last = flight.hops[flight.hops.length - 1];
    if (!last || last.back) return "bottom";
    const source = last.id.split(">")[0];
    return wide() && source === props.root.id ? "top" : "left";
  };

  const arrive = (flight: Flight): void => {
    const side = sideOf(flight);
    setLandings((current) => {
      const previous = current[flight.to];
      const next = { ...current };
      next[flight.to] = { n: (previous?.n ?? 0) + 1, side };
      return next;
    });
  };

  const finish = (flight: Flight): void => {
    setFlights((current) => current.filter((item) => item.key !== flight.key));
  };

  const heading = (): string => props.title || "Agents";

  const openAgent = (): TeamAgent | undefined => {
    const id = open();
    return id ? info().byId.get(id) : undefined;
  };

  const linksById = createMemo(() => new Map(geometry().links.map((link) => [link.id, link])));

  const dots = createMemo(() => {
    const out = new Map<
      string,
      { at: [number, number]; rest: boolean; color: string | undefined }
    >();
    for (const link of geometry().links) {
      const key = link.dot.join(",");
      const previous = out.get(key);
      out.set(key, {
        at: link.dot,
        rest: previous ? previous.rest && link.rest : link.rest,
        color: link.color,
      });
    }
    return [...out.values()];
  });

  const steer = (): ((action: TeamSteerAction, message?: string) => void) | undefined => {
    const agent = openAgent();
    const handler = props.onSteer;
    if (!handler || !agent) return undefined;
    return (action: TeamSteerAction, message?: string) => {
      handler(agent, action, message);
      setAnnouncement(`${STEER_ANNOUNCE[action]} ${agent.name}${message ? `: ${message}` : ""}`);
    };
  };

  const children = (): TeamAgent[] => props.root.children ?? [];

  const nodeProps = {
    open: () => open(),
    roving: () => roving(),
    onToggle: (agent: TeamAgent) => toggle(agent),
    onFocusNode: (id: string) => setRoving(() => id),
    onKeyDown: onNodeKeyDown,
    register,
  };

  return (
    <section
      class={cn("ui-acrc", props.className)}
      data-wide={wide() ? "" : undefined}
      aria-label={heading()}
    >
      <header class="ui-acrc__bar">
        <Show
          when={props.projects !== undefined && props.projects.length > 0 ? props.projects : null}
          fallback={
            <span class="ui-acrc__title" dir="auto" title={heading()}>
              {heading()}
            </span>
          }
        >
          {(projects) => (
            <ProjectPicker
              projects={projects()}
              value={props.project ?? projects()[0]?.id}
              onChange={props.onProjectChange}
            />
          )}
        </Show>
        <span class="ui-acrc__sum">
          <Show when={counts().working > 0}>
            <span class="ui-acrc__sum-run">{counts().working} working</span>
          </Show>
          <Show when={counts().needs > 0}>
            <span class="ui-acrc__sum-wait">{counts().needs} needs you</span>
          </Show>
          <span>{counts().total === 1 ? "1 agent" : `${counts().total} agents`}</span>
        </span>
      </header>
      <div
        class="ui-acrc__tree"
        role="tree"
        aria-label={heading()}
        ref={(node) => {
          tree = node;
        }}
      >
        <svg class="ui-acrc__links" width={geometry().w} height={geometry().h} aria-hidden="true">
          <For each={geometry().links} keyed={(link) => `${props.project ?? ""}:${link.id}`}>
            {(link) => (
              <path
                d={link().d}
                pathLength={1}
                class="ui-acrc__link"
                data-rest={link().rest ? "" : undefined}
                style={withVars({ "--ui-acrc-lc": link().color })}
              />
            )}
          </For>
          <For each={flights()}>
            {(flight) => (
              <RelayLight
                hops={flight.hops.map((hop) => ({
                  d: linksById().get(hop.id)?.d,
                  back: hop.back,
                  color: linksById().get(hop.id)?.color,
                }))}
                onArrive={() => arrive(flight)}
                onDone={() => finish(flight)}
              />
            )}
          </For>
        </svg>
        <svg
          class="ui-acrc__links ui-acrc__dots"
          width={geometry().w}
          height={geometry().h}
          aria-hidden="true"
        >
          <For each={dots()} keyed={(dot) => dot.at.join(",")}>
            {(dot) => (
              <circle
                cx={dot().at[0]}
                cy={dot().at[1]}
                r="3"
                class="ui-acrc__dot"
                data-rest={dot().rest ? "" : undefined}
                style={withVars({ "--ui-acrc-lc": dot().color })}
              />
            )}
          </For>
        </svg>
        <div class="ui-acrc__root" role="treeitem" aria-label={props.root.name}>
          <NodeCard
            agent={props.root}
            depth={0}
            color={info().color.get(props.root.id) ?? LEAD}
            open={nodeProps.open()}
            roving={rovingId() === props.root.id}
            landing={landings()[props.root.id]}
            onToggle={nodeProps.onToggle}
            onFocusNode={nodeProps.onFocusNode}
            onKeyDown={nodeProps.onKeyDown}
            register={nodeProps.register}
          />
        </div>
        <Show when={children().length > 0}>
          <div class="ui-acrc__level" role="group">
            <For each={children()} keyed={(agent) => agent.id}>
              {(child) => (
                <Hang
                  agent={child()}
                  depth={1}
                  color={info().color.get(child().id) ?? LEAD}
                  open={nodeProps.open()}
                  roving={rovingId() === child().id}
                  landingFor={(id) => landings()[id]}
                  onToggle={nodeProps.onToggle}
                  onFocusNode={nodeProps.onFocusNode}
                  onKeyDown={nodeProps.onKeyDown}
                  register={nodeProps.register}
                />
              )}
            </For>
          </div>
        </Show>
        <Show when={openAgent()} keyed>
          {(agent) => (
            <TeamPanel
              agent={agent}
              color={info().color.get(agent.id) ?? LEAD}
              anchor={open() ?? null}
              resolveNode={resolveNode}
              renderCost={props.renderCost === undefined ? formatMoney : props.renderCost}
              onClose={closePanel}
              onSteer={steer()}
            />
          )}
        </Show>
      </div>
      <div class="ui-acrc__sr" aria-live="polite">
        {announcement()}
      </div>
    </section>
  );
}
