import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  DestroyRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from "@angular/core";
import type { ElementRef } from "@angular/core";

import { NgTemplateOutlet } from "@angular/common";
import { renderCostDefault, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-graph/agent-graph.css";

export type GraphKind = "agent" | "tool" | "user";
export type GraphStatus = "idle" | "working" | "waiting" | "error" | "done";
export type GraphCallStatus = "pending" | "ok" | "error";

export interface GraphNode {
  id: string;
  name: string;
  kind: GraphKind;
  short?: string;
  icon?: TemplateRef<unknown>;
  detail?: string;
  status?: GraphStatus;
  doing?: string;
  cost?: number;
  lead?: boolean;
}

export interface GraphCall {
  id: string;
  from: string;
  to: string;
  at: number;
  status?: GraphCallStatus;
  label?: string;
  ms?: number;
}

export interface AgentGraphProps {
  nodes: GraphNode[];
  calls?: GraphCall[];
  edges?: [string, string][];
  now?: number;
  heatWindow?: number;
  onSelect?: (node: GraphNode | null) => void;
  height?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const NO_CALLS: GraphCall[] = [];
const NO_EDGES: [string, string][] = [];
const MINUTE = 60_000;
const SVG_NS = "http://www.w3.org/2000/svg";
const PULSE_MIN = 520;
const PULSE_MAX = 1200;
const RIPPLE_MS = 720;
const LIVE_MS = 900;
const ERROR_MS = 1500;
const SPRING = 49;
const DAMPING = 14;

const STATUS_WORD: Record<GraphStatus, string> = {
  idle: "Idle",
  working: "Working",
  waiting: "Needs you",
  error: "Error",
  done: "Done",
};

interface Point {
  x: number;
  y: number;
}

interface Placed {
  node: GraphNode;
  x: number;
  y: number;
  d: number;
  ring: number;
  above: boolean;
}

const TAU = Math.PI * 2;
const SIZES = {
  wide: { lead: 56, agent: 46, tool: 34, user: 34 },
  narrow: { lead: 42, agent: 34, tool: 28, user: 28 },
} as const;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Circular mean of ring fractions, returned in [0, 1). */
function meanAngle(fractions: number[]): number {
  let sin = 0;
  let cos = 0;
  for (const fraction of fractions) {
    sin += Math.sin(fraction * TAU);
    cos += Math.cos(fraction * TAU);
  }
  return (((Math.atan2(sin, cos) / TAU) % 1) + 1) % 1;
}

/** Maps a ring fraction to a point on the ellipse, spaced evenly by arc length from the top. */
function arcOf(
  centerX: number,
  centerY: number,
  rx: number,
  ry: number,
): (fraction: number) => Point {
  const steps = 240;
  const lengths: number[] = [0];
  let px = centerX;
  let py = centerY - ry;
  for (let step = 1; step <= steps; step += 1) {
    const angle = -Math.PI / 2 + (step / steps) * TAU;
    const x = centerX + rx * Math.cos(angle);
    const y = centerY + ry * Math.sin(angle);
    lengths.push((lengths[step - 1] ?? 0) + Math.hypot(x - px, y - py));
    px = x;
    py = y;
  }
  const total = lengths[steps] || 1;
  return (fraction: number) => {
    const target = (((fraction % 1) + 1) % 1) * total;
    let step = 1;
    while (step < steps && (lengths[step] ?? 0) < target) step += 1;
    const span = (lengths[step] ?? 0) - (lengths[step - 1] ?? 0) || 1;
    const part = (target - (lengths[step - 1] ?? 0)) / span;
    const angle = -Math.PI / 2 + ((step - 1 + part) / steps) * TAU;
    return { x: centerX + rx * Math.cos(angle), y: centerY + ry * Math.sin(angle) };
  };
}

interface Route {
  d: string;
  length: number;
  points: Point[];
}

interface Pulse {
  key: string;
  from: string;
  to: string;
  kind?: "req" | "res" | "ask" | "askres" | "err";
  start: number;
  dur: number;
  thenStatus?: GraphCallStatus;
  live?: boolean;
  group?: SVGGElement;
  gradient?: SVGLinearGradientElement;
  glow?: SVGPathElement;
  streak?: SVGPathElement;
}

interface Ripple {
  node: string;
  kind?: Pulse["kind"];
  start: number;
  el?: SVGRectElement;
}

interface Flash {
  el: SVGPathElement;
  attr: string;
  until: number;
}

type Turn = "v" | "h" | "vh" | "hv";

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

const honor = (value: number) => Math.round(value * 10) / 10;

function curveOf(a: Point, b: Point, turn: Turn): Route {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const radius = Math.min(8, Math.abs(dx), Math.abs(dy));
  if (Math.abs(dx) < 1 || Math.abs(dy) < 1 || radius < 0.5) {
    const points = [a, b];
    return {
      d: `M${honor(a.x)} ${honor(a.y)}L${honor(b.x)} ${honor(b.y)}`,
      length: distance(a, b),
      points,
    };
  }
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const corner = turn === "vh" ? { x: a.x, y: b.y } : { x: b.x, y: a.y };
  const entry =
    turn === "vh"
      ? { x: corner.x, y: corner.y - sy * radius }
      : { x: corner.x - sx * radius, y: corner.y };
  const exit =
    turn === "vh"
      ? { x: corner.x + sx * radius, y: corner.y }
      : { x: corner.x, y: corner.y + sy * radius };
  const points: Point[] = [a, entry];
  for (let step = 1; step <= 6; step += 1) {
    const at = step / 6;
    const rest = 1 - at;
    points.push({
      x: rest * rest * entry.x + 2 * rest * at * corner.x + at * at * exit.x,
      y: rest * rest * entry.y + 2 * rest * at * corner.y + at * at * exit.y,
    });
  }
  points.push(b);
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const prev = points[index - 1];
    const next = points[index];
    if (prev && next) length += distance(prev, next);
  }
  const d =
    `M${honor(a.x)} ${honor(a.y)}` +
    `L${honor(entry.x)} ${honor(entry.y)}` +
    `Q${honor(corner.x)} ${honor(corner.y)} ${honor(exit.x)} ${honor(exit.y)}` +
    `L${honor(b.x)} ${honor(b.y)}`;
  return { d, length, points };
}

interface Plan {
  key: string;
  p: Drawn;
  q: Drawn;
  turn: Turn;
  op: number;
  oq: number;
}

function focusEntry(route: Route, at: number): Point {
  let left = Math.max(0, Math.min(route.length, at));
  for (let index = 1; index < route.points.length; index += 1) {
    const from = route.points[index - 1];
    const to = route.points[index];
    if (!from || !to) continue;
    const length = distance(from, to);
    if (left <= length || index === route.points.length - 1) {
      const t = length === 0 ? 0 : Math.min(1, left / length);
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
    left -= length;
  }
  return route.points.at(-1) ?? { x: 0, y: 0 };
}

interface Drawn {
  x: number;
  y: number;
  ring: number;
}

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface BucketEnd {
  plan: Plan;
  end: "p" | "q";
  order: number;
}

const edgeKeyOf = (from: string, to: string) => {
  const sorted = [from, to].toSorted();
  return `${sorted[0]}>${sorted[1]}`;
};

function planRoutes(
  pairs: [string, string][],
  drawn: Map<string, Drawn>,
  sizeOf: (id: string) => number,
  center: Point,
  clearance: number,
): Map<string, Route> {
  const plans: Plan[] = [];
  const buckets = new Map<string, BucketEnd[]>();
  const bucket = (id: string, side: string, entry: BucketEnd) => {
    const key = `${id}:${side}`;
    const list = buckets.get(key) ?? [];
    list.push(entry);
    buckets.set(key, list);
  };
  const collisions = (points: Point[], exclude: string[]) => {
    let count = 0;
    for (const [id, node] of drawn) {
      if (exclude.includes(id)) continue;
      const radius = sizeOf(id) / 2 + 6;
      for (let index = 1; index < points.length; index += 1) {
        const prev = points[index - 1];
        const next = points[index];
        if (!prev || !next) continue;
        if (
          Math.min(prev.x, next.x) - radius < node.x &&
          node.x < Math.max(prev.x, next.x) + radius &&
          Math.min(prev.y, next.y) - radius < node.y &&
          node.y < Math.max(prev.y, next.y) + radius
        ) {
          count += 1;
        }
      }
    }
    return count;
  };

  for (const [fromId, toId] of pairs) {
    const from = drawn.get(fromId);
    const to = drawn.get(toId);
    if (!from || !to) continue;
    const innerFirst = from.ring < to.ring || (from.ring === to.ring && fromId < toId);
    const p = innerFirst ? from : to;
    const q = innerFirst ? to : from;
    const pId = innerFirst ? fromId : toId;
    const qId = innerFirst ? toId : fromId;
    const key = edgeKeyOf(fromId, toId);
    let turn: Turn;
    if (Math.abs(q.x - p.x) < 1) {
      turn = "v";
    } else if (Math.abs(q.y - p.y) < 1) {
      turn = "h";
    } else {
      const outward =
        Math.sign(q.x - p.x) === Math.sign(p.x - center.x) || Math.abs(p.x - center.x) < 1;
      const first: Turn = p.ring === 0 ? "vh" : p.ring === q.ring || outward ? "hv" : "vh";
      const other: Turn = first === "vh" ? "hv" : "vh";
      const candidates = (candidate: Turn): Point[] => [
        { x: p.x, y: p.y },
        candidate === "vh" ? { x: p.x, y: q.y } : { x: q.x, y: p.y },
        { x: q.x, y: q.y },
      ];
      turn =
        collisions(candidates(first), [pId, qId]) > collisions(candidates(other), [pId, qId])
          ? other
          : first;
    }
    const plan: Plan = { key, p, q, turn, op: 0, oq: 0 };
    plans.push(plan);
    const vertical = turn === "v" || turn === "vh";
    const horizontal = turn === "v" || turn === "hv";
    const along = Math.abs(vertical ? q.y - p.y : q.x - p.x);
    const across = Math.abs(vertical ? q.x - p.x : q.y - p.y);
    const pOrder = turn === "v" || turn === "h" ? 0 : Math.sign(vertical ? q.x - p.x : q.y - p.y);
    const qOrder = turn === "v" || turn === "h" ? 0 : Math.sign(horizontal ? p.x - q.x : p.y - q.y);
    bucket(pId, vertical ? (q.y > p.y ? "bottom" : "top") : q.x > p.x ? "right" : "left", {
      plan,
      end: "p",
      order: pOrder * (1e5 - along),
    });
    bucket(qId, horizontal ? (p.y > q.y ? "bottom" : "top") : p.x > q.x ? "right" : "left", {
      plan,
      end: "q",
      order: qOrder * (1e5 - across),
    });
  }

  for (const [key, list] of buckets) {
    if (list.length < 2) continue;
    const id = key.slice(0, key.lastIndexOf(":"));
    const size = sizeOf(id);
    const gap = Math.min(clearance, (size * 0.6) / (list.length - 1));
    list.sort((a, b) => a.order - b.order);
    list.forEach((entry, index) => {
      const offset = (index - (list.length - 1) / 2) * gap;
      if (entry.end === "p") entry.plan.op = offset;
      else entry.plan.oq = offset;
    });
  }

  const routes = new Map<string, Route>();
  for (const plan of plans) {
    const { p, q, turn, op, oq } = plan;
    if (turn === "v") {
      const x = p.x + (op || oq);
      routes.set(plan.key, curveOf({ x, y: p.y }, { x, y: q.y }, "vh"));
    } else if (turn === "h") {
      const y = p.y + (op || oq);
      routes.set(plan.key, curveOf({ x: p.x, y }, { x: q.x, y }, "hv"));
    } else if (turn === "vh") {
      routes.set(plan.key, curveOf({ x: p.x + op, y: p.y }, { x: q.x, y: q.y + oq }, "vh"));
    } else {
      routes.set(plan.key, curveOf({ x: p.x, y: p.y + op }, { x: q.x + oq, y: q.y }, "hv"));
    }
  }
  return routes;
}

function initialsOf(value: string): string {
  const words = value.trim().split(/\s+/);
  const [first, second] = words;
  if (first && second) return `${first[0] ?? ""}${second[0] ?? ""}`.toUpperCase();
  return value.slice(0, 2).toUpperCase();
}

const callWord = (count: number) => `${count} call${count === 1 ? "" : "s"} in the last minute`;

const nodeTitleOf = (node: GraphNode): string =>
  [node.name, node.detail].filter(Boolean).join(" · ");

const kindWord = (node: GraphNode) => (node.kind === "user" ? "you" : node.kind);

function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

interface Link {
  id: string;
  from: Placed;
  to: Placed;
}

const USER_MARK_PATH =
  "M106.447 67.3367C106.447 69.7104 104.523 71.6348 102.149 71.6348H75.928C73.5542 71.6348 71.6299 73.5591 71.6299 75.9329V102.16C71.6299 104.534 69.7056 106.458 67.3318 106.458H35.8198C35.8185 106.458 35.8174 106.459 35.8174 106.46C35.8174 106.462 35.8163 106.463 35.8149 106.463H4.29811C1.92433 106.463 0 104.539 0 102.165V39.1262C0 36.7525 1.92433 34.8281 4.29811 34.8281H30.5193C32.8931 34.8281 34.8174 32.9038 34.8174 30.53V4.29812C34.8174 1.92433 36.7417 0 39.1155 0H102.149C104.523 0 106.447 1.92433 106.447 4.29811V67.3367ZM35.8174 66.3425C35.8174 68.7163 37.7417 70.6406 40.1155 70.6406H66.3318C68.7056 70.6406 70.6299 68.7163 70.6299 66.3425V40.1155C70.6299 37.7417 68.7056 35.8174 66.3318 35.8174H40.1155C37.7417 35.8174 35.8174 37.7417 35.8174 40.1155V66.3425Z";

const LEGEND: Array<{ kind: string; label: string }> = [
  { kind: "call", label: "Call" },
  { kind: "answer", label: "Answer" },
  { kind: "ask", label: "Needs you" },
  { kind: "error", label: "Failed" },
];

@Component({
  selector: "dz-agent-graph",
  imports: [NgTemplateOutlet],
  styles: [
    ":where(:host) { display: contents; } .ui-aggc__disc { grid-template-columns: var(--d); grid-template-rows: var(--d); }",
  ],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.data-narrow]="narrow() ? '' : null"
      [attr.data-focus]="focused() ? '' : null"
    >
      <header class="ui-aggc__bar">
        <span class="ui-aggc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M8 8.4 3.2 4M8 8.4l5-4.2M8 8.4l4.4 4"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.5"
            />
            <circle cx="8" cy="8.4" r="2.4" fill="currentColor" />
            <circle cx="3.2" cy="4" r="1.6" fill="currentColor" />
            <circle cx="13" cy="4.2" r="1.6" fill="currentColor" />
            <circle cx="12.4" cy="12.4" r="1.6" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-aggc__title" [attr.title]="title()">{{ title() }}</span>
        @if (waitingNodes().length > 0 || failedNodes().length > 0) {
          <div class="ui-aggc__alerts" aria-live="polite">
            @for (node of alertWaiting(); track node.id) {
              <button
                type="button"
                class="ui-aggc__chip"
                data-kind="waiting"
                (click)="openCard(node)"
              >
                <ng-container *ngTemplateOutlet="clockIcon" />
                {{ waitingLabel(node) }}
              </button>
            }
            @for (node of alertFailed(); track node.id) {
              <button
                type="button"
                class="ui-aggc__chip"
                data-kind="error"
                (click)="openCard(node)"
              >
                <ng-container *ngTemplateOutlet="failIcon" />
                {{ failedLabel(node) }}
              </button>
            }
          </div>
        }
        <span class="ui-aggc__sum">
          <span>
            <b>{{ agentCount() }}</b>
            {{ agentCount() === 1 ? " agent" : " agents" }}
          </span>
          <span>
            <b>{{ toolCount() }}</b>
            {{ toolCount() === 1 ? " tool" : " tools" }}
          </span>
          <span
            ><b>{{ perMinute().toLocaleString("en-US") }}</b> calls/min</span
          >
          <span class="ui-aggc__sum-cost">{{ costText(totalCost()) }}</span>
        </span>
      </header>
      <div class="ui-aggc__panel">
        <div
          class="ui-aggc__stage"
          role="group"
          [attr.aria-label]="stageLabel()"
          [attr.style]="ready() ? stageStyle() : null"
        >
          @if (ready()) {
            <svg
              class="ui-aggc__svg"
              [attr.width]="layout().width"
              [attr.height]="layout().height"
              aria-hidden="true"
            >
              <defs>
                <radialGradient [attr.id]="uid + '-glow'">
                  <stop offset="0" stop-color="var(--ui-aggc-glow)" />
                  <stop offset="1" stop-color="var(--ui-aggc-glow)" stop-opacity="0" />
                </radialGradient>
                <filter [attr.id]="uid + '-blur'" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="1.5" />
                </filter>
              </defs>
              <ellipse
                class="ui-aggc__halo"
                [attr.cx]="layout().midX"
                [attr.cy]="layout().cy"
                [attr.rx]="layout().rx * layout().ix * 0.9"
                [attr.ry]="layout().ry * layout().iy * 0.9"
                [attr.fill]="'url(#' + uid + '-glow)'"
              />
              <g>
                @for (link of links(); track link.id) {
                  <path
                    #edge
                    class="ui-aggc__edge"
                    pathLength="1"
                    [attr.d]="edgePath(link)"
                    [attr.data-edge]="link.id"
                    [attr.data-near]="near(link) ? '' : null"
                    [attr.data-ask]="ask(link) ? '' : null"
                    [attr.data-leaving]="leavingLink(link) ? '' : null"
                    [attr.style]="edgeStyle(link.id)"
                  />
                }
              </g>
              <g #pulseLayer></g>
            </svg>
          }
          <div class="ui-aggc__nodes">
            @if (ready()) {
              @for (entry of visibleEntries(); track entry.node.id) {
                <div
                  class="ui-aggc__node"
                  [attr.data-kind]="entry.node.kind"
                  [attr.data-status]="entry.node.status ?? 'idle'"
                  [attr.data-lead]="entry.node === layout().lead ? '' : null"
                  [attr.data-open]="open() === entry.node.id ? '' : null"
                  [attr.data-dim]="isDim(entry.node) ? '' : null"
                  [attr.data-leaving]="entry.leaving ? '' : null"
                  [attr.style]="nodeStyle(entry)"
                >
                  <div class="ui-aggc__body" [attr.style]="bodyStyle(entry.node.id)">
                    <span class="ui-aggc__ring" aria-hidden="true"></span>
                    <button
                      type="button"
                      class="ui-aggc__disc"
                      data-agg-node=""
                      [attr.data-node]="entry.node.id"
                      [attr.data-logo]="entry.node.icon || entry.node.kind === 'user' ? '' : null"
                      [attr.title]="nodeTitleOf(entry.node)"
                      [attr.aria-label]="ariaLabel(entry.node)"
                      aria-haspopup="dialog"
                      [attr.aria-expanded]="open() === entry.node.id"
                      [attr.aria-controls]="open() === entry.node.id ? cardId : null"
                      [attr.tabindex]="entry.leaving ? -1 : null"
                      (focus)="lit.set(entry.node.id)"
                      (blur)="lit.set(null)"
                      (pointerenter)="onPointerEnter($event, entry.node.id)"
                      (pointerleave)="lit.set(null)"
                      (click)="openCard(entry.node)"
                    >
                      @if (entry.node.icon) {
                        <ng-container *ngTemplateOutlet="entry.node.icon" />
                      } @else if (entry.node.kind === "user") {
                        <svg
                          viewBox="0 0 107 107"
                          fill="currentColor"
                          aria-hidden="true"
                          style="width: 38%; height: 38%"
                        >
                          <path [attr.d]="userMarkPath" />
                        </svg>
                      } @else {
                        <span class="ui-aggc__initials">{{ initials(entry.node.name) }}</span>
                      }
                    </button>
                    @if (badgeOf(entry.node); as badge) {
                      <span
                        class="ui-aggc__badge"
                        [attr.data-status]="entry.node.status"
                        aria-hidden="true"
                      >
                        @switch (badge) {
                          @case ("waiting") {
                            <ng-container *ngTemplateOutlet="clockIcon" />
                          }
                          @case ("error") {
                            <ng-container *ngTemplateOutlet="failIcon" />
                          }
                          @default {
                            <ng-container *ngTemplateOutlet="doneIcon" />
                          }
                        }
                      </span>
                    }
                    <span class="ui-aggc__stroke" aria-hidden="true"></span>
                    <span
                      class="ui-aggc__label"
                      [attr.data-above]="entry.above ? '' : null"
                      aria-hidden="true"
                    >
                      <span class="ui-aggc__name" dir="auto">{{
                        narrow() && entry.node.short ? entry.node.short : entry.node.name
                      }}</span>
                      @if (lineOf(entry.node); as line) {
                        <span
                          class="ui-aggc__line"
                          dir="auto"
                          [attr.data-status]="
                            entry.node.status === 'waiting' || entry.node.status === 'error'
                              ? entry.node.status
                              : null
                          "
                          >{{ line }}</span
                        >
                      }
                    </span>
                  </div>
                </div>
              }
            }
          </div>
          @if (openNode(); as node) {
            <div
              #card
              [attr.id]="cardId"
              class="ui-aggc__card"
              role="dialog"
              [attr.aria-label]="node.name"
              (keydown)="onCardKey($event)"
            >
              <div class="ui-aggc__card-head">
                <span class="ui-aggc__card-icon" [attr.data-kind]="node.kind" aria-hidden="true">
                  @if (node.icon) {
                    <ng-container *ngTemplateOutlet="node.icon" />
                  } @else if (node.kind === "user") {
                    <svg viewBox="0 0 107 107" fill="currentColor" aria-hidden="true">
                      <path [attr.d]="userMarkPath" />
                    </svg>
                  } @else {
                    {{ initials(node.name) }}
                  }
                </span>
                <span class="ui-aggc__card-who">
                  <span class="ui-aggc__card-name" dir="auto" [attr.title]="node.name">{{
                    node.name
                  }}</span>
                  @if (node.detail) {
                    <span class="ui-aggc__card-detail" [attr.title]="node.detail">{{
                      node.detail
                    }}</span>
                  }
                </span>
                @if (node.status) {
                  <span class="ui-aggc__pill" [attr.data-status]="node.status">{{
                    statusWord(node.status)
                  }}</span>
                }
                <button
                  #close
                  type="button"
                  class="ui-aggc__close"
                  aria-label="Close"
                  (click)="closeCard()"
                >
                  <ng-container *ngTemplateOutlet="closeIcon" />
                </button>
              </div>
              @if (node.doing) {
                <p class="ui-aggc__doing" dir="auto">{{ node.doing }}</p>
              } @else if (neighbourText(node); as text) {
                <p class="ui-aggc__doing">{{ text }}</p>
              }
              @if (openCalls(); as rows) {
                @if (rows.length > 0) {
                  <ul class="ui-aggc__calls" aria-label="Latest calls">
                    @for (call of rows; track call.id) {
                      <li class="ui-aggc__call" [attr.data-status]="call.status">
                        <span class="ui-aggc__call-dir">
                          <span
                            aria-hidden="true"
                            [attr.style]="
                              call.from === node.id ? null : 'transform: rotate(180deg)'
                            "
                          >
                            <ng-container *ngTemplateOutlet="arrowIcon" />
                          </span>
                          <span class="ui-aggc__sr">{{
                            call.from === node.id ? "To" : "From"
                          }}</span>
                        </span>
                        <span class="ui-aggc__call-icon" aria-hidden="true">
                          @if (otherNode(call, node); as other) {
                            @if (other.icon) {
                              <ng-container *ngTemplateOutlet="other.icon" />
                            } @else if (other.kind === "user") {
                              <svg viewBox="0 0 107 107" fill="currentColor" aria-hidden="true">
                                <path [attr.d]="userMarkPath" />
                              </svg>
                            } @else {
                              {{ initials(other.name) }}
                            }
                          } @else {
                            {{ initials(otherName(call, node)) }}
                          }
                        </span>
                        <span
                          class="ui-aggc__call-text"
                          dir="auto"
                          [attr.title]="callTitle(call, node)"
                        >
                          <span class="ui-aggc__call-who">{{ otherName(call, node) }}</span>
                          @if (call.label) {
                            <span class="ui-aggc__call-label"> · {{ call.label }}</span>
                          }
                        </span>
                        <span class="ui-aggc__call-end">
                          @if (call.status === "pending") {
                            <span class="ui-aggc__spin">
                              <ng-container *ngTemplateOutlet="spinnerIcon" />
                            </span>
                          } @else if (call.status === "error") {
                            Failed
                          } @else if (call.ms !== undefined) {
                            {{ durationText(call) }}
                          } @else {
                            OK
                          }
                        </span>
                      </li>
                    }
                  </ul>
                }
              }
              <div class="ui-aggc__card-foot">
                @if (node.cost !== undefined) {
                  <span class="ui-aggc__card-cost">{{ costText(node.cost) }}</span>
                }
                <span>{{ callWord(callCount(node.id)) }}</span>
              </div>
            </div>
          }
        </div>
        <div class="ui-aggc__legend" aria-hidden="true">
          @for (entry of legend; track entry.kind) {
            <span>
              <svg width="20" height="8" viewBox="0 0 20 8">
                <defs>
                  <linearGradient
                    [attr.id]="uid + '-lg-' + entry.kind"
                    gradientUnits="userSpaceOnUse"
                    x1="2"
                    y1="4"
                    x2="18"
                    y2="4"
                  >
                    <stop
                      offset="0"
                      stop-opacity="0"
                      class="ui-aggc__legend-stop"
                      [attr.data-kind]="entry.kind"
                    />
                    <stop offset="1" class="ui-aggc__legend-stop" [attr.data-kind]="entry.kind" />
                  </linearGradient>
                </defs>
                <path
                  d="M2 4H18"
                  class="ui-aggc__legend-streak"
                  [attr.stroke]="'url(#' + uid + '-lg-' + entry.kind + ')'"
                />
              </svg>
              {{ entry.label }}
            </span>
          }
        </div>
      </div>
      <ul class="ui-aggc__sr">
        @for (node of nodes(); track node.id) {
          <li>{{ srLine(node) }}</li>
        }
      </ul>
    </div>

    <ng-template #clockIcon>
      <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
        <circle cx="5" cy="5" r="3.9" stroke="currentColor" strokeWidth="1.1" />
        <path d="M5 2.9v2.3l1.5 1" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    </ng-template>
    <ng-template #failIcon>
      <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
        <path d="M5 2.2v3.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="5" cy="7.7" r="0.75" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #doneIcon>
      <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
        <path
          d="M2.4 5.2 4 6.8l3.6-3.8"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </ng-template>
    <ng-template #closeIcon>
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" width="12" height="12">
        <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </ng-template>
    <ng-template #arrowIcon>
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" width="12" height="12">
        <path
          d="M2.5 6h7M7 3.5 9.5 6 7 8.5"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </ng-template>
    <ng-template #spinnerIcon>
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" width="11" height="11">
        <circle cx="6" cy="6" r="4.4" stroke="currentColor" strokeWidth="1.2" opacity="0.25" />
        <path
          d="M6 1.6A4.4 4.4 0 0 1 10.4 6"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentGraph {
  readonly nodes = input.required<GraphNode[]>();
  readonly calls = input<GraphCall[]>(NO_CALLS);
  readonly edges = input<[string, string][]>(NO_EDGES);
  readonly now = input<number>();
  readonly heatWindow = input<number>();
  readonly height = input<number>();
  readonly renderCost = input<(amount: number) => string>(renderCostDefault);
  readonly title = input("Agent graph");
  readonly className = input("");

  readonly onSelect = output<GraphNode | null>();

  private static nextId = 0;
  protected readonly uid = `agg-${(AgentGraph.nextId += 1)}`;
  protected readonly cardId = `${this.uid}-card`;
  protected readonly legend = LEGEND;
  protected readonly userMarkPath = USER_MARK_PATH;

  protected readonly width = signal(0);
  protected readonly open = signal<string | null>(null);
  protected readonly lit = signal<string | null>(null);
  protected readonly leaving = signal<Placed[]>([]);
  protected readonly enter = signal<Map<string, number>>(new Map());
  protected readonly reduced = signal(false);

  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly pulseLayerRef = viewChild<ElementRef<SVGGElement>>("pulseLayer");
  private readonly edgeRefs = viewChildren<ElementRef<SVGPathElement>>("edge");
  private readonly cardRef = viewChild<ElementRef<HTMLElement>>("card");
  private readonly closeRef = viewChild<ElementRef<HTMLButtonElement>>("close");
  private readonly destroyRef = inject(DestroyRef);

  private readonly clock = useNow(
    () => this.now() === undefined,
    () => this.now(),
  );

  private previousPlaced = new Map<string, Placed>();
  private entered = false;
  private leavingTimers = new Map<string, number>();
  private seenCalls = new Map<string, GraphCallStatus | undefined>();
  private pulseReady = false;
  private pulses: Pulse[] = [];
  private ripples: Ripple[] = [];
  private flashes: Flash[] = [];
  private liveCount = new Map<string, number>();
  private readonly bodies = new Map<string, Body>();
  private readonly drawn = new Map<string, Drawn>();
  private animReadyAt = 0;
  private lastFrame = 0;
  private pulseFrame = 0;
  private visible = true;
  protected readonly frame = signal(0);

  protected readonly rootClass = computed(() => cn("ui-aggc", this.className()));
  protected readonly narrow = computed(() => this.width() < 520);
  protected readonly ready = computed(() => this.width() > 0);
  protected readonly box = computed(() => {
    const height = this.height();
    if (height !== undefined) return height;
    const width = this.width();
    return (
      Math.round(this.narrow() ? clamp(width * 1.7, 380, 640) : clamp(width * 0.6, 360, 520)) + 32
    );
  });

  protected readonly layout = computed(() => {
    const nodes = this.nodes();
    const agents = nodes.filter((node) => node.kind === "agent");
    const lead = agents.find((node) => node.lead) ?? agents[0] ?? null;
    const rest = agents.filter((node) => node !== lead);
    const outer = nodes.filter((node) => node.kind !== "agent");
    const narrow = this.narrow();
    const box = this.box();
    const safeWidth = Math.max(90, this.width());
    const sizes = narrow ? SIZES.narrow : SIZES.wide;
    const radius = sizes.tool / 2;
    const marginX = radius + (narrow ? 28 : 48);
    const marginTop = radius + (narrow ? 40 : 46);
    const marginBottom = marginTop;
    const midX = safeWidth / 2;
    const rx = Math.max(40, safeWidth / 2 - marginX);
    const ry = Math.max(40, (box - marginTop - marginBottom) / 2);
    const cy = marginTop + ry;
    const ix = 0.5;
    const iy = narrow ? 0.64 : 0.5;
    const onOuter = arcOf(midX, cy, rx, ry);
    const onAgents = arcOf(midX, cy, rx * ix, ry * iy);

    const spots = new Map<string, { x: number; y: number; ring: number }>();
    const size = new Map<string, number>();
    const draw = new Map<string, number>();
    const drawer = new Map<string, number>();
    if (lead) {
      spots.set(lead.id, { x: midX, y: cy, ring: 0 });
      draw.set(lead.id, -1);
      drawer.set(lead.id, 0);
    }
    const fraction = new Map<string, number>();
    rest.forEach((node, index) => {
      const at = rest.length === 1 ? 0.5 : (index + 0.5) / rest.length;
      fraction.set(node.id, at);
      spots.set(node.id, { ...onAgents(at), ring: 1 });
      draw.set(node.id, 140 + index * 90);
      drawer.set(node.id, 140 + index * 90 + 260);
    });

    const neighbours = new Map<string, string[]>();
    const linked = new Set<string>();
    const link = (from: string, to: string) => {
      if (from === to) return;
      const key = from < to ? `${from}>${to}` : `${to}>${from}`;
      if (linked.has(key)) return;
      linked.add(key);
      const forward = neighbours.get(from) ?? [];
      forward.push(to);
      neighbours.set(from, forward);
      const backward = neighbours.get(to) ?? [];
      backward.push(from);
      neighbours.set(to, backward);
    };
    for (const [from, to] of this.edges()) link(from, to);
    for (const call of this.calls()) {
      if (Number.isFinite(call.at)) link(call.from, call.to);
    }

    const wanted = outer.map((node, index) => {
      const angles = (neighbours.get(node.id) ?? [])
        .map((id) => fraction.get(id))
        .filter((at): at is number => at !== undefined);
      const pref = angles.length
        ? meanAngle(angles)
        : node.kind === "user"
          ? 0
          : (index + 0.5) / Math.max(1, outer.length);
      return { id: node.id, pref, index };
    });
    const sorted = wanted.toSorted((a, b) => a.pref - b.pref || a.index - b.index);
    if (sorted.length > 0) {
      const base = meanAngle(sorted.map((entry, index) => entry.pref - index / sorted.length));
      sorted.forEach((entry, index) => {
        spots.set(entry.id, { ...onOuter(base + index / sorted.length), ring: 2 });
      });
      const byAngle = sorted.toSorted(
        (a, b) =>
          ((base + sorted.indexOf(a) / sorted.length) % 1) -
          ((base + sorted.indexOf(b) / sorted.length) % 1),
      );
      byAngle.forEach((entry, index) => {
        draw.set(entry.id, 620 + index * 70);
        drawer.set(entry.id, 620 + index * 70 + 260);
      });
    }

    for (const node of nodes) {
      size.set(node.id, node === lead ? sizes.lead : sizes[node.kind]);
    }

    const push = Math.min(96, safeWidth * 0.12);
    const clearance = narrow ? { x: 64, y: 76 } : { x: 96, y: 84 };
    const clear = (id: string, point: Point, scale: number) => {
      for (const [other, spot] of spots) {
        if (other === id) continue;
        if (
          Math.abs(spot.x - point.x) <= clearance.x * scale &&
          Math.abs(spot.y - point.y) <= clearance.y * scale
        ) {
          return false;
        }
      }
      return true;
    };
    for (const node of outer) {
      const spot = spots.get(node.id);
      if (!spot || clear(node.id, spot, 0.8)) continue;
      const away = Math.atan2(spot.y - cy, spot.x - midX);
      const turns = [0, 0.5, -0.5, 1, -1, 1.6, -1.6];
      let settled = false;
      for (let step = 8; step <= 120 && !settled; step += 8) {
        for (const turn of turns) {
          const point = {
            x: spot.x + Math.cos(away + turn) * step,
            y: spot.y + Math.sin(away + turn) * step,
          };
          if (
            point.x < marginX ||
            point.x > safeWidth - marginX ||
            point.y < marginTop ||
            point.y > box - marginBottom ||
            !clear(node.id, point, 0.8)
          ) {
            continue;
          }
          spot.x = point.x;
          spot.y = point.y;
          settled = true;
          break;
        }
      }
    }
    for (const node of outer) {
      const spot = spots.get(node.id);
      const anchors = (neighbours.get(node.id) ?? []).map((id) => spots.get(id));
      const anchor =
        anchors.find((entry) => entry?.ring === 1) ?? anchors.find((entry) => entry?.ring === 0);
      if (!spot || !anchor) continue;
      const dx = Math.abs(spot.x - anchor.x);
      const dy = Math.abs(spot.y - anchor.y);
      if (dx < 8 || (dx < push && clear(node.id, { x: anchor.x, y: spot.y }, 1))) {
        spot.x = anchor.x;
      } else if (dy < 8 || (dy < push && clear(node.id, { x: spot.x, y: anchor.y }, 1))) {
        spot.y = anchor.y;
      }
    }

    const placed = new Map<string, Placed>();
    for (const node of nodes) {
      const spot = spots.get(node.id);
      if (!spot) continue;
      const above =
        node.kind === "agent" ? narrow && spot.ring === 1 && spot.y < cy : spot.y < cy - ry * 0.45;
      placed.set(node.id, {
        node,
        x: spot.x,
        y: spot.y,
        d: size.get(node.id) ?? sizes.tool,
        ring: spot.ring,
        above,
      });
    }
    return {
      placed,
      midX,
      cy,
      width: safeWidth,
      height: box,
      rx,
      ry,
      ix,
      iy,
      lead,
      agents,
      outer,
      narrow,
      draw,
      drawer,
    };
  });

  protected readonly leavingEntries = computed(() =>
    this.leaving().filter((entry) => !this.layout().placed.has(entry.node.id)),
  );

  protected readonly links = computed<Link[]>(() => {
    const pairs = new Map<string, [string, string]>();
    for (const [from, to] of this.edges()) {
      if (from === to) continue;
      pairs.set(edgeKeyOf(from, to), [from, to]);
    }
    for (const call of this.calls()) {
      if (!Number.isFinite(call.at) || call.from === call.to) continue;
      const id = edgeKeyOf(call.from, call.to);
      if (!pairs.has(id)) pairs.set(id, [call.from, call.to]);
    }
    const placed = this.layout().placed;
    const leaving = this.leavingEntries();
    const findPlaced = (id: string) =>
      placed.get(id) ?? leaving.find((entry) => entry.node.id === id);
    const out: Link[] = [];
    for (const [id, [fromId, toId]] of pairs) {
      const from = findPlaced(fromId);
      const to = findPlaced(toId);
      if (!from || !to) continue;
      out.push({ id, from, to });
    }
    return out;
  });

  protected readonly routes = computed(() => {
    this.frame();
    const layout = this.layout();
    const pairs: [string, string][] = [];
    const points = new Map<string, Drawn>();
    for (const entry of layout.placed.values()) {
      const drawn = this.drawn.get(entry.node.id);
      points.set(
        entry.node.id,
        drawn
          ? { x: drawn.x, y: drawn.y, ring: entry.ring }
          : { x: entry.x, y: entry.y, ring: entry.ring },
      );
    }
    for (const entry of this.leavingEntries()) {
      if (!points.has(entry.node.id)) {
        const drawn = this.drawn.get(entry.node.id);
        points.set(
          entry.node.id,
          drawn
            ? { x: drawn.x, y: drawn.y, ring: entry.ring }
            : { x: entry.x, y: entry.y, ring: entry.ring },
        );
      }
    }
    for (const link of this.links()) pairs.push([link.from.node.id, link.to.node.id]);
    return planRoutes(
      pairs,
      points,
      (id) => layout.placed.get(id)?.d ?? 34,
      { x: layout.midX, y: layout.cy },
      layout.narrow ? 6 : 8,
    );
  });

  protected readonly visibleEntries = computed(() => {
    const placed = [...this.layout().placed.values()];
    const leaving = this.leavingEntries();
    return [
      ...placed.map((entry) => ({ ...entry, leaving: false })),
      ...leaving.map((entry) => ({ ...entry, leaving: true })),
    ];
  });

  protected readonly focused = computed(() => this.lit() ?? this.open());

  protected readonly related = computed(() => {
    const focused = this.focused();
    if (!focused) return null;
    const set = new Set<string>([focused]);
    for (const link of this.links()) {
      if (link.from.node.id === focused) set.add(link.to.node.id);
      if (link.to.node.id === focused) set.add(link.from.node.id);
    }
    return set;
  });

  protected readonly counts = computed(() => {
    const map = new Map<string, number>();
    const outgoing = new Map<string, Map<string, number>>();
    const clock = this.clock();
    for (const call of this.calls()) {
      if (clock - call.at > MINUTE) continue;
      map.set(call.from, (map.get(call.from) ?? 0) + 1);
      map.set(call.to, (map.get(call.to) ?? 0) + 1);
      if (!outgoing.has(call.from)) outgoing.set(call.from, new Map());
      const targets = outgoing.get(call.from);
      targets?.set(call.to, (targets.get(call.to) ?? 0) + 1);
    }
    return { map, outgoing };
  });

  protected readonly perMinute = computed(
    () => this.calls().filter((call) => this.clock() - call.at <= MINUTE).length,
  );
  protected readonly totalCost = computed(() =>
    this.nodes().reduce((sum, node) => sum + (node.cost ?? 0), 0),
  );
  protected readonly waitingNodes = computed(() =>
    this.nodes().filter((node) => node.status === "waiting"),
  );
  protected readonly failedNodes = computed(() =>
    this.nodes().filter((node) => node.status === "error"),
  );
  protected readonly toolCount = computed(
    () => this.nodes().filter((node) => node.kind === "tool").length,
  );
  protected readonly agentCount = computed(() => this.layout().agents.length);
  protected readonly openNode = computed(() => {
    const id = this.open();
    return id ? this.nodeOf(id) : null;
  });
  protected readonly openCalls = computed(() => {
    const node = this.openNode();
    if (!node) return [];
    return this.calls()
      .filter((call) => call.from === node.id || call.to === node.id)
      .slice(-4)
      .toReversed();
  });
  protected readonly alertWaiting = computed(() =>
    this.narrow() ? this.waitingNodes().slice(0, 1) : this.waitingNodes(),
  );
  protected readonly alertFailed = computed(() =>
    this.narrow() ? this.failedNodes().slice(0, 1) : this.failedNodes(),
  );
  protected readonly stageLabel = computed(
    () => `${this.title()}: ${this.layout().agents.length} agents and ${this.toolCount()} tools`,
  );

  constructor() {
    if (typeof matchMedia === "function") {
      const query = matchMedia("(prefers-reduced-motion: reduce)");
      this.reduced.set(query.matches);
      query.addEventListener?.("change", () => this.reduced.set(query.matches));
    }

    effect((onCleanup) => {
      const element = this.rootRef()?.nativeElement;
      if (!element) return;
      const measure = () => {
        if (element.clientWidth > 0) this.width.set(element.clientWidth);
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });

    effect(() => {
      const current = this.layout().placed;
      const gone = [...this.previousPlaced.values()].filter((entry) => !current.has(entry.node.id));
      this.previousPlaced = new Map(current);
      if (gone.length === 0) return;
      const merged = [...untracked(this.leaving)];
      for (const entry of gone) {
        if (!merged.some((known) => known.node.id === entry.node.id)) merged.push(entry);
      }
      this.leaving.set(merged);
      for (const entry of gone) {
        const running = this.leavingTimers.get(entry.node.id);
        if (running !== undefined) window.clearTimeout(running);
        this.leavingTimers.set(
          entry.node.id,
          window.setTimeout(() => {
            this.leavingTimers.delete(entry.node.id);
            this.leaving.update((entries) =>
              entries.filter((item) => item.node.id !== entry.node.id),
            );
          }, 460),
        );
      }
    });

    effect(() => {
      const layout = this.layout();
      const links = this.links();
      const current = this.enter();
      const linkOf = new Map(links.map((link) => [link.id, link]));
      const ids = new Set<string>([...layout.placed.keys(), ...linkOf.keys()]);
      const missing = [...ids].filter((id) => !current.has(id));
      const gone = [...current.keys()].filter((id) => !ids.has(id));
      if (missing.length === 0 && gone.length === 0) return;
      const first = !this.entered;
      this.entered = this.entered || missing.length > 0;
      this.enter.update((entries) => {
        const next = new Map(entries);
        for (const id of gone) next.delete(id);
        for (const id of missing) {
          const link = linkOf.get(id);
          const delay =
            layout.drawer.get(id) ??
            (link
              ? Math.max(
                  layout.draw.get(link.from.node.id) ?? 0,
                  layout.draw.get(link.to.node.id) ?? 0,
                )
              : 0);
          next.set(id, first ? delay : 0);
        }
        return next;
      });
    });

    effect((onCleanup) => {
      const open = this.open();
      if (!open) return;
      const outside = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        const element = target instanceof Element ? target : target.parentElement;
        if (this.cardRef()?.nativeElement.contains(target) || element?.closest("[data-agg-node]")) {
          return;
        }
        this.open.set(null);
        this.onSelect.emit(null);
      };
      document.addEventListener("pointerdown", outside);
      onCleanup(() => document.removeEventListener("pointerdown", outside));
    });

    effect(() => {
      const open = this.open();
      const nodes = this.nodes();
      if (open && !nodes.some((node) => node.id === open)) this.open.set(null);
    });

    effect(() => {
      if (this.open()) this.closeRef()?.nativeElement.focus();
    });

    effect((onCleanup) => {
      this.nodes().length;
      const calls = this.calls();
      const clock = this.clock();
      const reduced = this.reduced();
      const first = !this.pulseReady;
      const events: Array<{
        id: string;
        from: string;
        to: string;
        status?: GraphCallStatus;
        mode: "appear" | "change";
      }> = [];
      for (const call of calls) {
        if (call.from === call.to || call.at > clock + 1) continue;
        const status = call.status ?? "ok";
        const previousStatus = this.seenCalls.get(call.id);
        if (previousStatus === undefined) {
          this.seenCalls.set(call.id, status);
          if (!first && clock - call.at <= 4000) {
            events.push({
              id: call.id,
              from: call.from,
              to: call.to,
              status,
              mode: "appear",
            });
          }
          continue;
        }
        if (previousStatus === status) continue;
        this.seenCalls.set(call.id, status);
        if (status === "ok" || status === "error") {
          events.push({ id: call.id, from: call.from, to: call.to, status, mode: "change" });
        }
      }
      if (first) this.pulseReady = true;
      if (this.seenCalls.size > calls.length * 2 + 100) {
        const live = new Set(calls.map((call) => call.id));
        for (const id of this.seenCalls.keys()) {
          if (!live.has(id)) this.seenCalls.delete(id);
        }
      }
      if (events.length === 0) return;
      if (reduced) {
        const handles: number[] = [];
        const edges = this.edgeElements();
        for (const event of events) {
          const id = edgeKeyOf(event.from, event.to);
          const edge = edges.get(id);
          if (!edge) continue;
          edge.setAttribute("data-live", "");
          handles.push(window.setTimeout(() => edge.removeAttribute("data-live"), LIVE_MS));
          if (event.status !== "error") continue;
          edge.setAttribute("data-error", "");
          handles.push(window.setTimeout(() => edge.removeAttribute("data-error"), ERROR_MS));
        }
        onCleanup(() => {
          for (const handle of handles) window.clearTimeout(handle);
        });
        return;
      }
      const now = performance.now();
      for (const event of events) {
        if (event.mode === "appear") {
          this.pulses.push({
            key: `${event.id}-call`,
            from: event.from,
            to: event.to,
            kind: this.nodeOf(event.from)?.kind === "user" ? "ask" : "req",
            start: now,
            dur: 0,
            thenStatus: event.status === "pending" ? undefined : event.status,
          });
          continue;
        }
        const chained = this.pulses.find((pulse) => pulse.key === `${event.id}-call`);
        if (chained) {
          chained.thenStatus = event.status;
          continue;
        }
        this.pulses.push({
          key: `${event.id}-answer`,
          from: event.to,
          to: event.from,
          kind:
            event.status === "error"
              ? "err"
              : this.nodeOf(event.to)?.kind === "user"
                ? "askres"
                : "res",
          start: now,
          dur: 0,
        });
      }
      this.mountPending();
      this.runFrames();
    });

    this.destroyRef.onDestroy(() => {
      for (const timer of this.leavingTimers.values()) window.clearTimeout(timer);
      if (this.pulseFrame) cancelAnimationFrame(this.pulseFrame);
      this.pulses = [];
      this.ripples = [];
      this.flashes = [];
    });

    afterNextRender(() => {
      const root = this.rootRef()?.nativeElement;
      if (root && typeof IntersectionObserver === "function") {
        const observer = new IntersectionObserver(([entry]) => {
          this.visible = entry?.isIntersecting ?? true;
          if (this.visible) this.runFrames();
        });
        observer.observe(root);
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
      const visibility = () => {
        if (!document.hidden) this.runFrames();
      };
      document.addEventListener("visibilitychange", visibility);
      this.destroyRef.onDestroy(() => document.removeEventListener("visibilitychange", visibility));
      this.runFrames();
    });

    afterRenderEffect(() => {
      const element = this.cardRef()?.nativeElement;
      const id = this.open();
      const layout = this.layout();
      if (!element || !id || this.narrow()) return;
      const spot = layout.placed.get(id);
      if (!spot) return;
      const half = spot.d / 2;
      const widthPx = element.offsetWidth;
      const heightPx = element.offsetHeight;
      const left = spot.x < layout.width / 2 ? spot.x + half + 18 : spot.x - half - 18 - widthPx;
      element.style.left = `${clamp(left, 8, layout.width - widthPx - 8)}px`;
      element.style.top = `${clamp(spot.y - heightPx / 2, 8, this.box() - heightPx - 8)}px`;
    });
  }

  private edgeElements(): Map<string, SVGPathElement> {
    const map = new Map<string, SVGPathElement>();
    for (const ref of this.edgeRefs()) {
      const element = ref.nativeElement;
      const id = element.getAttribute("data-edge");
      if (id) map.set(id, element);
    }
    return map;
  }

  private mountPending(): void {
    const layer = this.pulseLayerRef()?.nativeElement;
    if (!layer) return;
    const now = performance.now();
    for (const pulse of this.pulses) {
      if (pulse.group || pulse.start > now) continue;
      const group = this.mountPulse(pulse, layer);
      const id = edgeKeyOf(pulse.from, pulse.to);
      this.edgeElements().get(id)?.setAttribute("data-live", "");
      this.liveCount.set(id, (this.liveCount.get(id) ?? 0) + 1);
      pulse.live = true;
      group.style.setProperty("opacity", "0");
    }
  }

  private runFrames(): void {
    if (this.pulseFrame || !this.visible || document.hidden || this.reduced()) return;
    this.lastFrame = performance.now();
    this.pulseFrame = requestAnimationFrame(this.frameStep);
  }

  private scheduleFrame(): void {
    if (this.visible && !document.hidden && !this.reduced()) {
      this.pulseFrame = requestAnimationFrame(this.frameStep);
    }
  }

  private stepBodies(time: number, dt: number): boolean {
    const layout = this.layout();
    if (layout.width <= 0) return false;
    if (this.animReadyAt === 0) this.animReadyAt = time;
    const snap = this.reduced();
    let moving = false;
    for (const [id, spot] of layout.placed) {
      let body = this.bodies.get(id);
      if (!body) {
        let from: Drawn | undefined = { x: spot.x, y: spot.y, ring: spot.ring };
        if (time - this.animReadyAt > 200 && !snap) {
          for (const link of this.links()) {
            const other =
              link.from.node.id === id
                ? link.to.node.id
                : link.to.node.id === id
                  ? link.from.node.id
                  : null;
            const drawn = other ? this.drawn.get(other) : undefined;
            if (drawn) {
              from = drawn;
              break;
            }
          }
        }
        if (!from) continue;
        body = { x: from.x, y: from.y, vx: 0, vy: 0 };
        this.bodies.set(id, body);
      }
      if (snap) {
        body.x = spot.x;
        body.y = spot.y;
        body.vx = 0;
        body.vy = 0;
      } else if (dt > 0) {
        body.vx += (SPRING * (spot.x - body.x) - DAMPING * body.vx) * dt;
        body.vy += (SPRING * (spot.y - body.y) - DAMPING * body.vy) * dt;
        body.x += body.vx * dt;
        body.y += body.vy * dt;
        if (
          Math.abs(spot.x - body.x) > 0.1 ||
          Math.abs(spot.y - body.y) > 0.1 ||
          Math.abs(body.vx) > 0.1 ||
          Math.abs(body.vy) > 0.1
        ) {
          moving = true;
        }
      }
      this.drawn.set(id, { x: body.x, y: body.y, ring: spot.ring });
    }
    const leaving = this.leavingEntries();
    for (const id of this.bodies.keys()) {
      if (layout.placed.has(id)) continue;
      if (leaving.some((entry) => entry.node.id === id)) continue;
      this.bodies.delete(id);
      this.drawn.delete(id);
    }
    this.frame.update((value) => value + 1);
    return moving;
  }

  private readonly frameStep = (time: number): void => {
    this.pulseFrame = 0;
    const dt = Math.min(0.05, Math.max(0, (time - this.lastFrame) / 1000));
    this.lastFrame = time;
    const moving = this.stepBodies(time, dt);
    const layer = this.pulseLayerRef()?.nativeElement;
    if (!layer) {
      if (this.pulses.length > 0 || moving) this.scheduleFrame();
      return;
    }
    const routes = this.routes();
    const placed = this.layout().placed;
    const keep: Pulse[] = [];
    for (const pulse of this.pulses) {
      const from = this.drawn.get(pulse.from) ?? placed.get(pulse.from);
      const to = this.drawn.get(pulse.to) ?? placed.get(pulse.to);
      const id = edgeKeyOf(pulse.from, pulse.to);
      const route = routes.get(id);
      if (!from || !to || !route) {
        pulse.group?.remove();
        if (pulse.live) this.releaseLive(id);
        continue;
      }
      if (pulse.dur === 0) {
        pulse.dur = clamp((distance(from, to) * 1.15) / 0.3, PULSE_MIN, PULSE_MAX);
      }
      const progress = (time - pulse.start) / pulse.dur;
      if (progress < 0) {
        keep.push(pulse);
        continue;
      }
      if (!pulse.group) {
        this.mountPulse(pulse, layer);
        this.edgeElements().get(id)?.setAttribute("data-live", "");
        this.liveCount.set(id, (this.liveCount.get(id) ?? 0) + 1);
        pulse.live = true;
      }
      if (progress >= 1) {
        pulse.group?.remove();
        if (pulse.live) this.releaseLive(id);
        this.ripples.push({ node: pulse.to, kind: pulse.kind, start: time });
        if (pulse.kind === "err") this.flashEdge(id, time);
        if (pulse.thenStatus) {
          const kind: Pulse["kind"] =
            pulse.thenStatus === "error"
              ? "err"
              : this.nodeOf(pulse.to)?.kind === "user"
                ? "askres"
                : "res";
          this.pulses.push({
            key: `${pulse.key}-reply`,
            from: pulse.to,
            to: pulse.from,
            kind,
            start: time + 90,
            dur: 0,
          });
        }
        continue;
      }
      const forward = from.ring < to.ring || (from.ring === to.ring && pulse.from < pulse.to);
      const eased = 0.5 * (1 - Math.cos(Math.PI * progress));
      const gap = Math.min(0.3, 36 / (distance(from, to) * 1.15 || 1));
      const head = Math.min(1, eased * (1 + gap));
      const tail = Math.max(0, eased * (1 + gap) - gap);
      const points: Point[] = [];
      for (let step = 0; step <= 16; step += 1) {
        const at = tail + ((head - tail) * step) / 16;
        points.push(focusEntry(route, (forward ? at : 1 - at) * route.length));
      }
      const first = points[0];
      const last = points.at(-1);
      const line = `M${points.map((point) => `${honor(point.x)} ${honor(point.y)}`).join("L")}`;
      pulse.streak?.setAttribute("d", line);
      pulse.glow?.setAttribute("d", line);
      if (first && last) {
        pulse.gradient?.setAttribute("x1", String(honor(first.x)));
        pulse.gradient?.setAttribute("y1", String(honor(first.y)));
        pulse.gradient?.setAttribute("x2", String(honor(last.x)));
        pulse.gradient?.setAttribute("y2", String(honor(last.y)));
      }
      pulse.group?.style.setProperty(
        "opacity",
        String(Math.min(1, progress * 7, (1 - progress) * 4)),
      );
      keep.push(pulse);
    }
    this.pulses = keep;

    const ripples: Ripple[] = [];
    for (const ripple of this.ripples) {
      const spot = placed.get(ripple.node);
      const point = this.drawn.get(ripple.node) ?? spot;
      const progress = (time - ripple.start) / RIPPLE_MS;
      if (!spot || !point || progress >= 1) {
        ripple.el?.remove();
        continue;
      }
      if (!ripple.el) {
        const rect = document.createElementNS(SVG_NS, "rect");
        rect.setAttribute("class", "ui-aggc__ripple");
        if (ripple.kind) rect.setAttribute("data-kind", ripple.kind);
        layer.appendChild(rect);
        ripple.el = rect;
      }
      const eased = 1 - (1 - progress) ** 3;
      const radius = spot.d / 2;
      const spread = radius + 1 + eased * (this.narrow() ? 9 : 13);
      ripple.el.setAttribute("x", String(honor(point.x - spread)));
      ripple.el.setAttribute("y", String(honor(point.y - spread)));
      ripple.el.setAttribute("width", String(honor(spread * 2)));
      ripple.el.setAttribute("height", String(honor(spread * 2)));
      ripple.el.setAttribute("rx", String(honor(radius * 0.5 + 1 + eased * 4)));
      ripple.el.setAttribute("opacity", String(0.55 * (1 - progress)));
      ripples.push(ripple);
    }
    this.ripples = ripples;

    this.flashes = this.flashes.filter((flash) => {
      if (time < flash.until) return true;
      flash.el.removeAttribute(flash.attr);
      return false;
    });

    if (
      (this.pulses.length > 0 || this.ripples.length > 0 || this.flashes.length > 0 || moving) &&
      this.visible &&
      !document.hidden
    ) {
      this.scheduleFrame();
    }
  };

  private mountPulse(pulse: Pulse, layer: SVGGElement): SVGGElement {
    const group = document.createElementNS(SVG_NS, "g");
    group.setAttribute("class", "ui-aggc__pulse");
    if (pulse.kind) group.setAttribute("data-kind", pulse.kind);
    const gradient = document.createElementNS(SVG_NS, "linearGradient");
    gradient.id = `${this.uid}-s${pulse.key.replace(/[^a-zA-Z0-9]/g, "")}`;
    gradient.setAttribute("gradientUnits", "userSpaceOnUse");
    const stopA = document.createElementNS(SVG_NS, "stop");
    stopA.setAttribute("offset", "0");
    stopA.setAttribute("stop-opacity", "0");
    stopA.setAttribute("class", "ui-aggc__stop");
    const stopB = document.createElementNS(SVG_NS, "stop");
    stopB.setAttribute("offset", "1");
    stopB.setAttribute("class", "ui-aggc__stop");
    gradient.append(stopA, stopB);
    const glow = document.createElementNS(SVG_NS, "path");
    glow.setAttribute("class", "ui-aggc__streak-glow");
    glow.setAttribute("stroke", `url(#${gradient.id})`);
    glow.setAttribute("filter", `url(#${this.uid}-blur)`);
    const streak = document.createElementNS(SVG_NS, "path");
    streak.setAttribute("class", "ui-aggc__streak");
    streak.setAttribute("stroke", `url(#${gradient.id})`);
    group.append(gradient, glow, streak);
    layer.appendChild(group);
    pulse.group = group;
    pulse.gradient = gradient;
    pulse.glow = glow;
    pulse.streak = streak;
    return group;
  }

  private releaseLive(id: string): void {
    const count = (this.liveCount.get(id) ?? 1) - 1;
    if (count > 0) {
      this.liveCount.set(id, count);
      return;
    }
    this.liveCount.delete(id);
    this.edgeElements().get(id)?.removeAttribute("data-live");
  }

  private flashEdge(id: string, time: number): void {
    const edge = this.edgeElements().get(id);
    if (!edge) return;
    edge.setAttribute("data-error", "");
    this.flashes.push({ el: edge, attr: "data-error", until: time + ERROR_MS });
  }

  protected statusWord(status: GraphStatus): string {
    return STATUS_WORD[status];
  }

  protected initials = initialsOf;

  protected nodeTitleOf(node: GraphNode): string {
    return nodeTitleOf(node);
  }

  protected callWord(count: number): string {
    return callWord(count);
  }

  protected callCount(id: string): number {
    return this.counts().map.get(id) ?? 0;
  }

  protected ariaLabel(node: GraphNode): string {
    const status = node.status ? `, ${STATUS_WORD[node.status].toLowerCase()}` : "";
    const doing = node.doing ? `: ${node.doing}` : "";
    return `${node.name}, ${kindWord(node)}${status}${doing}. ${callWord(this.callCount(node.id))}`;
  }

  protected srLine(node: GraphNode): string {
    const status = node.status ? `, ${STATUS_WORD[node.status].toLowerCase()}` : "";
    const doing = node.doing ? `: ${node.doing}` : "";
    let line = `${node.name} (${kindWord(node)}${status})${doing}.`;
    const outgoing = this.counts().outgoing.get(node.id);
    if (outgoing && outgoing.size > 0) {
      const parts = [...outgoing.entries()]
        .map(([id, count]) => `${this.nodeOf(id)?.name ?? id} ${count}`)
        .join(", ");
      line += ` Calls in the last minute: ${parts}.`;
    }
    if (node.cost !== undefined) {
      line += ` Cost ${this.renderCost()(node.cost)}.`;
    }
    return line;
  }

  protected lineOf(node: GraphNode): string | undefined {
    if (this.narrow() || node.kind !== "agent") return undefined;
    if (node.status === "waiting" || node.status === "error") {
      return STATUS_WORD[node.status];
    }
    return node.detail;
  }

  protected badgeOf(node: GraphNode): GraphStatus | null {
    if (
      node.kind !== "agent" ||
      (node.status !== "waiting" && node.status !== "error" && node.status !== "done")
    ) {
      return null;
    }
    return node.status;
  }

  protected waitingLabel(node: GraphNode): string {
    if (!this.narrow()) return `${node.short ?? node.name} needs you`;
    return this.waitingNodes().length > 1 ? `${this.waitingNodes().length} need you` : "Needs you";
  }

  protected failedLabel(node: GraphNode): string {
    return this.narrow() ? "Failed" : `${node.short ?? node.name} failed`;
  }

  protected nodeOf(id: string): GraphNode | null {
    return this.nodes().find((node) => node.id === id) ?? null;
  }

  protected isDim(node: GraphNode): boolean {
    const related = this.related();
    return related !== null && !related.has(node.id);
  }

  protected near(link: Link): boolean {
    const focused = this.focused();
    return focused !== null && (link.from.node.id === focused || link.to.node.id === focused);
  }

  protected ask(link: Link): boolean {
    return (
      (link.from.node.status === "waiting" && link.to.node.kind === "user") ||
      (link.to.node.status === "waiting" && link.from.node.kind === "user")
    );
  }

  protected leavingLink(link: Link): boolean {
    return this.leavingEntries().some(
      (entry) => entry.node.id === link.from.node.id || entry.node.id === link.to.node.id,
    );
  }

  protected stageStyle(): string {
    return cssText({ height: `${this.box()}px` });
  }

  protected edgeStyle(id: string): string {
    return cssText({ animationDelay: `${this.enter().get(id) ?? 0}ms` });
  }

  protected bodyStyle(id: string): string {
    return cssText({ animationDelay: `${this.enter().get(id) ?? 0}ms` });
  }

  protected nodeStyle(entry: Placed & { leaving?: boolean }): string {
    this.frame();
    const lifted = this.open() === entry.node.id || this.lit() === entry.node.id;
    const point = this.drawn.get(entry.node.id) ?? entry;
    return cssText({
      "--d": `${Math.round(entry.d)}px`,
      zIndex: lifted ? 3 : entry.node === this.layout().lead ? 2 : 1,
      transform: `translate3d(${honor(point.x)}px, ${honor(point.y)}px, 0)`,
    });
  }

  protected edgePath(link: Link): string {
    return this.routes().get(link.id)?.d ?? "";
  }

  protected otherNode(call: GraphCall, node: GraphNode): GraphNode | null {
    return this.nodeOf(call.from === node.id ? call.to : call.from);
  }

  protected otherName(call: GraphCall, node: GraphNode): string {
    return this.otherNode(call, node)?.name ?? (call.from === node.id ? call.to : call.from);
  }

  protected callTitle(call: GraphCall, node: GraphNode): string {
    return `${this.otherName(call, node)}${call.label ? ` · ${call.label}` : ""}`;
  }

  protected neighbourText(node: GraphNode): string | undefined {
    const neighbours = this.links()
      .filter((link) => link.from.node.id === node.id || link.to.node.id === node.id)
      .map((link) =>
        this.nodeOf(link.from.node.id === node.id ? link.to.node.id : link.from.node.id),
      )
      .filter((entry): entry is GraphNode => entry !== undefined);
    if (neighbours.length === 0) return undefined;
    return `${node.kind === "agent" ? "Works with " : "Used by "}${neighbours
      .map((entry) => entry.name)
      .join(", ")}`;
  }

  protected onPointerEnter(event: PointerEvent, id: string): void {
    if (event.pointerType === "mouse") this.lit.set(id);
  }

  protected openCard(node: GraphNode): void {
    const next = this.open() === node.id ? null : node.id;
    this.open.set(next);
    this.onSelect.emit(next ? node : null);
  }

  protected closeCard(): void {
    const id = this.open();
    this.open.set(null);
    this.onSelect.emit(null);
    if (id) this.focusNode(id);
  }

  protected focusNode(id: string): void {
    const disc = this.rootRef()?.nativeElement.querySelector<HTMLElement>(
      `.ui-aggc__disc[data-node="${id}"]`,
    );
    disc?.focus();
  }

  protected onCardKey(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    this.closeCard();
  }

  protected durationText(call: GraphCall): string {
    return formatDuration(Math.max(0, call.ms ?? 0));
  }

  protected costText(amount: number): string {
    return this.renderCost()(amount);
  }

  protected readonly formatDuration = formatDuration;
}
