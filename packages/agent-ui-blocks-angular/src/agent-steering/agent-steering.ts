import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { Textarea as UiTextarea } from "@ui-sdk/angular/textarea";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-steering/agent-steering.css";

export type SteerStatus = "running" | "paused" | "done";

export type SteerPick = "next" | "now";

export interface SteerNote {
  id: string;
  text: string;
  picked?: SteerPick;
}

export interface SteerStep {
  id: string;
  title: string;
  status?: "done" | "active" | "pending";
  duration?: number;
  startedAt?: number;
  notes?: SteerNote[];
}

export interface AgentSteeringProps {
  title?: string;
  agent?: string;
  steps?: SteerStep[];
  queue?: SteerNote[];
  status?: SteerStatus;
  startedAt?: number | Date;
  onQueue?: (text: string) => void;
  onInterrupt?: (text: string, queuedId?: string) => void;
  onRemove?: (id: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  draft?: string;
  onDraftChange?: (text: string) => void;
  placeholder?: string;
  highlight?: string[];
  compose?: boolean;
  className?: string;
}

const NO_STEPS: SteerStep[] = [];
const NO_QUEUE: SteerNote[] = [];

const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";
const FIELD_MAX = 60;

function timestamp(value: number | Date): number {
  return typeof value === "number" ? value : value.getTime();
}

/** The header clock floors seconds. */
function formatClock(ms: number): string {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** The step span keeps tenths for everything under a minute. */
function formatStepSpan(ms: number): string {
  if (!Number.isFinite(ms)) return "";
  if (ms < 60_000) return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
  return formatClock(ms);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function shortcutKey(): string {
  if (typeof navigator === "undefined") return "Ctrl";
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";
}

interface Layout {
  signature: string;
  from: Map<string, DOMRect>;
  height: number;
}

let steerUid = 0;

const HOST = ":where(:host) { display: contents; }";

@Component({
  selector: "dz-agent-steering",
  imports: [UiTextarea],
  styles: [HOST],
  template: `
    <div [attr.class]="rootClass()" [attr.data-status]="status()">
      <div #card class="ui-stc__card">
        <header class="ui-stc__head">
          <span class="ui-stc__spark">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                fill="currentColor"
              ></path>
              <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55"></circle>
            </svg>
          </span>
          <div class="ui-stc__heading">
            <span class="ui-stc__title" dir="auto" [attr.title]="title()">{{ title() }}</span>
            <span class="ui-stc__sub">
              @if (agent() !== undefined) {
                <span class="ui-stc__agent" [attr.title]="agent()">{{ agent() }}</span>
                @if (steps().length > 0) {
                  <span class="ui-stc__dot" aria-hidden="true">·</span>
                }
              }
              @if (steps().length > 0) {
                <span class="ui-stc__count">{{ countText() }}</span>
              }
            </span>
          </div>
          <span class="ui-stc__state" [attr.data-status]="status()">
            <span class="ui-stc__pulse" aria-hidden="true"></span>
            {{ stateText() }}
          </span>
          @if (status() === "running" && onPause()) {
            <button
              type="button"
              class="ui-stc__icon-btn"
              aria-label="Pause the run"
              title="Pause"
              (click)="pause()"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <rect x="4.2" y="3.4" width="2.6" height="9.2" rx="0.9" fill="currentColor"></rect>
                <rect x="9.2" y="3.4" width="2.6" height="9.2" rx="0.9" fill="currentColor"></rect>
              </svg>
            </button>
          }
          @if (status() === "paused" && onResume()) {
            <button
              type="button"
              class="ui-stc__icon-btn"
              aria-label="Resume the run"
              title="Resume"
              (click)="resume()"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M5 3.6v8.8c0 .6.6.9 1.1.6l6.6-4.4a.7.7 0 0 0 0-1.2L6.1 3c-.5-.3-1.1 0-1.1.6Z"
                  fill="currentColor"
                ></path>
              </svg>
            </button>
          }
        </header>

        @if (steps().length > 0) {
          <ol class="ui-stc__plan" aria-label="Plan">
            @for (step of steps(); track step.id) {
              <li
                class="ui-stc__step"
                [attr.data-status]="stateOf(step)"
                [attr.data-faded]="faded(step) ? '' : null"
                [attr.aria-current]="stateOf(step) === 'active' ? 'step' : null"
              >
                <div class="ui-stc__step-row">
                  <span
                    class="ui-stc__step-icon"
                    [attr.data-status]="stateOf(step)"
                    aria-hidden="true"
                  >
                    @if (stateOf(step) === "done") {
                      <svg width="16" height="16" viewBox="0 0 16 16">
                        <circle cx="8" cy="8" r="6.5" fill="currentColor"></circle>
                        <path
                          d="m5.4 8.2 1.8 1.8 3.4-3.7"
                          fill="none"
                          stroke="#fff"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        ></path>
                      </svg>
                    } @else if (stateOf(step) === "active") {
                      <svg width="16" height="16" viewBox="0 0 16 16">
                        <circle
                          cx="8"
                          cy="8"
                          r="5.8"
                          fill="none"
                          stroke="currentColor"
                          stroke-opacity="0.2"
                          stroke-width="1.6"
                        ></circle>
                        <path
                          d="M8 2.2a5.8 5.8 0 0 1 5.8 5.8"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.6"
                          stroke-linecap="round"
                        ></path>
                      </svg>
                    } @else {
                      <svg width="16" height="16" viewBox="0 0 16 16">
                        <circle
                          cx="8"
                          cy="8"
                          r="5.8"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-dasharray="2 2.2"
                        ></circle>
                      </svg>
                    }
                  </span>
                  <span class="ui-stc__step-title" dir="auto" [attr.title]="step.title">{{
                    step.title
                  }}</span>
                  <span class="ui-stc__step-time">{{ stepTime(step) }}</span>
                </div>
                @for (note of notesOf(step); track note.id) {
                  <div class="ui-stc__note" [attr.data-picked]="note.picked ?? null">
                    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                      <path
                        d="M3 2.4v3.4c0 .9.7 1.6 1.6 1.6h4.6M7.6 5.6l1.8 1.8-1.8 1.8"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      ></path>
                    </svg>
                    <span class="ui-stc__note-text" dir="auto">{{ note.text }}</span>
                    @if (note.picked !== undefined) {
                      <span class="ui-stc__note-tag">
                        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                          <path
                            d="m2.8 6.2 2 2 4.4-4.6"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          ></path>
                        </svg>
                        {{ note.picked === "now" ? "Interrupted" : "Picked up" }}
                      </span>
                    }
                  </div>
                }
              </li>
            }
          </ol>
        }

        @if (queue().length > 0) {
          <div class="ui-stc__queue">
            <div class="ui-stc__label">
              Queued for the next step <span>{{ count(queue().length) }}</span>
            </div>
            <ul class="ui-stc__queued">
              @for (note of queue(); track note.id) {
                <li class="ui-stc__chip">
                  <span class="ui-stc__chip-text" dir="auto">{{ note.text }}</span>
                  @if (onInterrupt() && open()) {
                    <button
                      type="button"
                      class="ui-stc__chip-btn"
                      [attr.title]="'Apply now (' + shortcut + '↵)'"
                      (click)="interruptQueued(note)"
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                        <path
                          d="M6.9 1 2.6 6.6h3l-.5 4.4 4.3-5.6h-3L6.9 1Z"
                          fill="currentColor"
                        ></path>
                      </svg>
                      Now
                    </button>
                  }
                  @if (onRemove()) {
                    <button
                      type="button"
                      class="ui-stc__chip-x"
                      [attr.aria-label]="'Remove “' + note.text + '”'"
                      (click)="removeNote(note.id)"
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                        <path
                          d="m3.4 3.4 5.2 5.2M8.6 3.4 3.4 8.6"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.4"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        ></path>
                      </svg>
                    </button>
                  }
                </li>
              }
            </ul>
          </div>
        }

        @if (compose()) {
          <div class="ui-stc__compose" [attr.data-disabled]="open() ? null : ''">
            <div class="ui-stc__field" (click)="focusField($event)">
              <textarea
                #field
                uiTextarea
                [id]="fieldId"
                rows="1"
                [value]="text()"
                [disabled]="!open()"
                [attr.placeholder]="open() ? placeholder() : 'The run has finished'"
                aria-label="Steer the agent"
                dir="auto"
                [attr.aria-describedby]="hintId"
                (valueChange)="setText($event)"
                (keydown)="onKeyDown($event)"
              ></textarea>
              <button
                type="button"
                class="ui-stc__send"
                aria-label="Queue for the next step"
                [disabled]="!trimmed() || !open()"
                (click)="send(false)"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              </button>
            </div>
            <div class="ui-stc__hint" [attr.id]="hintId">
              @if (open()) {
                <span><kbd>↵</kbd> next step</span>
                @if (onInterrupt()) {
                  <span
                    ><kbd>{{ shortcut }}</kbd
                    ><kbd>↵</kbd> interrupt now</span
                  >
                }
              } @else {
                <span>Notes still in the queue were not used</span>
              }
            </div>
          </div>
        }
      </div>
      <span class="ui-stc__sr" aria-live="polite">{{ announcement() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentSteering {
  readonly title = input<string>();
  readonly agent = input<string>();
  readonly steps = input<SteerStep[]>(NO_STEPS);
  readonly queue = input<SteerNote[]>(NO_QUEUE);
  readonly status = input<SteerStatus>("running");
  readonly startedAt = input<number | Date>();
  readonly onQueue = output<string>();
  readonly onInterrupt = input<((text: string, queuedId?: string) => void) | undefined>();
  readonly onRemove = input<((id: string) => void) | undefined>();
  readonly onPause = input<(() => void) | undefined>();
  readonly onResume = input<(() => void) | undefined>();
  readonly draft = input<string>();
  readonly onDraftChange = input<((text: string) => void) | undefined>();
  readonly placeholder = input("Steer the agent…");
  readonly highlight = input<string[]>();
  readonly compose = input(true);
  readonly className = input("");

  protected readonly shortcut = shortcutKey();
  protected readonly uid = `dz-steer-${++steerUid}`;
  protected readonly fieldId = `${this.uid}-field`;
  protected readonly hintId = `${this.uid}-hint`;

  private readonly card = viewChild("card", { read: ElementRef });
  private readonly field = viewChild("field", { read: ElementRef });
  private readonly destroyRef = inject(DestroyRef);

  private readonly store = useChange<string>(
    () => this.draft(),
    "",
    (next) => this.onDraftChange()?.(next),
  );
  protected readonly text = this.store.value;
  protected readonly trimmed = computed(() => this.text().trim());
  protected readonly open = computed(() => this.status() !== "done");
  protected readonly announcement = signal("");
  private readonly fallbackStart = Date.now();
  private readonly activeStarts = signal<Record<string, number>>({});

  private readonly now = useNow(
    () => this.status() === "running",
    () => undefined,
    100,
  );

  protected readonly rootClass = computed(() =>
    this.className() ? cn("ui-stc", this.className()) : "ui-stc",
  );
  protected readonly origin = computed(() => {
    const start = this.startedAt();
    return start === undefined ? this.fallbackStart : timestamp(start);
  });
  protected readonly clock = computed(() => formatClock(this.now() - this.origin()));
  protected readonly stateText = computed(() => {
    if (this.status() === "done") return `Done in ${this.clock()}`;
    if (this.status() === "paused") return "Paused";
    return `Running · ${this.clock()}`;
  });
  protected readonly doneCount = computed(
    () => this.steps().filter((step) => step.status === "done").length,
  );
  protected readonly countText = computed(() => {
    const list = this.steps();
    if (this.status() === "done") {
      return `${formatCount(list.length)} ${list.length === 1 ? "step" : "steps"}`;
    }
    return `Step ${formatCount(Math.min(this.doneCount() + 1, list.length))} of ${formatCount(list.length)}`;
  });
  protected readonly signature = computed(() =>
    JSON.stringify([
      this.steps().map((step) => [
        step.id,
        step.status,
        step.title,
        (step.notes ?? []).map((note) => note.id),
      ]),
      this.queue().map((note) => note.id),
    ]),
  );

  private layout: Layout | null = null;
  private resizeDone: (() => void) | null = null;
  private readonly seenPicked = new Set<string>();
  private seededPicked = false;

  constructor() {
    this.destroyRef.onDestroy(() => this.resizeDone?.());

    effect(() => {
      const items = this.steps();
      if (!this.seededPicked) {
        this.seededPicked = true;
        for (const step of items) {
          for (const note of step.notes ?? []) if (note.picked) this.seenPicked.add(note.id);
        }
        return;
      }
      for (const step of items) {
        for (const note of step.notes ?? []) {
          if (!note.picked || this.seenPicked.has(note.id)) continue;
          this.seenPicked.add(note.id);
          this.announcement.set(`${this.agent() ?? "The agent"} picked up: ${note.text}`);
        }
      }
    });

    effect(() => {
      const missing = this.steps().filter(
        (step) => step.status === "active" && step.startedAt === undefined,
      );
      if (missing.length === 0) return;
      const current = untracked(() => this.activeStarts());
      const additions = missing.filter((step) => current[step.id] === undefined);
      if (additions.length === 0) return;
      const at = Date.now();
      const next = { ...current };
      for (const step of additions) next[step.id] = at;
      this.activeStarts.set(next);
    });

    /* The draft only decides when to re-measure; the height comes from the DOM. */
    effect(() => {
      this.text();
      const el = untracked(() => this.field()?.nativeElement) as HTMLTextAreaElement | undefined;
      if (!el) return;
      el.style.height = "0px";
      el.style.height = `${Math.min(el.scrollHeight, FIELD_MAX)}px`;
    });

    /* Entrance and continuity animations: notes glide from the queue, rows follow, the card resizes. */
    effect(() => {
      const signature = this.signature();
      const nodes = this.layoutNodes();
      const from = new Map<string, DOMRect>();
      for (const [key, node] of nodes) from.set(key, node.getBoundingClientRect());
      const height = this.card()?.nativeElement.offsetHeight ?? 0;
      const previous = this.layout;
      this.layout = { signature, from, height };
      if (!previous || previous.signature === signature || prefersReducedMotion()) return;

      const cardNode = this.card()?.nativeElement as HTMLElement | undefined;
      if (cardNode && previous.height) {
        const natural = cardNode.offsetHeight;
        if (Math.abs(natural - previous.height) > 1)
          this.resizeCard(cardNode, previous.height, natural);
      }

      for (const [key, node] of nodes) {
        const noteId = key.slice(key.indexOf(":") + 1);
        const prior =
          previous.from.get(key) ??
          (key.startsWith("note:") ? previous.from.get(`queued:${noteId}`) : undefined);
        const current = node.getBoundingClientRect();
        if (typeof node.animate !== "function") continue;
        if (prior === undefined) {
          node.animate(
            [
              { opacity: 0, transform: "translateY(6px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 360, easing: EASE },
          );
          continue;
        }
        const dx = prior.left - current.left;
        const dy = prior.top - current.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        const fresh = !previous.from.has(key);
        node.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)`, zIndex: "2" },
            { transform: "none", zIndex: "2" },
          ],
          { duration: fresh ? 620 : 480, easing: EASE },
        );
        if (fresh) node.setAttribute("data-landed", "");
      }
    });
  }

  protected stateOf(step: SteerStep): string {
    return step.status ?? "pending";
  }

  protected notesOf(step: SteerStep): SteerNote[] {
    return step.notes ?? [];
  }

  protected faded(step: SteerStep): boolean {
    const highlight = this.highlight();
    return highlight !== undefined && !highlight.includes(step.id);
  }

  protected count(value: number): string {
    return formatCount(value);
  }

  protected stepTime(step: SteerStep): string {
    const state = step.status ?? "pending";
    if (state === "done") {
      return step.duration === undefined ? "" : formatStepSpan(step.duration);
    }
    if (state === "active" && this.status() === "running") {
      const start =
        step.startedAt === undefined
          ? (this.activeStarts()[step.id] ?? this.now())
          : timestamp(step.startedAt);
      return formatStepSpan(this.now() - start);
    }
    return "";
  }

  protected pause(): void {
    this.onPause()?.();
  }

  protected resume(): void {
    this.onResume()?.();
  }

  protected interruptQueued(note: SteerNote): void {
    this.onInterrupt()?.(note.text, note.id);
  }

  protected removeNote(id: string): void {
    this.onRemove()?.(id);
  }

  protected focusField(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest("button")) return;
    (this.field()?.nativeElement as HTMLTextAreaElement | undefined)?.focus({
      preventScroll: true,
    });
  }

  protected setText(next: string): void {
    this.store.set(next);
  }

  protected send(interrupt: boolean): void {
    const text = this.trimmed();
    if (!text || !this.open()) return;
    if (interrupt) this.onInterrupt()?.(text);
    else this.onQueue.emit(text);
    this.announcement.set(
      interrupt ? `Interrupting: ${text}` : `Queued for the next step: ${text}`,
    );
    this.store.set("");
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send(event.metaKey || event.ctrlKey);
      return;
    }
    if (event.key === "Escape" && this.trimmed()) {
      event.stopPropagation();
      this.store.set("");
    }
  }

  private layoutNodes(): Map<string, HTMLElement> {
    const nodes = new Map<string, HTMLElement>();
    const card = this.card()?.nativeElement as HTMLElement | undefined;
    if (!card) return nodes;
    const steps = this.steps();
    const stepEls = [...card.querySelectorAll<HTMLElement>("li.ui-stc__step")];
    stepEls.forEach((element, index) => {
      const step = steps[index];
      if (!step) return;
      nodes.set(`step:${step.id}`, element);
      const noteEls = [...element.querySelectorAll<HTMLElement>(".ui-stc__note")];
      (step.notes ?? []).forEach((note, noteIndex) => {
        const noteEl = noteEls[noteIndex];
        if (noteEl) nodes.set(`note:${note.id}`, noteEl);
      });
    });
    const queueEl = card.querySelector<HTMLElement>(".ui-stc__queue");
    if (queueEl) nodes.set("queue:box", queueEl);
    const queued = this.queue();
    [...card.querySelectorAll<HTMLElement>(".ui-stc__chip")].forEach((element, index) => {
      const note = queued[index];
      if (note) nodes.set(`queued:${note.id}`, element);
    });
    const composeEl = card.querySelector<HTMLElement>(".ui-stc__compose");
    if (composeEl) nodes.set("compose:box", composeEl);
    return nodes;
  }

  private resizeCard(node: HTMLElement, from: number, to: number): void {
    this.resizeDone?.();
    node.style.transition = "none";
    node.style.height = `${from}px`;
    node.getBoundingClientRect();
    node.style.transition = `height 480ms ${EASE}`;
    node.style.height = `${to}px`;
    let timer = 0;
    const finish = () => {
      window.clearTimeout(timer);
      node.removeEventListener("transitionend", onEnd);
      node.style.transition = "";
      node.style.height = "";
      this.resizeDone = null;
    };
    const onEnd = (event: TransitionEvent) => {
      if (event.target === node && event.propertyName === "height") finish();
    };
    node.addEventListener("transitionend", onEnd);
    timer = window.setTimeout(finish, 600);
    this.resizeDone = finish;
  }
}
