import { NgTemplateOutlet } from "@angular/common";
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { Checkbox as UiCheckbox } from "@ui-sdk/angular/checkbox";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/approval-card/approval-card.css";
import { useChange } from "../lib/use-change";

export type ApprovalStatus = "pending" | "approved" | "denied";
export type ApprovalRisk = "low" | "medium" | "high";
export type ApprovalDenyReason = "user" | "timeout";

export interface ApprovalDetail {
  label: string;
  value: TemplateRef<unknown> | string;
}

export type ApprovalApproveHandler = (options: { always: boolean }) => void | Promise<void>;

export interface ApprovalCardProps {
  title: string;
  description?: TemplateRef<unknown> | string | null;
  risk?: ApprovalRisk;
  icon?: TemplateRef<unknown> | null;
  details?: ApprovalDetail[];
  preview?: TemplateRef<unknown> | null;
  children?: TemplateRef<unknown> | null;
  status?: ApprovalStatus;
  defaultStatus?: ApprovalStatus;
  onApprove?: ApprovalApproveHandler | null;
  onDeny?: (options: { reason: ApprovalDenyReason }) => void;
  onEdit?: () => void;
  expiresIn?: number;
  onExpire?: () => void;
  allowAlways?: boolean;
  alwaysLabel?: string;
  approveLabel?: string;
  denyLabel?: string;
  editLabel?: string;
  shortcuts?: boolean;
  label?: TemplateRef<unknown> | string | null;
  actions?: "tray" | "card";
  className?: string;
}

const RISK_WORD: Record<ApprovalRisk, string> = { low: "Low", medium: "Medium", high: "High" };
const HOST = ":where(:host) { display: contents; }";
let nextId = 0;

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

function clockOf(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function timeOf(date: Date | null): string {
  if (!date) return "";
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function describeSeconds(seconds: number): string {
  const value = Math.max(0, seconds);
  const [amount, unit] =
    value < 120
      ? [value, "second"]
      : value < 7200
        ? [Math.round(value / 60), "minute"]
        : [Math.round(value / 3600), "hour"];
  return `${amount} ${unit}${amount === 1 ? "" : "s"}`;
}

/** Tracks the pressed state a pointer or the keyboard puts a button in. */
@Directive({
  selector: "button[dzPressed]",
  host: {
    "[attr.data-pressed]": "pressed() ? '' : null",
    "(pointerdown)": "pressed.set(true)",
    "(pointerup)": "pressed.set(false)",
    "(pointerleave)": "pressed.set(false)",
    "(keydown)": "keydown($event)",
    "(keyup)": "pressed.set(false)",
    "(blur)": "pressed.set(false)",
  },
})
class Pressed {
  readonly pressed = signal(false);

  protected keydown(event: KeyboardEvent): void {
    if (event.key === " " || event.key === "Enter") this.pressed.set(true);
  }
}

@Component({
  selector: "dz-apc-countdown",
  styles: [HOST],
  template: `
    <span
      class="ui-apc__expires"
      [attr.data-paused]="paused() ? '' : null"
      [attr.data-low]="left() <= 10 ? '' : null"
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="6" />
        <path d="M8 5v3.2l2 1.3" />
      </svg>
      Expires in {{ clock() }}
    </span>
    <span class="ui-apc__sr" [attr.id]="countdownId()"
      >Expires in {{ described() }} unless approved. The timer pauses while the card is hovered or
      focused.</span
    >
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ApprovalCountdown {
  readonly seconds = input.required<number>();
  readonly paused = input(false);
  readonly countdownId = input("");
  readonly done = output<void>();

  protected readonly left = linkedSignal(() => this.seconds());
  protected readonly clock = computed(() => clockOf(this.left()));
  protected readonly described = computed(() => describeSeconds(this.left()));

  constructor() {
    effect((onCleanup) => {
      this.seconds();
      if (this.paused()) return;
      const timer = window.setInterval(() => {
        const next = Math.max(0, this.left() - 1);
        this.left.set(next);
        if (next === 0) {
          window.clearInterval(timer);
          this.done.emit();
        }
      }, 1000);
      onCleanup(() => window.clearInterval(timer));
    });
  }
}

@Component({
  selector: "dz-approval-card",
  imports: [NgTemplateOutlet, UiCheckbox, Pressed, ApprovalCountdown],
  styles: [HOST],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      role="group"
      [attr.aria-labelledby]="pending() ? titleId : resolvedId"
      [attr.aria-describedby]="describedBy() || null"
      [attr.aria-busy]="busy() ? 'true' : null"
      [attr.data-status]="current()"
      [attr.data-actions]="actions()"
      [attr.data-label]="hasLabel() ? '' : null"
      [attr.data-busy]="busy() ? '' : null"
      (keydown)="keys($event)"
      (pointerenter)="paused.set(true)"
      (pointerleave)="paused.set(false)"
      (focusin)="paused.set(true)"
      (focusout)="blur($event)"
    >
      @if (hasLabel()) {
        <p class="ui-apc__label">
          @if (labelTemplate(); as template) {
            <ng-container *ngTemplateOutlet="template" />
          } @else {
            {{ textOf(label()) }}
          }
        </p>
      }

      @if (showPending()) {
        <div
          class="ui-apc__pending"
          [attr.data-leaving]="leaving() ? '' : null"
          [attr.data-entering]="entering() ? '' : null"
        >
          <div class="ui-apc__card">
            <div class="ui-apc__head">
              <span class="ui-apc__icon" aria-hidden="true">
                @if (icon(); as icon) {
                  <ng-container *ngTemplateOutlet="icon" />
                } @else {
                  <svg viewBox="0 0 24 24">
                    <path d="M12 3 5 5.8v5.4c0 4.3 2.9 8.2 7 9.8 4.1-1.6 7-5.5 7-9.8V5.8L12 3Z" />
                    <path d="m9.2 12.2 2 2 3.8-4" />
                  </svg>
                }
              </span>
              <div class="ui-apc__titles">
                <h3 class="ui-apc__title" dir="auto" [attr.title]="title()" [attr.id]="titleId">
                  {{ title() }}
                </h3>
                @if (description(); as description) {
                  <p
                    class="ui-apc__desc"
                    dir="auto"
                    [attr.title]="descriptionText()"
                    [attr.id]="descriptionId"
                  >
                    @if (templateOf(description); as template) {
                      <ng-container *ngTemplateOutlet="template" />
                    } @else {
                      {{ textOf(description) }}
                    }
                  </p>
                }
              </div>
              @if (risk(); as level) {
                <span class="ui-apc__risk" [attr.data-risk]="level">
                  <span class="ui-apc__risk-dot" aria-hidden="true"></span>
                  {{ wordOf(level) }}
                  <span class="ui-apc__risk-word"> risk</span>
                </span>
              }
            </div>

            @if (showPreview()) {
              <div class="ui-apc__preview">
                @if (shown(); as shown) {
                  <div class="ui-apc__custom">
                    <ng-container *ngTemplateOutlet="shown" />
                  </div>
                }
                @if ((details()?.length ?? 0) > 0) {
                  <dl class="ui-apc__details">
                    @for (detail of details(); track detail.label + $index) {
                      <div class="ui-apc__detail">
                        <dt dir="auto" [attr.title]="detail.label">{{ detail.label }}</dt>
                        <dd dir="auto">
                          @if (templateOf(detail.value); as template) {
                            <ng-container *ngTemplateOutlet="template" />
                          } @else {
                            {{ textOf(detail.value) }}
                          }
                        </dd>
                      </div>
                    }
                  </dl>
                }
              </div>
            }

            @if (actions() === "tray" && allowAlways()) {
              <ng-container *ngTemplateOutlet="box" />
            }

            @if (actions() === "card") {
              <div class="ui-apc__foot">
                @if (allowAlways()) {
                  <ng-container *ngTemplateOutlet="box" />
                }
                @if (showCountdown()) {
                  <dz-apc-countdown
                    [seconds]="expiresIn()!"
                    [paused]="paused() || busy()"
                    [countdownId]="countdownId"
                    (done)="countdownDone()"
                  />
                }
                <ng-container *ngTemplateOutlet="actionButtons" />
              </div>
            }
          </div>

          @if (actions() === "tray") {
            <div class="ui-apc__foot">
              @if (showCountdown()) {
                <dz-apc-countdown
                  [seconds]="expiresIn()!"
                  [paused]="paused() || busy()"
                  [countdownId]="countdownId"
                  (done)="countdownDone()"
                />
              }
              <ng-container *ngTemplateOutlet="actionButtons" />
            </div>
          }
        </div>
      }

      @if (current() !== "pending") {
        <div
          #resolved
          class="ui-apc__card ui-apc__resolved"
          [attr.data-status]="current()"
          tabIndex="-1"
          [attr.aria-label]="resolvedLabel()"
        >
          <span class="ui-apc__mark" aria-hidden="true">
            @if (current() === "approved") {
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path pathLength="1" d="m3.4 8.4 3 3 6.2-6.6" />
              </svg>
            } @else {
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path pathLength="1" d="m4 4 8 8M12 4l-8 8" />
              </svg>
            }
          </span>
          <span class="ui-apc__row-title" [attr.id]="resolvedId">
            {{ title() }}
          </span>
          <span class="ui-apc__row-status">
            {{ current() === "approved" ? "Approved" : "Denied" }}
            @if (current() === "approved" && always()) {
              <span class="ui-apc__row-extra"> · Always</span>
            }
            @if (decidedAt() !== null) {
              <span class="ui-apc__row-time"> · {{ timeOf(decidedAt()) }}</span>
            }
          </span>
        </div>
      }

      <span class="ui-apc__sr" role="status" aria-live="polite">{{ message() }}</span>
    </div>

    <ng-template #box>
      <label class="ui-apc__always">
        <span class="ui-apc__box">
          <button
            uiCheckbox
            type="button"
            [attr.aria-label]="alwaysLabel()"
            [checked]="always()"
            [disabled]="busy()"
            (checkedChange)="always.set($event === true)"
          ></button>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 8.3 6.8 11 12 5.2" />
          </svg>
        </span>
        <span class="ui-apc__always-label">{{ alwaysLabel() }}</span>
      </label>
    </ng-template>

    <ng-template #actionButtons>
      <div class="ui-apc__actions">
        @if (hasEdit()) {
          <button
            dzPressed
            type="button"
            class="ui-apc__btn ui-apc__btn--ghost"
            (click)="onEdit.emit()"
          >
            {{ editLabel() }}
          </button>
        }
        <button
          dzPressed
          type="button"
          class="ui-apc__btn ui-apc__btn--quiet ui-apc__deny"
          aria-keyshortcuts="Escape"
          [attr.aria-disabled]="busy() ? 'true' : null"
          (click)="deny('user')"
        >
          {{ denyLabel() }}
          @if (shortcuts()) {
            <kbd class="ui-apc__kbd" aria-hidden="true">Esc</kbd>
          }
        </button>
        <button
          dzPressed
          type="button"
          class="ui-apc__btn ui-apc__btn--primary ui-apc__approve"
          aria-keyshortcuts="Meta+Enter Control+Enter"
          [attr.aria-disabled]="busy() ? 'true' : null"
          (click)="void approve()"
        >
          {{ approveLabel() }}
          @if (busy()) {
            <svg class="ui-apc__spinner" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="6" />
            </svg>
          } @else if (shortcuts()) {
            <kbd class="ui-apc__kbd" aria-hidden="true">{{ mod() }} ↵</kbd>
          }
        </button>
      </div>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApprovalCard {
  readonly title = input.required<string>();
  readonly description = input<TemplateRef<unknown> | string | null>(null);
  readonly risk = input<ApprovalRisk>();
  readonly icon = input<TemplateRef<unknown> | null>(null);
  readonly details = input<ApprovalDetail[]>([]);
  readonly preview = input<TemplateRef<unknown> | null>(null);
  readonly children = input<TemplateRef<unknown> | null>(null);
  readonly status = input<ApprovalStatus>();
  readonly defaultStatus = input<ApprovalStatus>("pending");
  readonly onApprove = input<ApprovalApproveHandler | null>(null);
  readonly onDeny = output<{ reason: ApprovalDenyReason }>();
  readonly onEdit = output<void>();
  readonly expiresIn = input<number>();
  readonly onExpire = output<void>();
  readonly allowAlways = input(true);
  readonly alwaysLabel = input("Always allow this action");
  readonly approveLabel = input("Approve");
  readonly denyLabel = input("Deny");
  readonly editLabel = input("Edit");
  readonly shortcuts = input(true);
  readonly label = input<TemplateRef<unknown> | string | null>(null);
  readonly actions = input<"tray" | "card">("tray");
  readonly className = input("");

  private readonly state = useChange<ApprovalStatus>(
    () => this.status(),
    () => this.defaultStatus(),
  );
  private readonly busy = signal(false);
  private readonly always = signal(false);
  private readonly paused = signal(false);
  private readonly entering = signal(false);
  private readonly leaving = signal(false);
  private readonly message = signal("");
  private readonly reason = signal<ApprovalDenyReason>("user");
  private readonly decidedAt = signal<Date | null>(null);
  private readonly modifier = signal(
    typeof navigator === "undefined" || /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)
      ? "⌘"
      : "Ctrl",
  );

  protected readonly current = computed(() => this.state.value());
  protected readonly pending = computed(() => this.current() === "pending");
  protected readonly showPending = computed(() => this.pending() || this.leaving());
  protected readonly rootClass = computed(() => cn("ui-apc", this.className()));
  protected readonly hasEdit = computed(() => hasListeners(this.onEdit));
  protected readonly hasLabel = computed(() => {
    const value = this.label();
    return value !== undefined && value !== null;
  });
  protected readonly hasDescription = computed(() => Boolean(this.description()));
  protected readonly describedBy = computed(() => {
    const ids: string[] = [];
    if (this.hasDescription()) ids.push(this.descriptionId);
    if (this.expiresIn() !== undefined && this.pending()) ids.push(this.countdownId);
    return ids.join(" ");
  });
  protected readonly showCountdown = computed(
    () => this.expiresIn() !== undefined && this.pending(),
  );
  protected readonly shown = computed(() => this.preview() ?? this.children());
  protected readonly showPreview = computed(
    () => this.shown() !== undefined || (this.details()?.length ?? 0) > 0,
  );
  protected readonly descriptionText = computed(() => this.textOf(this.description()) || null);
  protected readonly resolvedLabel = computed(
    () => `${this.current() === "approved" ? "Approved" : "Denied"}: ${this.title()}`,
  );
  protected readonly labelTemplate = computed(() => this.templateOf(this.label()));

  private readonly base = `dz-apc-${(nextId += 1)}`;
  protected readonly descriptionId = `${this.base}-desc`;
  protected readonly titleId = `${this.base}-title`;
  protected readonly resolvedId = `${this.base}-row`;
  protected readonly countdownId = `${this.base}-countdown`;

  private readonly rootRef = viewChild<ElementRef<HTMLDivElement>>("root");
  private readonly resolvedRef = viewChild<ElementRef<HTMLDivElement>>("resolved");
  private readonly destroyRef = inject(DestroyRef);
  private observer: ResizeObserver | undefined;
  private measured = 0;
  private animating = false;
  private seeded = false;
  private previous: ApprovalStatus = "pending";
  private focusRow = false;

  constructor() {
    afterNextRender(() => {
      const element = this.rootRef()?.nativeElement;
      if (!element || typeof ResizeObserver === "undefined") return;
      this.observer = new ResizeObserver(() => {
        if (!this.animating) this.measured = element.offsetHeight;
      });
      this.observer.observe(element);
    });
    this.destroyRef.onDestroy(() => this.observer?.disconnect());

    effect((onCleanup) => {
      const current = this.current();
      const reason = this.reason();
      const title = this.title();
      const last = this.previous;
      this.previous = current;
      if (!this.seeded) {
        this.seeded = true;
        if (current !== "pending") this.decidedAt.set(new Date());
        return;
      }
      if (last !== "pending" && current === "pending") {
        this.leaving.set(false);
        this.entering.set(true);
        this.reason.set("user");
        this.decidedAt.set(null);
        this.message.set("");
        const timer = window.setTimeout(() => this.entering.set(false), 500);
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      if (last === "pending" && current !== "pending") {
        this.entering.set(false);
        this.leaving.set(true);
        this.decidedAt.set(new Date());
        this.message.set(
          `${current === "approved" ? "Approved" : reason === "timeout" ? "Expired" : "Denied"}: ${title}`,
        );
        const timer = window.setTimeout(() => this.leaving.set(false), 300);
        onCleanup(() => window.clearTimeout(timer));
      }
    });

    afterRenderEffect((onCleanup) => {
      const element = this.rootRef()?.nativeElement;
      this.pending();
      if (!element) return;
      if (!this.measured) {
        this.measured = element.offsetHeight;
        return;
      }
      const from = this.measured;
      element.style.height = "";
      const to = element.offsetHeight;
      if (from === to) return;
      this.animating = true;
      element.style.height = `${from}px`;
      void element.getBoundingClientRect();
      element.style.height = `${to}px`;
      const timer = window.setTimeout(() => {
        element.style.height = "";
        this.animating = false;
        this.measured = element.offsetHeight;
      }, 560);
      onCleanup(() => {
        window.clearTimeout(timer);
        element.style.height = "";
        this.animating = false;
      });
    });

    effect(() => {
      const row = this.resolvedRef()?.nativeElement;
      if (!this.focusRow || !row) return;
      this.focusRow = false;
      row.focus();
    });
  }

  protected textOf(value: string | TemplateRef<unknown> | null | undefined): string {
    return typeof value === "string" ? value : "";
  }

  protected templateOf(
    value: string | TemplateRef<unknown> | null | undefined,
  ): TemplateRef<unknown> | null {
    return value instanceof TemplateRef ? value : null;
  }

  protected wordOf(risk: ApprovalRisk): string {
    return RISK_WORD[risk];
  }

  protected mod(): string {
    return this.modifier();
  }

  protected timeOf(date: Date | null): string {
    return timeOf(date);
  }

  protected blur(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!(event.currentTarget as HTMLElement).contains(next)) this.paused.set(false);
  }

  protected keys(event: KeyboardEvent): void {
    if (this.busy() || !this.pending()) return;
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void this.approve();
      return;
    }
    if (event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.deny("user");
    }
  }

  protected async approve(): Promise<void> {
    if (this.busy() || !this.pending()) return;
    this.busy.set(true);
    try {
      await this.onApprove()?.({ always: this.always() });
    } catch {
      this.busy.set(false);
      return;
    }
    this.busy.set(false);
    this.focusResolved();
    if (this.status() === undefined) this.state.set("approved");
  }

  protected deny(nextReason: ApprovalDenyReason): void {
    if (this.busy() || !this.pending()) return;
    this.reason.set(nextReason);
    this.onDeny.emit({ reason: nextReason });
    this.focusResolved();
    if (this.status() === undefined) this.state.set("denied");
  }

  protected countdownDone(): void {
    this.onExpire.emit();
    this.deny("timeout");
  }

  private focusResolved(): void {
    this.focusRow = this.rootRef()?.nativeElement.contains(document.activeElement) ?? false;
  }
}
