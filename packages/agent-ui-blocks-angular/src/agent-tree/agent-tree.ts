import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import type { Signal } from "@angular/core";
import { Popover as UiPopover, PopoverContent as UiPopoverContent } from "@ui-sdk/angular/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/agent-tree/agent-tree.css";

export type TreeAgentStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";

export interface TreeAgent {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: TemplateRef<unknown> | null;
  tools?: readonly (TemplateRef<unknown> | null)[];
  status: TreeAgentStatus;
  ask?: string;
  error?: string;
  cost?: number;
  started?: number;
  ended?: number;
  extra?: TemplateRef<unknown> | null;
  children?: readonly TreeAgent[];
}

export type TreeResolveAction = "approve" | "reject" | "retry" | "dismiss";

export interface AgentTreeProps {
  root: TreeAgent;
  companion?: TreeAgent;
  top?: TemplateRef<unknown> | null;
  collapsed?: readonly string[];
  defaultCollapsed?: readonly string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  onSelect?: (agent: TreeAgent) => void;
  selected?: string;
  onResolve?: (agent: TreeAgent, action: TreeResolveAction) => void;
  now?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const STATUS_LABEL: Record<TreeAgentStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
  stopped: "Stopped",
};

const LEAVE_MS = 280;
const MOVE_MS = 420;
const STAGGER_MS = 60;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

type DrawerKind = "waiting" | "failed";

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

interface DisplayNode {
  agent: TreeAgent;
  kids: DisplayNode[];
  leaving?: number;
}

interface LeavingEntry {
  shown: DisplayNode;
  parent: string;
  index: number;
}

interface Edge {
  id: string;
  d: string;
  dot: [number, number];
  muted: boolean;
  leaving?: number;
  enter: number;
  dashed?: boolean;
}

interface Dot {
  key: string;
  x: number;
  y: number;
  muted: boolean;
  leaving?: number;
}

interface Metrics {
  w: number;
  card: number;
  indent: number;
}

function buildDisplay(agent: TreeAgent, folded: readonly string[]): DisplayNode {
  const isFolded = folded.includes(agent.id);
  const kids = isFolded ? [] : (agent.children ?? []).map((child) => buildDisplay(child, folded));
  return { agent, kids };
}

function flattenDisplay(node: DisplayNode, out: DisplayNode[] = []): DisplayNode[] {
  out.push(node);
  for (const child of node.kids) flattenDisplay(child, out);
  return out;
}

function maxDepth(node: DisplayNode): number {
  let depth = 0;
  for (const child of node.kids) depth = Math.max(depth, maxDepth(child) + 1);
  return depth;
}

function collectAgents(agent: TreeAgent, out: TreeAgent[] = []): TreeAgent[] {
  out.push(agent);
  for (const child of agent.children ?? []) collectAgents(child, out);
  return out;
}

function descendantsOf(agent: TreeAgent, out: TreeAgent[] = []): TreeAgent[] {
  out.push(agent);
  for (const child of agent.children ?? []) descendantsOf(child, out);
  return out;
}

function branchCost(agent: TreeAgent): number {
  let total = agent.cost ?? 0;
  for (const child of agent.children ?? []) total += branchCost(child);
  return total;
}

function hasRunning(agent: TreeAgent): boolean {
  if (agent.status === "running") return true;
  return (agent.children ?? []).some((child) => hasRunning(child));
}

/** Insert fading cards back into their old slot while they animate out. */
function insertLeaving(root: DisplayNode, entries: LeavingEntry[]): DisplayNode {
  if (entries.length === 0) return root;
  const visible = new Set(flattenDisplay(root).map((node) => node.agent.id));
  const pending = entries.filter((entry) => !visible.has(entry.shown.agent.id));
  if (pending.length === 0) return root;
  const place = (node: DisplayNode): DisplayNode => {
    const kids = node.kids.map((child) => place(child));
    const mine = pending
      .filter((entry) => entry.parent === node.agent.id)
      .slice()
      .sort((a, b) => a.index - b.index);
    for (const entry of mine) {
      kids.splice(Math.min(entry.index, kids.length), 0, entry.shown);
    }
    return { ...node, kids };
  };
  return place(root);
}

function shift(node: DisplayNode, delays: Map<string, number>): DisplayNode {
  return {
    ...node,
    leaving: node.leaving ?? delays.get(node.agent.id) ?? 0,
    kids: node.kids.map((child) => shift(child, delays)),
  };
}

function offsetTo(element: HTMLElement, container: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let current: HTMLElement | null = element;
  while (current && current !== container) {
    x += current.offsetLeft;
    y += current.offsetTop;
    current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null;
  }
  return { x, y };
}

function prefersReduced(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const NO_COLLAPSED: readonly string[] = [];

class TreeRegistry {
  readonly nodes = new Map<string, HTMLElement>();
  readonly extras = new Set<HTMLElement>();
}

@Directive({ selector: "[dzTreeNode]" })
class TreeNodeRef {
  readonly dzTreeNode = input.required<string>();
  private readonly registry = inject(TreeRegistry);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    effect((onCleanup) => {
      const id = this.dzTreeNode();
      const element = this.el.nativeElement;
      this.registry.nodes.set(id, element);
      onCleanup(() => {
        if (this.registry.nodes.get(id) === element) this.registry.nodes.delete(id);
      });
    });
  }
}

@Directive({ selector: "[dzTreeExtra]" })
class TreeExtraRef {
  constructor() {
    const registry = inject(TreeRegistry);
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    registry.extras.add(element);
    inject(DestroyRef).onDestroy(() => registry.extras.delete(element));
  }
}

@Component({
  selector: "dz-agent-tree",
  imports: [NgTemplateOutlet, UiPopover, UiPopoverContent, TreeNodeRef, TreeExtraRef],
  providers: [TreeRegistry],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ng-template #card let-node let-depth="depth" let-aside="aside">
      @let agent = node.agent;
      @let isLeaving = node.leaving !== undefined;
      @let isFolded = folded().includes(agent.id);
      <div
        class="ui-agtc__node"
        [dzTreeNode]="agent.id"
        [attr.data-status]="agent.status"
        [attr.data-depth]="depth"
        [attr.data-leaving]="isLeaving ? '' : null"
        [attr.aria-hidden]="isLeaving ? 'true' : null"
        [attr.data-clickable]="onSelect() ? '' : null"
        [attr.data-kept]="retained()?.has(agent.id) ? '' : null"
        [attr.aria-current]="selected() === agent.id ? 'true' : null"
        [attr.tabindex]="clickable(node, aside) ? 0 : null"
        [attr.style]="animationStyle(delayOf(node, aside))"
        (click)="pickCard(node.agent)"
        (keydown)="cardKey($event, node.agent)"
      >
        <div class="ui-agtc__top">
          <span class="ui-agtc__avatar" [attr.data-logo]="agent.avatar ? '' : null">
            @if (agent.avatar) {
              <ng-container *ngTemplateOutlet="agent.avatar" />
            } @else {
              {{ initialsOf(agent.name) }}
            }
          </span>
          <span class="ui-agtc__who">
            <span class="ui-agtc__name" dir="auto" [attr.title]="agent.name">{{ agent.name }}</span>
            @if (agent.model) {
              <span class="ui-agtc__model" [attr.title]="agent.model">{{ agent.model }}</span>
            }
          </span>
          <span class="ui-agtc__status" [attr.data-status]="agent.status">
            @switch (agent.status) {
              @case ("running") {
                <svg
                  class="ui-agtc__spin"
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
              }
              @case ("done") {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M5 14L8.5 17.5L19 6.5"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2.4"
                  />
                </svg>
              }
              @case ("waiting") {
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
              }
              @case ("failed") {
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
                    stroke-width="2.2"
                  />
                  <path
                    d="M12 16.8V17"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-width="2.6"
                  />
                </svg>
              }
              @case ("stopped") {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect
                    x="6"
                    y="6"
                    width="12"
                    height="12"
                    rx="2.5"
                    stroke="currentColor"
                    stroke-width="2.2"
                  />
                </svg>
              }
              @default {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="3.5" fill="currentColor" />
                </svg>
              }
            }
            {{ statusLabel(agent.status) }}
          </span>
        </div>
        @if (agent.task || (agent.tools?.length ?? 0) > 0) {
          <p class="ui-agtc__task" dir="auto" [attr.title]="agent.task">
            @if ((agent.tools?.length ?? 0) > 0) {
              <span class="ui-agtc__tools" aria-hidden="true">
                @for (tool of shownTools(agent); track $index) {
                  <span class="ui-agtc__tool">
                    <ng-container *ngTemplateOutlet="tool" />
                  </span>
                }
                @if ((agent.tools?.length ?? 0) > 4) {
                  <span class="ui-agtc__tool ui-agtc__tool--more">
                    +{{ (agent.tools?.length ?? 0) - 3 }}
                  </span>
                }
              </span>
            }
            {{ agent.task }}
          </p>
        }
        @if (agent.extra) {
          <div class="ui-agtc__extra" (transitionend)="clearExtra($event)">
            <div class="ui-agtc__extra-in" dzTreeExtra>
              <ng-container *ngTemplateOutlet="agent.extra" />
            </div>
          </div>
        }
        <div class="ui-agtc__meta">
          <span
            class="ui-agtc__cost"
            [attr.title]="
              !aside && (agent.children?.length ?? 0) > 0
                ? 'This branch, with its sub-agents'
                : null
            "
          >
            <span class="ui-agtc__amount" [attr.data-live]="hasRunning(agent) ? '' : null">
              {{ renderCost()(aside ? (agent.cost ?? 0) : branchOf(agent)) }}
            </span>
            @if (agent.started) {
              <span class="ui-agtc__time">
                · {{ elapsedText(agent.started, untilOf(agent)) }}
              </span>
            }
          </span>
          @if (!aside && (agent.children?.length ?? 0) > 0) {
            <button
              type="button"
              class="ui-agtc__fold"
              [attr.aria-expanded]="!isFolded"
              [attr.aria-label]="foldLabel(agent)"
              [attr.tabindex]="isLeaving ? -1 : null"
              (click)="toggleFold($event, agent.id)"
            >
              {{
                isFolded ? "+" + (descendantsOf(agent).length - 1) : (agent.children?.length ?? 0)
              }}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                />
              </svg>
            </button>
          }
        </div>
      </div>
    </ng-template>

    <ng-template #hang let-node let-depth="depth">
      <div
        class="ui-agtc__hang"
        role="treeitem"
        [attr.aria-expanded]="
          (node.agent.children?.length ?? 0) > 0 ? !folded().includes(node.agent.id) : null
        "
        [attr.aria-label]="node.agent.name + ': ' + statusLabel(node.agent.status)"
        [attr.style]="depth === 1 ? columnStyle(node) : null"
      >
        <ng-container
          *ngTemplateOutlet="card; context: { $implicit: node, depth: depth, aside: false }"
        />
        @if (node.kids.length > 0) {
          <div class="ui-agtc__below" role="group">
            @for (child of node.kids; track child.agent.id) {
              <ng-container
                *ngTemplateOutlet="hang; context: { $implicit: child, depth: depth + 1 }"
              />
            }
          </div>
        }
      </div>
    </ng-template>

    <div
      [attr.class]="rootClass()"
      [attr.data-wide]="wide() ? '' : null"
      [attr.data-picking]="retained() ? '' : null"
    >
      <header class="ui-agtc__bar">
        <span class="ui-agtc__spark">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
              fill="currentColor"
            />
            <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
          </svg>
        </span>
        <span class="ui-agtc__title" dir="auto" [attr.title]="title()">{{ title() }}</span>
        <div
          uiPopover
          style="display: contents"
          [open]="drawer() !== null"
          (openChange)="onPopoverChange($event)"
        >
          <span class="ui-agtc__sum" aria-live="polite">
            <span>
              {{
                allAgents().length === 1 ? "1 agent" : formatCount(allAgents().length) + " agents"
              }}
            </span>
            @if (runningCount() > 0) {
              <span class="ui-agtc__sum-run">{{ formatCount(runningCount()) }} running</span>
            }
            @if (waitingCount() > 0) {
              <button
                type="button"
                class="ui-agtc__sum-btn"
                data-kind="waiting"
                [attr.aria-expanded]="drawer() === 'waiting'"
                aria-haspopup="dialog"
                (click)="toggleDrawer('waiting')"
              >
                <span class="ui-agtc__sum-wait">{{ formatCount(waitingCount()) }} needs you</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                  />
                </svg>
              </button>
            }
            @if (failedCount() > 0) {
              <button
                type="button"
                class="ui-agtc__sum-btn"
                data-kind="failed"
                [attr.aria-expanded]="drawer() === 'failed'"
                aria-haspopup="dialog"
                (click)="toggleDrawer('failed')"
              >
                <span class="ui-agtc__sum-fail">{{ formatCount(failedCount()) }} failed</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                  />
                </svg>
              </button>
            }
            <span class="ui-agtc__sum-cost">
              <span class="ui-agtc__amount" [attr.data-live]="runningCount() > 0 ? '' : null">
                {{ renderCost()(totalCost()) }}
              </span>
            </span>
          </span>
          @if (drawer(); as kind) {
            <div
              *uiPopoverContent="{ inline: true, initialFocus: '.ui-agtc__btn--primary' }"
              class="ui-agtc__pop"
              role="dialog"
              [attr.aria-label]="kind === 'waiting' ? 'Agents that need you' : 'Agents that failed'"
            >
              @for (agent of pending(); track agent.id) {
                <div class="ui-agtc__pop-item">
                  <span class="ui-agtc__pop-head">
                    <span class="ui-agtc__status" [attr.data-status]="agent.status">
                      @switch (agent.status) {
                        @case ("running") {
                          <svg
                            class="ui-agtc__spin"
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
                        }
                        @case ("done") {
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M5 14L8.5 17.5L19 6.5"
                              stroke="currentColor"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="2.4"
                            />
                          </svg>
                        }
                        @case ("waiting") {
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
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
                        }
                        @case ("failed") {
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M12 4.6 21.2 19.6H2.8L12 4.6Z"
                              stroke="currentColor"
                              stroke-width="2"
                              stroke-linejoin="round"
                            />
                            <path
                              d="M12 10v3.4"
                              stroke="currentColor"
                              stroke-width="2"
                              stroke-linecap="round"
                            />
                            <circle cx="12" cy="16.6" r="1" fill="currentColor" />
                          </svg>
                        }
                        @case ("queued") {
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <circle
                              cx="12"
                              cy="12"
                              r="9"
                              stroke="currentColor"
                              stroke-width="2"
                              stroke-dasharray="3 3.2"
                            />
                          </svg>
                        }
                        @default {
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <rect
                              x="4"
                              y="4"
                              width="16"
                              height="16"
                              rx="3"
                              stroke="currentColor"
                              stroke-width="2"
                            />
                          </svg>
                        }
                      }
                    </span>
                    <span class="ui-agtc__pop-name" dir="auto">{{ agent.name }}</span>
                    <span class="ui-agtc__pop-task" dir="auto">{{ agent.task }}</span>
                  </span>
                  @if (kind === "waiting" ? agent.ask : agent.error) {
                    <span class="ui-agtc__pop-text" dir="auto">
                      {{ kind === "waiting" ? agent.ask : agent.error }}
                    </span>
                  }
                  <span class="ui-agtc__pop-actions">
                    @for (action of actions(); track action; let index = $index) {
                      <button
                        type="button"
                        [attr.class]="actionClass(index)"
                        (click)="resolve(agent, action)"
                      >
                        {{ actionLabel(action) }}
                      </button>
                    }
                  </span>
                </div>
              }
            </div>
          }
        </div>
      </header>
      @if (top(); as lead) {
        <div class="ui-agtc__lead">
          <ng-container *ngTemplateOutlet="lead" />
        </div>
      }
      <div
        #tree
        class="ui-agtc__tree"
        role="tree"
        [attr.aria-label]="title()"
        [attr.style]="treeStyle()"
      >
        <svg
          class="ui-agtc__links"
          [attr.width]="size().w"
          [attr.height]="size().h"
          aria-hidden="true"
        >
          @for (edge of edges(); track edge.id) {
            <g
              [attr.data-dashed]="edge.dashed ? '' : null"
              [attr.data-muted]="edge.muted ? '' : null"
              [attr.data-fresh]="freshEdges().includes(edge.id) ? '' : null"
              [attr.data-leaving]="edge.leaving === undefined ? null : ''"
            >
              <path
                class="ui-agtc__link"
                [attr.d]="edge.d"
                [attr.pathLength]="edge.dashed ? null : 1"
                [attr.style]="edgeStyle(edge)"
              />
            </g>
          }
        </svg>
        <div
          class="ui-agtc__root"
          [attr.data-beside]="companion() ? '' : null"
          role="treeitem"
          [attr.aria-expanded]="
            (root().children?.length ?? 0) > 0 ? !folded().includes(root().id) : null
          "
          [attr.aria-label]="root().name + ': ' + statusLabel(root().status)"
        >
          <ng-container
            *ngTemplateOutlet="card; context: { $implicit: shownTree(), depth: 0, aside: false }"
          />
          @if (companion(); as mate) {
            <div
              class="ui-agtc__beside"
              role="treeitem"
              [attr.aria-label]="
                mate.name + ': ' + statusLabel(mate.status) + ', beside ' + root().name
              "
            >
              <ng-container
                *ngTemplateOutlet="
                  card;
                  context: { $implicit: companionNode(), depth: 0, aside: true }
                "
              />
            </div>
          }
        </div>
        @if (shownTree().kids.length > 0) {
          <div class="ui-agtc__level" role="group">
            @for (child of shownTree().kids; track child.agent.id) {
              <ng-container *ngTemplateOutlet="hang; context: { $implicit: child, depth: 1 }" />
            }
          </div>
        }
        <svg
          class="ui-agtc__links ui-agtc__dots"
          [attr.width]="size().w"
          [attr.height]="size().h"
          aria-hidden="true"
        >
          @for (dot of dots(); track dot.key) {
            <circle
              class="ui-agtc__dot"
              [attr.cx]="dot.x"
              [attr.cy]="dot.y"
              r="3.25"
              [attr.data-muted]="dot.muted ? '' : null"
              [attr.data-leaving]="dot.leaving === undefined ? null : ''"
              [attr.style]="dotStyle(dot)"
            />
          }
        </svg>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentTree {
  readonly root = input.required<TreeAgent>();
  readonly companion = input<TreeAgent>();
  readonly top = input<TemplateRef<unknown> | null>(null);
  readonly collapsed = input<readonly string[]>();
  readonly defaultCollapsed = input<readonly string[]>(NO_COLLAPSED);
  readonly onCollapsedChange = output<string[]>();
  readonly onSelect = input<((agent: TreeAgent) => void) | undefined>();
  readonly selected = input<string>();
  readonly onResolve = output<{ agent: TreeAgent; action: TreeResolveAction }>();
  readonly now = input<number>();
  readonly renderCost = input<(amount: number) => string>(costText);
  readonly title = input("Agents");
  readonly className = input("");

  private readonly registry = inject(TreeRegistry);
  private readonly tree = viewChild<ElementRef<HTMLElement>>("tree");
  private readonly foldedState = useChange(
    () => this.collapsed(),
    () => this.defaultCollapsed(),
    (next) => this.onCollapsedChange.emit([...next]),
  );
  protected readonly folded: Signal<readonly string[]> = this.foldedState.value;

  protected readonly drawer = signal<DrawerKind | null>(null);
  protected readonly metrics = signal<Metrics | null>(null);
  protected readonly edges = signal<Edge[]>([]);
  protected readonly dots = signal<Dot[]>([]);
  protected readonly size = signal({ w: 0, h: 0 });
  protected readonly leaving = signal<LeavingEntry[]>([]);
  protected readonly freshEdges = signal<string[]>([]);
  protected readonly enterDelays = signal<Record<string, number>>({});

  private firstRender = true;
  private enterCounter = 0;
  private previousDisplay: DisplayNode | null = null;
  private frame = 0;
  private settleUntil = 0;
  private heightUntil = 0;
  private edgeSignature = "";
  private sizeSignature = "";
  private readonly knownEdges = new Set<string>();
  private readonly extraHeights = new WeakMap<HTMLElement, number>();

  protected readonly displayTree = computed(() => buildDisplay(this.root(), this.folded()));
  protected readonly shownTree = computed(() => insertLeaving(this.displayTree(), this.leaving()));
  protected readonly allAgents = computed(() => {
    const agents = collectAgents(this.root());
    const companion = this.companion();
    return companion ? collectAgents(companion, agents) : agents;
  });
  protected readonly totalCost = computed(() => branchCost(this.root()));
  protected readonly runningCount = computed(
    () => this.allAgents().filter((agent) => agent.status === "running").length,
  );
  protected readonly waitingCount = computed(
    () => this.allAgents().filter((agent) => agent.status === "waiting").length,
  );
  protected readonly failedCount = computed(
    () => this.allAgents().filter((agent) => agent.status === "failed").length,
  );
  protected readonly pending = computed(() => {
    const kind = this.drawer();
    if (!kind) return [];
    return this.allAgents().filter((agent) => agent.status === kind);
  });
  protected readonly retained = computed<Set<string> | null>(() => {
    const selected = this.selected();
    const root = this.root();
    if (!selected || selected === root.id) return null;
    const found = collectAgents(root).find((agent) => agent.id === selected);
    if (!found) return null;
    return new Set(descendantsOf(found).map((agent) => agent.id));
  });
  protected readonly wide = computed(() => {
    const metrics = this.metrics();
    if (!metrics) return false;
    const kids = this.shownTree().kids;
    let need = 0;
    for (const kid of kids) need += metrics.card + metrics.indent * Math.max(1, maxDepth(kid));
    need += Math.max(0, kids.length - 1) * 8;
    return metrics.w >= Math.max(560, need);
  });
  protected readonly layoutKey = computed(() => {
    const shown = flattenDisplay(this.shownTree()).map((node) => [
      node.agent.id,
      node.agent.status,
      node.leaving,
      node.kids.map((kid) => kid.agent.id),
    ]);
    const companion = this.companion();
    return JSON.stringify([
      this.wide(),
      this.folded(),
      shown,
      companion ? [companion.id, companion.status] : null,
    ]);
  });
  protected readonly companionNode = computed<DisplayNode>(() => ({
    agent: this.companion()!,
    kids: [],
  }));

  private readonly clock = useNow(
    () => this.allAgents().some((agent) => agent.status === "running"),
    () => this.now(),
  );
  protected readonly rootClass = computed(() => cn("ui-agtc", this.className()));
  protected readonly treeStyle = computed(() =>
    cssText({ "--ui-agtc-depth": maxDepth(this.shownTree()) }),
  );
  protected readonly actions = computed<TreeResolveAction[]>(() =>
    this.drawer() === "waiting" ? ["reject", "approve"] : ["dismiss", "retry"],
  );

  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect(() => {
      this.layoutKey();
      this.assignEnterDelays();
    });

    effect(() => {
      this.layoutKey();
      this.recordLeaving();
    });

    effect((onCleanup) => {
      const entries = this.leaving();
      if (entries.length === 0) return;
      const span = LEAVE_MS + Math.max(...entries.map((entry) => entry.shown.leaving ?? 0));
      const timer = window.setTimeout(() => this.leaving.set([]), span + 30);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const fresh = this.freshEdges();
      if (fresh.length === 0) return;
      const timer = window.setTimeout(() => this.freshEdges.set([]), 1800);
      onCleanup(() => window.clearTimeout(timer));
    });

    afterRenderEffect(() => {
      this.layoutKey();
      this.wide();
      this.freshEdges();
      this.enterDelays();
      this.runMeasure();
      this.kick(900 + Math.min(flattenDisplay(this.shownTree()).length, 12) * STAGGER_MS);
    });

    afterRenderEffect(() => {
      this.layoutKey();
      this.runFlip();
    });

    afterRenderEffect(() => {
      this.layoutKey();
      this.runExtraHeight();
    });

    afterNextRender(() => {
      const element = this.tree()?.nativeElement;
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => {
        const style = getComputedStyle(element);
        this.metrics.set({
          w: element.offsetWidth,
          card: Number.parseFloat(style.getPropertyValue("--ui-agtc-card-w")) || 216,
          indent: Number.parseFloat(style.getPropertyValue("--ui-agtc-indent")) || 32,
        });
        this.runMeasure();
      });
      observer.observe(element);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    this.destroyRef.onDestroy(() => {
      if (this.frame) cancelAnimationFrame(this.frame);
    });
  }

  // --- template helpers ---------------------------------------------------

  protected statusLabel(status: TreeAgentStatus): string {
    return STATUS_LABEL[status];
  }

  protected initialsOf(name: string): string {
    return initialsOf(name);
  }

  protected formatCount(value: number): string {
    return formatCount(value);
  }

  protected shownTools(agent: TreeAgent): readonly (TemplateRef<unknown> | null)[] {
    const tools = agent.tools ?? [];
    return tools.length > 4 ? tools.slice(0, 3) : tools;
  }

  protected branchOf(agent: TreeAgent): number {
    return branchCost(agent);
  }

  protected hasRunning(agent: TreeAgent): boolean {
    return hasRunning(agent);
  }

  protected descendantsOf(agent: TreeAgent): TreeAgent[] {
    return descendantsOf(agent);
  }

  protected untilOf(agent: TreeAgent): number | undefined {
    return (
      agent.ended ??
      (agent.status === "running" || agent.status === "waiting" ? undefined : agent.started)
    );
  }

  protected elapsedText(since: number, until: number | undefined): string {
    return formatDuration((until ?? this.now() ?? this.clock()) - since);
  }

  protected clickable(node: DisplayNode, aside: boolean): boolean {
    return Boolean(this.onSelect()) && !aside && node.leaving === undefined;
  }

  protected pickCard(agent: TreeAgent): void {
    const handler = this.onSelect();
    if (!handler) return;
    handler(agent);
  }

  protected cardKey(event: KeyboardEvent, agent: TreeAgent): void {
    if (event.target !== event.currentTarget) return;
    if (!this.onSelect()) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.pickCard(agent);
  }

  protected toggleFold(event: Event, id: string): void {
    event.stopPropagation();
    const folded = this.folded();
    this.foldedState.set(
      folded.includes(id) ? folded.filter((item) => item !== id) : [...folded, id],
    );
  }

  protected foldLabel(agent: TreeAgent): string {
    const name = agent.name;
    if (this.folded().includes(agent.id)) {
      return `Show ${descendantsOf(agent).length - 1} sub-agents of ${name}`;
    }
    return `Fold the sub-agents of ${agent.name}`;
  }

  protected delayOf(node: DisplayNode, aside: boolean): number {
    if (aside) return 0;
    if (node.leaving !== undefined) return node.leaving;
    return this.enterDelays()[node.agent.id] ?? 0;
  }

  protected animationStyle(delay: number): string {
    return cssText({ animationDelay: `${delay}ms` });
  }

  protected columnStyle(node: DisplayNode): string {
    return cssText({ "--ui-agtc-col": Math.max(1, maxDepth(node)) });
  }

  protected edgeStyle(edge: Edge): string {
    const delay = edge.leaving === undefined ? Math.max(0, edge.enter - 160) : edge.leaving;
    return cssText({ animationDelay: `${delay}ms` });
  }

  protected dotStyle(dot: Dot): string | null {
    if (dot.leaving === undefined) return null;
    return cssText({ animationDelay: `${dot.leaving}ms` });
  }

  protected actionLabel(action: TreeResolveAction): string {
    return { reject: "Reject", approve: "Approve", dismiss: "Dismiss", retry: "Retry" }[action];
  }

  protected actionClass(index: number): string {
    return cn("ui-agtc__btn", index === 1 && "ui-agtc__btn--primary");
  }

  protected toggleDrawer(kind: DrawerKind): void {
    this.drawer.set(this.drawer() === kind ? null : kind);
  }

  protected onPopoverChange(open: boolean): void {
    if (!open) this.drawer.set(null);
  }

  protected resolve(agent: TreeAgent, action: TreeResolveAction): void {
    this.onResolve.emit({ agent, action });
    if (this.pending().length <= 1) this.drawer.set(null);
  }

  protected clearExtra(event: Event): void {
    if (!(event instanceof TransitionEvent)) return;
    if (event.propertyName !== "height") return;
    if (event.target !== event.currentTarget) return;
    const element = event.currentTarget as HTMLElement;
    element.style.height = "";
    element.style.transition = "";
    element.style.overflow = "";
  }

  // --- animation bookkeeping ---------------------------------------------

  private assignEnterDelays(): void {
    const ids = flattenDisplay(this.shownTree()).map((node) => node.agent.id);
    const current = this.enterDelays();
    const next: Record<string, number> = {};
    let changed = false;
    for (const id of ids) {
      const known = current[id];
      if (known !== undefined) {
        next[id] = known;
      } else {
        next[id] =
          id === this.root().id
            ? 0
            : (this.firstRender ? 200 : 160) + Math.min(this.enterCounter++, 12) * STAGGER_MS;
        changed = true;
      }
    }
    for (const id of Object.keys(current)) {
      if (!ids.includes(id)) changed = true;
    }
    this.firstRender = false;
    if (changed) this.enterDelays.set(next);
  }

  private recordLeaving(): void {
    const display = this.displayTree();
    const previous = this.previousDisplay;
    this.previousDisplay = display;
    if (!previous || prefersReduced()) return;
    const visible = new Set(flattenDisplay(display).map((node) => node.agent.id));
    const removed: LeavingEntry[] = [];
    const visit = (node: DisplayNode) => {
      node.kids.forEach((child, index) => {
        if (visible.has(child.agent.id)) visit(child);
        else removed.push({ shown: child, parent: node.agent.id, index });
      });
    };
    visit(previous);
    if (removed.length === 0) return;
    const faded = removed.flatMap((entry) => flattenDisplay(entry.shown)).reverse();
    const delays = new Map<string, number>(
      faded.map((node, index) => [node.agent.id, index * STAGGER_MS]),
    );
    const root = this.root();
    const stamped = removed
      .filter((entry) => visible.has(entry.parent) || entry.parent === root.id)
      .map((entry) => ({
        shown: shift(entry.shown, delays),
        parent: entry.parent,
        index: entry.index,
      }));
    if (stamped.length === 0) return;
    const ids = new Set(stamped.map((entry) => entry.shown.agent.id));
    this.leaving.update((current) => [
      ...current.filter((entry) => !ids.has(entry.shown.agent.id)),
      ...stamped,
    ]);
    const span = LEAVE_MS + (faded.length - 1) * STAGGER_MS;
    this.kick(span + MOVE_MS + 60);
  }

  private kick(duration: number): void {
    this.settleUntil = Math.max(this.settleUntil, performance.now() + duration);
    if (this.frame) return;
    if (typeof requestAnimationFrame !== "function") return;
    const loop = () => {
      this.runMeasure();
      this.frame = performance.now() < this.settleUntil ? requestAnimationFrame(loop) : 0;
    };
    this.frame = requestAnimationFrame(loop);
  }

  private rectOf(
    element: HTMLElement,
    box: DOMRect,
    scale: number,
  ): { x: number; y: number; w: number; h: number } {
    const rect = element.getBoundingClientRect();
    return {
      x: (rect.left - box.left) / scale,
      y: (rect.top - box.top) / scale,
      w: rect.width / scale,
      h: rect.height / scale,
    };
  }

  private runMeasure(): void {
    const tree = this.tree()?.nativeElement;
    if (!tree) return;
    const box = tree.getBoundingClientRect();
    const scale = tree.offsetWidth ? box.width / tree.offsetWidth : 1;
    const rectOf = (element: HTMLElement) => this.rectOf(element, box, scale);
    const level = tree.querySelector(":scope > .ui-agtc__level");
    const levelTop = level instanceof HTMLElement ? rectOf(level).y : null;
    const companion = this.companion();
    const companionElement = companion ? this.registry.nodes.get(companion.id) : undefined;
    const companionBottom = companionElement
      ? rectOf(companionElement).y + rectOf(companionElement).h
      : 0;
    const nodes = this.registry.nodes;
    const wide = this.wide();
    const delays = this.enterDelays();
    const root = this.root();
    const nextEdges: Edge[] = [];
    const addEdge = (edge: Edge) => nextEdges.push(edge);

    const walk = (node: DisplayNode, depth: number) => {
      const parentElement = nodes.get(node.agent.id);
      for (const child of node.kids) {
        const childElement = nodes.get(child.agent.id);
        if (!parentElement || !childElement) continue;
        const parent = rectOf(parentElement);
        const kid = rectOf(childElement);
        const muted = child.agent.status === "queued" || child.agent.status === "stopped";
        const enter = delays[child.agent.id] ?? 0;
        const edge: Edge = {
          id: `${node.agent.id}>${child.agent.id}`,
          d: "",
          dot: [0, 0],
          muted,
          leaving: child.leaving,
          enter,
        };
        if (wide && depth === 0) {
          const fromX = parent.x + parent.w / 2;
          const fromY = parent.y + parent.h;
          const toX = kid.x + kid.w / 2;
          const toY = kid.y;
          const flatBottom = Math.max(fromY, companionBottom);
          const mid = Math.round(flatBottom + ((levelTop ?? toY) - flatBottom) / 2);
          const dx = toX - fromX;
          const dir = Math.sign(dx);
          const corner = Math.max(0, Math.min(8, Math.abs(dx) / 2, (toY - mid) / 2));
          const rise = Math.max(0, Math.min(8, Math.abs(dx) / 2 - corner, (mid - fromY) / 2));
          const curve = muted
            ? `M${fromX + dir * rise} ${mid}`
            : `M${fromX} ${fromY}V${mid - rise}Q${fromX} ${mid} ${fromX + dir * rise} ${mid}`;
          edge.d =
            Math.abs(dx) < 12
              ? `${muted ? `M${fromX} ${mid}` : `M${fromX} ${fromY}V${mid}`}V${toY}`
              : `${curve}H${toX - dir * corner}Q${toX} ${mid} ${toX} ${mid + corner}V${toY}`;
          edge.dot = [fromX, fromY];
          addEdge(edge);
          const stemId = `${node.agent.id}>stem`;
          const stem = nextEdges.find((item) => item.id === stemId);
          if (stem) {
            stem.muted = stem.muted && muted;
            stem.leaving =
              stem.leaving === undefined || edge.leaving === undefined
                ? undefined
                : Math.max(stem.leaving, edge.leaving);
            stem.enter = Math.min(stem.enter, enter);
          } else {
            addEdge({
              id: stemId,
              d: `M${fromX} ${fromY}V${mid}`,
              dot: [fromX, fromY],
              muted,
              leaving: edge.leaving,
              enter,
            });
          }
        } else {
          const fromX = parent.x + 21;
          const fromY = parent.y + parent.h;
          const toX = kid.x;
          const toY = kid.y + 20;
          const radius = Math.max(0, Math.min(8, (toX - fromX) / 2, (toY - fromY) / 2));
          edge.d =
            toX - fromX < 2
              ? `M${fromX} ${fromY}V${kid.y}`
              : `M${fromX} ${fromY}V${toY - radius}Q${fromX} ${toY} ${fromX + radius} ${toY}H${toX}`;
          edge.dot = [fromX, fromY];
          addEdge(edge);
        }
        walk(child, depth + 1);
      }
    };
    walk(this.shownTree(), 0);

    const rootElement = nodes.get(root.id);
    if (rootElement && companionElement && companion) {
      const from = rectOf(rootElement);
      const to = rectOf(companionElement);
      const muted = companion.status === "queued" || companion.status === "stopped";
      if (to.x > from.x + from.w) {
        const y = Math.round(from.y + Math.min(from.h, to.h) / 2);
        addEdge({
          id: "beside",
          d: `M${from.x + from.w} ${y}H${to.x}`,
          dot: [from.x + from.w, y],
          muted,
          enter: 0,
          dashed: true,
        });
      } else {
        const fromX = from.x + 21;
        const fromY = from.y + from.h;
        const toY = to.y + 20;
        const radius = Math.max(0, Math.min(8, (to.x - fromX) / 2, (toY - fromY) / 2));
        addEdge({
          id: "beside",
          d: `M${fromX} ${fromY}V${toY - radius}Q${fromX} ${toY} ${fromX + radius} ${toY}H${to.x}`,
          dot: [fromX, fromY],
          muted,
          enter: 0,
          dashed: true,
        });
      }
    }

    const signature = JSON.stringify(nextEdges);
    if (signature !== this.edgeSignature) {
      this.edgeSignature = signature;
      this.edges.set(nextEdges);

      const born = nextEdges.filter(
        (edge) => edge.leaving === undefined && !this.knownEdges.has(edge.id),
      );
      for (const edge of born) this.knownEdges.add(edge.id);
      if (born.length > 0 && !prefersReduced()) {
        const ids = born.map((edge) => edge.id);
        this.freshEdges.update((current) => [...current.filter((id) => !ids.includes(id)), ...ids]);
      }
    }

    const dotMap = new Map<string, Dot>();
    for (const edge of nextEdges) {
      const [x, y] = edge.dot;
      const key = `${x},${y}`;
      const previous = dotMap.get(key);
      if (previous) {
        previous.muted = previous.muted && edge.muted;
        previous.leaving =
          previous.leaving === undefined || edge.leaving === undefined
            ? undefined
            : Math.max(previous.leaving, edge.leaving);
      } else {
        dotMap.set(key, { key, x, y, muted: edge.muted, leaving: edge.leaving });
      }
    }
    const nextDots = [...dotMap.values()];
    const dotSignature = JSON.stringify(nextDots);
    if (dotSignature !== this.edgeSignature + "|dots") {
      this.dots.set(nextDots);
    }

    const extents = [...nodes.values()].map(rectOf);
    const w = Math.ceil(Math.max(tree.clientWidth, ...extents.map((rect) => rect.x + rect.w)));
    const h = Math.ceil(Math.max(tree.clientHeight, ...extents.map((rect) => rect.y + rect.h)));
    const nextSize = `${w}:${h}`;
    if (nextSize !== this.sizeSignature) {
      this.sizeSignature = nextSize;
      this.size.set({ w, h });
    }
  }

  private runFlip(): void {
    const tree = this.tree()?.nativeElement;
    if (!tree) return;
    const reduced = prefersReduced();
    const previous = this.flipState;
    const next = new Map<string, { x: number; y: number }>();
    let moved = false;
    for (const [id, element] of this.registry.nodes) {
      const position = offsetTo(element, tree);
      const before = previous.get(id);
      const distance = before
        ? Math.max(Math.abs(before.x - position.x), Math.abs(before.y - position.y))
        : 0;
      if (
        before &&
        distance > 0.5 &&
        !(performance.now() < this.heightUntil && distance < 40) &&
        !reduced &&
        typeof element.animate === "function"
      ) {
        element.animate(
          [
            { transform: `translate(${before.x - position.x}px, ${before.y - position.y}px)` },
            { transform: "translate(0px, 0px)" },
          ],
          { duration: MOVE_MS, easing: EASE },
        );
        moved = true;
      }
      next.set(id, { x: position.x, y: position.y });
    }
    this.flipState = next;
    if (moved) this.kick(460);
  }

  private runExtraHeight(): void {
    if (prefersReduced()) return;
    for (const element of this.registry.extras) {
      const parent = element.parentElement;
      if (!parent) continue;
      const height = element.offsetHeight;
      const previous = this.extraHeights.get(element);
      this.extraHeights.set(element, height);
      if (previous === undefined || Math.abs(previous - height) < 0.5) continue;
      this.heightUntil = performance.now() + 460;
      parent.style.transition = "none";
      parent.style.height = `${previous}px`;
      parent.style.overflow = "hidden";
      void parent.getBoundingClientRect();
      parent.style.transition = `height ${MOVE_MS}ms ${EASE}`;
      parent.style.height = `${height}px`;
      this.kick(460);
    }
  }

  private flipState = new Map<string, { x: number; y: number }>();
}
