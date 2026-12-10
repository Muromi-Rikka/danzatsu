import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { Button } from "@danzatsu/agent-ui-angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-checkpoints/agent-checkpoints.css";

export type CheckpointStatus = "running" | "done" | "failed" | "stopped";

export interface Checkpoint {
  id: string;
  title: string;
  icon?: TemplateRef<unknown>;
  parent?: string;
  status?: CheckpointStatus;
  at?: number;
  files?: number;
  cost?: number;
}

export interface AgentCheckpointsProps {
  checkpoints: Checkpoint[];
  head?: string;
  onRewind?: (checkpoint: Checkpoint) => void;
  task?: string;
  renderTime?: (ms: number) => string;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

export interface LaneMap {
  lanes: Map<string, number>;
  laneCount: number;
}

interface LayoutNode {
  cp: Checkpoint;
  row: number;
  lane: number;
  from?: number;
  fromLane?: number;
  attempt?: number;
}

const finite = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** Lanes come from parent links alone: the first child keeps its parent's lane, every later child opens a new attempt. */
function nodesOf(checkpoints: Checkpoint[]): LayoutNode[] {
  const firstIndex = new Map<string, number>();
  checkpoints.forEach((checkpoint, index) => {
    if (!firstIndex.has(checkpoint.id)) firstIndex.set(checkpoint.id, index);
  });

  const lastRowOfLane: number[] = [];
  const closed = new Set<string>();
  const nodes: LayoutNode[] = [];
  let branches = 1;

  const freeLaneAfter = (row: number) => {
    let lane = 0;
    while ((lastRowOfLane[lane] ?? -1) >= row) lane += 1;
    return lane;
  };

  checkpoints.forEach((cp, row) => {
    const parentIndex = cp.parent === undefined ? undefined : firstIndex.get(cp.parent);
    const parent = parentIndex !== undefined && parentIndex < row ? nodes[parentIndex] : undefined;
    let lane: number;
    let branch: number | undefined;
    if (parent && !closed.has(parent.cp.id) && lastRowOfLane[parent.lane] === parent.row) {
      lane = parent.lane;
    } else {
      lane = freeLaneAfter(parent ? parent.row : row);
      if (row > 0) branch = branches += 1;
    }
    if (parent) closed.add(parent.cp.id);
    lastRowOfLane[lane] = row;
    nodes.push({ cp, row, lane, from: parent?.row, fromLane: parent?.lane, attempt: branch });
  });

  return nodes;
}

export function lanesOf(checkpoints: Checkpoint[]): LaneMap {
  const nodes = nodesOf(checkpoints);
  const lanes = new Map<string, number>();
  for (const node of nodes) lanes.set(node.cp.id, node.lane);
  return { lanes, laneCount: Math.max(1, ...nodes.map((node) => node.lane + 1)) };
}

export function pathTo(headId: string | undefined, checkpoints: Checkpoint[]): string[] {
  const nodes = nodesOf(checkpoints);
  let cursor =
    (headId === undefined ? undefined : nodes.find((node) => node.cp.id === headId)) ??
    nodes.at(-1);
  const out: string[] = [];
  const guard = new Set<number>();
  while (cursor && !guard.has(cursor.row)) {
    guard.add(cursor.row);
    out.push(cursor.cp.id);
    cursor = cursor.from === undefined ? undefined : nodes[cursor.from];
  }
  return out;
}

/** Row height, the x of the first lane's dot and the step between lanes come from the rail's own drawing. */
const ROW_HEIGHT = 30;
const LANE_STEP = 14;
const DOT_X = 22;
const DOT_RADIUS = 4.5;
const TAIL_RADIUS = 3.5;
const LIST_PAD = 10;
const GUTTER_GAP = 16;
const MAX_HEIGHT = 420;

const dotX = (lane: number) => DOT_X + lane * LANE_STEP;
const dotY = (row: number) => row * ROW_HEIGHT + ROW_HEIGHT / 2;

const pad2 = (value: number) => String(value).padStart(2, "0");

const clockFormat = (totalSeconds: number) => {
  const total = Math.max(0, Math.round(totalSeconds));
  return total >= 3600
    ? `${Math.floor(total / 3600)}:${pad2(Math.floor((total % 3600) / 60))}:${pad2(total % 60)}`
    : `${Math.floor(total / 60)}:${pad2(total % 60)}`;
};

const defaultRenderTime = (ms: number) => clockFormat(ms / 1000);

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const defaultRenderCost = (amount: number) =>
  amount !== 0 && Math.abs(amount) < 0.005
    ? `${amount < 0 ? "-" : ""}<$0.01`
    : currency.format(amount);

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

let nextId = 0;

@Component({
  selector: "dz-agent-checkpoints",
  imports: [NgTemplateOutlet, Button],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.style]="rootStyle()">
      <header class="ui-ackc__head">
        <span class="ui-ackc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M5 2.5v11"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              opacity="0.45"
            />
            <path
              d="M5 8c0 2 1.6 2.6 3.2 2.6H9"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              opacity="0.45"
            />
            <circle cx="5" cy="5" r="2.25" fill="currentColor" />
            <circle cx="11.25" cy="10.6" r="2.25" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-ackc__title" [attr.id]="titleId" dir="auto" [attr.title]="title()">
          {{ title() }}
        </span>
        @if (task()) {
          <span class="ui-ackc__task" dir="auto" [attr.title]="task()">{{ task() }}</span>
        }
        <span class="ui-ackc__sum" aria-live="polite">{{ summary() }}</span>
      </header>
      @if (nodes().length === 0) {
        <p class="ui-ackc__empty">No checkpoints yet</p>
      } @else {
        <ol
          #list
          class="ui-ackc__list"
          [attr.aria-labelledby]="titleId"
          [attr.style]="listStyle()"
          [attr.data-scrolls]="scrolls() ? '' : null"
          (keydown)="move($event)"
        >
          <svg
            class="ui-ackc__rail"
            [attr.width]="railWidth()"
            [attr.height]="railHeight()"
            aria-hidden="true"
          >
            <defs>
              <linearGradient [attr.id]="glintId" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stop-color="#fff" stop-opacity="0" />
                <stop offset="0.5" stop-color="#fff" stop-opacity="0.55" />
                <stop offset="1" stop-color="#fff" stop-opacity="0" />
              </linearGradient>
            </defs>
            @for (node of nodes(); track node.cp.id) {
              @if (linePath(node); as d) {
                <path
                  class="ui-ackc__line"
                  [attr.d]="d"
                  [attr.pathLength]="1"
                  [attr.data-live]="pathRows().has(node.row) ? '' : null"
                  [attr.data-fork]="node.lane === node.fromLane ? null : ''"
                />
              }
            }
            @for (node of nodes(); track node.cp.id) {
              <g
                class="ui-ackc__dot"
                [attr.data-live]="pathRows().has(node.row) ? '' : null"
                [attr.data-head]="isCurrent(node) ? '' : null"
                [attr.data-status]="node.cp.status ?? 'done'"
              >
                <circle
                  [attr.cx]="dotX(node.lane)"
                  [attr.cy]="dotY(node.row)"
                  [attr.r]="isCurrent(node) ? dotRadius : tailRadius"
                />
                @if (isCurrent(node)) {
                  <clipPath [attr.id]="clipId(node)">
                    <circle
                      [attr.cx]="dotX(node.lane)"
                      [attr.cy]="dotY(node.row)"
                      [attr.r]="dotRadius"
                    />
                  </clipPath>
                  <g [attr.clip-path]="'url(#' + clipId(node) + ')'">
                    <rect
                      class="ui-ackc__glint"
                      [attr.x]="dotX(node.lane) - 4"
                      [attr.y]="dotY(node.row) - 8"
                      width="8"
                      height="16"
                      [attr.fill]="'url(#' + glintId + ')'"
                    />
                  </g>
                }
              </g>
            }
          </svg>
          @for (node of nodes(); track node.cp.id) {
            <li
              class="ui-ackc__row"
              [attr.tabindex]="activeId() === node.cp.id ? 0 : -1"
              [attr.data-live]="pathRows().has(node.row) ? '' : null"
              [attr.data-head]="isCurrent(node) ? '' : null"
              [attr.data-status]="node.cp.status ?? 'done'"
              [attr.aria-current]="isCurrent(node) ? 'step' : null"
              [attr.aria-label]="rowLabel(node)"
              (focusin)="focusId.set(node.cp.id)"
              (keydown)="rowKeydown($event, node)"
            >
              @if (node.cp.icon) {
                <span class="ui-ackc__icon">
                  <ng-container *ngTemplateOutlet="node.cp.icon" />
                </span>
              }
              <span class="ui-ackc__name" dir="auto" [attr.title]="node.cp.title">
                {{ node.cp.title }}
              </span>
              @if (node.attempt) {
                <span class="ui-ackc__attempt">Attempt {{ node.attempt }}</span>
              }
              @if (statusOf(node) === "failed") {
                <span class="ui-ackc__badge">Failed</span>
              }
              <span class="ui-ackc__meta" aria-hidden="true">
                @if (statusOf(node) === "stopped") {
                  <span class="ui-ackc__stopped">Stopped</span>
                }
                @if (node.cp.files !== undefined && node.cp.files > 0) {
                  <span class="ui-ackc__files">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                      <path
                        d="M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z"
                        fill="currentColor"
                      />
                      <path
                        d="M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z"
                        fill="currentColor"
                        opacity="0.45"
                      />
                    </svg>
                    {{ plural(node.cp.files, "file") }}
                  </span>
                }
                @if (node.cp.at !== undefined) {
                  <span class="ui-ackc__time">{{ timeText(node.cp.at) }}</span>
                }
              </span>
              @if (isRewindable(node)) {
                <dz-button
                  [unstyled]="true"
                  type="button"
                  className="ui-ackc__rewind"
                  [attr.tabindex]="-1"
                  aria-hidden="true"
                  (onAction)="rewind(node)"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="M2.6 3.6A4 4 0 1 1 2 6.4"
                      stroke="currentColor"
                      stroke-width="1.4"
                      stroke-linecap="round"
                    />
                    <path
                      d="M2.2 1.6v2.4h2.4"
                      stroke="currentColor"
                      stroke-width="1.4"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                  Rewind
                </dz-button>
              }
            </li>
          }
        </ol>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentCheckpoints {
  readonly checkpoints = input<Checkpoint[]>([]);
  readonly head = input<string>();
  readonly task = input<string>();
  readonly renderTime = input<(ms: number) => string>();
  readonly renderCost = input<(amount: number) => string>();
  readonly title = input("Checkpoints");
  readonly className = input("");

  readonly onRewind = output<Checkpoint>();

  protected readonly titleId = `dz-ackc-${nextId++}`;
  protected readonly glintId = `ui-ackc-${this.titleId}-glint`;
  protected readonly dotRadius = DOT_RADIUS;
  protected readonly tailRadius = TAIL_RADIUS;
  protected readonly dotX = dotX;
  protected readonly dotY = dotY;
  protected readonly plural = plural;

  protected readonly focusId = signal<string | null>(null);
  private readonly list = viewChild<ElementRef<HTMLOListElement>>("list");
  private readonly maxHeight = signal(Number.POSITIVE_INFINITY);

  protected readonly normalized = computed<Checkpoint[]>(() =>
    this.checkpoints().map((checkpoint) => ({
      id: checkpoint.id,
      title: checkpoint.title,
      icon: checkpoint.icon,
      parent: checkpoint.parent,
      status: checkpoint.status,
      at: finite(checkpoint.at),
      files: finite(checkpoint.files),
      cost: finite(checkpoint.cost),
    })),
  );

  protected readonly nodes = computed(() => nodesOf(this.normalized()));

  protected readonly byId = computed(() => new Map(this.nodes().map((node) => [node.cp.id, node])));

  protected readonly headNode = computed(
    () =>
      (this.head() === undefined ? undefined : this.byId().get(this.head()!)) ??
      this.nodes().at(-1),
  );

  protected readonly pathRows = computed(() => {
    const rows = new Set<number>();
    let cursor = this.headNode();
    while (cursor) {
      rows.add(cursor.row);
      cursor = cursor.from === undefined ? undefined : this.nodes()[cursor.from];
    }
    return rows;
  });

  protected readonly activeId = computed(() => {
    const focused = this.focusId();
    return focused !== null && this.byId().has(focused) ? focused : this.headNode()?.cp.id;
  });

  protected readonly lanes = computed(() =>
    Math.max(1, ...this.nodes().map((node) => node.lane + 1)),
  );
  protected readonly attempts = computed(
    () => 1 + this.nodes().filter((node) => node.attempt !== undefined).length,
  );
  protected readonly hasCost = computed(() =>
    this.normalized().some((checkpoint) => checkpoint.cost !== undefined),
  );
  protected readonly totalCost = computed(() =>
    this.normalized().reduce((sum, checkpoint) => sum + (checkpoint.cost ?? 0), 0),
  );

  protected readonly gutter = computed(() => dotX(this.lanes() - 1) + GUTTER_GAP);
  protected readonly railWidth = computed(() => DOT_X + this.lanes() * LANE_STEP);
  protected readonly railHeight = computed(() => this.nodes().length * ROW_HEIGHT);
  protected readonly contentHeight = computed(() => this.nodes().length * ROW_HEIGHT + LIST_PAD);
  protected readonly scrolls = computed(() => this.contentHeight() > this.maxHeight());

  protected readonly rootClass = computed(() => cn("ui-ackc", this.className()));
  protected readonly rootStyle = computed(() =>
    cssText({ "--ui-ackc-gutter": `${this.gutter()}px` }),
  );
  protected readonly listStyle = computed(() => cssText({ "--ui-ackc-rows": this.nodes().length }));

  protected readonly summary = computed(() => {
    const out = [plural(this.nodes().length, "checkpoint")];
    if (this.attempts() > 1) out.push(plural(this.attempts(), "attempt"));
    if (this.hasCost()) out.push((this.renderCost() ?? defaultRenderCost)(this.totalCost()));
    return out.join(" · ");
  });

  constructor() {
    effect(() => {
      const list = this.list()?.nativeElement;
      const rowCount = this.nodes().length;
      if (!list || rowCount === 0) return;
      // The list's own max-height decides whether the rail scrolls; jsdom has no CSS, so fall back to a fixed clamp.
      const limit = parseFloat(getComputedStyle(list).maxHeight) || MAX_HEIGHT;
      untracked(() => this.maxHeight.set(limit));
    });

    effect(() => {
      const list = this.list()?.nativeElement;
      const headRow = this.headNode()?.row;
      const scrolls = this.scrolls();
      const contentHeight = this.contentHeight();
      const maxHeight = this.maxHeight();
      if (!list || headRow === undefined || !scrolls || typeof list.scrollTo !== "function") return;
      const viewport = Math.min(contentHeight, maxHeight);
      const top = headRow * ROW_HEIGHT;
      if (top < list.scrollTop) {
        list.scrollTo({ top, behavior: "smooth" });
      } else if (top + ROW_HEIGHT > list.scrollTop + viewport - LIST_PAD) {
        list.scrollTo({ top: top + ROW_HEIGHT - viewport + LIST_PAD, behavior: "smooth" });
      }
    });
  }

  protected statusOf(node: LayoutNode): CheckpointStatus {
    return node.cp.status ?? "done";
  }

  protected isCurrent(node: LayoutNode): boolean {
    return node === this.headNode();
  }

  protected clipId(node: LayoutNode): string {
    return `ui-ackc-${this.titleId}-${node.row}`;
  }

  protected linePath(node: LayoutNode): string | undefined {
    if (node.from === undefined || node.fromLane === undefined) return undefined;
    const fromX = dotX(node.fromLane);
    const fromY = dotY(node.from);
    const toX = dotX(node.lane);
    if (fromX === toX) return `M${fromX} ${fromY}V${dotY(node.row)}`;
    const bend = fromY + ROW_HEIGHT * 0.85;
    return `M${fromX} ${fromY}C${fromX} ${fromY + ROW_HEIGHT * 0.5} ${toX} ${bend - ROW_HEIGHT * 0.45} ${toX} ${bend}V${dotY(node.row)}`;
  }

  protected timeText(ms: number): string {
    return (this.renderTime() ?? defaultRenderTime)(ms);
  }

  protected hasRewind(): boolean {
    // Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here.
    const emitter = this.onRewind as unknown as { listeners: unknown[] | null };
    return (emitter.listeners?.length ?? 0) > 0;
  }

  protected isRewindable(node: LayoutNode): boolean {
    return this.hasRewind() && !this.isCurrent(node);
  }

  protected rowLabel(node: LayoutNode): string {
    const status = this.statusOf(node);
    const current = this.isCurrent(node);
    const on = this.pathRows().has(node.row);
    return `${node.cp.title}${node.attempt ? `, attempt ${node.attempt}` : ""}${
      status === "done" ? "" : `, ${status}`
    }${current ? ", current" : on ? "" : ", left behind"}${
      this.isRewindable(node) ? " – press Enter to rewind here" : ""
    }`;
  }

  protected rowKeydown(event: KeyboardEvent, node: LayoutNode): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    this.rewind(node);
  }

  protected rewind(node: LayoutNode): void {
    if (!this.hasRewind() || this.isCurrent(node)) return;
    this.onRewind.emit(node.cp);
  }

  protected move(event: KeyboardEvent): void {
    const list = this.list()?.nativeElement;
    const nodes = this.nodes();
    const at = nodes.findIndex((node) => node.cp.id === this.activeId());
    let next = -1;
    if (event.key === "ArrowDown") next = at + 1;
    else if (event.key === "ArrowUp") next = at - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = nodes.length - 1;
    if (
      next < 0 ||
      next >= nodes.length ||
      (event.key !== "Home" && event.key !== "End" && at < 0)
    ) {
      return;
    }
    event.preventDefault();
    this.focusId.set(nodes[next]?.cp.id ?? null);
    list?.querySelectorAll<HTMLElement>(".ui-ackc__row")[next]?.focus();
  }
}
