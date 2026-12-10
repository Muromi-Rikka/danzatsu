import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-state-machine/agent-state-machine.css";

export type MachineStateKind = "normal" | "waiting" | "error" | "final";

export interface MachineTool {
  name: string;
  logo?: TemplateRef<unknown> | null;
  what?: string;
}

export interface MachineState {
  id: string;
  label: string;
  kind?: MachineStateKind;
  description?: string;
  color?: string;
  tools?: MachineTool[];
  time?: number;
  visits?: number;
  col?: number;
  row?: number;
}

export interface MachineTransition {
  id?: string;
  from: string;
  to: string;
  label: string;
  count?: number;
  detail?: string;
}

export interface MachineAgent {
  id?: string;
  name: string;
  model?: string;
  logo?: TemplateRef<unknown> | null;
}

export type MachineSelection = { state: MachineState } | { transition: MachineTransition } | null;

export interface AgentStateMachineProps {
  states: MachineState[];
  transitions: MachineTransition[];
  current?: string;
  agent?: MachineAgent;
  onApprove?: (state: MachineState) => void;
  onReject?: (state: MachineState) => void;
  onSelect?: (
    selection: { state: MachineState } | { transition: MachineTransition } | null,
  ) => void;
  renderTime?: (ms: number) => string;
  title?: string;
  className?: string;
}

/* Layout constants from the live chunk: a 150 x 58 card on a 196 px column
   pitch, 116 px rows, 44 px gutter, 14 px tail lane for back edges below. */
const CARD_W = 150;
const CARD_H = 58;
const PITCH = 196;
const ROW_PITCH = 116;
const GUTTER = 44;
const TAIL = 14;
const LOOP_LANE = 20;
const ABOVE_GAP = 14;
const LIGHT_PATHS = 8;
const LIGHT_HEAD = 56;
const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480].map((delay, index) => ({
  id: `cell-${index}`,
  delay,
}));

const MARK_CELLS = DELAYS;
const LIGHT_STREAMS = Array.from({ length: LIGHT_PATHS }, (_, index) => index);

const compactFormat = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const defaultRenderTime = (ms: number) => formatDuration(ms);

function shortCount(value: number): string {
  return value >= 10_000 ? compactFormat.format(value) : formatCount(value);
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

function transitionId(transition: MachineTransition): string {
  return transition.id ?? `${transition.from}->${transition.to}`;
}

const CHIP_TEXT: Record<MachineStateKind, string> = {
  normal: "State",
  waiting: "Waits for a person",
  error: "Error",
  final: "Final state",
};

const WORDS: Record<string, string> = {
  idle: "Not started",
  done: "Done",
  waiting: "Waiting for you",
  failed: "Failed",
  active: "Running",
};

function markPattern(seed: string): number[] {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round += 1) {
    const value = (hash >> (round % 26)) & 63;
    const pattern = [0, 1, 2].flatMap((index) => {
      const bit = (value >> (index * 2)) & 1;
      return [bit, (value >> (index * 2 + 1)) & 1, bit];
    });
    if (pattern.filter(Boolean).length >= 5) return pattern;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

interface Node {
  state: MachineState;
  col: number;
  row: number;
  x: number;
  y: number;
}

type EdgeKind = "self" | "forward" | "down" | "up" | "back";

interface DiagramEdge {
  transition: MachineTransition;
  id: string;
  kind: EdgeKind;
  d: string;
  head: string;
  dot: [number, number];
  chip: [number, number];
  count: number;
}

interface Diagram {
  nodes: Map<string, Node>;
  order: Node[];
  edges: DiagramEdge[];
  width: number;
  height: number;
  fit: number;
  first?: Node;
}

function buildDiagram(
  states: MachineState[],
  transitions: MachineTransition[],
  measured: number,
): Diagram {
  const known = new Map<string, MachineState>();
  for (const state of states) if (!known.has(state.id)) known.set(state.id, state);
  const order = [...known.values()];
  const links = transitions.filter(
    (transition, index, all) =>
      known.has(transition.from) &&
      known.has(transition.to) &&
      all.findIndex((other) => transitionId(other) === transitionId(transition)) === index,
  );

  // Column depth follows the first transition chain; explicit cols win after.
  const colOf = new Map<string, number>();
  const first = order[0];
  if (first) {
    colOf.set(first.id, 0);
    const queue = [first.id];
    while (queue.length) {
      const id = queue.shift();
      if (id === undefined) break;
      for (const link of links) {
        if (link.from !== id || colOf.has(link.to)) continue;
        colOf.set(link.to, (colOf.get(id) ?? 0) + 1);
        queue.push(link.to);
      }
    }
  }
  let nextCol = Math.max(-1, ...colOf.values()) + 1;
  for (const state of order) {
    if (colOf.has(state.id)) continue;
    colOf.set(state.id, nextCol);
    nextCol += 1;
  }
  for (const state of order) {
    if (state.col === undefined || !Number.isFinite(state.col)) continue;
    colOf.set(state.id, Math.max(0, Math.round(state.col)));
  }

  // Explicit rows are kept; the rest take the first free slot in their column.
  const rowOf = new Map<string, number>();
  const rowsPerCol = new Map<number, Set<number>>();
  for (const state of order) {
    if (state.row === undefined || !Number.isFinite(state.row)) continue;
    const row = Math.max(0, Math.round(state.row));
    rowOf.set(state.id, row);
    const col = colOf.get(state.id) ?? 0;
    let taken = rowsPerCol.get(col);
    if (!taken) {
      taken = new Set();
      rowsPerCol.set(col, taken);
    }
    taken.add(row);
  }
  for (const state of order) {
    if (rowOf.has(state.id)) continue;
    const col = colOf.get(state.id) ?? 0;
    let taken = rowsPerCol.get(col);
    if (!taken) {
      taken = new Set();
      rowsPerCol.set(col, taken);
    }
    let row = 0;
    while (taken.has(row)) row += 1;
    taken.add(row);
    rowOf.set(state.id, row);
  }

  const cols = Math.max(0, ...colOf.values()) + (order.length ? 1 : 0);
  const rows = Math.max(0, ...rowOf.values()) + (order.length ? 1 : 0);
  const selfLoops = links.some((link) => link.from === link.to);
  const position = (state: MachineState) => ({
    col: colOf.get(state.id) ?? 0,
    row: rowOf.get(state.id) ?? 0,
  });
  const isTop = (state: MachineState) => {
    const spot = position(state);
    return !order.some(
      (other) => (colOf.get(other.id) ?? 0) === spot.col && (rowOf.get(other.id) ?? 0) < spot.row,
    );
  };
  const drop = (link: MachineTransition) => {
    const from = known.get(link.from);
    const to = known.get(link.to);
    if (!from || !to) return 0;
    return position(from).col - position(to).col;
  };

  const backward = links.filter((link) => drop(link) > 0).toSorted((a, b) => drop(a) - drop(b));
  const above = backward.filter((link) => {
    const from = known.get(link.from);
    const to = known.get(link.to);
    return from !== undefined && to !== undefined && isTop(from) && isTop(to);
  });
  const below = backward.filter((link) => !above.includes(link));

  const base = selfLoops ? GUTTER : 22;
  const laneStep = selfLoops ? 48 : 18;
  const top = Math.max(base, above.length ? laneStep + (above.length - 1) * 12 + 16 : 0);

  const available = measured || 800;
  const nominal = GUTTER + cols * PITCH - 46 + 4;
  const gap =
    cols > 1 ? Math.max(178, Math.min(236, PITCH + (available - nominal) / (cols - 1))) : PITCH;

  const nodes = new Map<string, Node>();
  for (const state of order) {
    const spot = position(state);
    nodes.set(state.id, {
      state,
      col: spot.col,
      row: spot.row,
      x: GUTTER + spot.col * gap,
      y: top + spot.row * ROW_PITCH,
    });
  }
  const bottom = top + (rows - 1) * ROW_PITCH + CARD_H;
  const floor = below.length ? TAIL + (below.length - 1) * 12 + 26 : 22;

  const edges: DiagramEdge[] = [];
  for (const link of links) {
    const from = nodes.get(link.from);
    const to = nodes.get(link.to);
    if (!from || !to) continue;
    const id = transitionId(link);
    const count = Math.max(0, link.count ?? 0);

    if (from === to) {
      const right = from.x + CARD_W * 0.68;
      const back = from.x + CARD_W * 0.32;
      const topY = from.y;
      const laneY = topY - LOOP_LANE;
      edges.push({
        transition: link,
        id,
        kind: "self",
        d: `M${right} ${topY}V${laneY + 4}Q${right} ${laneY} ${right - 4} ${laneY}H${back + 4}Q${back} ${laneY} ${back} ${laneY + 4}V${topY - 7}`,
        head: `M${back - 4} ${topY - 7}L${back} ${topY - 0.5}L${back + 4} ${topY - 7}Z`,
        dot: [right, topY],
        chip: [(right + back) / 2, laneY],
        count,
      });
      continue;
    }

    if (to.col > from.col) {
      const startX = from.x + CARD_W;
      const startY = from.y + CARD_H / 2;
      const tipX = to.x - 1;
      const tipY = to.y + CARD_H / 2;
      if (Math.abs(startY - tipY) < 1) {
        edges.push({
          transition: link,
          id,
          kind: "forward",
          d: `M${startX} ${startY}H${tipX - 6}`,
          head: `M${tipX - 7} ${tipY - 4}L${tipX} ${tipY}L${tipX - 7} ${tipY + 4}Z`,
          dot: [startX, startY],
          chip: [(startX + tipX) / 2, startY],
          count,
        });
        continue;
      }
      const down = tipY > startY ? 1 : -1;
      const run = gap - CARD_W;
      const corridor = to.col - from.col > 1 ? tipX - run / 2 : startX + run / 2;
      edges.push({
        transition: link,
        id,
        kind: "forward",
        d:
          `M${startX} ${startY}H${corridor - 4}` +
          `Q${corridor} ${startY} ${corridor} ${startY + down * 4}` +
          `V${tipY - down * 4}Q${corridor} ${tipY} ${corridor + 4} ${tipY}` +
          `H${tipX - 6}`,
        head: `M${tipX - 7} ${tipY - 4}L${tipX} ${tipY}L${tipX - 7} ${tipY + 4}Z`,
        dot: [startX, startY],
        chip: [corridor, (startY + tipY) / 2],
        count,
      });
      continue;
    }

    if (to.col === from.col) {
      const down = to.row > from.row;
      const x = from.x + CARD_W / 2 + (down ? 18 : -18);
      const y1 = down ? from.y + CARD_H : from.y;
      const y2 = down ? to.y - 1 : to.y + CARD_H + 1;
      edges.push({
        transition: link,
        id,
        kind: down ? "down" : "up",
        d: down ? `M${x} ${y1}V${y2 - 6}` : `M${x} ${y1}V${y2 + 6}`,
        head: down
          ? `M${x - 4} ${y2 - 7}L${x} ${y2}L${x + 4} ${y2 - 7}Z`
          : `M${x - 4} ${y2 + 7}L${x} ${y2}L${x + 4} ${y2 + 7}Z`,
        dot: [x, y1],
        chip: [x, (y1 + y2) / 2],
        count,
      });
      continue;
    }

    if (above.includes(link)) {
      const lane = above.indexOf(link);
      const sameTarget = above.filter((other) => other.to === link.to);
      const startX = from.x + CARD_W / 2 - ABOVE_GAP;
      const endX = to.x + CARD_W / 2 + ABOVE_GAP + sameTarget.indexOf(link) * 12;
      const startY = from.y;
      const tipY = to.y - 1;
      const laneY = top - laneStep - lane * 12;
      edges.push({
        transition: link,
        id,
        kind: "back",
        d: `M${startX} ${startY}V${laneY + 4}Q${startX} ${laneY} ${startX - 4} ${laneY}H${endX + 4}Q${endX} ${laneY} ${endX} ${laneY + 4}V${tipY - 6}`,
        head: `M${endX - 4} ${tipY - 7}L${endX} ${tipY}L${endX + 4} ${tipY - 7}Z`,
        dot: [startX, startY],
        chip: [(startX + endX) / 2, laneY],
        count,
      });
      continue;
    }

    const lane = below.indexOf(link);
    const sameTarget = below.filter((other) => other.to === link.to);
    const startX = from.x + CARD_W / 2 + ABOVE_GAP;
    const endX = to.x + CARD_W / 2 - ABOVE_GAP - sameTarget.indexOf(link) * 12;
    const startY = from.y + CARD_H;
    const tipY = to.y + CARD_H + 1;
    const laneY = bottom + TAIL + lane * 12;
    edges.push({
      transition: link,
      id,
      kind: "back",
      d: `M${startX} ${startY}V${laneY - 4}Q${startX} ${laneY} ${startX - 4} ${laneY}H${endX + 4}Q${endX} ${laneY} ${endX} ${laneY - 4}V${tipY + 6}`,
      head: `M${endX - 4} ${tipY + 7}L${endX} ${tipY}L${endX + 4} ${tipY + 7}Z`,
      dot: [startX, startY],
      chip: [(startX + endX) / 2, laneY],
      count,
    });
  }

  const list = [...nodes.values()];
  const width = list.length ? GUTTER + (cols - 1) * gap + CARD_W + 4 : 0;
  const height = bottom + floor;
  const fit = measured && width > measured ? measured / width : 1;
  return {
    nodes,
    order: list,
    edges,
    width,
    height,
    fit,
    first: list[0],
  };
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

interface OpenItem {
  kind: "state" | "edge";
  id: string;
  el: HTMLElement;
  kb: boolean;
}

@Component({
  selector: "dz-agent-state-machine",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section #section [attr.class]="rootClass()" [attr.aria-label]="sectionLabel()">
      <div class="ui-asmc__head">
        <span class="ui-asmc__who">
          <ng-container *ngTemplateOutlet="markTpl; context: { busy: status() === 'active' }" />
          <b dir="auto">{{ heading() }}</b>
          @if (agent()?.model; as model) {
            <span class="ui-asmc__model" dir="auto">
              @if (agentLogo(); as logo) {
                <span class="ui-asmc__tile" aria-hidden="true">
                  <ng-container *ngTemplateOutlet="logo" />
                </span>
              }
              <span>{{ model }}</span>
            </span>
          }
        </span>
        @if (diagram().order.length) {
          <span class="ui-asmc__sum">
            <span class="ui-asmc__moves">
              {{ formatCount(total()) }} {{ plural(total(), "transition", "transitions") }}
            </span>
            <span class="ui-asmc__state-badge" [attr.data-state]="status()" role="status">
              @if (status() === "active") {
                <span class="ui-asmc__pulse" aria-hidden="true"></span>
              }
              {{ badge() }}
            </span>
          </span>
        }
      </div>

      <div #track class="ui-asmc__track">
        @if (diagram().order.length) {
          <div
            class="ui-asmc__canvas"
            [attr.data-focus]="focusId() !== null ? '' : null"
            [attr.style]="canvasStyle()"
          >
            <svg
              class="ui-asmc__edges"
              [attr.width]="diagram().width"
              [attr.height]="diagram().height"
              [attr.viewBox]="'0 0 ' + diagram().width + ' ' + diagram().height"
              fill="none"
              aria-hidden="true"
            >
              @if (diagram().first; as first) {
                <g class="ui-asmc__edge" data-state="done">
                  <circle
                    class="ui-asmc__start"
                    [attr.cx]="8"
                    [attr.cy]="first.y + CARD_H / 2"
                    [attr.r]="6"
                  />
                  <path [attr.d]="'M14 ' + (first.y + CARD_H / 2) + 'H' + (first.x - 7)" />
                  <path
                    class="ui-asmc__head"
                    [attr.d]="
                      'M' +
                      (first.x - 8) +
                      ' ' +
                      (first.y + CARD_H / 2 - 4) +
                      'L' +
                      (first.x - 1) +
                      ' ' +
                      (first.y + CARD_H / 2) +
                      'L' +
                      (first.x - 8) +
                      ' ' +
                      (first.y + CARD_H / 2 + 4) +
                      'Z'
                    "
                  />
                </g>
              }
              @for (edge of diagram().edges; track edge.id; let index = $index) {
                <g
                  class="ui-asmc__edge"
                  [attr.data-state]="edge.count > 0 ? 'done' : 'never'"
                  [attr.data-lit]="isEdgeLit(edge) ? '' : null"
                  [attr.data-now]="isEdgeNow(edge) ? '' : null"
                  [attr.style]="cssText({ '--ui-asmc-i': index })"
                >
                  <path [attr.d]="edge.d" pathLength="1" />
                  <path class="ui-asmc__head" [attr.d]="edge.head" />
                  @if (light(); as litLight) {
                    @if (litLight.id === edge.id) {
                      <g #light class="ui-asmc__light">
                        @for (stream of LIGHT_STREAMS; track stream) {
                          <path [attr.d]="edge.d" />
                        }
                      </g>
                    }
                  }
                </g>
              }
            </svg>

            <svg
              class="ui-asmc__edges ui-asmc__dots"
              [attr.width]="diagram().width"
              [attr.height]="diagram().height"
              [attr.viewBox]="'0 0 ' + diagram().width + ' ' + diagram().height"
              aria-hidden="true"
            >
              @for (edge of diagram().edges; track edge.id) {
                <circle
                  class="ui-asmc__dot"
                  [attr.cx]="edge.dot[0]"
                  [attr.cy]="edge.dot[1]"
                  [attr.r]="3.25"
                  [attr.data-state]="edge.count > 0 ? 'done' : 'never'"
                  [attr.data-lit]="isEdgeLit(edge) ? '' : null"
                />
              }
            </svg>

            @for (node of diagram().order; track node.state.id; let index = $index) {
              <button
                type="button"
                class="ui-asmc__state"
                [attr.data-kind]="node.state.kind ?? 'normal'"
                [attr.data-now]="node.state.id === current() ? '' : null"
                [attr.data-seen]="isSeen(node.state) ? '' : null"
                [attr.data-dim]="isDim(node.state.id) ? '' : null"
                [attr.style]="stateStyle(node, index)"
                [attr.aria-expanded]="isExpanded(node.state.id)"
                [attr.aria-label]="stateAria(node.state)"
                (pointerenter)="hover.set(node.state.id)"
                (pointerleave)="hover.set(null)"
                (focus)="hover.set(node.state.id)"
                (blur)="hover.set(null)"
                (click)="showState(node.state, $event)"
              >
                <span class="ui-asmc__state-top">
                  @if (node.state.id === current() && (node.state.kind ?? "normal") === "normal") {
                    <ng-container *ngTemplateOutlet="markTpl; context: { busy: true }" />
                  } @else {
                    @switch (node.state.kind ?? "normal") {
                      @case ("final") {
                        <svg
                          class="ui-asmc__glyph"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
                          <circle
                            cx="12"
                            cy="12"
                            [attr.r]="node.state.id === current() ? 5 : 4"
                            fill="currentColor"
                          />
                        </svg>
                      }
                      @case ("waiting") {
                        <svg
                          class="ui-asmc__glyph"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
                          <path
                            d="M12 7.5V12l3 2"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      }
                      @case ("error") {
                        <svg
                          class="ui-asmc__glyph"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
                          <path
                            d="M14.5 9.5l-5 5M9.5 9.5l5 5"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      }
                      @default {
                        <svg
                          class="ui-asmc__glyph"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="2.2" />
                        </svg>
                      }
                    }
                  }
                  <span class="ui-asmc__state-name" dir="auto">{{ node.state.label }}</span>
                </span>
                <span class="ui-asmc__state-bottom">
                  <span class="ui-asmc__state-meta">{{ stateMeta(node.state) }}</span>
                  @if (node.state.tools?.length) {
                    <span class="ui-asmc__tiles" aria-hidden="true">
                      @for (tool of visibleTools(node.state); track tool.name) {
                        <span class="ui-asmc__tile" [attr.title]="tool.name">
                          @if (tool.logo; as logo) {
                            <ng-container *ngTemplateOutlet="logo" />
                          } @else {
                            <b>{{ initial(tool.name) }}</b>
                          }
                        </span>
                      }
                      @if (moreTools(node.state)) {
                        <span class="ui-asmc__tile ui-asmc__tile--more">
                          +{{ (node.state.tools?.length ?? 0) - 2 }}
                        </span>
                      }
                    </span>
                  }
                </span>
              </button>
            }

            @for (edge of diagram().edges; track edge.id) {
              <button
                type="button"
                class="ui-asmc__count"
                [attr.data-never]="edge.count ? null : ''"
                [attr.data-lit]="isEdgeLit(edge) ? '' : null"
                [attr.style]="countStyle(edge)"
                [attr.aria-expanded]="isEdgeExpanded(edge.id)"
                [attr.aria-label]="countAria(edge)"
                (click)="showEdge(edge, $event)"
              >
                <span class="ui-asmc__count-n">{{ shortCount(edge.count) + "×" }}</span>
              </button>
            }
          </div>
        } @else {
          <p class="ui-asmc__empty">No states yet</p>
        }
      </div>

      @if (openState(); as state) {
        <div
          #card
          popover="manual"
          role="dialog"
          [attr.aria-label]="state.label"
          class="ui-asmc__card"
        >
          <div class="ui-asmc__card-top">
            <span class="ui-asmc__chip" [attr.data-kind]="state.kind ?? 'normal'">
              {{ chipText(state) }}
            </span>
            @if (state.id === current()) {
              <span class="ui-asmc__chip" data-kind="now">Now</span>
            }
            <button
              type="button"
              class="ui-asmc__card-close"
              aria-label="Close"
              (click)="close(true)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 6 6 18M6 6l12 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <p class="ui-asmc__card-title" dir="auto">{{ state.label }}</p>
          @if (state.description) {
            <p class="ui-asmc__card-text" dir="auto">{{ state.description }}</p>
          }
          @if (state.tools?.length) {
            <ul class="ui-asmc__card-tools" aria-label="Tools">
              @for (tool of state.tools ?? []; track tool.name) {
                <li>
                  <span class="ui-asmc__tile" aria-hidden="true">
                    @if (tool.logo; as logo) {
                      <ng-container *ngTemplateOutlet="logo" />
                    } @else {
                      <b>{{ initial(tool.name) }}</b>
                    }
                  </span>
                  <span dir="auto">{{ tool.name }}</span>
                </li>
              }
            </ul>
          }
          <dl class="ui-asmc__card-stats">
            <div>
              <dt>Time here</dt>
              <dd>{{ hasTime(state) ? renderTimeOf(state.time ?? 0) : "–" }}</dd>
            </div>
            <div>
              <dt>Entered</dt>
              <dd>{{ state.visits ? formatCount(state.visits) + "×" : "Not yet" }}</dd>
            </div>
          </dl>
          @if (outgoing().length) {
            <ul class="ui-asmc__card-list" aria-label="Leaves to">
              @for (edge of outgoing(); track edge.id) {
                <li>
                  <span class="ui-asmc__card-trigger" dir="auto">
                    {{ edge.transition.label }}
                  </span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M5 12h14m-5-5 5 5-5 5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span class="ui-asmc__card-to" dir="auto">
                    {{ label(edge.transition.to) }}
                  </span>
                  <span class="ui-asmc__card-n">{{ formatCount(edge.count) + "×" }}</span>
                </li>
              }
            </ul>
          } @else if (state.kind === "final") {
            <p class="ui-asmc__card-muted">The run ends here</p>
          }
          @if (
            state.kind === "waiting" && state.id === current() && (hasApprove() || hasReject())
          ) {
            <div class="ui-asmc__card-actions">
              @if (hasReject()) {
                <button type="button" class="ui-asmc__btn" (click)="reject(state)">Reject</button>
              }
              @if (hasApprove()) {
                <button
                  type="button"
                  class="ui-asmc__btn ui-asmc__btn--primary"
                  (click)="approve(state)"
                >
                  Approve
                </button>
              }
            </div>
          }
        </div>
      } @else if (openEdge(); as edge) {
        <div
          #card
          popover="manual"
          role="dialog"
          [attr.aria-label]="edge.transition.label"
          class="ui-asmc__card"
        >
          <div class="ui-asmc__card-top">
            <span class="ui-asmc__chip">{{ edgeChip(edge) }}</span>
            <button
              type="button"
              class="ui-asmc__card-close"
              aria-label="Close"
              (click)="close(true)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 6 6 18M6 6l12 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <p class="ui-asmc__card-title" dir="auto">{{ edge.transition.label }}</p>
          <p class="ui-asmc__card-route">
            <span dir="auto">{{ label(edge.transition.from) }}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M5 12h14m-5-5 5 5-5 5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span dir="auto">{{ label(edge.transition.to) }}</span>
          </p>
          @if (edge.transition.detail) {
            <p class="ui-asmc__card-text" dir="auto">{{ edge.transition.detail }}</p>
          }
          <dl class="ui-asmc__card-stats">
            <div>
              <dt>Taken</dt>
              <dd>{{ edge.count > 0 ? formatCount(edge.count) + "×" : "Never" }}</dd>
            </div>
            <div>
              <dt>Share of exits</dt>
              <dd>{{ share(edge) }}</dd>
            </div>
          </dl>
        </div>
      }

      <ng-template #markTpl let-busy="busy">
        <span class="ui-asmc__mark" [attr.data-busy]="busy ? '' : null" aria-hidden="true">
          @for (cell of MARK_CELLS; track cell.id; let bit = $index) {
            <i
              [attr.data-on]="markBits()[bit] ? '' : null"
              [attr.style]="'animation-delay: ' + cell.delay + 'ms'"
            ></i>
          }
        </span>
      </ng-template>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentStateMachine {
  readonly states = input<MachineState[]>([]);
  readonly transitions = input<MachineTransition[]>([]);
  readonly current = input<string>();
  readonly agent = input<MachineAgent>();
  readonly title = input<string>();
  readonly className = input("");
  readonly renderTime = input<(ms: number) => string>(defaultRenderTime);

  readonly onApprove = output<MachineState>();
  readonly onReject = output<MachineState>();
  readonly onSelect = output<MachineSelection>();

  protected readonly CARD_H = CARD_H;
  protected readonly LIGHT_STREAMS = LIGHT_STREAMS;
  protected readonly MARK_CELLS = MARK_CELLS;
  protected readonly cssText = cssText;

  protected readonly measured = signal(0);
  protected readonly open = signal<OpenItem | null>(null);
  protected readonly hover = signal<string | null>(null);
  protected readonly light = signal<{ id: string; n: number } | null>(null);

  private readonly destroyRef = inject(DestroyRef);
  private readonly sectionRef = viewChild<ElementRef<HTMLElement>>("section");
  private readonly trackRef = viewChild<ElementRef<HTMLDivElement>>("track");
  private readonly cardRef = viewChild<ElementRef<HTMLElement>>("card");
  private readonly lightRef = viewChild<ElementRef<SVGGElement>>("light");

  protected readonly rootClass = computed(() => cn("ui-asmc", this.className()));
  protected readonly heading = computed(() => this.title() ?? this.agent()?.name ?? "Agent");
  protected readonly sectionLabel = computed(
    () => this.title() ?? `${this.agent()?.name ?? "Agent"} – states`,
  );
  protected readonly agentLogo = computed(() => this.agent()?.logo ?? null);
  protected readonly markBits = computed(() =>
    markPattern(this.agent()?.id ?? this.agent()?.name ?? "agent"),
  );
  protected readonly diagram = computed(() =>
    buildDiagram(this.states() ?? [], this.transitions() ?? [], this.measured()),
  );
  protected readonly total = computed(() =>
    this.diagram().edges.reduce((sum, edge) => sum + edge.count, 0),
  );
  protected readonly currentNode = computed(() => {
    const current = this.current();
    return current === undefined ? undefined : this.diagram().nodes.get(current);
  });
  protected readonly status = computed(() => {
    const node = this.currentNode();
    if (!node) return "idle";
    if (node.state.kind === "final") return "done";
    if (node.state.kind === "waiting") return "waiting";
    if (node.state.kind === "error") return "failed";
    return "active";
  });
  protected readonly badge = computed(() => {
    const node = this.currentNode();
    const word = WORDS[this.status()]!;
    return node && this.status() === "active" && node.state.label !== word
      ? `${word} · ${node.state.label}`
      : word;
  });
  protected readonly focusId = computed(() => {
    const item = this.open();
    return item?.kind === "state" ? item.id : this.hover();
  });
  protected readonly openNode = computed(() => {
    const item = this.open();
    return item?.kind === "state" ? this.diagram().nodes.get(item.id) : undefined;
  });
  protected readonly openState = computed(() => this.openNode()?.state);
  protected readonly openEdge = computed(() => {
    const item = this.open();
    return item?.kind === "edge"
      ? this.diagram().edges.find((edge) => edge.id === item.id)
      : undefined;
  });
  protected readonly outgoing = computed(() => {
    const state = this.openState();
    return state ? this.diagram().edges.filter((edge) => edge.transition.from === state.id) : [];
  });
  protected readonly hasApprove = computed(() => hasListeners(this.onApprove));
  protected readonly hasReject = computed(() => hasListeners(this.onReject));
  protected readonly canvasStyle = computed(() => {
    const diagram = this.diagram();
    return cssText({
      width: `${diagram.width}px`,
      height: `${diagram.height}px`,
      zoom: diagram.fit < 1 ? diagram.fit : undefined,
    });
  });

  private previousCurrent: string | undefined = this.current();

  constructor() {
    afterNextRender(() => {
      const el = this.trackRef()?.nativeElement;
      if (!el) return;
      const read = () => this.measured.set(el.clientWidth);
      read();
      const observer = new ResizeObserver(read);
      observer.observe(el);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    effect(() => {
      const from = this.previousCurrent;
      const current = this.current();
      if (from !== undefined && current !== undefined && from !== current) {
        const edge = this.diagram().edges.find(
          (item) => item.transition.from === from && item.transition.to === current,
        );
        if (edge) this.light.update((before) => ({ id: edge.id, n: (before?.n ?? 0) + 1 }));
      }
      this.previousCurrent = current;
    });

    effect((onCleanup) => {
      const lit = this.light();
      const group = this.lightRef()?.nativeElement;
      if (!lit || !group) return;
      const nodes = Array.from(group.querySelectorAll("path")) as SVGPathElement[];
      const first = nodes[0];
      if (!first || typeof first.animate !== "function") return;
      if (
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      if (typeof first.getTotalLength !== "function") return;
      const length = first.getTotalLength();
      const duration = Math.max(520, Math.min(1300, length * 4.5));
      const animations = nodes.map((node, index) => {
        const headLen = (LIGHT_HEAD * (index + 1)) / LIGHT_PATHS;
        node.style.strokeDasharray = `${headLen} ${length + 112}`;
        return node.animate(
          [{ strokeDashoffset: headLen }, { strokeDashoffset: -(length + LIGHT_HEAD) + headLen }],
          { duration, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
        );
      });
      onCleanup(() => animations.forEach((animation) => animation.cancel()));
    });

    effect((onCleanup) => {
      const item = this.open();
      const el = this.cardRef()?.nativeElement;
      if (!item || !el) return;
      try {
        el.showPopover?.();
      } catch {
        /* already open, or no popover support */
      }
      const place = () => this.placeCard(el, item.el);
      place();
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(place);
        observer.observe(el);
      }
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);

      if (item.kb) {
        const target =
          el.querySelector<HTMLElement>(".ui-asmc__btn--primary") ??
          el.querySelector<HTMLElement>(".ui-asmc__card-close");
        target?.focus();
      }

      const onPointerDown = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (el.contains(target) || item.el.contains(target)) return;
        if (target instanceof Element && target.closest(".ui-asmc__state, .ui-asmc__count")) return;
        this.close();
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") this.close(true);
      };
      document.addEventListener("pointerdown", onPointerDown);
      document.addEventListener("keydown", onKeyDown);

      onCleanup(() => {
        observer?.disconnect();
        window.removeEventListener("scroll", place, true);
        window.removeEventListener("resize", place);
        document.removeEventListener("pointerdown", onPointerDown);
        document.removeEventListener("keydown", onKeyDown);
        try {
          el.hidePopover?.();
        } catch {
          /* already closed */
        }
      });
    });
  }

  protected formatCount(value: number): string {
    return formatCount(value);
  }

  protected shortCount(value: number): string {
    return shortCount(value);
  }

  protected plural(count: number, one: string, many: string): string {
    return plural(count, one, many);
  }

  protected renderTimeOf(ms: number): string {
    return this.renderTime()(ms);
  }

  protected label(id: string): string {
    return this.diagram().nodes.get(id)?.state.label ?? id;
  }

  protected initial(name: string): string {
    return Array.from(name)[0]?.toUpperCase() ?? "";
  }

  protected isTime(value: number | undefined): value is number {
    return typeof value === "number" && Number.isFinite(value);
  }

  protected hasTime(state: MachineState): boolean {
    return this.isTime(state.time);
  }

  protected stateMeta(state: MachineState): string {
    const visits = Math.max(0, state.visits ?? 0);
    const meta = [
      this.isTime(state.time) ? this.renderTimeOf(state.time) : null,
      visits ? `${this.shortCount(visits)}×` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return meta || (state.id === this.current() ? "Now" : "Not reached");
  }

  protected isSeen(state: MachineState): boolean {
    return Math.max(0, state.visits ?? 0) > 0 || state.id === this.current();
  }

  protected isExpanded(id: string): boolean {
    const item = this.open();
    return item?.kind === "state" && item.id === id;
  }

  protected isEdgeExpanded(id: string): boolean {
    const item = this.open();
    return item?.kind === "edge" && item.id === id;
  }

  protected isDim(id: string): boolean {
    const focus = this.focusId();
    if (focus === null) return false;
    if (focus === id) return false;
    return !this.diagram().edges.some(
      (edge) =>
        (edge.transition.from === focus && edge.transition.to === id) ||
        (edge.transition.to === focus && edge.transition.from === id),
    );
  }

  protected isEdgeLit(edge: DiagramEdge): boolean {
    const focus = this.focusId();
    return focus !== null && (edge.transition.from === focus || edge.transition.to === focus);
  }

  protected isEdgeNow(edge: DiagramEdge): boolean {
    return this.light()?.id === edge.id && this.current() === edge.transition.to;
  }

  protected visibleTools(state: MachineState): MachineTool[] {
    const tools = state.tools ?? [];
    return tools.slice(0, tools.length > 3 ? 2 : 3);
  }

  protected moreTools(state: MachineState): boolean {
    return (state.tools?.length ?? 0) > 3;
  }

  protected chipText(state: MachineState): string {
    return CHIP_TEXT[state.kind ?? "normal"];
  }

  protected edgeChip(edge: DiagramEdge): string {
    return edge.kind === "self" ? "Retry" : edge.kind === "back" ? "Back" : "Transition";
  }

  protected stateStyle(node: Node, index: number): string {
    return cssText({
      left: `${node.x}px`,
      top: `${node.y}px`,
      "--ui-asmc-i": index,
      "--ui-asmc-sc": node.state.color,
    });
  }

  protected countStyle(edge: DiagramEdge): string {
    return cssText({
      left: `${edge.chip[0]}px`,
      top: `${edge.chip[1]}px`,
    });
  }

  protected stateAria(state: MachineState): string {
    const visits = Math.max(0, state.visits ?? 0);
    const isCurrent = state.id === this.current();
    return (
      `${state.label}${isCurrent ? " – current state" : ""}` +
      `${
        visits
          ? `, entered ${formatCount(visits)} ${plural(visits, "time", "times")}`
          : ", not reached yet"
      }` +
      `${this.isTime(state.time) ? `, ${this.renderTimeOf(state.time)}` : ""}`
    );
  }

  protected countAria(edge: DiagramEdge): string {
    return (
      `${edge.transition.label}: ${this.label(edge.transition.from)} to ${this.label(
        edge.transition.to,
      )}, ` +
      `${
        edge.count ? `${formatCount(edge.count)} ${plural(edge.count, "time", "times")}` : "never"
      }`
    );
  }

  protected share(edge: DiagramEdge): string {
    const exits = this.diagram()
      .edges.filter((other) => other.transition.from === edge.transition.from)
      .reduce((sum, other) => sum + Math.max(0, other.count), 0);
    return exits ? `${Math.round((Math.max(0, edge.count) / exits) * 100)}%` : "–";
  }

  protected showState(state: MachineState, event: Event): void {
    const el = event.currentTarget as HTMLElement;
    const kb = (event as MouseEvent).detail === 0;
    const item = this.open();
    const openNow = item?.kind === "state" && item.id === state.id;
    const next = openNow ? null : { kind: "state" as const, id: state.id, el, kb };
    this.open.set(next);
    this.onSelect.emit(next ? { state } : null);
  }

  protected showEdge(edge: DiagramEdge, event: Event): void {
    const el = event.currentTarget as HTMLElement;
    const kb = (event as MouseEvent).detail === 0;
    const item = this.open();
    const openNow = item?.kind === "edge" && item.id === edge.id;
    const next = openNow ? null : { kind: "edge" as const, id: edge.id, el, kb };
    this.open.set(next);
    this.onSelect.emit(next ? { transition: edge.transition } : null);
  }

  protected close(focus?: boolean): void {
    const item = this.open();
    if (focus && item) requestAnimationFrame(() => item.el.focus());
    if (item) this.onSelect.emit(null);
    this.open.set(null);
  }

  protected approve(state: MachineState): void {
    this.onApprove.emit(state);
    this.close(true);
  }

  protected reject(state: MachineState): void {
    this.onReject.emit(state);
    this.close(true);
  }

  private placeCard(element: HTMLElement, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    const frame = (this.sectionRef()?.nativeElement ?? document.body).getBoundingClientRect();
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const left = Math.max(8, frame.left);
    const right = Math.min(window.innerWidth - 8, frame.right);
    const x = Math.min(
      Math.max(rect.left + rect.width / 2 - width / 2, left),
      Math.max(left, right - width),
    );
    let y = rect.bottom + 8;
    let side = "below";
    if (y + height > window.innerHeight - 8 && rect.top - 8 - height > 8) {
      y = rect.top - 8 - height;
      side = "above";
    }
    element.style.left = `${Math.round(x)}px`;
    element.style.top = `${Math.round(y)}px`;
    element.dataset.side = side;
  }
}
