import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { DestroyRef } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-org-chart/agent-org-chart.css";

export type OrgKind = "person" | "agent";
export type OrgStatus = "working" | "waiting" | "idle";

export interface OrgTool {
  name: string;
  logo?: TemplateRef<unknown> | null;
}

export interface OrgNode {
  id: string;
  kind: OrgKind;
  name?: string;
  parent?: string;
  role?: string;
  avatar?: string;
  model?: string;
  logo?: TemplateRef<unknown> | null;
  tools?: readonly OrgTool[];
  status?: OrgStatus;
  task?: string;
  color?: string;
}

export interface OrgEscalation {
  id: string;
  from: string;
  to?: string;
  label?: string;
}

export interface AgentOrgChartProps {
  nodes: readonly OrgNode[];
  escalations?: readonly OrgEscalation[];
  onApprove?: (escalation: OrgEscalation) => void;
  onReply?: (escalation: OrgEscalation) => void;
  title?: string;
  className?: string;
}

const CELL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const ALL_CELLS = [true, true, true, true, true, true, true, true, true];
const PALETTE = [
  "var(--ui-aocc-p1)",
  "var(--ui-aocc-p2)",
  "var(--ui-aocc-p3)",
  "var(--ui-aocc-p4)",
  "var(--ui-aocc-p5)",
  "var(--ui-aocc-p6)",
];
const STATUS_WORD: Record<OrgStatus, string> = {
  working: "Working",
  waiting: "Waiting",
  idle: "Idle",
};

const MIN_CARD = 160;
const MAX_CARD = 200;
const GAP = 14;
const COMPACT_GAP = 8;
const LIST_BREAKPOINT = 480;
const MIN_SCALE = 0.7;
const TRACK_MS = 1400;
const PULSE_MS = 2300;
const PULSE_DASH = 96;
const PULSE_STREAMS = 8;
const TRACE_EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

const NO_ESCALATIONS: readonly OrgEscalation[] = [];
const HOST = ":where(:host) { display: contents; }";

type Point = [number, number];

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function easeInOut(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value < 0.5 ? 4 * value * value * value : 1 - (-2 * value + 2) ** 3 / 2;
}

function text(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function pixelCells(id: string): boolean[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const bits = (seed >> (attempt % 26)) & 63;
    const cells = [0, 1, 2].flatMap((cell) => {
      const on = (bits >> (cell * 2)) & 1;
      return [on, (bits >> (cell * 2 + 1)) & 1, on];
    });
    if (cells.filter(Boolean).length >= 5) return cells.map((cell) => cell === 1);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [true, false, true, false, true, false, true, false, true];
}

/** Smooths a polyline with quadratic corners, using grounded corner geometry. */
function smoothPath(points: readonly Point[], radius = 8): string {
  if (points.length < 2) return "";
  let d = `M${points[0]![0]},${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const previous = points[i - 1]!;
    const current = points[i]!;
    const next = points[i + 1]!;
    const incoming = Math.hypot(current[0] - previous[0], current[1] - previous[1]);
    const outgoing = Math.hypot(next[0] - current[0], next[1] - current[1]);
    const cut = Math.min(radius, incoming / 2, outgoing / 2);
    if (!incoming || !outgoing || !cut) {
      d += ` L${current[0]},${current[1]}`;
      continue;
    }
    d +=
      ` L${current[0] - ((current[0] - previous[0]) / incoming) * cut},` +
      `${current[1] - ((current[1] - previous[1]) / incoming) * cut}` +
      ` Q${current[0]},${current[1]}` +
      ` ${current[0] + ((next[0] - current[0]) / outgoing) * cut},` +
      `${current[1] + ((next[1] - current[1]) / outgoing) * cut}`;
  }
  const last = points[points.length - 1]!;
  return `${d} L${last[0]},${last[1]}`;
}

function arrowHead(point: Point, mode: "tree" | "list"): string {
  const [x, y] = point;
  return mode === "tree"
    ? `M${x - 4},${y - 7}L${x},${y}L${x + 4},${y - 7}Z`
    : `M${x - 7},${y - 4}L${x},${y}L${x - 7},${y + 4}Z`;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ResolvedEscalation {
  id: string;
  from: string;
  to: string;
  label?: string;
  path: string[];
}

interface OrgModel {
  order: OrgNode[];
  byId: Map<string, OrgNode>;
  parent: Map<string, string | undefined>;
  children: Map<string, OrgNode[]>;
  roots: OrgNode[];
  level: Map<string, number>;
  index: Map<string, number>;
  agents: OrgNode[];
  people: number;
  leaves: OrgNode[];
  colors: Map<string, string>;
  status: Map<string, OrgStatus>;
  escalations: ResolvedEscalation[];
  requestsTo: Map<string, ResolvedEscalation[]>;
}

function analyze(nodes: readonly OrgNode[], escalations: readonly OrgEscalation[]): OrgModel {
  const seen = new Set<string>();
  const byId = new Map<string, OrgNode>();
  for (const node of nodes) {
    if (!node || typeof node.id !== "string" || !node.id) continue;
    if (node.kind !== "person" && node.kind !== "agent") continue;
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    byId.set(node.id, node);
  }

  const parent = new Map<string, string | undefined>();
  for (const node of byId.values()) {
    const declared =
      typeof node.parent === "string" && byId.has(node.parent) && node.parent !== node.id
        ? node.parent
        : undefined;
    let resolved = declared;
    if (resolved) {
      const chain = new Set([node.id]);
      let cursor: string | undefined = resolved;
      while (cursor) {
        if (chain.has(cursor)) {
          resolved = undefined;
          break;
        }
        chain.add(cursor);
        const next: OrgNode | undefined = byId.get(cursor);
        if (!next) break;
        cursor = next.parent;
      }
    }
    parent.set(node.id, resolved);
  }

  const children = new Map<string, OrgNode[]>();
  const roots: OrgNode[] = [];
  for (const node of byId.values()) {
    const parentId = parent.get(node.id);
    if (parentId) {
      const list = children.get(parentId) ?? [];
      list.push(node);
      children.set(parentId, list);
    } else {
      roots.push(node);
    }
  }

  const order: OrgNode[] = [];
  const level = new Map<string, number>();
  const index = new Map<string, number>();
  const walk = (node: OrgNode, depth: number) => {
    level.set(node.id, depth);
    index.set(node.id, order.length);
    order.push(node);
    for (const child of children.get(node.id) ?? []) walk(child, depth + 1);
  };
  for (const root of roots) walk(root, 1);

  const agents = order.filter((node) => node.kind === "agent");
  const colors = new Map<string, string>();
  agents.forEach((node, at) => {
    colors.set(node.id, text(node.color) || PALETTE[at % PALETTE.length]!);
  });

  const chainFrom = (id: string): string[] => {
    const chain: string[] = [];
    let cursor: string | undefined = id;
    let guard = 0;
    while (cursor && guard < 64) {
      chain.push(cursor);
      cursor = parent.get(cursor);
      guard += 1;
    }
    return chain;
  };

  const resolved: ResolvedEscalation[] = [];
  const escalationSeen = new Set<string>();
  for (const escalation of escalations) {
    if (!escalation || typeof escalation.id !== "string" || !escalation.id) continue;
    if (escalationSeen.has(escalation.id)) continue;
    const from = byId.get(escalation.from);
    if (!from || from.kind !== "agent") continue;
    const chain = chainFrom(from.id);
    const upwards = chain.slice(1);
    const owner =
      typeof escalation.to === "string" && upwards.includes(escalation.to)
        ? escalation.to
        : upwards.find((id) => byId.get(id)?.kind === "person");
    if (!owner) continue;
    escalationSeen.add(escalation.id);
    const label = text(escalation.label);
    resolved.push({
      id: escalation.id,
      from: from.id,
      to: owner,
      label: label || undefined,
      path: chain.slice(0, chain.indexOf(owner) + 1),
    });
  }

  const askers = new Set(resolved.map((escalation) => escalation.from));
  const status = new Map<string, OrgStatus>();
  for (const node of agents) {
    status.set(
      node.id,
      askers.has(node.id)
        ? "waiting"
        : node.status === "working" || node.status === "waiting"
          ? node.status
          : "idle",
    );
  }

  const requestsTo = new Map<string, ResolvedEscalation[]>();
  for (const escalation of resolved) {
    const list = requestsTo.get(escalation.to) ?? [];
    list.push(escalation);
    requestsTo.set(escalation.to, list);
  }

  const leaves = order.filter((node) => (children.get(node.id) ?? []).length === 0);

  return {
    order,
    byId,
    parent,
    children,
    roots,
    level,
    index,
    agents,
    people: order.length - agents.length,
    leaves,
    colors,
    status,
    escalations: resolved,
    requestsTo,
  };
}

function siblingsOf(tree: OrgModel, id: string): string[] {
  const parentId = tree.parent.get(id);
  return parentId
    ? (tree.children.get(parentId) ?? []).map((child) => child.id)
    : tree.roots.map((root) => root.id);
}

function nameOf(node: OrgNode | undefined): string {
  return node ? text(node.name) || (node.kind === "agent" ? "Agent" : "Someone") : "";
}

function subOf(node: OrgNode): string {
  return node.kind === "agent" ? text(node.model) || "Agent" : text(node.role) || "Person";
}

function toolsOf(node: OrgNode): OrgTool[] {
  if (!Array.isArray(node.tools)) return [];
  return node.tools.filter((tool) => tool && text(tool.name));
}

function agentDescendants(model: OrgModel, id: string): OrgNode[] {
  const agents: OrgNode[] = [];
  for (const child of model.children.get(id) ?? []) {
    if (child.kind !== "agent") continue;
    agents.push(child);
    agents.push(...agentDescendants(model, child.id));
  }
  return agents;
}

function ancestorsOf(model: OrgModel, id: string | null): string[] {
  const chain: string[] = [];
  let cursor = id ?? undefined;
  let guard = 0;
  while (cursor && guard < 64) {
    chain.push(cursor);
    cursor = model.parent.get(cursor);
    guard += 1;
  }
  return chain;
}

function routePoints(parent: Box, child: Box, mode: "tree" | "list"): Point[] {
  if (mode === "tree") {
    const x1 = parent.x + parent.w / 2;
    const y1 = parent.y + parent.h;
    const x2 = child.x + child.w / 2;
    const mid = y1 + (child.y - y1) / 2;
    return Math.abs(x1 - x2) < 0.5
      ? [
          [x1, y1],
          [x2, child.y],
        ]
      : [
          [x1, y1],
          [x1, mid],
          [x2, mid],
          [x2, child.y],
        ];
  }
  const x = Math.min(parent.x + 25, child.x - 14);
  const y = child.y + 26;
  return [
    [x, parent.y + parent.h],
    [x, y],
    [child.x, y],
  ];
}

function trimRoute(points: readonly Point[], mode: "tree" | "list"): Point[] {
  const copy = points.map((point): Point => [...point]);
  const last = copy[copy.length - 1];
  if (!last) return copy;
  if (mode === "tree") last[1] -= 6;
  else last[0] -= 6;
  return copy;
}

function chainPolyline(
  path: readonly string[],
  boxes: ReadonlyMap<string, Box>,
  mode: "tree" | "list",
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < path.length - 1; i += 1) {
    const deeper = boxes.get(path[i]!);
    const shallower = boxes.get(path[i + 1]!);
    if (!deeper || !shallower) return [];
    points.push(...routePoints(shallower, deeper, mode).reverse());
  }
  return points.filter(
    (point, at) => at === 0 || point[0] !== points[at - 1]![0] || point[1] !== points[at - 1]![1],
  );
}

/* ---------------------------------------------------------------- atoms */

@Component({
  selector: "dz-org-mark",
  styles: [HOST],
  template: `
    <span class="ui-aocc__mark" [attr.data-busy]="busy() ? '' : null" aria-hidden="true">
      @for (on of cells(); track $index) {
        <i [attr.data-on]="on ? '' : null" [attr.style]="delayStyle($index)"></i>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class OrgMark {
  readonly cells = input.required<readonly boolean[]>();
  readonly busy = input(false);
  protected delayStyle(index: number): string {
    return `animation-delay: ${CELL_DELAYS[index]}ms;`;
  }
}

@Component({
  selector: "dz-org-lead",
  imports: [OrgMark],
  styles: [HOST],
  template: `
    <span
      class="ui-aocc__lead"
      [attr.data-kind]="node().kind"
      [attr.data-size]="size()"
      [attr.data-idle]="status() === 'idle' ? '' : null"
      [attr.style]="leadStyle()"
    >
      @if (node().kind === "person") {
        @if (avatarUrl()) {
          @if (!broken()) {
            <img alt="" draggable="false" [attr.src]="avatarUrl()" (error)="broken.set(true)" />
          } @else {
            <dz-org-mark [cells]="allCells" [busy]="false" />
          }
        } @else {
          <dz-org-mark [cells]="allCells" [busy]="false" />
        }
      } @else {
        <dz-org-mark
          [cells]="pixelCells(node().id)"
          [busy]="status() === 'working' && size() !== 'tiny'"
        />
      }
      @if (dot()) {
        <span class="ui-aocc__dot"></span>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class OrgLead {
  readonly node = input.required<OrgNode>();
  readonly size = input<"card" | "stack" | "small" | "tiny">("card");
  readonly status = input<OrgStatus>();
  readonly color = input<string>();
  readonly dot = input(false);
  protected readonly allCells = ALL_CELLS;
  protected readonly broken = signal(false);
  protected readonly avatarUrl = computed(() => text(this.node().avatar) || undefined);

  constructor() {
    // A new avatar is a new picture, so the error state starts clean (React keys the image by src).
    effect(() => {
      this.avatarUrl();
      this.broken.set(false);
    });
  }

  protected readonly leadStyle = computed(() =>
    this.node().kind === "agent" && this.color() ? cssText({ "--ui-aocc-c": this.color() }) : null,
  );
  protected pixelCells = pixelCells;
}

@Component({
  selector: "dz-org-tiles",
  imports: [NgTemplateOutlet],
  styles: [HOST],
  template: `
    <span class="ui-aocc__tiles" aria-hidden="true">
      @for (tool of shown(); track tool.name + $index; let at = $index) {
        <span class="ui-aocc__tile" [attr.style]="'z-index: ' + (max() - at) + ';'">
          @if (tool.logo) {
            <ng-container *ngTemplateOutlet="tool.logo!" />
          } @else {
            <b>{{ initial(tool.name) }}</b>
          }
        </span>
      }
      @if (tools().length > max()) {
        <span class="ui-aocc__more">+{{ more() }}</span>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class OrgTiles {
  readonly tools = input.required<readonly OrgTool[]>();
  readonly max = input(3);
  protected readonly shown = computed(() => this.tools().slice(0, this.max()));
  protected readonly more = computed(() => Math.min(99, this.tools().length - this.max()));
  protected initial(name: string): string {
    return Array.from(text(name))[0]?.toUpperCase() ?? "";
  }
}

@Component({
  selector: "dz-org-roll",
  styles: [HOST],
  template: `
    <span class="ui-aocc__roll">
      @for (value of [n()]; track value) {
        <span [attr.data-still]="isStill() ? '' : null">{{ value }}</span>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class OrgRoll {
  readonly n = input(0);
  private initial: number | undefined;

  constructor() {
    effect(() => {
      const value = this.n();
      if (this.initial === undefined) this.initial = value;
    });
  }

  protected isStill(): boolean {
    return this.n() === this.initial;
  }
}

/* -------------------------------------------------------------- directives */

@Directive({ selector: "[dzOrgTrack]", host: { "[attr.style]": "styleText()" } })
class OrgTrack {
  readonly d = input("");
  readonly progress = input.required<number>();
  private readonly host = inject<ElementRef<SVGPathElement>>(ElementRef);
  protected readonly length = signal(0);

  constructor() {
    afterRenderEffect(() => {
      const path = this.host.nativeElement;
      const next = typeof path.getTotalLength === "function" ? path.getTotalLength() : 0;
      if (Math.abs(next - this.length()) > 0.5) this.length.set(next);
    });
  }

  protected readonly styleText = computed(() => {
    const length = this.length();
    return length
      ? `stroke-dasharray: ${length}; stroke-dashoffset: ${length * (1 - this.progress())};`
      : "opacity: 0;";
  });
}

@Directive({ selector: "[dzOrgLight]" })
class OrgLight {
  readonly d = input.required<string>();
  private readonly host = inject<ElementRef<SVGGElement>>(ElementRef);
  private animations: Animation[] = [];

  constructor() {
    afterRenderEffect((onCleanup) => {
      const d = this.d();
      const paths = Array.from(this.host.nativeElement.querySelectorAll<SVGPathElement>("path"));
      if (!d || paths.length === 0 || typeof paths[0]?.animate !== "function" || reducedMotion()) {
        return;
      }
      const length = paths[0].getTotalLength();
      const relay = TRACK_MS / PULSE_MS;
      const animations = paths.map((path, at) => {
        const lead = (PULSE_DASH * (at + 1)) / PULSE_STREAMS;
        path.style.strokeDasharray = `${lead} ${length + 192}`;
        return path.animate(
          [
            { strokeDashoffset: lead, easing: TRACE_EASE },
            { strokeDashoffset: -(length + PULSE_DASH) + lead, offset: relay },
            { strokeDashoffset: -(length + PULSE_DASH) + lead },
          ],
          { duration: PULSE_MS, iterations: Infinity, fill: "both" },
        );
      });
      this.animations = animations;
      onCleanup(() => {
        for (const animation of animations) animation.cancel();
      });
    });
  }
}

/* ---------------------------------------------------------------- chart */

interface Link {
  id: string;
  parent: string;
  i: number;
  on: boolean;
  d: string;
  head: string;
  dot: Point;
}

interface DrawerFact {
  label: string;
  value?: string;
  who?: OrgNode;
}

let titleUid = 0;

@Component({
  selector: "dz-agent-org-chart",
  host: { "(document:pointerdown)": "onDocumentPointerdown($event)" },
  imports: [NgTemplateOutlet, OrgLead, OrgTiles, OrgRoll, OrgTrack, OrgLight],
  styles: [HOST],
  template: `
    <ng-template #card let-node="node" let-at="at">
      <div
        class="ui-aocc__card"
        [attr.data-kind]="node.kind"
        [attr.data-dim]="isDim(node.id) ? '' : null"
        [attr.data-on]="activeId() === node.id ? '' : null"
        [attr.data-open]="open()?.id === node.id ? '' : null"
        [attr.data-ask]="hasDoneAsk(node.id) ? '' : null"
        role="treeitem"
        [attr.aria-level]="model().level.get(node.id) ?? 1"
        [attr.aria-setsize]="siblingsOfNode(node.id).length"
        [attr.aria-posinset]="siblingsOfNode(node.id).indexOf(node.id) + 1"
        [attr.aria-expanded]="childrenOfNode(node.id).length > 0 ? true : null"
        [attr.aria-selected]="open()?.id === node.id"
        aria-haspopup="dialog"
        [attr.aria-label]="cardLabel(node)"
        [attr.tabindex]="rovingId() === node.id ? 0 : -1"
        [attr.style]="cardStyle(node, at)"
        (mouseenter)="hoverId.set(node.id)"
        (mouseleave)="onCardLeave(node.id)"
        (focus)="onCardFocus($event, node)"
        (blur)="onCardBlur(node.id)"
        (keydown)="handleKey($event, node)"
        (click)="toggleOpen(node.id, false)"
      >
        <span class="ui-aocc__top">
          <dz-org-lead
            [node]="node"
            size="card"
            [status]="model().status.get(node.id)"
            [color]="model().colors.get(node.id)"
            [dot]="
              node.kind === 'agent'
                ? model().status.get(node.id) === 'waiting'
                : requestsOf(node.id).length > 0
            "
          />
          <span class="ui-aocc__text">
            <span class="ui-aocc__name" dir="auto">{{ nameOfNode(node) }}</span>
            <span class="ui-aocc__sub" dir="auto">
              @if (node.kind === "agent" && node.logo) {
                <span class="ui-aocc__logo" aria-hidden="true">
                  <ng-container *ngTemplateOutlet="node.logo!" />
                </span>
              }
              <span class="ui-aocc__sub-text">{{ subOfNode(node) }}</span>
            </span>
          </span>
        </span>
        <span class="ui-aocc__foot">
          @if (node.kind === "agent") {
            @if (toolsOfNode(node).length > 0) {
              <dz-org-tiles [tools]="toolsOfNode(node)" />
            } @else {
              <span class="ui-aocc__none">No tools</span>
            }
            <span
              class="ui-aocc__status"
              [attr.data-status]="model().status.get(node.id) ?? 'idle'"
            >
              {{ statusWord(model().status.get(node.id) ?? "idle") }}
            </span>
          } @else if (doneAsk(node.id); as ask) {
            <span class="ui-aocc__asking">
              <dz-org-lead
                [node]="model().byId.get(ask.from)!"
                size="tiny"
                [status]="model().status.get(ask.from)"
                [color]="model().colors.get(ask.from)"
              />
              <span class="ui-aocc__asking-text" dir="auto">
                {{ nameOfNode(model().byId.get(ask.from)) }} asks
              </span>
              @if (requestsOf(node.id).length > 1) {
                <span class="ui-aocc__more">+{{ requestsOf(node.id).length - 1 }}</span>
              }
              <span class="ui-aocc__asking-go" aria-hidden="true">→</span>
            </span>
          } @else if (stackOf(node).length > 0) {
            <span class="ui-aocc__stack" aria-hidden="true">
              @for (child of stackOf(node).slice(0, 3); track child.id; let offset = $index) {
                <span [attr.style]="'z-index: ' + (3 - offset) + ';'">
                  <dz-org-lead
                    [node]="child"
                    size="stack"
                    [status]="model().status.get(child.id)"
                    [color]="model().colors.get(child.id)"
                  />
                </span>
              }
            </span>
            <span class="ui-aocc__owns">
              @if (reportsOf(node).length > 0) {
                Owns {{ reportsOf(node).length }}
                {{ reportsOf(node).length === 1 ? "agent" : "agents" }}
              } @else {
                Leads {{ peopleOf(node).length }}
                {{ peopleOf(node).length === 1 ? "person" : "people" }}
              }
            </span>
          } @else {
            <span class="ui-aocc__none">No reports</span>
          }
        </span>
      </div>
    </ng-template>

    <ng-template #branch let-node="node">
      <div class="ui-aocc__branch" role="none">
        <ng-container
          *ngTemplateOutlet="card; context: { node: node, at: model().index.get(node.id) ?? 0 }"
        />
        @if (childrenOfNode(node.id).length > 0) {
          <div
            class="ui-aocc__kids"
            role="group"
            [attr.data-deep]="(model().level.get(node.id) ?? 1) >= 3 ? '' : null"
          >
            @for (child of childrenOfNode(node.id); track child.id) {
              <ng-container *ngTemplateOutlet="branch; context: { node: child }" />
            }
          </div>
        }
      </div>
    </ng-template>

    <section
      #section
      [attr.class]="rootClass()"
      [attr.aria-labelledby]="titleId"
      [attr.data-mode]="mode()"
      [attr.style]="sectionStyle()"
      (keydown)="onSectionKeydown($event)"
    >
      <header class="ui-aocc__bar">
        <span class="ui-aocc__title" [id]="titleId" dir="auto">{{ heading() }}</span>
        <span class="ui-aocc__state">
          @if (waiting() > 0) {
            <span class="ui-aocc__badge"><dz-org-roll [n]="waiting()" /> waiting</span>
          }
          @if (model().order.length > 0) {
            <span class="ui-aocc__count">
              {{
                model().people > 0
                  ? model().people + " " + (model().people === 1 ? "person" : "people")
                  : ""
              }}{{ model().people > 0 && model().agents.length > 0 ? " · " : "" }}
              @if (model().agents.length > 0) {
                <dz-org-roll [n]="working()" />/{{ model().agents.length }} working
              }
            </span>
          }
        </span>
      </header>
      <div
        #chart
        class="ui-aocc__chart"
        role="tree"
        tabindex="-1"
        [attr.aria-labelledby]="titleId"
        [attr.data-active]="activeId() ? '' : null"
        [attr.style]="zoom() < 1 ? 'zoom: ' + zoom() + ';' : null"
        (mouseleave)="hoverId.set(null)"
      >
        <svg
          class="ui-aocc__lines"
          [attr.width]="layout().w"
          [attr.height]="layout().h"
          [attr.viewBox]="'0 0 ' + maxOne(layout().w) + ' ' + maxOne(layout().h)"
          aria-hidden="true"
        >
          @for (link of links(); track link.id + "-" + mode()) {
            <g
              class="ui-aocc__edge"
              [attr.data-on]="link.on ? '' : null"
              [attr.style]="indexStyle(link.i)"
            >
              <path [attr.d]="link.d" [attr.pathLength]="1" />
            </g>
          }
          <g class="ui-aocc__lit">
            @for (link of litLinks(); track link.id) {
              <g class="ui-aocc__edge" data-on="">
                <path [attr.d]="link.d" />
              </g>
            }
          </g>
          @for (escalation of model().escalations; track escalation.id) {
            @if (escalationPath(escalation.path); as d) {
              <g class="ui-aocc__esc">
                <path
                  dzOrgTrack
                  [attr.d]="d"
                  [progress]="progressOf(escalation.id)"
                  class="ui-aocc__trail"
                />
                <g class="ui-aocc__light" dzOrgLight [d]="d">
                  @for (stream of streams; track $index) {
                    <path [attr.d]="d" />
                  }
                </g>
              </g>
            }
          }
          @for (link of links(); track link.id + "-" + mode()) {
            <g
              class="ui-aocc__edge ui-aocc__tip"
              [attr.data-on]="link.on ? '' : null"
              [attr.data-esc]="escaped().has(link.id) ? '' : null"
              [attr.style]="indexStyle(link.i)"
            >
              <path class="ui-aocc__head" [attr.d]="link.head" />
            </g>
          }
        </svg>
        <svg
          class="ui-aocc__lines ui-aocc__dots"
          [attr.width]="layout().w"
          [attr.height]="layout().h"
          [attr.viewBox]="'0 0 ' + maxOne(layout().w) + ' ' + maxOne(layout().h)"
          aria-hidden="true"
        >
          @for (link of portLinks(); track link.parent + "-" + mode()) {
            <circle
              [attr.cx]="link.dot[0]"
              [attr.cy]="link.dot[1]"
              r="3.25"
              class="ui-aocc__port"
              [attr.data-on]="portOn(link.parent) ? '' : null"
              [attr.data-dim]="isDim(link.parent) ? '' : null"
              [attr.data-esc]="owners().has(link.parent) ? '' : null"
            />
          }
        </svg>
        @if (model().roots.length === 0) {
          <p class="ui-aocc__empty">No one here yet</p>
        }
        <div class="ui-aocc__roots" role="none">
          @for (root of model().roots; track root.id) {
            <ng-container *ngTemplateOutlet="branch; context: { node: root }" />
          }
        </div>
      </div>
      @if (openNode(); as openNode) {
        <div
          #drawer
          class="ui-aocc__pop"
          role="dialog"
          [attr.aria-label]="nameOfNode(openNode) + ' – details'"
          [attr.data-side]="drawerPos()?.side ?? 'below'"
          [attr.style]="drawerStyle()"
        >
          <span class="ui-aocc__pop-head">
            <dz-org-lead
              [node]="openNode"
              size="small"
              [status]="model().status.get(openNode.id)"
              [color]="model().colors.get(openNode.id)"
            />
            <span class="ui-aocc__pop-text">
              <span class="ui-aocc__pop-name" dir="auto">{{ nameOfNode(openNode) }}</span>
              <span class="ui-aocc__pop-sub" dir="auto">
                @if (openNode.kind === "agent" && openNode.logo) {
                  <span class="ui-aocc__logo" aria-hidden="true">
                    <ng-container *ngTemplateOutlet="openNode.logo!" />
                  </span>
                }
                <span class="ui-aocc__sub-text">{{ subOfNode(openNode) }}</span>
              </span>
            </span>
            @if (openNode.kind === "agent") {
              <span
                class="ui-aocc__status"
                [attr.data-status]="model().status.get(openNode.id) ?? 'idle'"
                data-badge=""
              >
                {{ statusWord(model().status.get(openNode.id) ?? "idle") }}
              </span>
            }
          </span>
          @for (request of drawerRequests(); track request.id) {
            <div class="ui-aocc__ask">
              <span class="ui-aocc__ask-head">
                <dz-org-lead
                  [node]="model().byId.get(request.from)!"
                  size="tiny"
                  [status]="model().status.get(request.from)"
                  [color]="model().colors.get(request.from)"
                />
                <span class="ui-aocc__ask-from" dir="auto">
                  {{ nameOfNode(model().byId.get(request.from)) }} asks
                </span>
              </span>
              <span class="ui-aocc__ask-text" dir="auto">{{
                request.label || "Needs a hand"
              }}</span>
              @if (approveObserved || replyObserved) {
                <span class="ui-aocc__actions">
                  @if (replyObserved) {
                    <button
                      type="button"
                      class="ui-aocc__btn"
                      [attr.data-primary]="approveObserved ? null : ''"
                      (click)="reply(request, openNode.id)"
                    >
                      Reply
                    </button>
                  }
                  @if (approveObserved) {
                    <button
                      type="button"
                      class="ui-aocc__btn ui-aocc__btn--primary"
                      data-primary=""
                      (click)="approve(request, openNode.id)"
                    >
                      Approve
                    </button>
                  }
                </span>
              }
            </div>
          }
          @if (drawerFacts().length > 0) {
            <dl class="ui-aocc__facts">
              @for (fact of drawerFacts(); track fact.label) {
                <div>
                  <dt>{{ fact.label }}</dt>
                  <dd dir="auto">
                    @if (fact.who) {
                      <span class="ui-aocc__who">
                        <dz-org-lead
                          [node]="fact.who"
                          size="tiny"
                          [status]="model().status.get(fact.who.id)"
                          [color]="model().colors.get(fact.who.id)"
                        />
                        <span dir="auto">{{ nameOfNode(fact.who) }}</span>
                      </span>
                    } @else {
                      {{ fact.value }}
                    }
                  </dd>
                </div>
              }
            </dl>
          }
          @if (drawerTools().length > 0) {
            <span class="ui-aocc__pop-label">Uses</span>
            <ul class="ui-aocc__pop-tools">
              @for (tool of drawerTools().slice(0, 8); track tool.name + $index) {
                <li>
                  <dz-org-tiles [tools]="[tool]" [max]="1" />
                  <span class="ui-aocc__pop-item" dir="auto">{{ text(tool.name) }}</span>
                </li>
              }
            </ul>
            @if (drawerTools().length > 8) {
              <span class="ui-aocc__pop-more">and {{ drawerTools().length - 8 }} more</span>
            }
          }
          @if (drawerReports().length > 0) {
            <span class="ui-aocc__pop-label">
              @if (openNode.kind === "person") {
                Owns {{ drawerReports().length }}
                {{ drawerReports().length === 1 ? "agent" : "agents" }}
              } @else {
                {{ drawerReports().length }}
                {{ drawerReports().length === 1 ? "sub-agent" : "sub-agents" }}
              }
            </span>
            <ul class="ui-aocc__pop-list">
              @for (report of drawerReports().slice(0, 5); track report.id) {
                <li>
                  <dz-org-lead
                    [node]="report"
                    size="tiny"
                    [status]="model().status.get(report.id)"
                    [color]="model().colors.get(report.id)"
                  />
                  <span class="ui-aocc__pop-item" dir="auto">{{ nameOfNode(report) }}</span>
                  @if (report.logo) {
                    <span class="ui-aocc__logo" aria-hidden="true">
                      <ng-container *ngTemplateOutlet="report.logo!" />
                    </span>
                  }
                  <span
                    class="ui-aocc__status"
                    [attr.data-status]="model().status.get(report.id) ?? 'idle'"
                  >
                    {{ statusWord(model().status.get(report.id) ?? "idle") }}
                  </span>
                </li>
              }
            </ul>
            @if (drawerReports().length > 5) {
              <span class="ui-aocc__pop-more">and {{ drawerReports().length - 5 }} more</span>
            }
          }
        </div>
      }
      <span class="ui-aocc__sr" role="status" aria-live="polite">{{ announce() }}</span>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentOrgChart {
  readonly nodes = input.required<readonly OrgNode[]>();
  readonly escalations = input<readonly OrgEscalation[]>(NO_ESCALATIONS);
  readonly onApprove = output<OrgEscalation>();
  readonly onReply = output<OrgEscalation>();

  /** Angular's `output()` has no public `observed` flag; the private listener list is the only signal. */
  protected get approveObserved(): boolean {
    const emitter = this.onApprove as unknown as { listeners: unknown[] | null };
    return (emitter.listeners?.length ?? 0) > 0;
  }

  protected get replyObserved(): boolean {
    const emitter = this.onReply as unknown as { listeners: unknown[] | null };
    return (emitter.listeners?.length ?? 0) > 0;
  }
  readonly title = input("Org chart");
  readonly className = input("");

  private readonly sectionRef = viewChild<ElementRef<HTMLElement>>("section");
  private readonly chartRef = viewChild<ElementRef<HTMLElement>>("chart");
  private readonly drawerRef = viewChild<ElementRef<HTMLElement>>("drawer");
  private readonly destroyRef = inject(DestroyRef);

  protected readonly titleId = `dz-aocc-title-${(titleUid += 1)}`;
  protected readonly streams = Array.from({ length: PULSE_STREAMS }, (_, index) => index);
  protected readonly model = computed(() => analyze(this.nodes(), this.escalations()));
  protected readonly width = signal(0);
  protected readonly layout = signal<{
    key: string;
    boxes: Map<string, Box>;
    w: number;
    h: number;
  }>({ key: "", boxes: new Map(), w: 0, h: 0 });
  protected readonly hoverId = signal<string | null>(null);
  protected readonly focusId = signal<string | null>(null);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly open = signal<{ id: string; focus: boolean } | null>(null);
  protected readonly drawerPos = signal<
    { left: number; top: number; side: "above" | "below" } | undefined
  >(undefined);
  protected readonly announce = signal("");
  protected readonly trackStarts = signal<Map<string, number>>(new Map());
  protected readonly now = signal(0);

  private readonly cards = new Map<string, HTMLElement>();
  private seen: Set<string> | null = null;

  protected readonly leaves = computed(() => Math.max(1, this.model().leaves.length));
  protected readonly gap = computed(() => {
    const leaves = this.leaves();
    const available = this.width() - 32;
    return leaves * MIN_CARD + (leaves - 1) * GAP <= available ? GAP : COMPACT_GAP;
  });
  protected readonly cardWidth = computed(() => {
    const leaves = this.leaves();
    const available = this.width() - 32;
    const gap = this.gap();
    return Math.floor(
      Math.min(
        MAX_CARD,
        Math.max(
          MIN_CARD,
          this.model().leaves.length ? (available - (leaves - 1) * gap) / leaves : MAX_CARD,
        ),
      ),
    );
  });
  protected readonly scale = computed(() =>
    Math.min(
      1,
      (this.width() - 32) /
        Math.max(1, this.leaves() * this.cardWidth() + (this.leaves() - 1) * this.gap()),
    ),
  );
  protected readonly mode = computed<"tree" | "list">(() =>
    this.width() && (this.width() < LIST_BREAKPOINT || this.scale() < MIN_SCALE) ? "list" : "tree",
  );
  protected readonly zoom = computed(() =>
    this.mode() === "tree" && this.scale() < 1 ? this.scale() : 1,
  );
  protected readonly activeId = computed(() => {
    const open = this.open();
    return (
      this.hoverId() ?? this.focusId() ?? (open && this.model().byId.has(open.id) ? open.id : null)
    );
  });
  protected readonly chain = computed<Set<string> | null>(() => {
    const id = this.activeId();
    return id ? new Set(ancestorsOf(this.model(), id)) : null;
  });
  protected readonly rovingId = computed(() => {
    const selected = this.selectedId();
    return selected && this.model().byId.has(selected)
      ? selected
      : (this.model().order[0]?.id ?? null);
  });
  protected readonly heading = computed(() => this.title() || "Org chart");
  protected readonly rootClass = computed(() => cn("ui-aocc", this.className()));
  protected readonly sectionStyle = computed(() =>
    cssText({
      "--ui-aocc-w": `${this.cardWidth()}px`,
      "--ui-aocc-gap": `${this.gap()}px`,
    }),
  );
  protected readonly openNode = computed(() => {
    const open = this.open();
    return open ? this.model().byId.get(open.id) : undefined;
  });
  protected readonly working = computed(
    () =>
      this.model().agents.filter((node) => this.model().status.get(node.id) === "working").length,
  );
  protected readonly waiting = computed(
    () =>
      this.model().agents.filter((node) => this.model().status.get(node.id) === "waiting").length,
  );
  protected readonly escaped = computed(
    () => new Set(this.model().escalations.flatMap((escalation) => escalation.path.slice(0, -1))),
  );
  protected readonly owners = computed(
    () => new Set(this.model().escalations.flatMap((escalation) => escalation.path.slice(1))),
  );
  protected readonly links = computed<Link[]>(() => {
    const model = this.model();
    const layout = this.layout();
    const mode = this.mode();
    const chain = this.chain();
    return model.order
      .filter((node) => model.parent.get(node.id))
      .map((node, at) => {
        const parentId = model.parent.get(node.id)!;
        const parentBox = layout.boxes.get(parentId);
        const childBox = layout.boxes.get(node.id);
        if (!parentBox || !childBox) return null;
        const points = routePoints(parentBox, childBox, mode);
        const trimmed = trimRoute(points, mode);
        return {
          id: node.id,
          parent: parentId,
          i: at,
          on: Boolean(chain?.has(node.id)),
          d: smoothPath(trimmed),
          head: arrowHead(trimmed[trimmed.length - 1]!, mode),
          dot: points[0]!,
        };
      })
      .filter((link): link is Link => Boolean(link));
  });
  protected readonly litLinks = computed(() => this.links().filter((link) => link.on));
  protected readonly portLinks = computed(() => {
    const ports = new Map<string, Link>();
    for (const link of this.links()) ports.set(link.parent, link);
    return [...ports.values()];
  });
  protected readonly drawerRequests = computed(() => {
    const node = this.openNode();
    return node ? (this.model().requestsTo.get(node.id) ?? []) : [];
  });
  protected readonly drawerTools = computed(() => {
    const node = this.openNode();
    return node && node.kind === "agent" ? toolsOf(node) : [];
  });
  protected readonly drawerReports = computed(() => {
    const node = this.openNode();
    if (!node) return [];
    return node.kind === "person"
      ? agentDescendants(this.model(), node.id)
      : (this.model().children.get(node.id) ?? []).filter((child) => child.kind === "agent");
  });
  protected readonly drawerFacts = computed<DrawerFact[]>(() => {
    const openNode = this.openNode();
    const facts: DrawerFact[] = [];
    if (!openNode) return facts;
    const model = this.model();
    const parentId = model.parent.get(openNode.id);
    const parentNode = parentId ? model.byId.get(parentId) : undefined;
    if (openNode.kind === "agent") {
      const owner = ancestorsOf(model, openNode.id)
        .map((id) => model.byId.get(id))
        .find((node) => node?.kind === "person");
      if (owner && owner.id !== parentNode?.id) facts.push({ label: "Owner", who: owner });
      if (parentNode) {
        facts.push({
          label: parentNode.kind === "agent" ? "Runs under" : "Owner",
          who: parentNode,
        });
      }
      if (text(openNode.task)) facts.push({ label: "Now", value: text(openNode.task) });
      const ask = model.escalations.find((escalation) => escalation.from === openNode.id);
      if (ask) {
        facts.push({
          label: "Asks",
          value: `${nameOf(model.byId.get(ask.to))}${ask.label ? ` – ${ask.label}` : ""}`,
        });
      }
    } else if (parentNode) {
      facts.push({ label: "Reports to", who: parentNode });
    }
    return facts;
  });
  protected readonly drawerStyle = computed(() =>
    cssText({
      left: this.drawerPos()?.left ?? 0,
      top: this.drawerPos()?.top ?? 0,
    }),
  );

  constructor() {
    afterNextRender(() => {
      const section = this.sectionRef()?.nativeElement;
      if (!section) return;
      this.width.set(section.clientWidth);
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.width.set(section.clientWidth));
      observer.observe(section);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    afterRenderEffect(() => this.measureLayout());

    effect(() => {
      const ids = this.model().escalations.map((escalation) => escalation.id);
      let tracked = this.seen;
      if (tracked === null) {
        this.seen = new Set(ids);
        return;
      }
      const fresh = this.model().escalations.filter((escalation) => !tracked!.has(escalation.id));
      for (const id of ids) tracked.add(id);
      const animate = fresh.length > 0 && !reducedMotion();
      const started = performance.now();
      this.trackStarts.update((current) => {
        const next = new Map(current);
        let changed = false;
        for (const id of next.keys()) {
          if (!ids.includes(id)) {
            next.delete(id);
            changed = true;
          }
        }
        if (animate) {
          for (const escalation of fresh) {
            next.set(escalation.id, started);
            changed = true;
          }
        }
        return changed ? next : current;
      });
    });

    effect((onCleanup) => {
      if (this.trackStarts().size === 0) return;
      let frame = 0;
      const tick = (time: number) => {
        this.now.set(time);
        const running = [...this.trackStarts().values()].some((start) => time - start < TRACK_MS);
        if (running) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });

    effect(() => {
      const escalations = this.model().escalations;
      const last = escalations.at(-1);
      if (!last) return;
      const model = this.model();
      const from = model.byId.get(last.from);
      const to = model.byId.get(last.to);
      this.announce.set(
        `${nameOf(from) || "An agent"} asks ${nameOf(to) || "its owner"}${
          last.label ? `: ${last.label}` : ""
        }`,
      );
    });

    afterRenderEffect(() => {
      if (!this.open()?.focus) return;
      const drawer = this.drawerRef()?.nativeElement;
      drawer?.querySelector<HTMLElement>("[data-primary]")?.focus();
    });

    afterRenderEffect(() => this.placeDrawer());
  }

  private measureLayout(): void {
    const chart = this.chartRef()?.nativeElement;
    if (!chart) return;
    const model = this.model();
    const list = chart.querySelectorAll<HTMLElement>(".ui-aocc__card");
    this.cards.clear();
    list.forEach((element, index) => {
      const node = model.order[index];
      if (node) this.cards.set(node.id, element);
    });
    const boxes = new Map<string, Box>();
    for (const [id, element] of this.cards) {
      boxes.set(id, {
        x: element.offsetLeft,
        y: element.offsetTop,
        w: element.offsetWidth,
        h: element.offsetHeight,
      });
    }
    const key =
      `${this.mode()}|${chart.offsetWidth}x${chart.offsetHeight}|` +
      [...boxes].map(([id, box]) => `${id}:${box.x},${box.y},${box.w},${box.h}`).join(";");
    const current = this.layout();
    if (key !== current.key) {
      this.layout.set({ key, boxes, w: chart.offsetWidth, h: chart.offsetHeight });
    }
  }

  private placeDrawer(): void {
    const open = this.open();
    const drawer = this.drawerRef()?.nativeElement;
    const section = this.sectionRef()?.nativeElement;
    const chart = this.chartRef()?.nativeElement;
    if (!open || !drawer || !section || !chart) return;
    const box = this.layout().boxes.get(open.id);
    if (!box) return;
    const drawerWidth = drawer.offsetWidth;
    const drawerHeight = drawer.offsetHeight;
    const left = Math.max(
      8,
      Math.min(
        section.clientWidth - drawerWidth - 8,
        chart.offsetLeft + (box.x + box.w / 2) * this.zoom() - drawerWidth / 2,
      ),
    );
    const below = chart.offsetTop + (box.y + box.h) * this.zoom() + 8;
    const above = chart.offsetTop + box.y * this.zoom() - drawerHeight - 8;
    let top = 0;
    let bottom = window.innerHeight;
    for (let element = section.parentElement; element; element = element.parentElement) {
      const style = getComputedStyle(element);
      if (style.overflowY === "visible" && style.overflowX === "visible") continue;
      const rect = element.getBoundingClientRect();
      top = Math.max(top, rect.top);
      bottom = Math.min(bottom, rect.bottom);
    }
    const sectionTop = section.getBoundingClientRect().top;
    const spaceBelow = bottom - 8 - (sectionTop + below);
    const spaceAbove = sectionTop + above + drawerHeight - (top + 8);
    const aboveSide =
      spaceBelow < drawerHeight && (spaceAbove >= drawerHeight || spaceAbove > spaceBelow);
    const next = {
      left,
      top: aboveSide ? above : below,
      side: aboveSide ? ("above" as const) : ("below" as const),
    };
    const current = this.drawerPos();
    if (current?.left === next.left && current.top === next.top && current.side === next.side) {
      return;
    }
    this.drawerPos.set(next);
  }

  protected progressOf(id: string): number {
    const started = this.trackStarts().get(id);
    if (started === undefined) return 1;
    return easeInOut(Math.min(1, Math.max(0, (this.now() - started) / TRACK_MS)));
  }

  protected escalationPath(path: readonly string[]): string {
    const points = chainPolyline(path, this.layout().boxes, this.mode());
    return smoothPath(points);
  }

  protected hasDoneAsk(id: string): boolean {
    return this.requestsOf(id).some((escalation) => this.progressOf(escalation.id) >= 1);
  }

  protected doneAsk(id: string): ResolvedEscalation | undefined {
    return this.requestsOf(id).find((escalation) => this.progressOf(escalation.id) >= 1);
  }

  protected requestsOf(id: string): ResolvedEscalation[] {
    return this.model().requestsTo.get(id) ?? [];
  }

  protected cardLabel(node: OrgNode): string {
    const model = this.model();
    const parts: string[] = [nameOf(node), subOf(node)];
    if (node.kind === "agent") {
      parts.push(STATUS_WORD[model.status.get(node.id) ?? "idle"]);
    } else {
      const reports = agentDescendants(model, node.id);
      if (reports.length > 0) {
        parts.push(`owns ${reports.length} ${reports.length === 1 ? "agent" : "agents"}`);
      } else {
        const people = (model.children.get(node.id) ?? []).filter(
          (child) => child.kind === "person",
        ).length;
        if (people > 0) parts.push(`leads ${people}`);
      }
    }
    const tools = toolsOf(node);
    if (node.kind === "agent" && tools.length > 0) {
      parts.push(`uses ${tools.map((tool) => text(tool.name)).join(", ")}`);
    }
    const requests = model.requestsTo.get(node.id)?.length ?? 0;
    if (requests > 0) {
      parts.push(`${requests} ${requests === 1 ? "request" : "requests"} waiting`);
    }
    return parts.filter(Boolean).join(", ");
  }

  protected cardStyle(node: OrgNode, at: number): string {
    return cssText({
      "--ui-aocc-i": at,
      "--ui-aocc-c": node.kind === "agent" ? this.model().colors.get(node.id) : undefined,
    });
  }

  protected indexStyle(index: number): string {
    return cssText({ "--ui-aocc-i": index });
  }

  protected maxOne(value: number): number {
    return Math.max(1, value);
  }

  protected nameOfNode(node: OrgNode | undefined): string {
    return nameOf(node);
  }

  protected subOfNode(node: OrgNode): string {
    return subOf(node);
  }

  protected statusWord(status: OrgStatus): string {
    return STATUS_WORD[status];
  }

  protected text = text;

  protected childrenOfNode(id: string): OrgNode[] {
    return this.model().children.get(id) ?? [];
  }

  protected siblingsOfNode(id: string): string[] {
    return siblingsOf(this.model(), id);
  }

  protected toolsOfNode(node: OrgNode): OrgTool[] {
    return toolsOf(node);
  }

  protected reportsOf(node: OrgNode): OrgNode[] {
    return node.kind === "person" ? agentDescendants(this.model(), node.id) : [];
  }

  protected peopleOf(node: OrgNode): OrgNode[] {
    return this.childrenOfNode(node.id).filter((child) => child.kind === "person");
  }

  protected stackOf(node: OrgNode): OrgNode[] {
    const reports = this.reportsOf(node);
    return reports.length > 0 ? reports : this.peopleOf(node);
  }

  protected isDim(id: string): boolean {
    const chain = this.chain();
    return Boolean(chain && !chain.has(id));
  }

  protected portOn(parent: string): boolean {
    return this.links().some((edge) => edge.on && edge.parent === parent);
  }

  protected onCardLeave(id: string): void {
    this.hoverId.update((current) => (current === id ? null : current));
  }

  protected onCardFocus(event: FocusEvent, node: OrgNode): void {
    this.selectedId.set(node.id);
    if ((event.currentTarget as HTMLElement).matches(":focus-visible")) {
      this.focusId.set(node.id);
    }
  }

  protected onCardBlur(id: string): void {
    this.focusId.update((current) => (current === id ? null : current));
  }

  protected handleKey(event: KeyboardEvent, node: OrgNode): void {
    const model = this.model();
    const siblings = siblingsOf(model, node.id);
    const at = model.index.get(node.id) ?? 0;
    const isTree = this.mode() === "tree";
    if (event.key === (isTree ? "ArrowUp" : "ArrowLeft")) {
      const next = model.parent.get(node.id);
      event.preventDefault();
      if (next) this.focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowDown" : "ArrowRight")) {
      const next = model.children.get(node.id)?.[0]?.id;
      event.preventDefault();
      if (next) this.focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowLeft" : "ArrowUp")) {
      const next = isTree ? siblings[siblings.indexOf(node.id) - 1] : model.order[at - 1]?.id;
      event.preventDefault();
      if (next) this.focusCard(next);
      return;
    }
    if (event.key === (isTree ? "ArrowRight" : "ArrowDown")) {
      const next = isTree ? siblings[siblings.indexOf(node.id) + 1] : model.order[at + 1]?.id;
      event.preventDefault();
      if (next) this.focusCard(next);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next =
        event.key === "Home" ? model.order[0]?.id : model.order[model.order.length - 1]?.id;
      if (next) this.focusCard(next);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.toggleOpen(node.id, true);
      return;
    }
    if (event.key === "Escape" && this.open()) {
      event.preventDefault();
      this.closeDrawer(true);
    }
  }

  protected onSectionKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape" || !this.open()) return;
    event.preventDefault();
    this.closeDrawer(true);
  }

  // Cards toggle themselves in their own click handler, so a press on one is left to it.
  protected onDocumentPointerdown(event: PointerEvent): void {
    if (!this.open()) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (this.drawerRef()?.nativeElement.contains(target)) return;
    if (target instanceof Element && target.closest(".ui-aocc__card")) return;
    this.closeDrawer(false);
  }

  protected focusCard(id: string): void {
    this.selectedId.set(id);
    this.focusId.set(id);
    this.cards.get(id)?.focus();
  }

  protected toggleOpen(id: string, withFocus: boolean): void {
    this.open.update((current) => (current?.id === id ? null : { id, focus: withFocus }));
  }

  protected closeDrawer(restoreFocus: boolean): void {
    const id = this.open()?.id;
    this.open.set(null);
    if (restoreFocus && id && this.model().byId.has(id)) this.focusCard(id);
  }

  protected approve(request: ResolvedEscalation, ownerId: string): void {
    this.onApprove.emit({
      id: request.id,
      from: request.from,
      to: request.to,
      label: request.label,
    });
    this.focusCard(ownerId);
  }

  protected reply(request: ResolvedEscalation, ownerId: string): void {
    this.onReply.emit({
      id: request.id,
      from: request.from,
      to: request.to,
      label: request.label,
    });
    this.focusCard(ownerId);
  }
}
