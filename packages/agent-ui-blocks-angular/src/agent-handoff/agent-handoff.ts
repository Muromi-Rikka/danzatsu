import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  computed,
  contentChild,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-handoff/agent-handoff.css";

export type RelayTaskStatus = "todo" | "working" | "done" | "warning";
export type RelayItemKind = "file" | "source" | "fact" | "decision" | "note";

export interface RelayAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown>;
  description?: string;
  cost?: number;
  status?: "idle" | "working";
  tools?: RelayTool[];
}

export interface RelayTool {
  name: string;
  detail?: string;
  logo?: TemplateRef<unknown>;
}

export interface RelayItem {
  id: string;
  label: string;
  kind?: RelayItemKind;
  lost?: boolean;
  why?: string;
}

export interface Relay {
  id: string;
  from: string;
  to: string;
  task: string;
  items: string[];
}

export interface RelayTask {
  id: string;
  title: string;
  logo?: TemplateRef<unknown>;
  status: RelayTaskStatus;
  agent?: string;
  note?: string;
}

export interface AgentHandoffProps {
  agents: RelayAgent[];
  relays: Relay[];
  items: RelayItem[];
  tasks: RelayTask[];
  onAssign?: (task: RelayTask, agent: RelayAgent) => void;
  onRestore?: (relay: Relay, item: RelayItem) => void;
  className?: string;
}

interface Segment {
  index: number;
  a: string;
  b: string;
  lengthA: number;
  lengthB: number;
  ax: number;
  bx: number;
  bottom: number;
  leftX: number;
  rightX: number;
  colTop: number;
  passed: boolean;
}

interface DragState {
  relay: Relay;
  x: number;
  y: number;
  over: number | null;
}

interface Picked {
  relay: Relay;
  fromIndex: number;
}

const STATUS_WORD: Record<RelayTaskStatus, string> = {
  todo: "Ready",
  working: "Working",
  done: "Done",
  warning: "Needs attention",
};

const MONEY = new Intl.NumberFormat("en", { style: "currency", currency: "USD" });
const MONEY_FINE = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const MONEY_COMPACT = new Intl.NumberFormat("en", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

function renderCost(cost: number | undefined): string | null {
  if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0) return null;
  if (cost > 0 && cost < 0.001) return "<$0.001";
  if (cost < 0.01) return MONEY_FINE.format(cost);
  if (cost >= 10_000) return MONEY_COMPACT.format(cost);
  return MONEY.format(cost);
}

const STREAK_OPACITY = [
  0.06, 0.13, 0.27, 0.4, 0.53, 0.67, 0.8, 0.93, 0.93, 0.8, 0.67, 0.53, 0.4, 0.27, 0.13, 0.06,
];

const STREAK_ROWS = STREAK_OPACITY.map((opacity, index) => ({
  opacity,
  shift: index * 3,
}));

const STREAKS_OUT = STREAK_ROWS.map(({ opacity, shift }, index) => ({
  key: `out-${index}`,
  opacity,
  shift,
}));

const STREAKS_IN = STREAK_ROWS.map(({ opacity, shift }, index) => ({
  key: `in-${index}`,
  opacity,
  shift,
}));

const FILE_PATH = "M7 1.5H3.5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V4Zm0 0V4h2.5";
const SOURCE_PATH =
  "M5 7a1.8 1.8 0 0 0 2.6 0l1.4-1.4a1.8 1.8 0 0 0-2.6-2.6l-.4.4M7 5a1.8 1.8 0 0 0-2.6 0L3 6.4A1.8 1.8 0 0 0 5.6 9l.4-.4";
const DECISION_PATH = "m3 6.2 2 2L9.2 4";
const FACT_PATH = "M2.5 9.5v-3M5 9.5v-6M7.5 9.5v-3M10 9.5v-4.5";
const NOTE_PATH = "M2.5 4h7M2.5 6.5h7M2.5 9h4";
const ARROW_PATH = "M2 6h7M7 3.5 9.5 6 7 8.5";
const CLOSE_PATH = "m3 3 6 6M9 3 3 9";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

@Component({
  selector: "dz-agent-handoff-swap",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span [attr.class]="rootClass()">
      @if (leaving()) {
        <span class="ui-ahc__swap-layer" data-leaving="">
          <ng-container *ngTemplateOutlet="layer(); context: { $implicit: leaving() }" />
        </span>
      }
      <span class="ui-ahc__swap-layer" [attr.data-coming]="leaving() ? '' : null">
        <ng-container *ngTemplateOutlet="layer(); context: { $implicit: value() }" />
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AgentHandoffSwap {
  readonly value = input.required<string>();
  readonly className = input("");
  readonly layer = contentChild.required<TemplateRef<{ $implicit: string }>>(TemplateRef);

  protected readonly leaving = signal<string | null>(null);
  protected readonly rootClass = computed(() => cn("ui-ahc__swap", this.className()));

  private last: string | undefined;
  private initialized = false;
  private timer: number | undefined;

  constructor() {
    effect(() => {
      const next = this.value();
      if (!this.initialized) {
        this.initialized = true;
        this.last = next;
        return;
      }
      if (this.last === next) return;
      const previous = this.last;
      this.last = next;
      if (previous === undefined) return;
      this.leaving.set(previous);
      if (this.timer !== undefined) window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        this.timer = undefined;
        this.leaving.set(null);
      }, 380);
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.timer !== undefined) window.clearTimeout(this.timer);
    });
  }
}

@Component({
  selector: "dz-agent-handoff",
  imports: [NgTemplateOutlet, AgentHandoffSwap],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      [attr.style]="rootStyle()"
      [attr.data-holding]="holding() ? '' : null"
      [attr.data-carrying]="carrying() ? '' : null"
    >
      @if (agents().length > 0) {
        <svg class="ui-ahc__lines" aria-hidden="true">
          @for (segment of availableSegments(); track segment.index) {
            <g [attr.data-passed]="segment.passed ? '' : null">
              <path class="ui-ahc__line" [attr.d]="segment.a"></path>
              <path class="ui-ahc__line" [attr.d]="segment.b"></path>
              @if (segment.passed) {
                <g class="ui-ahc__light">
                  @for (streak of streaksOut; track streak.key) {
                    <path
                      class="ui-ahc__streak"
                      [attr.d]="segment.a"
                      [attr.style]="streakStyle(segment.lengthA, streak.shift, streak.opacity)"
                    ></path>
                  }
                  @for (streak of streaksIn; track streak.key) {
                    <path
                      class="ui-ahc__streak"
                      data-on=""
                      [attr.d]="segment.b"
                      [attr.style]="streakStyle(segment.lengthB, streak.shift, streak.opacity)"
                    ></path>
                  }
                </g>
              }
            </g>
          }
        </svg>
        <div #flow class="ui-ahc__flow">
          @for (agent of agents(); track agent.id; let index = $index) {
            @let working = workingFor(agent);
            @let current = currentFor(agent, index);
            @let status = working ? "working" : "idle";
            @let peekOpen = peek() === agent.id && !!current;
            @let gap = gapState(index);
            @let cost = costText(agent.cost);
            <div
              #agentEl
              class="ui-ahc__agent"
              [attr.data-status]="status"
              [attr.data-i]="index"
              role="button"
              tabindex="0"
              [attr.aria-label]="agentLabel(agent, current)"
              [attr.aria-expanded]="picked() ? null : peekOpen ? 'true' : 'false'"
              [attr.data-peek]="peekOpen ? '' : null"
              [attr.data-over]="gap === 'over' ? '' : null"
              [attr.data-blocked]="gap === 'blocked' ? '' : null"
              [attr.style]="colStyle(index * 2 + 1)"
              (click)="onAgentClick(agent, index, current)"
              (keydown)="handleAgentKey($event, index)"
            >
              <span class="ui-ahc__top">
                <span class="ui-ahc__face" aria-hidden="true">
                  @if (agent.avatar; as avatar) {
                    <ng-container *ngTemplateOutlet="avatar" />
                  } @else {
                    {{ initials(agent.name) }}
                  }
                </span>
                <span class="ui-ahc__who">
                  <span class="ui-ahc__name" dir="auto" [attr.title]="agent.name">{{
                    agent.name
                  }}</span>
                  @if (agent.model) {
                    <span class="ui-ahc__model" dir="auto" [attr.title]="agent.model">{{
                      agent.model
                    }}</span>
                  }
                </span>
                @if (cost) {
                  <span
                    class="ui-ahc__cost"
                    [attr.data-live]="status === 'working' ? '' : null"
                    [attr.title]="'Cost so far: ' + cost"
                    >{{ cost }}</span
                  >
                }
                <span class="ui-ahc__status" [attr.data-status]="status">
                  <dz-agent-handoff-swap [value]="status" className="ui-ahc__status-word">
                    <ng-template let-value>
                      @if (value === "working") {
                        <svg
                          class="ui-ahc__spin"
                          viewBox="0 0 12 12"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          aria-hidden="true"
                        >
                          <path d="M6 1.5a4.5 4.5 0 0 1 4.5 4.5" />
                        </svg>
                        <span>Working</span>
                      } @else {
                        Idle
                      }
                    </ng-template>
                  </dz-agent-handoff-swap>
                </span>
              </span>
              <span class="ui-ahc__desc" dir="auto" [attr.title]="agent.description ?? null">{{
                agent.description
              }}</span>
              <span class="ui-ahc__now">
                <span class="ui-ahc__swap">
                  <span class="ui-ahc__swap-layer">
                    @if (current; as task) {
                      @if (task.status === "working") {
                        @if (task.logo; as logo) {
                          <span class="ui-ahc__logo">
                            <ng-container *ngTemplateOutlet="logo" />
                          </span>
                        }
                        <span class="ui-ahc__now-task" dir="auto" [attr.title]="task.title">{{
                          task.title
                        }}</span>
                        @if (task.note) {
                          <span class="ui-ahc__now-note ui-ahc__shine">{{ task.note }}</span>
                        }
                      } @else {
                        <span class="ui-ahc__now-idle">Up next</span>
                        @if (task.logo; as logo) {
                          <span class="ui-ahc__logo">
                            <ng-container *ngTemplateOutlet="logo" />
                          </span>
                        }
                        <span class="ui-ahc__now-task" dir="auto" [attr.title]="task.title">{{
                          task.title
                        }}</span>
                        @if (moreFor(index, task) > 0) {
                          <span
                            class="ui-ahc__now-more"
                            [attr.title]="moreFor(index, task) + ' more'"
                            >+{{ moreFor(index, task) }}</span
                          >
                        }
                      }
                    } @else {
                      <span class="ui-ahc__now-idle">Ready for a task</span>
                    }
                  </span>
                </span>
              </span>
              @if (peekOpen) {
                @if (current; as task) {
                  <div
                    class="ui-ahc__peek"
                    role="dialog"
                    [attr.aria-label]="task.title"
                    (click)="$event.stopPropagation()"
                    (keydown)="$event.stopPropagation()"
                  >
                    <div class="ui-ahc__peek-head">
                      @if (task.logo; as logo) {
                        <span class="ui-ahc__logo">
                          <ng-container *ngTemplateOutlet="logo" />
                        </span>
                      }
                      <span class="ui-ahc__peek-title" dir="auto" [attr.title]="task.title">{{
                        task.title
                      }}</span>
                      <button
                        type="button"
                        data-slot="button"
                        class="ui-ahc__peek-x"
                        aria-label="Close"
                        (click)="peek.set(null)"
                      >
                        <svg
                          viewBox="0 0 12 12"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-linecap="round"
                          aria-hidden="true"
                        >
                          <path [attr.d]="closePath" />
                        </svg>
                      </button>
                    </div>
                    <div class="ui-ahc__peek-state">
                      @if (task.status === "working") {
                        <span class="ui-ahc__shine">{{ task.note ?? "Working" }}</span>
                      } @else {
                        Up next
                      }
                    </div>
                    <div class="ui-ahc__peek-body">
                      <p class="ui-ahc__peek-desc">{{ agent.description }}</p>
                      @if (agent.tools?.length) {
                        <span class="ui-ahc__peek-label">Tools</span>
                        <ul class="ui-ahc__tools">
                          @for (tool of agent.tools ?? []; track tool.name) {
                            <li class="ui-ahc__tool">
                              <span class="ui-ahc__logo">
                                @if (tool.logo; as logo) {
                                  <ng-container *ngTemplateOutlet="logo" />
                                } @else {
                                  <svg
                                    viewBox="0 0 12 12"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.2"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path [attr.d]="filePath" />
                                  </svg>
                                }
                              </span>
                              <span class="ui-ahc__tool-name" dir="auto" [attr.title]="tool.name">{{
                                tool.name
                              }}</span>
                              @if (tool.detail) {
                                <span class="ui-ahc__tool-detail" [attr.title]="tool.detail">{{
                                  tool.detail
                                }}</span>
                              }
                            </li>
                          }
                        </ul>
                      }
                    </div>
                  </div>
                }
              }
            </div>
          }
          @for (from of agents().slice(0, agents().length - 1); track from.id; let index = $index) {
            @let to = agents()[index + 1];
            @if (to; as next) {
              @let cards = cardsOf(from);
              <section
                #colEl
                class="ui-ahc__col"
                [attr.aria-label]="'Handed from ' + from.name + ' to ' + next.name"
                [attr.style]="colStyle(index * 2 + 2)"
              >
                <span class="ui-ahc__col-head">
                  <span class="ui-ahc__col-who">
                    <span class="ui-ahc__col-face" aria-hidden="true">
                      @if (from.avatar; as avatar) {
                        <ng-container *ngTemplateOutlet="avatar" />
                      } @else {
                        {{ initials(from.name) }}
                      }
                    </span>
                    <span class="ui-ahc__col-name" dir="auto">{{ from.name }}</span>
                    <span class="ui-ahc__col-arrow" aria-hidden="true">
                      <svg
                        viewBox="0 0 12 12"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.3"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path [attr.d]="arrowPath" />
                      </svg>
                    </span>
                    <span class="ui-ahc__col-face" aria-hidden="true">
                      @if (next.avatar; as avatar) {
                        <ng-container *ngTemplateOutlet="avatar" />
                      } @else {
                        {{ initials(next.name) }}
                      }
                    </span>
                    <span class="ui-ahc__col-name" dir="auto">{{ next.name }}</span>
                  </span>
                  <span class="ui-ahc__lane-n" [attr.title]="cards.length > 999 ? '999+' : null">{{
                    cards.length > 999 ? "999+" : cards.length
                  }}</span>
                </span>
                @if (cards.length === 0) {
                  <div class="ui-ahc__lane-empty">Nothing handed over yet</div>
                } @else {
                  <ul class="ui-ahc__cards">
                    @for (relay of cards; track relay.id) {
                      @let task = taskOf(relay);
                      @let status = task?.status ?? "done";
                      @let cardItems = itemsOf(relay);
                      @let lost = cardLost(cardItems);
                      @let visible = visibleItems(cardItems);
                      @let dropped = droppedItems(cardItems);
                      @let isOpen = openCard() === relay.id;
                      @let fromIndex = agentIndex(relay.from);
                      @let held = picked()?.relay.id === relay.id;
                      @let word = cardWord(relay, task, status, held);
                      <li
                        class="ui-ahc__card"
                        [attr.data-status]="status"
                        [attr.data-lost]="lost ? '' : null"
                        [attr.data-open]="isOpen ? '' : null"
                      >
                        <button
                          type="button"
                          data-slot="button"
                          class="ui-ahc__card-main"
                          [attr.data-movable]="task ? '' : null"
                          [attr.data-carried]="drag()?.relay.id === relay.id ? '' : null"
                          [attr.aria-expanded]="isOpen ? 'true' : 'false'"
                          [attr.aria-pressed]="task ? (held ? 'true' : 'false') : null"
                          (click)="onCardClick(relay)"
                          (dblclick)="onCardDoubleClick(relay, fromIndex)"
                          (pointerdown)="handleCardPointerDown($event, relay)"
                          (pointermove)="handleCardPointerMove($event)"
                          (pointerup)="handleCardPointerUp()"
                          (pointercancel)="handleCardPointerUp()"
                        >
                          <span class="ui-ahc__card-top">
                            <span class="ui-ahc__card-mark">
                              @if (task?.logo; as logo) {
                                <ng-container *ngTemplateOutlet="logo" />
                              } @else {
                                <svg
                                  viewBox="0 0 12 12"
                                  fill="none"
                                  stroke="currentColor"
                                  stroke-width="1.2"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  aria-hidden="true"
                                >
                                  <path [attr.d]="filePath" />
                                </svg>
                              }
                            </span>
                            <span class="ui-ahc__card-title">{{ relay.task }}</span>
                          </span>
                          <span
                            class="ui-ahc__card-desc"
                            dir="auto"
                            [attr.title]="visible.length ? visibleLabels(visible) : null"
                            >{{ visible.length ? visibleLabels(visible) : "All lost" }}</span
                          >
                          <span class="ui-ahc__card-foot">
                            <dz-agent-handoff-swap [value]="word" className="ui-ahc__card-state">
                              <ng-template>
                                <span
                                  class="ui-ahc__state-icon"
                                  [attr.data-status]="status"
                                  aria-hidden="true"
                                >
                                  <svg
                                    viewBox="0 0 12 12"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.2"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                  >
                                    @switch (status) {
                                      @case ("done") {
                                        <circle cx="6" cy="6" r="3.4" fill="currentColor" />
                                      }
                                      @case ("working") {
                                        <circle cx="6" cy="6" r="4" opacity="0.28" />
                                        <path d="M6 2a4 4 0 0 1 4 4" />
                                      }
                                      @case ("warning") {
                                        <path d="M6 1.8 11 10.2H1Z" />
                                        <path d="M6 4.8v2.4M6 8.8v.1" />
                                      }
                                      @default {
                                        <circle cx="6" cy="6" r="4" />
                                      }
                                    }
                                  </svg>
                                </span>
                                <span class="ui-ahc__card-word" dir="auto">{{ word }}</span>
                              </ng-template>
                            </dz-agent-handoff-swap>
                          </span>
                        </button>
                        <div
                          class="ui-ahc__fold"
                          [attr.inert]="isOpen ? null : ''"
                          [attr.data-open]="isOpen ? '' : null"
                        >
                          <div class="ui-ahc__clip">
                            <ul class="ui-ahc__items">
                              @for (
                                item of orderedItems(cardItems);
                                track item.id;
                                let at = $index
                              ) {
                                @let whyOpen = openWhy() === relay.id + "-" + at;
                                <li class="ui-ahc__item-wrap">
                                  <button
                                    type="button"
                                    data-slot="button"
                                    class="ui-ahc__item"
                                    [attr.data-lost]="item.lost ? '' : null"
                                    [attr.aria-expanded]="
                                      item.lost ? (whyOpen ? 'true' : 'false') : null
                                    "
                                    (click)="onItemClick(relay.id, at, item)"
                                  >
                                    <span class="ui-ahc__kind">
                                      <svg
                                        viewBox="0 0 12 12"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-width="1.2"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        aria-hidden="true"
                                      >
                                        @if (item.lost) {
                                          <circle cx="6" cy="6" r="4" />
                                          <path d="m3.2 8.8 5.6-5.6" />
                                        } @else {
                                          @switch (item.kind) {
                                            @case ("source") {
                                              <path [attr.d]="sourcePath" />
                                            }
                                            @case ("file") {
                                              <path [attr.d]="filePath" />
                                            }
                                            @case ("decision") {
                                              <path [attr.d]="decisionPath" />
                                            }
                                            @case ("fact") {
                                              <path [attr.d]="factPath" />
                                            }
                                            @default {
                                              <path [attr.d]="notePath" />
                                            }
                                          }
                                        }
                                      </svg>
                                    </span>
                                    <span
                                      class="ui-ahc__label"
                                      dir="auto"
                                      [attr.title]="item.label"
                                      >{{ item.label }}</span
                                    >
                                  </button>
                                  @if (item.lost && whyOpen) {
                                    <div class="ui-ahc__why">
                                      <span>{{
                                        item.why ?? "It didn't make it to the next agent."
                                      }}</span>
                                      @if (hasRestore()) {
                                        <button
                                          type="button"
                                          data-slot="button"
                                          class="ui-ahc__restore"
                                          (click)="restore(relay, item)"
                                        >
                                          Add back
                                        </button>
                                      }
                                    </div>
                                  }
                                </li>
                              }
                            </ul>
                          </div>
                        </div>
                      </li>
                    }
                  </ul>
                }
              </section>
            }
          }
        </div>
        <svg class="ui-ahc__lines ui-ahc__top-layer" aria-hidden="true">
          @for (segment of availableSegments(); track segment.index) {
            <g>
              <circle
                [attr.cx]="roundValue(segment.ax)"
                [attr.cy]="roundValue(segment.bottom)"
                r="3.25"
                class="ui-ahc__dot"
                [attr.data-passed]="segment.passed ? '' : null"
              ></circle>
              <circle
                [attr.cx]="roundValue(segment.bx)"
                [attr.cy]="roundValue(segment.bottom)"
                r="3.25"
                class="ui-ahc__dot"
                [attr.data-passed]="segment.passed ? '' : null"
              ></circle>
              <circle
                [attr.cx]="roundValue(segment.leftX)"
                [attr.cy]="roundValue(segment.colTop)"
                r="3.25"
                class="ui-ahc__dot"
                [attr.data-passed]="segment.passed ? '' : null"
              ></circle>
              <circle
                [attr.cx]="roundValue(segment.rightX)"
                [attr.cy]="roundValue(segment.colTop)"
                r="3.25"
                class="ui-ahc__dot"
                [attr.data-passed]="segment.passed ? '' : null"
              ></circle>
            </g>
          }
        </svg>
      } @else {
        <div class="ui-ahc__flow">
          <p class="ui-ahc__none">No agents yet</p>
        </div>
      }
      @if (drag(); as carried) {
        <div class="ui-ahc__ghost" [attr.style]="ghostStyle(carried)">
          <span class="ui-ahc__card-mark">
            @if (taskOf(carried.relay)?.logo; as logo) {
              <ng-container *ngTemplateOutlet="logo" />
            } @else {
              <svg
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                stroke-width="1.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="filePath" />
              </svg>
            }
          </span>
          <span class="ui-ahc__card-title">{{ carried.relay.task }}</span>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentHandoff {
  readonly agents = input.required<RelayAgent[]>();
  readonly relays = input.required<Relay[]>();
  readonly items = input.required<RelayItem[]>();
  readonly tasks = input.required<RelayTask[]>();
  readonly className = input("");
  readonly onAssign = output<{ task: RelayTask; agent: RelayAgent }>();
  readonly onRestore = output<{ relay: Relay; item: RelayItem }>();

  protected readonly filePath = FILE_PATH;
  protected readonly sourcePath = SOURCE_PATH;
  protected readonly decisionPath = DECISION_PATH;
  protected readonly factPath = FACT_PATH;
  protected readonly notePath = NOTE_PATH;
  protected readonly arrowPath = ARROW_PATH;
  protected readonly closePath = CLOSE_PATH;
  protected readonly streaksOut = STREAKS_OUT;
  protected readonly streaksIn = STREAKS_IN;
  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly flowRef = viewChild<ElementRef<HTMLElement>>("flow");
  private readonly agentEls = viewChildren<ElementRef<HTMLElement>>("agentEl");
  private readonly colEls = viewChildren<ElementRef<HTMLElement>>("colEl");

  protected readonly segments = signal<Segment[]>([]);
  protected readonly openCard = signal<string | null>(null);
  protected readonly openWhy = signal<string | null>(null);
  protected readonly peek = signal<string | null>(null);
  protected readonly picked = signal<Picked | null>(null);
  protected readonly drag = signal<DragState | null>(null);

  private press: { relay: Relay; x: number; y: number } | null = null;
  private suppressClick = false;

  protected readonly rootClass = computed(() => cn("ui-ahc", this.className()));
  protected readonly holding = computed(() => this.picked() !== null || this.drag() !== null);
  protected readonly carrying = computed(() => this.drag() !== null);

  private readonly passCount = computed(() => {
    const gaps = new Set<number>();
    for (const relay of this.relays()) {
      const from = this.agentIndex(relay.from);
      const to = this.agentIndex(relay.to);
      if (from >= 0 && to > from) gaps.add(from);
    }
    return gaps;
  });

  private readonly handedFrom = computed(() => {
    const map = new Map<string, Relay[]>();
    for (const relay of this.relays()) {
      const from = this.agentIndex(relay.from);
      const to = this.agentIndex(relay.to);
      if (from < 0 || to <= from) continue;
      const list = map.get(relay.from) ?? [];
      list.push(relay);
      map.set(relay.from, list);
    }
    for (const list of map.values()) list.reverse();
    return map;
  });

  protected readonly availableSegments = computed(() =>
    this.segments().map((segment) => ({
      ...segment,
      passed: this.passCount().has(segment.index),
    })),
  );

  constructor() {
    effect(() => {
      this.agents().length;
      this.agentEls();
      this.colEls();
      untracked(() => this.measure());
    });
    effect((onCleanup) => {
      const root = this.rootRef()?.nativeElement;
      if (!root || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(root);
      onCleanup(() => observer.disconnect());
    });
    effect((onCleanup) => {
      let alive = true;
      void document.fonts?.ready.then(
        () => {
          if (alive) this.measure();
          return undefined;
        },
        () => undefined,
      );
      onCleanup(() => {
        alive = false;
      });
    });
  }

  protected readonly costText = renderCost;
  protected readonly initials = initials;
  protected readonly roundValue = round;

  /** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
  protected hasRestore(): boolean {
    const emitter = this.onRestore as unknown as { listeners: unknown[] | null };
    return (emitter.listeners?.length ?? 0) > 0;
  }

  protected rootStyle(): string {
    return cssText({ "--n": this.agents().length });
  }

  protected colStyle(channel: number): string {
    return cssText({ "--c": channel });
  }

  protected streakStyle(length: number, shift: number, opacity: number): string {
    return cssText({ "--len": `${round(length)}px`, "--shift": `${shift}px`, "--o": opacity });
  }

  protected ghostStyle(carried: DragState): string {
    return cssText({ left: carried.x + 12, top: carried.y + 12 });
  }

  protected agentIndex(id: string): number {
    return this.agents().findIndex((agent) => agent.id === id);
  }

  protected workingFor(agent: RelayAgent): RelayTask | undefined {
    return this.tasks().find((task) => task.status === "working" && task.agent === agent.id);
  }

  protected currentFor(agent: RelayAgent, index: number): RelayTask | undefined {
    const working = this.workingFor(agent);
    if (working) return working;
    if (index !== 0) return undefined;
    return this.tasks().find((task) => task.status === "todo");
  }

  protected moreFor(index: number, task: RelayTask): number {
    if (index !== 0 || task.status !== "todo") return 0;
    const todos = this.tasks().filter((entry) => entry.status === "todo").length;
    return todos > 1 ? todos - 1 : 0;
  }

  protected agentLabel(agent: RelayAgent, current: RelayTask | undefined): string {
    if (this.picked()) return `Give the task to ${agent.name}`;
    return current ? `${agent.name} – ${current.title}` : agent.name;
  }

  protected gapState(index: number): "over" | "blocked" | null {
    const drag = this.drag();
    const picked = this.picked();
    const from = drag ? this.agentIndex(drag.relay.from) : picked ? picked.fromIndex : -1;
    if (from < 0) return null;
    if (index <= from) return "blocked";
    if (drag && drag.over === index) return "over";
    return null;
  }

  protected taskOf(relay: Relay): RelayTask | undefined {
    return this.tasks().find((task) => task.title === relay.task);
  }

  protected itemsOf(relay: Relay): RelayItem[] {
    const all = this.items();
    return relay.items
      .map((id) => all.find((item) => item.id === id))
      .filter((entry): entry is RelayItem => Boolean(entry));
  }

  protected cardLost(cardItems: RelayItem[]): boolean {
    return cardItems.some((item) => item.lost);
  }

  protected visibleItems(cardItems: RelayItem[]): RelayItem[] {
    return cardItems.filter((item) => !item.lost);
  }

  protected droppedItems(cardItems: RelayItem[]): RelayItem[] {
    return cardItems.filter((item) => item.lost);
  }

  protected orderedItems(cardItems: RelayItem[]): RelayItem[] {
    return [...this.visibleItems(cardItems), ...this.droppedItems(cardItems)];
  }

  protected visibleLabels(visible: RelayItem[]): string {
    return visible.map((item) => item.label).join(", ");
  }

  protected cardsOf(from: RelayAgent): Relay[] {
    return this.handedFrom().get(from.id) ?? [];
  }

  protected cardWord(
    relay: Relay,
    task: RelayTask | undefined,
    status: RelayTaskStatus,
    held: boolean,
  ): string {
    if (held) return "Now tap an agent";
    if (status === "working") {
      if (!task?.agent) return "Handing on";
      const agent = this.agents().find((entry) => entry.id === task.agent);
      return `With ${agent?.name ?? "an agent"}`;
    }
    if (status === "todo") return STATUS_WORD.todo;
    return task?.note ?? STATUS_WORD[status];
  }

  protected onAgentClick(agent: RelayAgent, index: number, current: RelayTask | undefined): void {
    const picked = this.picked();
    if (picked) {
      if (index > picked.fromIndex) this.assign(picked.relay, index);
      return;
    }
    if (!current) return;
    this.peek.update((value) => (value === agent.id ? null : agent.id));
  }

  protected handleAgentKey(event: KeyboardEvent, index: number): void {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    const picked = this.picked();
    if (picked && index > picked.fromIndex) {
      this.assign(picked.relay, index);
      return;
    }
    const agent = this.agents()[index];
    if (!agent) return;
    const current = this.currentFor(agent, index);
    if (!current) return;
    this.peek.update((value) => (value === agent.id ? null : agent.id));
  }

  protected onCardClick(relay: Relay): void {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    this.openCard.update((value) => (value === relay.id ? null : relay.id));
  }

  protected onCardDoubleClick(relay: Relay, fromIndex: number): void {
    if (!this.taskOf(relay)) return;
    this.picked.set({ relay, fromIndex });
  }

  protected onItemClick(relayId: string, at: number, item: RelayItem): void {
    if (!item.lost) return;
    const key = `${relayId}-${at}`;
    this.openWhy.update((value) => (value === key ? null : key));
  }

  protected restore(relay: Relay, item: RelayItem): void {
    this.onRestore.emit({ relay, item });
    this.openWhy.set(null);
  }

  protected handleCardPointerDown(event: PointerEvent, relay: Relay): void {
    if (event.button !== 0) return;
    this.press = { relay, x: event.clientX, y: event.clientY };
    event.currentTarget instanceof Element &&
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  protected handleCardPointerMove(event: PointerEvent): void {
    const start = this.press;
    if (!start) return;
    const drag = this.drag();
    if (!drag && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
    const root = this.rootRef()?.nativeElement;
    if (!root) return;
    const rootRect = root.getBoundingClientRect();
    const target =
      typeof document.elementFromPoint === "function"
        ? document
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest<HTMLElement>(".ui-ahc__agent")
        : null;
    const raw = target?.getAttribute("data-i");
    const over = raw === null || raw === undefined ? null : Number(raw);
    this.suppressClick = true;
    this.drag.set({
      relay: start.relay,
      x: event.clientX - rootRect.left,
      y: event.clientY - rootRect.top,
      over: Number.isNaN(over) ? null : over,
    });
  }

  protected handleCardPointerUp(): void {
    const start = this.press;
    const current = this.drag();
    this.press = null;
    if (!start) return;
    this.drag.set(null);
    if (!current) return;
    const from = this.agentIndex(start.relay.from);
    if (from >= 0 && current.over !== null && current.over > from) {
      this.assign(start.relay, current.over);
    }
  }

  private assign(relay: Relay, toIndex: number): void {
    const task = this.tasks().find((entry) => entry.title === relay.task);
    const agent = this.agents()[toIndex];
    if (task && agent) this.onAssign.emit({ task, agent });
    this.picked.set(null);
  }

  private measure(): void {
    const root = this.rootRef()?.nativeElement;
    const flow = this.flowRef()?.nativeElement;
    const agents = this.agents();
    if (!root || !flow || agents.length < 2) {
      this.segments.set([]);
      return;
    }
    const rootRect = root.getBoundingClientRect();
    // Scaled preview panes report transformed rects; the SVG is drawn in
    // layout pixels, so divide by the transform scale. The elbows straddle the
    // midpoint of the row gap so they stay visible when the preview shrinks it.
    const scale = root.offsetWidth ? rootRect.width / root.offsetWidth : 1;
    const rectOf = (element: Element) => {
      const rect = element.getBoundingClientRect();
      return {
        x: (rect.left - rootRect.left) / scale,
        y: (rect.top - rootRect.top) / scale,
        w: rect.width / scale,
        h: rect.height / scale,
      };
    };
    const agentEls = this.agentEls().map((ref) => ref.nativeElement);
    const colEls = this.colEls().map((ref) => ref.nativeElement);
    const next: Segment[] = [];
    for (let i = 0; i < agents.length - 1; i += 1) {
      const fromAgent = agentEls[i];
      const toAgent = agentEls[i + 1];
      const column = colEls[i];
      if (!fromAgent || !toAgent || !column) continue;
      const fromBox = rectOf(fromAgent);
      const toBox = rectOf(toAgent);
      const colBox = rectOf(column);
      const ax = fromBox.x + fromBox.w / 2;
      const bx = toBox.x + toBox.w / 2;
      const bottom = fromBox.y + fromBox.h;
      const colTop = colBox.y;
      const colCenter = colBox.x + colBox.w / 2;
      const leftX = colCenter - 14;
      const rightX = colCenter + 14;
      const mid = round(bottom + (colTop - bottom) / 2);
      const elbow = (x1: number, y1: number, x2: number, y2: number): string => {
        const dx = x2 - x1;
        if (Math.abs(dx) < 2) return `M${round(x1)} ${round(y1)}V${round(y2)}`;
        const radius = Math.max(
          0,
          Math.min(8, Math.abs(dx) / 2, Math.abs(mid - y1) - 1, Math.abs(y2 - mid) - 1),
        );
        const sx = Math.sign(dx);
        const sy = Math.sign(mid - y1);
        const ey = Math.sign(y2 - mid);
        return `M${round(x1)} ${round(y1)}V${round(mid - sy * radius)}Q${round(x1)} ${mid} ${round(
          x1 + sx * radius,
        )} ${mid}H${round(x2 - sx * radius)}Q${round(x2)} ${mid} ${round(x2)} ${round(
          mid + ey * radius,
        )}V${round(y2)}`;
      };
      const a = elbow(ax, bottom, leftX, colTop);
      const b = elbow(rightX, colTop, bx, bottom);
      const lengthA = Math.abs(mid - bottom) + Math.abs(leftX - ax) + Math.abs(colTop - mid);
      const lengthB = Math.abs(mid - colTop) + Math.abs(bx - rightX) + Math.abs(bottom - mid);
      next.push({
        index: i,
        a,
        b,
        lengthA,
        lengthB,
        ax,
        bx,
        bottom,
        leftX,
        rightX,
        colTop,
        passed: false,
      });
    }
    this.segments.set(next);
  }
}
