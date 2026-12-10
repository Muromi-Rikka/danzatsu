import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-inbox/agent-inbox.css";

export type AgentTaskStatus = "running" | "waiting" | "done" | "failed";
export type AgentInboxView = "board" | "list";
export type AgentInboxLane = "needs" | "running" | "done";

export interface AgentTaskStep {
  label: string;
  time?: string;
}

export interface AgentTask {
  id: string;
  title: string;
  description?: string;
  agent: string;
  status: AgentTaskStatus;
  startedAt?: number;
  elapsed?: number;
  tools?: number;
  sources?: number;
  steps?: AgentTaskStep[];
}

export interface AgentInboxProps {
  tasks: AgentTask[];
  title?: string;
  view?: AgentInboxView;
  defaultView?: AgentInboxView;
  lanes?: AgentInboxLane[];
  highlight?: string;
  className?: string;
}

const LANES: { id: AgentInboxLane; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "running", label: "Running" },
  { id: "done", label: "Done" },
];

const STATUS_WORD: Record<AgentTaskStatus, string> = {
  running: "Running",
  waiting: "Waiting for you",
  done: "Done",
  failed: "Failed",
};

const SETTLE_MS = 900;
const GLIDE_MS = 560;
const ENTER_MS = 380;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";
const LAST_STEPS = 4;
const COUNT_CAP = 999;

const compactNumbers = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const fullNumbers = new Intl.NumberFormat("en");

interface Card {
  key: string;
  src: AgentTask;
  id: string;
  title: string;
  description: string;
  agent: string;
  status: AgentTaskStatus;
  startedAt?: number;
  elapsed?: number;
  tools?: number;
  sources?: number;
  steps: AgentTaskStep[];
}

interface Edit {
  status: AgentTaskStatus;
  startedAt: number;
  steps: AgentTaskStep[];
}

function laneOf(status: AgentTaskStatus): AgentInboxLane {
  if (status === "waiting" || status === "failed") return "needs";
  return status === "running" ? "running" : "done";
}

function coerceStatus(status: AgentTaskStatus): AgentTaskStatus {
  return status === "waiting" || status === "done" || status === "failed" ? status : "running";
}

function timeOf(value: unknown): number | undefined {
  const time =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : typeof value === "string"
          ? Date.parse(value)
          : Number.NaN;
  return Number.isFinite(time) ? time : undefined;
}

function amountOf(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function laneCount(count: number): string {
  return count > COUNT_CAP ? `${COUNT_CAP}+` : String(count);
}

function formatClock(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (document.documentElement.dataset.motion === "off") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-aic-spark",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
        fill="currentColor"
      ></path>
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SparkIcon {}

@Component({
  selector: "dz-aic-board-icon",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
      <rect
        x="1.8"
        y="2.2"
        width="3.2"
        height="9.6"
        rx="1"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></rect>
      <rect
        x="8.9"
        y="2.2"
        width="3.2"
        height="6.4"
        rx="1"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></rect>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BoardIcon {}

@Component({
  selector: "dz-aic-list-icon",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
      <path
        d="M2.2 3.6h9.6M2.2 7h9.6M2.2 10.4h9.6"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></path>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ListIcon {}

@Component({
  selector: "dz-aic-state-icon",
  styles: [":where(:host) { display: contents; }"],
  template: `
    @switch (status()) {
      @case ("waiting") {
        <svg width="12" height="12" viewBox="0 0 12 12">
          <path d="M6 1.6 11 10.2H1L6 1.6Z" fill="currentColor"></path>
        </svg>
      }
      @case ("failed") {
        <svg width="12" height="12" viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="4.8" fill="currentColor"></circle>
          <path
            d="M6 3.6v2.8M6 8.3v.1"
            stroke="#fff"
            stroke-width="1.5"
            stroke-linecap="round"
          ></path>
        </svg>
      }
      @case ("running") {
        <svg width="12" height="12" viewBox="0 0 12 12">
          <circle
            cx="6"
            cy="6"
            r="4.6"
            fill="none"
            stroke="currentColor"
            stroke-opacity="0.25"
            stroke-width="1.6"
          ></circle>
          <path
            d="M6 1.4a4.6 4.6 0 0 1 4.6 4.6"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          ></path>
        </svg>
      }
      @default {
        <svg width="12" height="12" viewBox="0 0 12 12">
          <circle cx="6" cy="6" r="3.4" fill="currentColor"></circle>
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class StateIcon {
  readonly status = input.required<AgentTaskStatus>();
}

@Component({
  selector: "dz-aic-sources-icon",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <circle
        cx="5.2"
        cy="5.2"
        r="3.3"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></circle>
      <path
        d="m7.7 7.7 2.6 2.6"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></path>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SourcesIcon {}

@Component({
  selector: "dz-aic-tools-icon",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M7.6 1.6a2.6 2.6 0 0 0-2.4 3.5L1.7 8.6a1.1 1.1 0 0 0 1.6 1.6l3.5-3.5a2.6 2.6 0 0 0 3.5-2.4l-1.5 1.1-1.5-.4-.4-1.5 1.1-1.5c-.1 0-.3-.4-.4-.4Z"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      ></path>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ToolsIcon {}

let nextInboxId = 0;

@Component({
  selector: "dz-agent-inbox",
  imports: [SparkIcon, BoardIcon, ListIcon, StateIcon, SourcesIcon, ToolsIcon],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.data-view]="layout()" (keydown)="onKeyDown($event)">
      <div class="ui-aic__bar">
        <span class="ui-aic__heading">
          <span class="ui-aic__crumb">Agents</span>
          <span class="ui-aic__slash" aria-hidden="true">/</span>
          <span class="ui-aic__heading-title" [attr.title]="title()">{{ title() }}</span>
        </span>
        @if (showViews()) {
          <div class="ui-aic__views" role="radiogroup" aria-label="Layout">
            <button
              type="button"
              role="radio"
              aria-checked="{{ layout() === 'board' }}"
              class="ui-aic__view"
              (click)="setLayout('board')"
            >
              <dz-aic-board-icon />
              Board
            </button>
            <button
              type="button"
              role="radio"
              aria-checked="{{ layout() === 'list' }}"
              class="ui-aic__view"
              (click)="setLayout('list')"
            >
              <dz-aic-list-icon />
              List
            </button>
          </div>
        }
      </div>
      <div class="ui-aic__lanes">
        @for (lane of visibleLanes(); track lane.id) {
          <section class="ui-aic__lane" [attr.aria-label]="lane.label">
            <header class="ui-aic__lane-head">
              <span class="ui-aic__lane-spark" aria-hidden="true"><dz-aic-spark /></span>
              <span class="ui-aic__lane-name">{{ lane.label }}</span>
              <span
                class="ui-aic__count"
                [attr.title]="
                  laneCards(lane.id).length > cap
                    ? fullNumbers.format(laneCards(lane.id).length)
                    : null
                "
              >
                {{ laneCountOf(lane.id) }}
              </span>
            </header>
            <ul class="ui-aic__cards">
              @for (task of laneCards(lane.id); track task.key) {
                <li
                  #laneCard
                  [attr.data-id]="task.id"
                  [attr.data-key]="task.key"
                  class="ui-aic__card"
                  [attr.data-status]="task.status"
                  [attr.data-open]="open() === task.key ? '' : null"
                  [attr.data-faded]="highlight() && highlight() !== task.id ? '' : null"
                >
                  <button
                    type="button"
                    class="ui-aic__card-main"
                    [attr.aria-expanded]="open() === task.key ? 'true' : 'false'"
                    [attr.aria-controls]="foldId(task)"
                    (click)="toggle(task)"
                  >
                    <span class="ui-aic__title-row">
                      <span class="ui-aic__spark"><dz-aic-spark /></span>
                      <span class="ui-aic__title" dir="auto" [attr.title]="task.title">
                        {{ task.title }}
                      </span>
                    </span>
                    @if (task.description) {
                      <span class="ui-aic__desc" dir="auto">{{ task.description }}</span>
                    }
                    <span class="ui-aic__foot">
                      <span
                        class="ui-aic__state"
                        [attr.data-status]="task.status"
                        [attr.data-bare]="clockOf(task) === undefined ? '' : null"
                      >
                        <span
                          class="ui-aic__state-icon"
                          [attr.data-status]="task.status"
                          aria-hidden="true"
                        >
                          <dz-aic-state-icon [status]="task.status" />
                        </span>
                        <span class="ui-aic__state-word">{{ wordOf(task) }}</span>
                        @if (clockOf(task) !== undefined) {
                          <span class="ui-aic__time">{{ formatClock(clockOf(task)!) }}</span>
                        }
                      </span>
                      <span class="ui-aic__meta">
                        @if (task.sources !== undefined) {
                          <span [attr.title]="'Sources read: ' + fullNumbers.format(task.sources)">
                            <dz-aic-sources-icon />
                            {{ compactNumbers.format(task.sources) }}
                          </span>
                        }
                        @if (task.tools !== undefined) {
                          <span [attr.title]="'Tool calls: ' + fullNumbers.format(task.tools)">
                            <dz-aic-tools-icon />
                            {{ compactNumbers.format(task.tools) }}
                          </span>
                        }
                      </span>
                    </span>
                  </button>
                  <div
                    [id]="foldId(task)"
                    class="ui-aic__fold"
                    [attr.data-open]="open() === task.key ? '' : null"
                    [attr.inert]="open() === task.key ? null : ''"
                  >
                    <div class="ui-aic__clip">
                      <div class="ui-aic__more">
                        @if (task.agent) {
                          <div class="ui-aic__agent" dir="auto">{{ task.agent }}</div>
                        }
                        @if (task.steps.length > 0) {
                          <ol class="ui-aic__steps">
                            @for (step of lastSteps(task); track $index; let index = $index) {
                              <li
                                [attr.data-last]="index === lastSteps(task).length - 1 ? '' : null"
                              >
                                <span dir="auto">{{ step.label }}</span>
                                @if (step.time) {
                                  <time dir="auto">{{ step.time }}</time>
                                }
                              </li>
                            }
                          </ol>
                        }
                        <div class="ui-aic__actions">
                          @if (task.status === "waiting") {
                            <button type="button" class="ui-aic__btn" (click)="reject(task)">
                              Reject
                            </button>
                            <button
                              type="button"
                              class="ui-aic__btn ui-aic__btn--primary"
                              (click)="approve(task)"
                            >
                              Approve
                            </button>
                          }
                          @if (task.status === "failed") {
                            <button
                              type="button"
                              class="ui-aic__btn ui-aic__btn--primary"
                              (click)="retry(task)"
                            >
                              Retry
                            </button>
                          }
                          @if ((task.status === "running" || task.status === "done") && hasOpen()) {
                            <button type="button" class="ui-aic__btn" (click)="openTask(task)">
                              Open
                            </button>
                          }
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              }
              @if (laneCards(lane.id).length === 0) {
                <li class="ui-aic__empty">Nothing here</li>
              }
            </ul>
          </section>
        }
      </div>
      <span class="ui-aic__sr" aria-live="polite">
        {{ needs() }} {{ needs() === 1 ? "needs" : "need" }} you, {{ runningCount() }} running
      </span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentInbox {
  readonly tasks = input.required<AgentTask[]>();
  readonly title = input("Agent inbox");
  readonly view = input<AgentInboxView>();
  readonly defaultView = input<AgentInboxView>("board");
  readonly lanes = input<AgentInboxLane[]>();
  readonly highlight = input<string>();
  readonly className = input("");

  readonly onApprove = output<AgentTask>();
  readonly onReject = output<AgentTask>();
  readonly onRetry = output<AgentTask>();
  readonly onOpen = output<AgentTask>();
  readonly onViewChange = output<AgentInboxView>();

  protected readonly cap = COUNT_CAP;
  protected readonly fullNumbers = fullNumbers;
  protected readonly compactNumbers = compactNumbers;
  protected readonly formatClock = formatClock;

  private readonly uid = `dz-aic-${nextInboxId++}`;
  private readonly layoutState = useChange<AgentInboxView>(
    () => this.view(),
    () => this.defaultView(),
    (next) => this.onViewChange.emit(next),
  );
  protected readonly layout = this.layoutState.value;

  protected readonly edits = signal<Record<string, Edit>>({});
  protected readonly open = signal<string | null>(null);
  protected readonly shown = signal<Record<string, AgentInboxLane>>({});
  private readonly mountedAt = Date.now();

  protected readonly cards = computed<Card[]>(() => {
    const seen = new Map<string, number>();
    const list: Card[] = [];
    const edits = this.edits();
    for (const raw of Array.isArray(this.tasks()) ? this.tasks() : []) {
      if (!raw || typeof raw !== "object") continue;
      const id = raw.id ?? "";
      const duplicate = seen.get(id) ?? 0;
      seen.set(id, duplicate + 1);
      const key = duplicate ? `${id}#${duplicate}` : id;
      const edit = edits[key];
      const merged = edit ? { ...raw, ...edit } : raw;
      const steps = (Array.isArray(merged.steps) ? merged.steps : [])
        .filter((step) => step && typeof step === "object" && (step.label ?? "").trim() !== "")
        .map((step) => ({ label: step.label, time: step.time || undefined }));
      list.push({
        key,
        src: raw,
        id,
        title: (merged.title ?? "").trim() || "Untitled task",
        description: typeof merged.description === "string" ? merged.description.trim() : "",
        agent: (merged.agent ?? "").trim(),
        status: coerceStatus(merged.status),
        startedAt: timeOf(merged.startedAt),
        elapsed: amountOf(merged.elapsed),
        tools: amountOf(merged.tools),
        sources: amountOf(merged.sources),
        steps,
      });
    }
    return list;
  });

  protected readonly nowTick = useNow(
    () => this.cards().some((card) => card.status === "running" || card.status === "waiting"),
    () => undefined,
  );

  protected readonly visibleLanes = computed(() => {
    const lanes = this.lanes();
    return LANES.filter((lane) => !lanes || lanes.includes(lane.id));
  });
  protected readonly needs = computed(
    () =>
      this.cards().filter((card) => card.status === "waiting" || card.status === "failed").length,
  );
  protected readonly runningCount = computed(
    () => this.cards().filter((card) => card.status === "running").length,
  );
  protected readonly hasViewChange = computed(() => hasListeners(this.onViewChange));
  protected readonly hasOpen = computed(() => hasListeners(this.onOpen));
  protected readonly hasApprove = computed(() => hasListeners(this.onApprove));
  protected readonly hasReject = computed(() => hasListeners(this.onReject));
  protected readonly hasRetry = computed(() => hasListeners(this.onRetry));
  protected readonly showViews = computed(() => this.view() === undefined || this.hasViewChange());
  protected readonly rootClass = computed(() => cn("ui-aic", this.className()));
  protected readonly flipKey = computed(() => `${JSON.stringify(this.shown())}|${this.layout()}`);

  private readonly host = inject(ElementRef);
  private readonly cardRefs = viewChildren<ElementRef<HTMLElement>>("laneCard");
  private rects = new Map<string, DOMRect>();
  private flipState: string | null = null;
  private firstShown: Record<string, AgentInboxLane> | undefined;

  constructor() {
    effect((onCleanup) => {
      const cards = this.cards();
      const shown = this.shown();
      if (!cards.some((card) => shown[card.key] !== laneOf(card.status))) return;
      const timer = window.setTimeout(
        () =>
          this.shown.set(Object.fromEntries(cards.map((card) => [card.key, laneOf(card.status)]))),
        motionAllowed() ? SETTLE_MS : 0,
      );
      onCleanup(() => window.clearTimeout(timer));
    });

    afterRenderEffect(() => {
      const key = this.flipKey();
      const nodes = Array.from(
        (this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".ui-aic__card"),
      );
      const next = new Map<string, DOMRect>();
      for (const node of nodes) {
        const nodeKey = node.dataset["key"];
        if (nodeKey !== undefined) next.set(nodeKey, node.getBoundingClientRect());
      }
      const previous = this.flipState;
      this.flipState = key;
      const before = this.rects;
      this.rects = next;
      if (previous === null || previous === key || !motionAllowed()) return;
      if (typeof HTMLElement.prototype.animate !== "function") return;
      for (const node of nodes) {
        const nodeKey = node.dataset["key"];
        if (nodeKey === undefined) continue;
        const previousRect = before.get(nodeKey);
        const nextRect = next.get(nodeKey);
        if (!nextRect) continue;
        if (!previousRect) {
          node.animate(
            [
              { opacity: 0, transform: "translateY(6px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: ENTER_MS, easing: EASE },
          );
          continue;
        }
        const dx = previousRect.left - nextRect.left;
        const dy = previousRect.top - nextRect.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        node.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)`, zIndex: "2" },
            { transform: "none", zIndex: "2" },
          ],
          { duration: GLIDE_MS, easing: EASE },
        );
      }
    });
  }

  protected setLayout(next: AgentInboxView): void {
    this.layoutState.set(next);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const key = this.open();
    if (event.key !== "Escape" || key === null) return;
    event.stopPropagation();
    const card = this.cardRefs().find((ref) => ref.nativeElement.dataset["key"] === key);
    card?.nativeElement
      .querySelector<HTMLElement>(".ui-aic__card-main")
      ?.focus({ preventScroll: true });
    this.open.set(null);
  }

  protected toggle(card: Card): void {
    this.open.set(this.open() === card.key ? null : card.key);
  }

  protected openTask(card: Card): void {
    this.onOpen.emit(card.src);
  }

  protected approve(card: Card): void {
    this.settle(card, "running", "You approved – continuing", this.onApprove, this.hasApprove());
  }

  protected reject(card: Card): void {
    this.settle(card, "failed", "You rejected the request", this.onReject, this.hasReject());
  }

  protected retry(card: Card): void {
    this.settle(card, "running", "Retrying", this.onRetry, this.hasRetry());
  }

  private settle(
    card: Card,
    next: AgentTaskStatus,
    label: string,
    handler: { emit: (task: AgentTask) => void },
    bound: boolean,
  ): void {
    if (bound) {
      handler.emit(card.src);
      return;
    }
    this.edits.update((current) => ({
      ...current,
      [card.key]: {
        status: next,
        startedAt: Date.now(),
        steps: [...card.steps, { label, time: "now" }],
      },
    }));
  }

  protected clockOf(card: Card): number | undefined {
    if (card.status === "done") return card.elapsed;
    if (card.status !== "running" && card.status !== "waiting") return undefined;
    const started = card.startedAt ?? this.mountedAt - (card.elapsed ?? 0);
    return this.nowTick() - started;
  }

  protected wordOf(card: Card): string {
    const clock = this.clockOf(card);
    if (card.status === "done") return clock === undefined ? STATUS_WORD.done : "Done in";
    if (card.status === "failed") return STATUS_WORD.failed;
    return `${STATUS_WORD[card.status]} ·`;
  }

  protected foldId(card: Card): string {
    return `${this.uid}-${encodeURIComponent(card.key)}`;
  }

  protected lastSteps(card: Card): AgentTaskStep[] {
    return card.steps.slice(-LAST_STEPS);
  }

  protected laneCards(lane: AgentInboxLane): Card[] {
    const shown = this.shown();
    const baseline = (this.firstShown ??= Object.fromEntries(
      this.cards().map((card) => [card.key, laneOf(card.status)]),
    ));
    return this.cards().filter(
      (card) => (shown[card.key] ?? baseline[card.key] ?? laneOf(card.status)) === lane,
    );
  }

  protected laneCountOf(lane: AgentInboxLane): string {
    return laneCount(this.laneCards(lane).length);
  }
}
