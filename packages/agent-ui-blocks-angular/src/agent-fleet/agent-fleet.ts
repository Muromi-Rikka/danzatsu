import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  Injectable,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Popover, PopoverContent } from "@ui-sdk/angular/popover";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import { cssText } from "../lib/css";
import { PoolMark, SparkIcon, StatusGlyph } from "./agent-fleet-icons";
import "@danzatsu/agent-ui-core/css/agent-fleet/agent-fleet.css";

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
  /** A template, or the brand name of a `PoolMark` to draw in the avatar. */
  avatar?: TemplateRef<unknown> | string;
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

function hasListeners(value: unknown): boolean {
  if (typeof value !== "object" || value === null || !("listeners" in value)) return false;
  const listeners = (value as { listeners: unknown[] | null }).listeners;
  return Array.isArray(listeners) && listeners.length > 0;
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

@Injectable()
class PoolNodes {
  readonly mains = new Map<string, HTMLButtonElement>();
  readonly subs = new Map<string, HTMLDivElement>();
  branch?: HTMLDivElement;
}

@Directive({ selector: "button[dzFleetMain]" })
export class PoolMainNode {
  readonly address = input.required<string>({ alias: "dzFleetMain" });
  private readonly element = inject<ElementRef<HTMLButtonElement>>(ElementRef);
  private readonly nodes = inject(PoolNodes);

  constructor() {
    effect((onCleanup) => {
      const id = this.address();
      const node = this.element.nativeElement;
      this.nodes.mains.set(id, node);
      onCleanup(() => {
        if (this.nodes.mains.get(id) === node) this.nodes.mains.delete(id);
      });
    });
  }
}

@Directive({ selector: "[dzFleetSub]" })
export class PoolSubNode {
  readonly address = input.required<string>({ alias: "dzFleetSub" });
  private readonly element = inject<ElementRef<HTMLDivElement>>(ElementRef);
  private readonly nodes = inject(PoolNodes);

  constructor() {
    effect((onCleanup) => {
      const id = this.address();
      const node = this.element.nativeElement;
      this.nodes.subs.set(id, node);
      onCleanup(() => {
        if (this.nodes.subs.get(id) === node) this.nodes.subs.delete(id);
      });
    });
  }
}

@Directive({ selector: "[dzFleetBranch]" })
export class PoolBranchNode {
  private readonly element = inject<ElementRef<HTMLDivElement>>(ElementRef);
  private readonly nodes = inject(PoolNodes);

  constructor() {
    const node = this.element.nativeElement;
    this.nodes.branch = node;
    inject(DestroyRef).onDestroy(() => {
      if (this.nodes.branch === node) this.nodes.branch = undefined;
    });
  }
}

const HOST = ":where(:host) { display: contents; }";

@Component({
  selector: "dz-agent-fleet",
  imports: [
    NgTemplateOutlet,
    Popover,
    PopoverContent,
    PoolMark,
    SparkIcon,
    StatusGlyph,
    PoolMainNode,
    PoolSubNode,
    PoolBranchNode,
  ],
  providers: [PoolNodes],
  styles: [HOST],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.data-wide]="wide() ? '' : null"
      [attr.style]="rootStyle()"
    >
      <header class="ui-agfc__bar">
        <span class="ui-agfc__spark"><dz-fleet-spark /></span>
        <span class="ui-agfc__title" dir="auto" [attr.title]="title()">{{ title() }}</span>
        <span class="ui-agfc__sum" aria-live="polite">
          <span>
            {{ agents().length === 1 ? "1 agent" : fmtCount(agents().length) + " agents"
            }}{{ subtitle() }}
          </span>
          @if (totals().running > 0) {
            <span>{{ fmtCount(totals().running) }} running</span>
          }
          @if (totals().needs > 0) {
            <span>{{ fmtCount(totals().needs) }} needs you</span>
          }
          <span class="ui-agfc__sum-cost">
            <span class="ui-agfc__amount" [attr.data-live]="live() ? '' : null">
              {{ renderCost()(totals().cost) }}
            </span>
          </span>
        </span>
      </header>

      <div #body class="ui-agfc__body" [attr.data-pop]="windowId() ? '' : null">
        <svg
          class="ui-agfc__links"
          [attr.width]="geometry().w"
          [attr.height]="geometry().h"
          aria-hidden="true"
        >
          @if (geometry().key === committedId()) {
            @for (link of geometry().links; track link.id) {
              <path
                [attr.d]="link.d"
                [attr.pathLength]="1"
                class="ui-agfc__link"
                [attr.data-muted]="link.muted ? '' : null"
                [attr.data-leaving]="leaving() ? '' : null"
                [attr.style]="linkStyle(link)"
              ></path>
            }
          }
        </svg>

        <div class="ui-agfc__list" [attr.data-picked]="wantedOpen() ? '' : null">
          @if (agents().length === 0) {
            <p class="ui-agfc__none">No agents at work</p>
          }
          @for (agent of agents(); track agent.id; let index = $index) {
            <button
              type="button"
              class="ui-agfc__main"
              dzFleetMain
              [dzFleetMain]="agent.id"
              [attr.data-status]="agent.status"
              [attr.data-faded]="fadedOf(agent.id)"
              [attr.data-open]="agent.id === wantedOpen() ? '' : null"
              [attr.aria-expanded]="agent.id === wantedOpen()"
              [attr.aria-controls]="agent.id === committedId() ? treeId : null"
              [attr.tabindex]="agent.id === tabStop() ? 0 : -1"
              (click)="toggleOpen(agent.id)"
              (keydown)="moveFocus($event, index)"
              (focus)="focusedId.set(agent.id)"
            >
              <ng-container *ngTemplateOutlet="cardHead; context: { $implicit: agent }" />
              <span class="ui-agfc__task" [attr.title]="agent.task">
                <ng-container
                  *ngTemplateOutlet="tools; context: { $implicit: agent.tools ?? [] }"
                />
                <span class="ui-agfc__task-text" dir="auto">{{ agent.task }}</span>
              </span>
              <span class="ui-agfc__foot">
                @if (phraseOf(agent); as phrase) {
                  <span class="ui-agfc__say" [attr.data-kind]="phrase.kind ?? null">
                    @if (childrenOf(agent).length > 0) {
                      <svg
                        class="ui-agfc__ring"
                        width="10"
                        height="10"
                        viewBox="0 0 12 12"
                        aria-hidden="true"
                      >
                        <circle cx="6" cy="6" r="5.25" class="ui-agfc__ring-edge"></circle>
                        <circle
                          cx="6"
                          cy="6"
                          r="1.75"
                          [attr.pathLength]="1"
                          class="ui-agfc__ring-pie"
                          [attr.style]="'stroke-dashoffset: ' + ringOffset(agent)"
                        ></circle>
                      </svg>
                    }
                    <span class="ui-agfc__say-text">{{ phrase.text }}</span>
                  </span>
                }
                <ng-container *ngTemplateOutlet="cost; context: { $implicit: agent }" />
              </span>
            </button>
            @if (!wide() && agent.id === committedId() && committed(); as boss) {
              <ng-container *ngTemplateOutlet="branch; context: { $implicit: boss }" />
            }
          }
        </div>

        @if (wide()) {
          <div class="ui-agfc__side">
            @if (committed(); as boss) {
              <ng-container *ngTemplateOutlet="branch; context: { $implicit: boss }" />
            }
          </div>
        }

        <svg
          class="ui-agfc__links ui-agfc__dots"
          [attr.width]="geometry().w"
          [attr.height]="geometry().h"
          aria-hidden="true"
        >
          @if (geometry().key === committedId()) {
            @for (dot of geometry().dots; track dot.id) {
              <circle
                [attr.cx]="dot.at[0]"
                [attr.cy]="dot.at[1]"
                [attr.r]="3.25"
                class="ui-agfc__dot"
                [attr.data-muted]="dot.muted ? '' : null"
                [attr.data-leaving]="leaving() ? '' : null"
                [attr.style]="dotStyle()"
              ></circle>
            }
          }
        </svg>
      </div>
    </div>

    <ng-template #cardHead let-agent>
      <span class="ui-agfc__top">
        <span class="ui-agfc__avatar" [attr.data-logo]="agent.avatar ? '' : null">
          @if (agent.avatar) {
            @if (asTemplate(agent.avatar); as tpl) {
              <ng-container *ngTemplateOutlet="tpl" />
            } @else {
              <svg dzPoolMark [dzPoolMark]="asName(agent.avatar)"></svg>
            }
          } @else {
            {{ initialsOf(agent.name) }}
          }
        </span>
        <span class="ui-agfc__who">
          <span class="ui-agfc__name" dir="auto" [attr.title]="agent.name">{{ agent.name }}</span>
          @if (agent.model) {
            <span class="ui-agfc__model" [attr.title]="agent.model">{{ agent.model }}</span>
          }
        </span>
        <span class="ui-agfc__status" [attr.data-status]="agent.status">
          <dz-fleet-status [status]="agent.status" />
          {{ statusLabel(agent.status) }}
        </span>
      </span>
    </ng-template>

    <ng-template #tools let-tools>
      @if (tools.length > 0) {
        <span class="ui-agfc__tools" aria-hidden="true">
          @for (tool of shownTools(tools); track $index) {
            <span class="ui-agfc__tool">
              <svg dzPoolMark [dzPoolMark]="tool"></svg>
            </span>
          }
          @if (overflowTools(tools); as more) {
            <span class="ui-agfc__tool ui-agfc__tool--more">{{ "+" + more }}</span>
          }
        </span>
      }
    </ng-template>

    <ng-template #cost let-agent>
      <span
        class="ui-agfc__cost"
        [attr.title]="childrenOf(agent).length > 0 ? 'With its sub-agents' : null"
      >
        <span class="ui-agfc__amount" [attr.data-live]="costLive(agent) ? '' : null">
          {{ renderCost()(branchCost(agent)) }}
        </span>
        @if (agent.started !== undefined) {
          <span class="ui-agfc__time">
            {{ " · " + fmtDuration((untilOf(agent) ?? clock()) - agent.started) }}
          </span>
        }
      </span>
    </ng-template>

    <ng-template #subCard let-agent>
      <div
        class="ui-agfc__sub"
        dzFleetSub
        [dzFleetSub]="agent.id"
        uiPopover
        [open]="windowOpen(agent)"
        (openChange)="windowChange($event, agent)"
        [attr.data-status]="agent.status"
        [attr.data-faded]="fadedOf(agent.id)"
        [attr.data-leaving]="leaving() ? '' : null"
        [attr.data-popped]="windowOpen(agent) ? '' : null"
        [attr.data-clickable]="clickable(agent) ? '' : null"
        [attr.tabindex]="clickable(agent) ? 0 : null"
        [attr.aria-haspopup]="hasWindow(agent) ? 'dialog' : null"
        [attr.aria-expanded]="hasWindow(agent) ? windowOpen(agent) : null"
        [attr.style]="cardStyle(agent)"
        (click)="clickable(agent) && toggle(agent, false)"
        (keydown)="onCardKey($event, agent)"
      >
        <ng-container *ngTemplateOutlet="cardHead; context: { $implicit: agent }" />
        <span class="ui-agfc__task" [attr.title]="agent.task">
          <ng-container *ngTemplateOutlet="tools; context: { $implicit: agent.tools ?? [] }" />
          <span class="ui-agfc__task-text" dir="auto">{{ agent.task }}</span>
        </span>
        <div class="ui-agfc__meta">
          <ng-container *ngTemplateOutlet="cost; context: { $implicit: agent }" />
          @if (canResolve(agent)) {
            <button
              type="button"
              class="ui-agfc__review"
              tabindex="-1"
              aria-hidden="true"
              (click)="review(agent, $event)"
            >
              {{ agent.status === "waiting" ? "Answer" : "Resolve" }}
            </button>
          } @else if (agent.steps?.length) {
            <span class="ui-agfc__count">
              {{ agent.steps!.length === 1 ? "1 task" : fmtCount(agent.steps!.length) + " tasks" }}
            </span>
          }
        </div>

        @if (windowOpen(agent)) {
          <div
            *uiPopoverContent="{
              inline: true,
              initialFocus: keyboardOpen() ? 'auto' : 'none',
              finalFocus: finalFocusFor(agent),
            }"
            class="ui-agfc__pop"
            role="dialog"
            [attr.aria-label]="
              canResolve(agent)
                ? agent.name + ': ' + statusLabel(agent.status)
                : 'Tasks of ' + agent.name
            "
            (click)="$event.stopPropagation()"
          >
            @if (canResolve(agent)) {
              <div class="ui-agfc__ask">
                <span class="ui-agfc__ask-label">
                  {{ agent.status === "waiting" ? "Needs your answer" : "Failed" }}
                </span>
                <p class="ui-agfc__ask-text" dir="auto">{{ askText(agent) }}</p>
                <span class="ui-agfc__ask-actions">
                  <button
                    type="button"
                    class="ui-agfc__btn"
                    (click)="resolve(agent, agent.status === 'waiting' ? 'reject' : 'dismiss')"
                  >
                    {{ agent.status === "waiting" ? "Reject" : "Dismiss" }}
                  </button>
                  <button
                    type="button"
                    class="ui-agfc__btn ui-agfc__btn--primary"
                    (click)="resolve(agent, agent.status === 'waiting' ? 'approve' : 'retry')"
                  >
                    {{ agent.status === "waiting" ? "Approve" : "Retry" }}
                  </button>
                </span>
              </div>
            }
            @if (agent.steps?.length) {
              <div class="ui-agfc__pop-head">
                <span>Tasks</span>
                <span>{{ doneText(agent) }}</span>
              </div>
              <ol class="ui-agfc__steps">
                @for (step of agent.steps; track $index) {
                  <li
                    class="ui-agfc__step"
                    [attr.data-status]="step.status ?? 'done'"
                    [attr.style]="stepStyle($index)"
                  >
                    @if (step.tool) {
                      <span class="ui-agfc__tool" aria-hidden="true">
                        <svg dzPoolMark [dzPoolMark]="step.tool"></svg>
                      </span>
                    }
                    <span class="ui-agfc__step-title" dir="auto" [attr.title]="step.title">
                      {{ step.title }}
                    </span>
                    <span class="ui-agfc__step-end">
                      @switch (stepStatus(step)) {
                        @case ("done") {
                          <span class="ui-agfc__sr">Done, </span>
                          {{ step.took === undefined ? "Done" : fmtDuration(step.took) }}
                        }
                        @case ("running") {
                          <span class="ui-agfc__amount" data-live="">Running</span>
                        }
                        @case ("stopped") {
                          Skipped
                        }
                        @default {
                          {{ stepLabel(stepStatus(step)) }}
                        }
                      }
                    </span>
                  </li>
                }
              </ol>
            }
          </div>
        }
      </div>
    </ng-template>

    <ng-template #hang let-agent>
      <div
        class="ui-agfc__hang"
        role="treeitem"
        [attr.aria-expanded]="childrenOf(agent).length > 0 ? true : null"
        [attr.aria-label]="agent.name + ': ' + statusLabel(agent.status)"
      >
        <ng-container *ngTemplateOutlet="subCard; context: { $implicit: agent }" />
        @if (childrenOf(agent).length > 0) {
          <div class="ui-agfc__below" role="group">
            @for (kid of childrenOf(agent); track kid.id) {
              <ng-container *ngTemplateOutlet="hang; context: { $implicit: kid }" />
            }
          </div>
        }
      </div>
    </ng-template>

    <ng-template #branch let-agent>
      <div
        class="ui-agfc__branch"
        dzFleetBranch
        [attr.id]="treeId"
        role="tree"
        [attr.aria-label]="'Sub-agents of ' + agent.name"
        [attr.data-leaving]="leaving() ? '' : null"
        [attr.style]="branchStyle()"
        (animationend)="onBranchAnimationEnd($event)"
      >
        <div class="ui-agfc__branch-in">
          @if (childrenOf(agent).length > 0) {
            @for (kid of childrenOf(agent); track kid.id) {
              <ng-container *ngTemplateOutlet="hang; context: { $implicit: kid }" />
            }
          } @else {
            <p class="ui-agfc__empty">No sub-agents yet</p>
          }
        </div>
      </div>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentFleet {
  private static poolId = 0;
  private readonly uid = `dz-agfc-${AgentFleet.poolId++}`;
  protected readonly treeId = `${this.uid}-tree`;
  private readonly nodes = inject(PoolNodes);
  private readonly destroyRef = inject(DestroyRef);

  readonly agents = input.required<readonly PoolAgent[]>();
  readonly open = input<string | null>();
  readonly defaultOpen = input<string | null>();
  readonly onOpenChange = output<string | null>();
  readonly onResolve = output<{ agent: PoolAgent; action: PoolResolveAction }>();
  readonly onSelect = output<PoolAgent>();
  readonly now = input<number>();
  readonly renderCost = input<(amount: number) => string>(costText);
  readonly title = input("Agents");
  readonly highlight = input<string>();
  readonly className = input("");

  protected readonly fmtCount = formatCount;
  protected readonly fmtDuration = formatDuration;

  private readonly openState = useChange<string | null>(
    () => this.open(),
    () => (this.defaultOpen() === undefined ? (this.agents()[0]?.id ?? null) : this.defaultOpen()!),
    (next) => this.onOpenChange.emit(next),
  );

  protected readonly highlightPath = computed<readonly string[] | null>(() => {
    const id = this.highlight();
    if (!id) return null;
    for (const agent of this.agents()) {
      const found = pathTo(agent, id, []);
      if (found) return found;
    }
    return null;
  });

  protected readonly highlightRoot = computed<PoolAgent | undefined>(() => {
    const id = this.highlight();
    if (!id) return undefined;
    return this.agents().find((agent) => pathTo(agent, id, []) !== null);
  });

  protected readonly wantedOpen = computed<string | null>(
    () => this.highlightRoot()?.id ?? this.openState.value(),
  );

  private readonly committedRaw = signal<string | null>(null);
  private seeded = false;
  protected readonly committedId = computed<string | null>(() =>
    this.seeded ? this.committedRaw() : this.wantedOpen(),
  );
  protected readonly committed = computed<PoolAgent | null>(
    () => this.agents().find((agent) => agent.id === this.committedId()) ?? null,
  );
  protected readonly cards = computed<readonly PoolAgent[]>(() => {
    const boss = this.committed();
    return boss ? descendantsOf(boss) : [];
  });
  protected readonly exit = computed(() => exitMs(this.cards().length));
  // Value key: the demo rebuilds agents each tick; tracking cards() identity would
  // restart the exit timer every tick and the tree would never swap.
  private readonly leaveKey = computed(
    () =>
      `${this.wantedOpen()}\u0000${this.committedId()}\u0000${this.cards().length}\u0000${this.exit()}`,
  );

  protected readonly leaving = signal(false);
  protected readonly windowId = signal<string | null>(null);
  protected readonly keyboardOpen = signal(false);
  protected readonly focusedId = signal<string | null>(null);
  protected readonly wide = signal(true);
  protected readonly geometry = signal<Geometry>(NO_GEOMETRY);
  private readonly delayBook = signal<DelayBook>({ key: null, values: new Map(), settled: false });

  protected readonly depth = computed(() => Math.max(1, ...this.agents().map(maxDepthOf)));
  protected readonly totals = computed(() => {
    const totals = { running: 0, needs: 0, subs: 0, cost: 0 };
    for (const agent of this.agents()) {
      for (const node of flattenOf(agent)) {
        if (node.status === "running") totals.running += 1;
        if (node.status === "waiting") totals.needs += 1;
      }
      totals.cost += branchCost(agent);
      totals.subs += descendantsOf(agent).length;
    }
    return totals;
  });
  protected readonly live = computed(() => this.totals().running > 0);
  private readonly clock = useNow(
    () => this.live(),
    () => this.now(),
  );

  protected readonly cardIndex = computed(
    () => new Map(this.cards().map((card, index) => [card.id, index])),
  );
  protected readonly tabStop = computed<string | null>(() => {
    const focused = this.focusedId();
    if (focused !== null && this.agents().some((agent) => agent.id === focused)) return focused;
    const wanted = this.wantedOpen();
    if (wanted !== null && this.agents().some((agent) => agent.id === wanted)) return wanted;
    return this.agents()[0]?.id ?? null;
  });
  protected readonly subtitle = computed(() => {
    const subs = this.totals().subs;
    if (subs <= 0) return "";
    return subs === 1 ? " / 1 sub-agent" : ` / ${formatCount(subs)} sub-agents`;
  });
  protected readonly rootClass = computed(() => cn("ui-agfc", this.className()));
  protected readonly rootStyle = computed(() => cssText({ "--ui-agfc-depth": this.depth() }));

  private readonly rootRef = viewChild<ElementRef<HTMLDivElement>>("root");
  private readonly bodyRef = viewChild<ElementRef<HTMLDivElement>>("body");

  private signature = "";
  private frame = 0;
  private settleUntil = 0;

  constructor() {
    effect((onCleanup) => {
      this.leaveKey();
      untracked(() => {
        const wanted = this.wantedOpen();
        if (!this.seeded) {
          this.seeded = true;
          this.committedRaw.set(wanted);
          return;
        }
        if (wanted === this.committedId()) {
          this.leaving.set(false);
          return;
        }
        const cards = this.cards();
        if (cards.length === 0 || prefersReduced()) {
          this.committedRaw.set(wanted);
          this.leaving.set(false);
          return;
        }
        const exit = this.exit();
        this.leaving.set(true);
        const timer = window.setTimeout(() => {
          this.committedRaw.set(wanted);
          this.leaving.set(false);
        }, exit + 40);
        onCleanup(() => window.clearTimeout(timer));
      });
    });

    effect(() => {
      const wanted = this.wantedOpen();
      const committed = this.committedId();
      if (wanted === null && committed === null) return;
      untracked(() => {
        this.windowId.set(null);
        this.keyboardOpen.set(false);
      });
    });

    effect(() => {
      const committedId = this.committedId();
      const agents = this.agents();
      untracked(() => this.recordDelays(agents, committedId));
    });

    afterRenderEffect(() => {
      this.committedId();
      this.wide();
      this.leaving();
      this.windowId();
      this.measure();
    });

    afterNextRender(() => {
      const element = this.rootRef()?.nativeElement;
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(element);
      const body = this.bodyRef()?.nativeElement;
      if (body) observer.observe(body);
      this.destroyRef.onDestroy(() => {
        observer.disconnect();
        if (this.frame) cancelAnimationFrame(this.frame);
      });
    });
  }

  protected fadedOf(id: string): string | undefined {
    const root = this.highlightRoot();
    return root && !this.highlightPath()?.includes(id) ? "" : undefined;
  }

  protected statusLabel(status: PoolStatus): string {
    return STATUS_LABEL[status];
  }

  protected stepStatus(step: PoolStep): PoolStepStatus {
    return step.status ?? "done";
  }

  protected stepLabel(status: PoolStepStatus): string {
    return STEP_LABEL[status];
  }

  protected childrenOf(agent: PoolAgent): readonly PoolAgent[] {
    return childrenOf(agent);
  }

  protected phraseOf(agent: PoolAgent): Phrase {
    return phraseOf(agent);
  }

  protected branchCost(agent: PoolAgent): number {
    return branchCost(agent);
  }

  protected shownTools(tools: readonly string[]): readonly string[] {
    return tools.length > 4 ? tools.slice(0, 3) : tools;
  }

  protected overflowTools(tools: readonly string[]): number {
    return tools.length > 4 ? tools.length - 3 : 0;
  }

  protected initialsOf(name: string): string {
    return initialsOf(name);
  }

  protected asTemplate(avatar: TemplateRef<unknown> | string): TemplateRef<unknown> | null {
    return typeof avatar === "string" ? null : avatar;
  }

  protected asName(avatar: TemplateRef<unknown> | string): string {
    return typeof avatar === "string" ? avatar : "";
  }

  protected costLive(agent: PoolAgent): boolean {
    return flattenOf(agent).some((node) => node.status === "running");
  }

  protected untilOf(agent: PoolAgent): number | undefined {
    return (
      agent.ended ??
      (agent.status === "running" || agent.status === "waiting" ? undefined : agent.started)
    );
  }

  protected ringOffset(agent: PoolAgent): number {
    return Math.max(0, 1 - shareOf(agent));
  }

  protected linkStyle(link: Link): string {
    const delay = this.leaving() ? this.leavingDelayOf(link.id) : this.enteringDelayOf(link.id);
    return `animation-delay: ${delay}ms;`;
  }

  protected cardStyle(agent: PoolAgent): string {
    const delay = this.leaving()
      ? this.leavingDelayOf(agent.id)
      : this.enteringDelayOf(agent.id) + CARD_DELAY;
    return `animation-delay: ${delay}ms;`;
  }

  protected branchStyle(): string {
    return cssText({ "--ui-agfc-exit": `${this.exit()}ms` });
  }

  protected dotStyle(): string {
    return this.leaving() ? `animation-delay: ${this.exit() - EXIT_BASE}ms;` : "";
  }

  protected stepStyle(index: number): string {
    return `animation-delay: ${STEP_DELAY + Math.min(index, MAX_STAGGER) * STEP_STAGGER}ms;`;
  }

  protected askText(agent: PoolAgent): string {
    const waiting = agent.status === "waiting";
    return (
      (waiting ? agent.ask : agent.error) ??
      (waiting ? "It waits for your go-ahead." : "It stopped with an error.")
    );
  }

  protected doneText(agent: PoolAgent): string {
    const steps = agent.steps ?? [];
    const done = steps.filter((step) => (step.status ?? "done") === "done").length;
    return `${formatCount(done)}/${formatCount(steps.length)} done`;
  }

  protected canResolve(agent: PoolAgent): boolean {
    return (
      hasListeners(this.onResolve) && (agent.status === "waiting" || agent.status === "failed")
    );
  }

  protected hasWindow(agent: PoolAgent): boolean {
    return (agent.steps?.length ?? 0) > 0 || this.canResolve(agent);
  }

  protected clickable(agent: PoolAgent): boolean {
    return !this.leaving() && (hasListeners(this.onSelect) || this.hasWindow(agent));
  }

  protected windowOpen(agent: PoolAgent): boolean {
    return !this.leaving() && this.windowId() === agent.id;
  }

  protected toggle(agent: PoolAgent, keyboard: boolean): void {
    this.onSelect.emit(agent);
    if (this.hasWindow(agent)) this.openWindow(agent, keyboard);
  }

  protected onCardKey(event: KeyboardEvent, agent: PoolAgent): void {
    if (!this.clickable(agent) || event.target !== event.currentTarget) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.toggle(agent, true);
  }

  protected review(agent: PoolAgent, event: Event): void {
    event.stopPropagation();
    this.openWindow(agent, false, true);
  }

  protected resolve(agent: PoolAgent, action: PoolResolveAction): void {
    this.onResolve.emit({ agent, action });
  }

  protected openWindow(agent: PoolAgent, keyboard: boolean, force = false): void {
    this.keyboardOpen.set(keyboard);
    this.windowId.update((current) => (force ? agent.id : current === agent.id ? null : agent.id));
  }

  protected windowChange(open: boolean, agent: PoolAgent): void {
    if (!open) this.openWindow(agent, false);
  }

  protected toggleOpen(id: string): void {
    this.windowId.set(null);
    this.openState.set(this.wantedOpen() === id ? null : id);
  }

  protected moveFocus(event: KeyboardEvent, index: number): void {
    const step =
      event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowUp"
          ? -1
          : event.key === "Home"
            ? -index
            : event.key === "End"
              ? this.agents().length - 1 - index
              : 0;
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const target = this.agents()[index + step];
    if (!target || step === 0) return;
    event.preventDefault();
    this.nodes.mains.get(target.id)?.focus();
  }

  protected onBranchAnimationEnd(event: AnimationEvent): void {
    if (event.target === event.currentTarget && !this.leaving()) {
      (event.currentTarget as HTMLElement).dataset.settled = "";
    }
  }

  protected finalFocusFor(agent: PoolAgent): () => HTMLElement | null {
    return () => this.nodes.subs.get(agent.id) ?? null;
  }

  private enteringDelayOf(id: string): number {
    const book = this.delayBook();
    const index = this.cardIndex().get(id) ?? 0;
    if (book.key !== this.committedId()) return Math.min(index, MAX_STAGGER) * STAGGER_MS;
    const known = book.values.get(id);
    if (known !== undefined) return known;
    return book.settled ? 0 : Math.min(index, MAX_STAGGER) * STAGGER_MS;
  }

  private leavingDelayOf(id: string): number {
    return (
      Math.min(this.cards().length - 1 - (this.cardIndex().get(id) ?? 0), MAX_STAGGER) * STAGGER_MS
    );
  }

  private recordDelays(agents: readonly PoolAgent[], committedId: string | null): void {
    const boss = agents.find((agent) => agent.id === committedId);
    const ids = boss ? descendantsOf(boss).map((agent) => agent.id) : [];
    const previous = this.delayBook();
    if (previous.key !== committedId) {
      const values = new Map<string, number>();
      ids.forEach((id, index) => values.set(id, Math.min(index, MAX_STAGGER) * STAGGER_MS));
      this.delayBook.set({ key: committedId, values, settled: true });
      return;
    }
    const missing = ids.filter((id) => !previous.values.has(id));
    if (missing.length === 0) {
      if (!previous.settled) this.delayBook.set({ ...previous, settled: true });
      return;
    }
    const values = new Map(previous.values);
    for (const id of missing) values.set(id, 0);
    this.delayBook.set({ key: previous.key, values, settled: true });
  }

  private kick(duration: number): void {
    this.settleUntil = Math.max(this.settleUntil, performance.now() + duration);
    if (this.frame) return;
    const loop = () => {
      this.measure();
      this.frame = performance.now() < this.settleUntil ? requestAnimationFrame(loop) : 0;
    };
    this.frame = requestAnimationFrame(loop);
  }

  private measure(): void {
    const body = this.bodyRef()?.nativeElement;
    const root = this.rootRef()?.nativeElement;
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

    const style = getComputedStyle(root);
    const px = (name: string, fallback: number) => {
      const value = Number.parseFloat(style.getPropertyValue(name));
      return Number.isFinite(value) ? value : fallback;
    };
    const threshold =
      px("--ui-agfc-main-w", MAIN_W) +
      px("--ui-agfc-gap", GAP) +
      px("--ui-agfc-card-w", CARD_W) +
      px("--ui-agfc-indent", INDENT) * (this.depth() - 1);
    const isWide = root.offsetWidth >= threshold;
    this.wide.set(isWide);

    const agent = this.committed();
    const links: Link[] = [];
    const dots: Dot[] = [];

    if (agent) {
      const main = this.nodes.mains.get(agent.id);
      const branch = this.nodes.branch;
      if (isWide && main && branch) {
        const center = main.offsetTop + main.offsetHeight / 2 - branch.offsetHeight / 2;
        const top = Math.round(
          Math.max(0, Math.min(center, body.offsetHeight - branch.offsetHeight)),
        );
        if (branch.style.marginTop !== `${top}px`) {
          const animate = branch.style.marginTop !== "" && !prefersReduced();
          branch.style.transition = animate ? `margin-top ${CENTER_MS}ms ${EASE}` : "none";
          branch.style.marginTop = `${top}px`;
          if (animate) this.kick(460);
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
          const kidElement = this.nodes.subs.get(kid.id);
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

    const measured: Geometry = {
      key: this.committedId(),
      links,
      dots,
      w: body.offsetWidth,
      h: body.offsetHeight,
    };
    const next = JSON.stringify(measured);
    if (next !== this.signature) {
      this.signature = next;
      this.geometry.set(measured);
    }
  }
}
