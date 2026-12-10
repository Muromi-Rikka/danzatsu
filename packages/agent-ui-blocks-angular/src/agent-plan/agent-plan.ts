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
import { Button } from "@danzatsu/agent-ui-angular/button";
import { Input as UiInput } from "@danzatsu/agent-ui-angular/input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-plan/agent-plan.css";

export type PlanStatus = "draft" | "running" | "done";
export type PlanStepStatus = "pending" | "active" | "done" | "failed" | "skipped";

export interface PlanStep {
  id: string;
  title: string;
  detail?: string;
  tool?: string;
  status?: PlanStepStatus;
  duration?: number;
  error?: string;
}

export interface AgentPlanProps {
  steps?: PlanStep[];
  defaultSteps?: PlanStep[];
  status?: PlanStatus;
  onChange?: (steps: PlanStep[]) => void;
  onRun?: (steps: PlanStep[]) => void;
  onCancel?: () => void;
  onRetry?: (stepId: string) => void;
  title?: string;
  estimate?: string;
  className?: string;
}

const NO_STEPS: PlanStep[] = [];

const SHORTCUTS = "Press Enter to rename, Alt plus arrow keys to move, Delete to remove.";
const FOOT_HINT = "Drag to reorder · double-click to rename";
const SHIMMER_CLASS = "ui-plc__shimmer";
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const CLOCK_MS = 100;

const STATE_LABEL: Record<PlanStepStatus, string> = {
  pending: "Pending",
  active: "In progress",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

interface DragInfo {
  from: number;
  target: number;
  startY: number;
  slot: number;
  steps: PlanStep[];
}

interface Clocks {
  starts: Record<string, number>;
  took: Record<string, number>;
}

/** The inline offset our own settle animation or drag left on a row. */
function offsetOf(element: HTMLElement): number {
  const match = element.style.transform.match(/translateY\((-?[\d.]+)px\)/);
  return match?.[1] === undefined ? 0 : Number(match[1]);
}

let planUid = 0;

const HOST = ":where(:host) { display: contents; }";

@Component({
  selector: "dz-agent-plan",
  imports: [Button, UiInput],
  styles: [HOST],
  template: `
    <div
      [attr.class]="rootClass()"
      [attr.data-status]="status()"
      [attr.data-dragging]="dragging() ? '' : null"
    >
      <div class="ui-plc__card">
        <div class="ui-plc__head">
          <div class="ui-plc__meta">
            <span class="ui-plc__state">
              <span class="ui-plc__state-icon" aria-hidden="true">
                <svg viewBox="0 0 16 16">
                  <path d="M6.5 4.5h7M6.5 8h7M6.5 11.5h7"></path>
                  <circle cx="3.25" cy="4.5" r=".6"></circle>
                  <circle cx="3.25" cy="8" r=".6"></circle>
                  <circle cx="3.25" cy="11.5" r=".6"></circle>
                </svg>
              </span>
              <span class="ui-plc__state-label">{{
                "Plan · " + plan().length + " " + (plan().length === 1 ? "step" : "steps")
              }}</span>
            </span>
            @if (editable() && estimate()) {
              <span class="ui-plc__estimate" [attr.title]="estimate()">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="8" cy="8" r="6"></circle>
                  <path d="M8 5v3.2l2 1.3"></path>
                </svg>
                <span>
                  <span class="ui-plc__sr">Estimated time</span>
                  {{ estimate() }}
                </span>
              </span>
            }
          </div>
          @if (title()) {
            <h3 class="ui-plc__title" dir="auto">{{ title() }}</h3>
          }
        </div>

        <p [attr.id]="hintId" class="ui-plc__sr">{{ shortcuts }}</p>

        <ol #list class="ui-plc__list" [attr.aria-label]="title() ? 'Plan: ' + title() : 'Plan'">
          @for (step of plan(); track step.id; let index = $index) {
            <li
              class="ui-plc__step"
              [attr.tabindex]="editable() ? 0 : null"
              [attr.data-step]="step.status"
              [attr.data-dragging]="dragging() === step.id ? '' : null"
              [attr.data-removing]="removing() === step.id ? '' : null"
              [attr.data-enter]="entering() === step.id ? '' : null"
              [attr.aria-current]="step.status === 'active' ? 'step' : null"
              [attr.aria-describedby]="editable() ? hintId : null"
              (keydown)="onRowKey($event, step, index)"
            >
              @if (editable()) {
                <span
                  class="ui-plc__grip"
                  aria-hidden="true"
                  title="Drag to reorder"
                  (pointerdown)="startDrag($event, step, index)"
                >
                  <svg viewBox="0 0 16 16">
                    <circle cx="6" cy="4" r="1.1"></circle>
                    <circle cx="10" cy="4" r="1.1"></circle>
                    <circle cx="6" cy="8" r="1.1"></circle>
                    <circle cx="10" cy="8" r="1.1"></circle>
                    <circle cx="6" cy="12" r="1.1"></circle>
                    <circle cx="10" cy="12" r="1.1"></circle>
                  </svg>
                </span>
              }
              <span class="ui-plc__marker" aria-hidden="true">
                @if (step.status === "active") {
                  <svg class="ui-plc__spinner" viewBox="0 0 16 16">
                    @for (angle of rays; track angle; let ray = $index) {
                      <line
                        x1="8"
                        y1="1.75"
                        x2="8"
                        y2="4.75"
                        [attr.transform]="'rotate(' + angle + ' 8 8)'"
                        [attr.style]="'animation-delay: ' + (-800 + ray * 100) + 'ms'"
                      ></line>
                    }
                  </svg>
                } @else if (step.status === "done") {
                  <svg class="ui-plc__mark" viewBox="0 0 16 16">
                    <path d="M4.2 8.4 6.8 11l5-5.6" pathLength="1" class="ui-plc__draw"></path>
                  </svg>
                } @else if (step.status === "failed") {
                  <svg class="ui-plc__mark" viewBox="0 0 16 16">
                    <path d="M8 4.2v4.4M8 11.6h.01"></path>
                  </svg>
                } @else {
                  <span class="ui-plc__num">{{ index + 1 }}</span>
                }
              </span>
              <div class="ui-plc__main" (dblclick)="onDoubleClick(step)">
                @if (editing() === step.id) {
                  <dz-input
                    #editField
                    [unstyled]="true"
                    className="ui-plc__edit"
                    [value]="draft()"
                    aria-label="Step title"
                    (onValueChange)="draft.set($event)"
                    (focusout)="saveEdit(step)"
                    (keydown)="onEditKey($event, step)"
                  />
                } @else {
                  <span class="ui-plc__name" dir="auto">{{ step.title }}</span>
                }
                @if (step.detail || step.tool) {
                  <span class="ui-plc__sub">
                    @if (step.detail) {
                      <span class="ui-plc__detail" dir="auto">{{ step.detail }}</span>
                    }
                    @if (step.tool) {
                      <code class="ui-plc__tool" [attr.title]="step.tool">{{ step.tool }}</code>
                    }
                  </span>
                }
                @if (step.status) {
                  <span class="ui-plc__sr">, {{ stateLabel(step.status) }}</span>
                }
                @if (step.status === "failed" && (step.error || onRetry())) {
                  <span class="ui-plc__fail">
                    @if (step.error) {
                      <span class="ui-plc__error" dir="auto">{{ step.error }}</span>
                    }
                    @if (onRetry()) {
                      <button type="button" class="ui-plc__retry" (click)="retry(step)">
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M13 8a5 5 0 1 1-1.6-3.7"></path>
                          <path d="M13 3v2.6h-2.6"></path>
                        </svg>
                        Retry from here
                      </button>
                    }
                  </span>
                }
              </div>
              <span class="ui-plc__aside">
                @if (editable()) {
                  <button
                    type="button"
                    class="ui-plc__remove"
                    [attr.aria-label]="'Remove step ' + (index + 1) + ': ' + step.title"
                    (click)="remove(step)"
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M4.5 4.5l7 7M11.5 4.5l-7 7"></path>
                    </svg>
                  </button>
                } @else if (step.status === "active") {
                  <span class="ui-plc__time" aria-hidden="true">{{ spanText(step) }}</span>
                } @else if (
                  (step.status === "done" || step.status === "skipped") &&
                  spanOf(step) !== undefined
                ) {
                  <span class="ui-plc__time ui-plc__time--done"
                    ><span class="ui-plc__sr">took </span>{{ spanText(step) }}</span
                  >
                }
              </span>
              @if (index < plan().length - 1) {
                <span class="ui-plc__rail" aria-hidden="true"></span>
              }
            </li>
          }
        </ol>

        <div class="ui-plc__tail" [attr.inert]="editable() ? null : ''">
          <div class="ui-plc__tail-inner">
            <label class="ui-plc__add" [attr.for]="uid + '-add-step'">
              <span class="ui-plc__add-icon" aria-hidden="true">
                <svg viewBox="0 0 16 16">
                  <path d="M8 4.5v7M4.5 8h7"></path>
                </svg>
              </span>
              <dz-input
                #addField
                [unstyled]="true"
                [id]="uid + '-add-step'"
                [value]="adding()"
                placeholder="Add step"
                aria-label="Add a step at the end"
                enterkeyhint="done"
                (onValueChange)="adding.set($event)"
                (keydown)="onAddKey($event)"
              />
            </label>
          </div>
        </div>

        <div class="ui-plc__foot" [attr.data-phase]="phase()">
          @if (status() === "draft") {
            <span class="ui-plc__hint" aria-hidden="true">{{ footHint }}</span>
            <span class="ui-plc__actions">
              @if (onCancel()) {
                <button type="button" class="ui-plc__btn ui-plc__btn--secondary" (click)="cancel()">
                  Cancel
                </button>
              }
              <button
                type="button"
                class="ui-plc__btn ui-plc__btn--primary ui-plc__run"
                (click)="runPlan()"
              >
                Run plan
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M5.5 3.8v8.4L12 8z"></path>
                </svg>
              </button>
            </span>
          } @else {
            <span class="ui-plc__status">
              <span class="ui-plc__status-icon" aria-hidden="true">
                @if (status() === "running" && phase() === "running") {
                  <svg class="ui-plc__spinner" viewBox="0 0 16 16">
                    @for (angle of rays; track angle; let ray = $index) {
                      <line
                        x1="8"
                        y1="1.75"
                        x2="8"
                        y2="4.75"
                        [attr.transform]="'rotate(' + angle + ' 8 8)'"
                        [attr.style]="'animation-delay: ' + (-800 + ray * 100) + 'ms'"
                      ></line>
                    }
                  </svg>
                } @else if (phase() === "failed") {
                  <svg class="ui-plc__badge" viewBox="0 0 16 16">
                    <circle cx="8" cy="8" r="7"></circle>
                    <path d="M8 4.8v3.8M8 11.2h.01"></path>
                  </svg>
                } @else {
                  <svg class="ui-plc__badge" viewBox="0 0 16 16">
                    <circle cx="8" cy="8" r="7"></circle>
                    <path d="M5.2 8.2 7.1 10l3.7-4" pathLength="1" class="ui-plc__draw"></path>
                  </svg>
                }
              </span>
              <span [attr.class]="statusLabelClass()" [attr.data-text]="statusLabel()">{{
                statusLabel()
              }}</span>
            </span>
            @if (status() === "running" && phase() === "running") {
              <span class="ui-plc__elapsed" aria-hidden="true">{{ durationText(elapsed()) }}</span>
            }
            @if (status() === "done" && onRun()) {
              <span class="ui-plc__actions">
                <button
                  type="button"
                  class="ui-plc__btn ui-plc__btn--secondary ui-plc__again"
                  (click)="runPlan()"
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M13 8a5 5 0 1 1-1.6-3.7"></path>
                    <path d="M13 3v2.6h-2.6"></path>
                  </svg>
                  Run again
                </button>
              </span>
            }
          }
        </div>
      </div>

      <p class="ui-plc__sr" role="status" aria-live="polite">{{ message() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentPlan {
  readonly steps = input<PlanStep[]>();
  readonly defaultSteps = input<PlanStep[]>(NO_STEPS);
  readonly status = input<PlanStatus>("draft");
  readonly onChange = output<PlanStep[]>();
  readonly onRun = input<((steps: PlanStep[]) => void) | undefined>();
  readonly onCancel = input<(() => void) | undefined>();
  readonly onRetry = input<((stepId: string) => void) | undefined>();
  readonly title = input<string>();
  readonly estimate = input<string>();
  readonly className = input("");

  protected readonly rays = RAYS;
  protected readonly shortcuts = SHORTCUTS;
  protected readonly footHint = FOOT_HINT;
  protected readonly uid = `dz-plan-${++planUid}`;
  protected readonly hintId = `${this.uid}-hint`;

  private readonly list = viewChild<ElementRef<HTMLOListElement>>("list");
  private readonly editField = viewChild("editField", { read: ElementRef });
  private readonly addField = viewChild("addField", { read: ElementRef });

  private readonly store = useChange<PlanStep[]>(
    () => this.steps(),
    () => this.defaultSteps(),
    (next) => this.onChange.emit(next),
  );
  protected readonly plan = this.store.value;
  protected readonly editable = computed(() => this.status() === "draft");
  protected readonly rootClass = computed(() =>
    this.className() ? cn("ui-plc", this.className()) : "ui-plc",
  );

  protected readonly runStart = signal<number | null>(null);
  protected readonly runEnd = signal<number | null>(null);
  private readonly clocks = signal<Clocks>({ starts: {}, took: {} });
  protected readonly editing = signal<string | null>(null);
  protected readonly draft = signal("");
  protected readonly adding = signal("");
  protected readonly removing = signal<string | null>(null);
  protected readonly entering = signal<string | null>(null);
  protected readonly dragging = signal<string | null>(null);
  protected readonly message = signal("");

  private readonly tick = useNow(
    () => this.status() === "running",
    () => undefined,
    CLOCK_MS,
  );
  protected readonly measured = computed(() =>
    this.plan().reduce((total, step) => total + (step.duration ?? 0), 0),
  );
  protected readonly elapsed = computed(() => {
    const start = this.runStart();
    if (start === null) return 0;
    const end = this.status() === "running" ? this.tick() : (this.runEnd() ?? this.tick());
    return Math.max(0, end - start);
  });
  protected readonly total = computed(() =>
    this.runStart() === null ? this.measured() : this.elapsed(),
  );
  protected readonly failed = computed(() => this.plan().some((step) => step.status === "failed"));
  protected readonly phase = computed<PlanStatus | "failed">(() =>
    this.status() === "running" && this.failed() ? "failed" : this.status(),
  );
  protected readonly position = computed(() => {
    const items = this.plan();
    const active = items.findIndex((step) => step.status === "active");
    if (active >= 0) return active + 1;
    const failedAt = items.findIndex((step) => step.status === "failed");
    if (failedAt >= 0) return failedAt + 1;
    return items.filter((step) => step.status === "done" || step.status === "skipped").length;
  });
  protected readonly reached = computed(() => {
    const count = this.plan().length;
    return count === 0 ? 0 : Math.min(count, Math.max(1, this.position()));
  });
  protected readonly statusLabel = computed(() => {
    if (this.status() === "running") {
      return this.phase() === "failed"
        ? `Stopped · step ${this.reached()} failed`
        : `Running · ${this.reached()} of ${this.plan().length}`;
    }
    return `Done in ${formatDuration(this.total())}`;
  });
  protected readonly statusLabelClass = computed(() =>
    this.status() === "running" && this.phase() === "running"
      ? `ui-plc__status-label ${SHIMMER_CLASS}`
      : "ui-plc__status-label",
  );

  private statusRef: PlanStatus | undefined;
  private sequence = 0;
  private dragInfo: DragInfo | null = null;
  private dragCleanup: () => void = () => {};
  private dropTops: Map<string, number> | null = null;
  private readonly lastTops = new Map<string, number>();
  private lastOrder: string[] = [];
  private announceStatus: PlanStatus | undefined;
  private readonly announceSteps = new Map<string, PlanStepStatus | undefined>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.dragCleanup());

    effect(() => {
      const next = this.status();
      const previous = this.statusRef;
      this.statusRef = next;
      if (previous === undefined) {
        if (next === "running") this.runStart.set(Date.now());
        return;
      }
      if (previous === next) return;
      if (next === "running") {
        this.runStart.set(Date.now());
        this.runEnd.set(null);
        return;
      }
      if (next === "draft") {
        this.runStart.set(null);
        this.runEnd.set(null);
        return;
      }
      this.runEnd.set(Date.now());
    });

    /* Track when each step turned active, and freeze its own span when it settles. */
    effect(() => {
      const items = this.plan();
      const phase = this.status();
      const current = untracked(() => this.clocks());
      if (phase === "draft") {
        if (Object.keys(current.starts).length || Object.keys(current.took).length) {
          this.clocks.set({ starts: {}, took: {} });
        }
        return;
      }
      const now = Date.now();
      const starts = { ...current.starts };
      const took = { ...current.took };
      let changed = false;
      const ids = new Set(items.map((step) => step.id));
      for (const step of items) {
        if (step.status === "active") {
          if (starts[step.id] === undefined) {
            starts[step.id] = now;
            changed = true;
          }
          continue;
        }
        const started = starts[step.id];
        if (started !== undefined) {
          if (step.status === "done" || step.status === "skipped") took[step.id] = now - started;
          delete starts[step.id];
          changed = true;
        }
      }
      for (const id of Object.keys(starts)) {
        if (!ids.has(id)) {
          delete starts[id];
          changed = true;
        }
      }
      for (const id of Object.keys(took)) {
        if (!ids.has(id)) {
          delete took[id];
          changed = true;
        }
      }
      if (changed) this.clocks.set({ starts, took });
    });

    effect(() => {
      if (this.editing() === null) return;
      const host = untracked(() => this.editField()?.nativeElement);
      queueMicrotask(() => host?.querySelector("input")?.focus());
    });

    effect(() => {
      const items = this.plan();
      const phase = this.status();
      const started = this.runStart();
      const measuredMs = this.measured();
      const previousStatus = this.announceStatus;
      const previous = this.announceSteps;
      const next = new Map<string, PlanStepStatus | undefined>();
      for (const step of items) next.set(step.id, step.status);

      let notice = "";
      if (previousStatus === undefined) {
        this.announceStatus = phase;
        this.announceSteps.clear();
        for (const [key, value] of next) this.announceSteps.set(key, value);
        return;
      }
      if (phase !== previousStatus) {
        if (phase === "running") notice = "Running plan";
        else if (phase === "done") {
          const span = started === null ? measuredMs : Math.max(0, Date.now() - started);
          notice = `Plan done in ${formatDuration(span)}`;
        }
      } else if (phase === "running") {
        for (const [index, step] of items.entries()) {
          if (step.status === previous.get(step.id)) continue;
          const position = index + 1;
          if (step.status === "done") notice = `Step ${position} done: ${step.title}`;
          else if (step.status === "failed") {
            notice = `Step ${position} failed: ${step.title}${step.error ? `. ${step.error}` : ""}`;
          } else if (step.status === "skipped") notice = `Step ${position} skipped: ${step.title}`;
        }
      }

      this.announceStatus = phase;
      this.announceSteps.clear();
      for (const [key, value] of next) this.announceSteps.set(key, value);
      if (notice) this.message.set(notice);
    });

    /* FLIP: reorders from the keyboard, from props, and from a drop glide into place. */
    effect(() => {
      const items = this.plan();
      this.dragging();
      const rows = this.rows();
      const order = items.map((step) => step.id);
      const tops = new Map<string, number>();
      rows.forEach((element, index) => {
        const id = items[index]?.id;
        if (id !== undefined) tops.set(id, element.offsetTop);
      });

      const dropped = this.dropTops;
      this.dropTops = null;
      const reordered =
        order.length === this.lastOrder.length &&
        order.some((id, index) => id !== this.lastOrder[index]);
      const source = dropped ?? (reordered ? this.lastTops : null);

      if (source) {
        rows.forEach((element, index) => {
          const id = items[index]?.id;
          if (id === undefined) return;
          const before = source.get(id);
          if (before === undefined) return;
          const delta = before - (tops.get(id) ?? before);
          element.style.transition = "none";
          element.style.transform = delta === 0 ? "" : `translateY(${delta}px)`;
          requestAnimationFrame(() => {
            element.style.transition = "";
            element.style.transform = "";
          });
        });
      }

      this.lastTops.clear();
      for (const [id, top] of tops) this.lastTops.set(id, top);
      this.lastOrder = order;
    });
  }

  protected stateLabel(status: PlanStepStatus | undefined): string {
    return status === undefined ? "" : STATE_LABEL[status];
  }

  protected durationText(ms: number): string {
    return formatDuration(ms);
  }

  protected spanOf(step: PlanStep): number | undefined {
    if (step.status === "active") {
      const started = this.clocks().starts[step.id];
      return started === undefined ? 0 : Math.max(0, this.tick() - started);
    }
    return step.duration ?? this.clocks().took[step.id];
  }

  protected spanText(step: PlanStep): string {
    return formatSpan(this.spanOf(step) ?? 0);
  }

  protected onDoubleClick(step: PlanStep): void {
    if (this.editing() === step.id) return;
    this.startEdit(step);
  }

  protected onRowKey(event: KeyboardEvent, step: PlanStep, index: number): void {
    if (event.target !== event.currentTarget) return;
    if (this.editable() && event.altKey && event.key === "ArrowUp") {
      event.preventDefault();
      this.move(index, -1);
      return;
    }
    if (this.editable() && event.altKey && event.key === "ArrowDown") {
      event.preventDefault();
      this.move(index, 1);
      return;
    }
    if (!event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      const neighbour = this.plan()[index + (event.key === "ArrowUp" ? -1 : 1)];
      if (!neighbour) return;
      event.preventDefault();
      this.focusStep(neighbour.id);
      return;
    }
    if (!this.editable()) return;
    if (event.key === "Enter") {
      event.preventDefault();
      this.startEdit(step);
      return;
    }
    if (event.key === "Delete") {
      event.preventDefault();
      this.remove(step);
    }
  }

  protected onEditKey(event: KeyboardEvent, step: PlanStep): void {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      this.saveEdit(step);
      this.focusStep(step.id);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.editing.set(null);
      this.focusStep(step.id);
    }
  }

  protected onAddKey(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      this.addStep();
    }
  }

  protected saveEdit(step: PlanStep): void {
    if (this.editing() !== step.id) return;
    const value = this.draft().trim();
    this.editing.set(null);
    if (!value || value === step.title) return;
    this.setSteps(
      this.plan().map((item) => (item.id === step.id ? { ...item, title: value } : item)),
    );
    this.message.set(`Renamed '${step.title}' to '${value}'`);
  }

  protected retry(step: PlanStep): void {
    this.onRetry()?.(step.id);
  }

  protected cancel(): void {
    this.onCancel()?.();
  }

  protected runPlan(): void {
    this.onRun()?.(this.plan());
  }

  private rows(): HTMLLIElement[] {
    const list = this.list()?.nativeElement;
    return list ? [...list.querySelectorAll<HTMLLIElement>("li.ui-plc__step")] : [];
  }

  private focusStep(id: string): void {
    queueMicrotask(() => {
      const list = this.list()?.nativeElement;
      const index = this.plan().findIndex((step) => step.id === id);
      list?.querySelectorAll<HTMLLIElement>("li.ui-plc__step")[index]?.focus();
    });
  }

  private startEdit(step: PlanStep): void {
    if (!this.editable()) return;
    this.editing.set(step.id);
    this.draft.set(step.title);
  }

  private setSteps(next: PlanStep[]): void {
    this.store.set(next);
  }

  private move(index: number, delta: number): void {
    if (!this.editable()) return;
    const target = index + delta;
    const current = this.plan();
    if (target < 0 || target >= current.length) return;
    const next = [...current];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    this.setSteps(next);
    this.message.set(`Moved '${item.title}' to position ${target + 1} of ${next.length}`);
    this.focusStep(item.id);
  }

  private remove(step: PlanStep): void {
    if (!this.editable()) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = () => {
      this.removing.set(null);
      this.setSteps(this.plan().filter((item) => item.id !== step.id));
    };
    if (instant) finish();
    else {
      this.removing.set(step.id);
      window.setTimeout(finish, 260);
    }
    this.message.set(`Removed '${step.title}'`);
  }

  private addStep(): void {
    const value = this.adding().trim();
    if (!value) return;
    this.sequence += 1;
    const step: PlanStep = { id: `${this.uid}-${this.sequence}`, title: value };
    const next = [...this.plan(), step];
    this.adding.set("");
    this.entering.set(step.id);
    this.setSteps(next);
    this.message.set(`Added '${value}' at position ${next.length} of ${next.length}`);
    window.setTimeout(() => this.entering.set(null), 400);
    this.addField()?.nativeElement.querySelector("input")?.focus();
  }

  private paintDrag(info: DragInfo, dy: number): void {
    const slot = info.slot;
    const target = Math.max(0, Math.min(info.steps.length - 1, info.from + Math.trunc(dy / slot)));
    info.target = target;
    this.rows().forEach((element, index) => {
      let offset = 0;
      if (index === info.from) offset = dy;
      else if (info.from < target && index > info.from && index <= target) offset = -slot;
      else if (info.from > target && index >= target && index < info.from) offset = slot;
      element.style.transform = offset === 0 ? "" : `translateY(${offset}px)`;
    });
  }

  protected startDrag(event: PointerEvent, step: PlanStep, index: number): void {
    if (!this.editable() || event.button !== 0) return;
    const row = this.rows()[index];
    if (!row) return;
    event.preventDefault();
    const info: DragInfo = {
      from: index,
      target: index,
      startY: event.clientY,
      slot: row.offsetHeight,
      steps: [...this.plan()],
    };
    this.dragInfo = info;
    this.dragging.set(step.id);

    const onMove = (moveEvent: PointerEvent) => {
      const current = this.dragInfo;
      if (!current) return;
      this.paintDrag(current, moveEvent.clientY - current.startY);
    };
    const finish = (revert: boolean) => {
      const current = this.dragInfo;
      this.dragInfo = null;
      cleanup();
      this.dragging.set(null);
      if (!current) return;

      const visual = new Map<string, number>();
      this.rows().forEach((element, index) => {
        const id = current.steps[index]?.id;
        if (id !== undefined) visual.set(id, element.offsetTop + offsetOf(element));
      });

      const target = revert ? current.from : current.target;
      if (target !== current.from) {
        const next = [...current.steps];
        const [item] = next.splice(current.from, 1);
        if (item) {
          next.splice(target, 0, item);
          this.setSteps(next);
          this.message.set(`Moved '${item.title}' to position ${target + 1} of ${next.length}`);
        }
      }
      this.dropTops = visual;
    };
    const onUp = () => finish(false);
    const onPointerCancel = () => finish(true);
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      this.dragCleanup = () => {};
    };
    this.dragCleanup = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onPointerCancel);
  }
}
