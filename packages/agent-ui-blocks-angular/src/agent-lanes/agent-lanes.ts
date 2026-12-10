import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  afterRenderEffect,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Popover as UiPopover, PopoverContent as UiPopoverContent } from "@ui-sdk/angular/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-lanes/agent-lanes.css";

export type LaneTaskStatus = "done" | "running" | "waiting" | "failed";
export type LaneTime = number | Date;

export interface LaneAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown> | null;
}

export interface LaneTask {
  id: string;
  agentId: string;
  title: string;
  status: LaneTaskStatus;
  start: LaneTime;
  end?: LaneTime;
  relayTo?: string;
  ask?: string;
  summary?: readonly string[];
  tools?: readonly TemplateRef<unknown>[];
}

export interface AgentLanesProps {
  agents: readonly LaneAgent[];
  tasks: readonly LaneTask[];
  span?: number;
  now?: number;
  onApprove?: (task: LaneTask) => void;
  onReject?: (task: LaneTask) => void;
  onOpen?: (task: LaneTask) => void;
  title?: string;
  highlight?: string;
  className?: string;
}

const DEFAULT_SPAN = 30 * 60 * 1000;
/** One lane: the height the stylesheet reads as `--ui-alc-row`, and the spacing of the grid. */
const ROW = 48;
const MINUTE = 60 * 1000;
/** Tick steps in minutes; the first one that leaves at most six marks is the document's grid. */
const TICK_MINUTES = [1, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440];
const SLIDE_MS = 420;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

const WORD: Record<LaneTaskStatus, string> = {
  done: "Done",
  running: "Running",
  waiting: "Needs you",
  failed: "Failed",
};

function msOf(value: LaneTime): number {
  return typeof value === "number" ? value : value.getTime();
}

/** Duration text: minutes below an hour, then hours, then days. */
function timeText(value: number): string {
  const minutes = Math.max(0, Math.round(value / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 === 0 ? `${hours}h` : `${hours}h ${minutes % 60}m`;
  return hours % 24 === 0
    ? `${Math.floor(hours / 24)}d`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** The first letter or digit of every word, at most two characters. */
function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .map((word) => Array.from(word).find((character) => /[\p{L}\p{N}]/u.test(character)))
    .filter((character): character is string => character !== undefined);
  return letters.join("").slice(0, 2).toUpperCase();
}

/** A settled decision: approve restarts the task, reject closes it at the current clock. */
interface LaneOverride {
  status: LaneTaskStatus;
  end?: number;
}

interface LaneCurve {
  key: string;
  d: string;
  live: boolean;
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

let nextUid = 0;

@Component({
  selector: "dz-agent-lanes",
  imports: [NgTemplateOutlet, UiPopover, UiPopoverContent],
  styles: [":where(:host) { display: contents; }"],
  host: { "(document:keydown.escape)": "dismiss()" },
  template: `
    <div
      #root
      uiPopover
      [attr.class]="rootClass()"
      [open]="opened() !== null"
      [dismissible]="false"
      (openChange)="onPopoverChange($event)"
    >
      <div class="ui-alc__card">
        <header class="ui-alc__bar">
          <span class="ui-alc__spark">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                fill="currentColor"
              ></path>
              <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
            </svg>
          </span>
          <span class="ui-alc__title" [attr.title]="title()">{{ title() }}</span>
          <span class="ui-alc__summary">
            <span data-kind="running">{{ running() }} running</span>
            @if (waiting() > 0) {
              <span data-kind="needs"
                >{{ waiting() }} {{ waiting() === 1 ? "needs" : "need" }} you</span
              >
            }
          </span>
          <span class="ui-alc__window">Last {{ windowText() }}</span>
        </header>

        <div #body class="ui-alc__body" [attr.style]="bodyStyle()">
          <ul class="ui-alc__agents">
            @for (agent of agents(); track agent.id) {
              <li class="ui-alc__agent" [attr.data-faded]="faded(agent.id)">
                <span class="ui-alc__avatar" [attr.data-logo]="agent.avatar ? '' : null">
                  @if (agent.avatar) {
                    <ng-container *ngTemplateOutlet="agent.avatar" />
                  } @else {
                    {{ initials(agent.name) }}
                  }
                </span>
                <span class="ui-alc__who" [attr.data-state]="stateOf(agent.id)">
                  <span class="ui-alc__name-line">
                    <span class="ui-alc__name" dir="auto" [attr.title]="agent.name">
                      {{ agent.name }}
                    </span>
                    <span
                      class="ui-alc__state"
                      [attr.data-show]="stateOf(agent.id) === 'running' ? null : ''"
                      [attr.aria-hidden]="stateOf(agent.id) === 'running'"
                    >
                      <span>{{ stateOf(agent.id) === "waiting" ? "Needs you" : "Idle" }}</span>
                    </span>
                  </span>
                  <span class="ui-alc__model">
                    @if (agent.model !== undefined) {
                      <span class="ui-alc__model-name" [attr.title]="agent.model">
                        {{ agent.model }}
                      </span>
                    }
                  </span>
                </span>
              </li>
            }
          </ul>

          <div class="ui-alc__track">
            <div class="ui-alc__grid" aria-hidden="true">
              @for (mark of ago(); track mark) {
                <span class="ui-alc__tick" [attr.style]="tickStyle(mark)">
                  <span>−{{ timeText(mark) }}</span>
                </span>
              }
            </div>

            <div class="ui-alc__clip">
              <div class="ui-alc__layer" [attr.style]="layerStyle()">
                <svg
                  class="ui-alc__curves"
                  [attr.viewBox]="'0 0 1000 ' + agents().length * ROW"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  @for (curve of curves(); track curve.key) {
                    <path
                      [attr.d]="curve.d"
                      [attr.data-live]="curve.live ? '' : null"
                      vectorEffect="non-scaling-stroke"
                    ></path>
                  }
                </svg>

                @for (agent of agents(); track agent.id; let index = $index) {
                  <ul
                    class="ui-alc__lane"
                    [attr.aria-label]="laneLabel(agent)"
                    [attr.data-faded]="faded(agent.id)"
                    [attr.style]="'top: ' + index * ROW + 'px'"
                  >
                    @for (task of tasksFor(agent.id); track task.id) {
                      <li
                        class="ui-alc__slot"
                        [attr.data-status]="task.status"
                        [attr.style]="slotStyle(task)"
                      >
                        <button
                          type="button"
                          class="ui-alc__block"
                          [attr.data-task]="task.id"
                          [attr.data-status]="task.status"
                          [attr.title]="task.title"
                          [attr.style]="blockStyle(task)"
                          [attr.data-open]="opened() === task.id ? '' : null"
                          [attr.aria-expanded]="opened() === task.id"
                          [attr.aria-controls]="uid + '-' + task.id"
                          [attr.aria-label]="blockLabel(agent, task)"
                          (click)="toggleTask(task.id)"
                        >
                          @if (task.tools && task.tools.length > 0) {
                            <span class="ui-alc__tools" aria-hidden="true">
                              @for (tool of firstTools(task); track $index) {
                                <span class="ui-alc__tool">
                                  <ng-container *ngTemplateOutlet="tool" />
                                </span>
                              }
                            </span>
                          }
                          <span class="ui-alc__label" dir="auto">{{ task.title }}</span>
                        </button>
                        @if (task.status === "waiting") {
                          <span class="ui-alc__flag" aria-hidden="true">
                            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                              <path d="M6 1.8 10.8 10H1.2L6 1.8Z" fill="currentColor"></path>
                            </svg>
                            Needs you
                          </span>
                        }
                      </li>
                    }
                  </ul>
                }
              </div>
            </div>

            @if (openTask(); as task) {
              @if (openAgent(); as agent) {
                @if (task.status === "waiting") {
                  <div
                    *uiPopoverContent="{ inline: true, initialFocus: '.ui-alc__btn--primary' }"
                    class="ui-alc__pop ui-alc__ask"
                    [attr.id]="uid + '-' + task.id"
                    role="dialog"
                    [attr.aria-label]="'Decide: ' + task.title"
                    [attr.data-up]="up() ? '' : null"
                    [attr.style]="askStyle(task)"
                  >
                    <span class="ui-alc__ask-title" dir="auto">{{ task.title }}</span>
                    @if (task.ask !== undefined) {
                      <span class="ui-alc__ask-text" dir="auto">{{ task.ask }}</span>
                    }
                    <span class="ui-alc__ask-actions">
                      <button type="button" class="ui-alc__btn" (click)="decide(task, false)">
                        Reject
                      </button>
                      <button
                        type="button"
                        class="ui-alc__btn ui-alc__btn--primary"
                        (click)="decide(task, true)"
                      >
                        Approve
                      </button>
                    </span>
                  </div>
                } @else {
                  <div
                    *uiPopoverContent="{ inline: true }"
                    class="ui-alc__pop ui-alc__tip"
                    [attr.id]="uid + '-' + task.id"
                    role="tooltip"
                    [attr.data-up]="up() ? '' : null"
                    [attr.style]="tipStyle(task)"
                  >
                    <span class="ui-alc__tip-head">
                      <span class="ui-alc__tip-name" dir="auto">{{ agent.name }}</span>
                      <span>· {{ WORD[task.status] }} · {{ tipDuration(task) }}</span>
                    </span>
                    @if (task.summary !== undefined && task.summary.length > 0) {
                      <ul class="ui-alc__tip-list">
                        @for (point of task.summary; track point) {
                          <li dir="auto">{{ point }}</li>
                        }
                      </ul>
                    } @else {
                      <span class="ui-alc__tip-title" dir="auto">{{ task.title }}</span>
                    }
                    @if (canOpen()) {
                      <button type="button" class="ui-alc__tip-open" (click)="onOpen.emit(task)">
                        Open
                      </button>
                    }
                  </div>
                }
              }
            }

            <span class="ui-alc__now" aria-hidden="true">
              <span>now</span>
            </span>
          </div>
        </div>
      </div>
      <span class="ui-alc__sr" aria-live="polite">{{ srText() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentLanes {
  readonly agents = input.required<readonly LaneAgent[]>();
  readonly tasks = input.required<readonly LaneTask[]>();
  readonly span = input(DEFAULT_SPAN);
  readonly now = input<number>();
  readonly onApprove = output<LaneTask>();
  readonly onReject = output<LaneTask>();
  readonly onOpen = output<LaneTask>();
  readonly title = input("Agents");
  readonly highlight = input<string>();
  readonly className = input("");

  protected readonly uid = `dz-alc-${++nextUid}`;
  protected readonly ROW = ROW;
  protected readonly WORD = WORD;
  protected readonly timeText = timeText;
  protected readonly initials = initials;

  private readonly clock = useNow(
    () => this.now() === undefined,
    () => this.now(),
    250,
  );
  /** Read once, on the first pass that has the inputs; the layer stays anchored there. */
  private originValue: number | undefined;

  protected readonly overrides = signal<Record<string, LaneOverride>>({});
  protected readonly opened = signal<string | null>(null);

  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly body = viewChild<ElementRef<HTMLDivElement>>("body");

  protected readonly rootClass = computed(() => cn("ui-alc", this.className()));

  private readonly effective = computed(() => {
    const overrides = this.overrides();
    return this.tasks().map((task) => {
      const override = overrides[task.id];
      return override === undefined ? task : { ...task, ...override };
    });
  });

  protected readonly running = computed(
    () => this.effective().filter((task) => task.status === "running").length,
  );
  protected readonly waiting = computed(
    () => this.effective().filter((task) => task.status === "waiting").length,
  );
  protected readonly windowText = computed(() => timeText(this.span()));

  private originOf(): number {
    if (this.originValue === undefined) this.originValue = this.clock();
    return this.originValue;
  }

  private from(): number {
    return this.originOf() - this.span();
  }

  private shift(): number {
    return ((this.clock() - this.originOf()) / this.span()) * 100;
  }

  private pos(value: number): number {
    return ((value - this.originOf()) / this.span()) * 100 + 100;
  }

  private readonly visible = computed(() =>
    this.effective().filter((task) => msOf(task.end ?? this.clock()) > this.from()),
  );

  protected readonly ago = computed(() => {
    const span = this.span();
    const step =
      (TICK_MINUTES.find((minutes) => span / (minutes * MINUTE) <= 6) ??
        Math.ceil(span / (24 * 360 * MINUTE)) * 1440) * MINUTE;
    const marks: number[] = [];
    for (let mark = span - step; mark > 0; mark -= step) marks.push(mark);
    return marks;
  });

  protected readonly curves = computed<LaneCurve[]>(() => {
    const clock = this.clock();
    const agents = this.agents();
    const effective = this.effective();
    const out: LaneCurve[] = [];
    for (const task of this.visible()) {
      const target =
        task.relayTo === undefined ? undefined : effective.find((item) => item.id === task.relayTo);
      if (target === undefined) continue;
      const fromLane = agents.findIndex((agent) => agent.id === task.agentId);
      const toLane = agents.findIndex((agent) => agent.id === target.agentId);
      if (fromLane < 0 || toLane < 0) continue;
      const startX = this.pos(msOf(task.end ?? clock)) * 10;
      const endX = this.pos(msOf(target.start)) * 10;
      const startY = fromLane * ROW + ROW / 2;
      const endY = toLane * ROW + ROW / 2;
      const control = Math.max(24, Math.abs(endX - startX) / 2);
      out.push({
        key: `${task.id}>${target.id}`,
        d: `M ${startX} ${startY} C ${startX + control} ${startY}, ${endX - control} ${endY}, ${endX} ${endY}`,
        live: target.status === "running",
      });
    }
    return out;
  });

  private readonly measured: {
    value: { height: number; rows: Map<string, number> } | null;
  } = { value: null };
  private heightDone: (() => void) | null = null;

  constructor() {
    afterRenderEffect((onCleanup) => {
      const body = this.body()?.nativeElement;
      if (!body) return;
      const agents = this.agents();
      const rows = new Map(agents.map((agent, index): [string, number] => [agent.id, index * ROW]));
      const height = body.offsetHeight;
      const previous = this.measured.value;
      this.measured.value = { height, rows };
      if (previous === null) return;
      if (
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      const agentLis = [...body.querySelectorAll<HTMLElement>(".ui-alc__agents > .ui-alc__agent")];
      const lanes = [...body.querySelectorAll<HTMLElement>(".ui-alc__lane")];
      for (const [id, top] of rows) {
        const before = previous.rows.get(id);
        const nodes = [
          agentLis[agents.findIndex((agent) => agent.id === id)],
          lanes[agents.findIndex((agent) => agent.id === id)],
        ].filter((node): node is HTMLElement => node !== undefined);
        for (const node of nodes) {
          if (typeof node.animate !== "function") continue;
          if (before === undefined) {
            node.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: SLIDE_MS,
              easing: EASE,
              delay: SLIDE_MS / 3,
            });
          } else if (before !== top) {
            node.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], {
              duration: SLIDE_MS,
              easing: EASE,
            });
          }
        }
      }

      if (previous.height === height || !Number.isFinite(previous.height)) return;
      this.heightDone?.();
      body.style.transition = "none";
      body.style.height = `${previous.height}px`;
      body.style.overflow = "hidden";
      void body.getBoundingClientRect();
      body.style.transition = `height ${SLIDE_MS}ms ${EASE}`;
      body.style.height = `${height}px`;
      let timer = 0;
      const finish = () => {
        window.clearTimeout(timer);
        body.style.transition = "";
        body.style.height = "";
        body.style.overflow = "";
        this.heightDone = null;
      };
      const onEnd = (event: TransitionEvent) => {
        if (event.target === body && event.propertyName === "height") finish();
      };
      body.addEventListener("transitionend", onEnd);
      timer = window.setTimeout(finish, SLIDE_MS + 120);
      this.heightDone = finish;
      onCleanup(() => {
        window.clearTimeout(timer);
        body.removeEventListener("transitionend", onEnd);
        finish();
      });
    });
    effect((onCleanup) => {
      if (this.opened() === null) return;
      const away = (event: PointerEvent) => {
        const target = event.target instanceof Node ? event.target : null;
        if (target && this.rootRef()?.nativeElement.contains(target)) return;
        this.opened.set(null);
      };
      document.addEventListener("pointerdown", away);
      onCleanup(() => document.removeEventListener("pointerdown", away));
    });
  }

  protected readonly openTask = computed(() => {
    const id = this.opened();
    if (id === null) return undefined;
    return this.visible().find((task) => task.id === id);
  });

  protected readonly laneIndex = computed(() => {
    const task = this.openTask();
    return task === undefined ? -1 : this.agents().findIndex((agent) => agent.id === task.agentId);
  });

  protected readonly up = computed(() => this.laneIndex() >= this.agents().length / 2);

  protected readonly openAgent = computed(() => {
    const index = this.laneIndex();
    return index < 0 ? undefined : this.agents()[index];
  });

  protected readonly canOpen = computed(() => hasListeners(this.onOpen));
  protected readonly srText = computed(() => {
    const waiting = this.waiting();
    return waiting > 0
      ? `${waiting} task${waiting === 1 ? "" : "s"} need you`
      : `${this.running()} running`;
  });

  protected readonly bodyStyle = computed(() => cssText({ "--rows": this.agents().length }));
  protected readonly layerStyle = computed(() =>
    cssText({ transform: `translateX(${-this.shift()}%)` }),
  );

  protected faded(agentId: string): string | null {
    const highlight = this.highlight();
    return highlight && highlight !== agentId ? "" : null;
  }

  protected laneLabel(agent: LaneAgent): string {
    return `${agent.name}'s tasks`;
  }

  protected stateOf(agentId: string): string {
    return this.currentOf(agentId)?.status ?? "idle";
  }

  private currentOf(agentId: string): LaneTask | undefined {
    return this.effective().find(
      (task) =>
        task.agentId === agentId && (task.status === "running" || task.status === "waiting"),
    );
  }

  protected tasksFor(agentId: string): readonly LaneTask[] {
    return this.visible().filter((task) => task.agentId === agentId);
  }

  protected firstTools(task: LaneTask): readonly TemplateRef<unknown>[] {
    return task.tools === undefined ? [] : task.tools.slice(0, 3);
  }

  protected tickStyle(mark: number): string {
    return cssText({ left: `${100 - (mark / this.span()) * 100}%` });
  }

  protected slotStyle(task: LaneTask): string {
    const start = msOf(task.start);
    const end = task.end === undefined ? this.clock() : msOf(task.end);
    const width = ((end - start) / this.span()) * 100;
    return cssText({ left: `${this.pos(start)}%`, width: `${width}%` });
  }

  protected blockStyle(task: LaneTask): string {
    const start = msOf(task.start);
    const end = task.end === undefined ? this.clock() : msOf(task.end);
    const from = this.from();
    const clipped =
      task.end === undefined && start < from && end > from ? (from - start) / (end - start) : 0;
    return clipped > 0 ? cssText({ "padding-left": `calc(${clipped * 100}% + 40px)` }) : "";
  }

  protected tipDuration(task: LaneTask): string {
    return timeText(msOf(task.end ?? this.clock()) - msOf(task.start));
  }

  protected blockLabel(agent: LaneAgent, task: LaneTask): string {
    const duration = timeText(
      (task.end === undefined ? this.clock() : msOf(task.end)) - msOf(task.start),
    );
    return `${agent.name}: ${task.title} – ${WORD[task.status]}${
      task.status === "done" ? `, took ${duration}` : `, ${duration}`
    }`;
  }

  protected askStyle(task: LaneTask): string {
    const index = this.laneIndex();
    return cssText({
      top: `${this.up() ? index * ROW + 6 : index * ROW + ROW - 6}px`,
      right: `${100 - this.pos(msOf(task.end ?? this.clock()))}%`,
    });
  }

  protected tipStyle(task: LaneTask): string {
    const index = this.laneIndex();
    const mid =
      (Math.max(0, this.pos(msOf(task.start))) + this.pos(msOf(task.end ?? this.clock()))) / 2;
    return cssText({
      top: `${this.up() ? index * ROW + 6 : index * ROW + ROW - 6}px`,
      left: `${Math.max(14, Math.min(86, mid))}%`,
    });
  }

  protected onPopoverChange(next: boolean): void {
    if (!next) this.opened.set(null);
  }

  protected toggleTask(id: string): void {
    this.opened.update((current) => (current === id ? null : id));
  }

  protected decide(task: LaneTask, approve: boolean): void {
    this.opened.set(null);
    const emitter = approve ? this.onApprove : this.onReject;
    if (hasListeners(emitter)) {
      emitter.emit(task);
      return;
    }
    this.overrides.update((current) => ({
      ...current,
      [task.id]: approve ? { status: "running" } : { status: "failed", end: this.clock() },
    }));
  }

  protected dismiss(): void {
    const id = this.opened();
    if (id === null) return;
    this.opened.set(null);
    const host = this.rootRef()?.nativeElement;
    host?.querySelector<HTMLElement>(`[data-task="${id}"]`)?.focus();
  }
}
