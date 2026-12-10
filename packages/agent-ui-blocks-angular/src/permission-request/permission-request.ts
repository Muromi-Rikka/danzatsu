import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  input,
  output,
  signal,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Radio as UiRadio, RadioGroup as UiRadioGroup } from "@ui-sdk/angular/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/permission-request/permission-request.css";

export type PermissionRisk = "safe" | "risky" | "destructive";
export type PermissionScope = "once" | "timed" | "always";

export interface PermissionAgent {
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown> | string;
}

export interface PermissionPreview {
  id: string;
  label: string;
  meta?: string;
  icon?: TemplateRef<unknown>;
}

export interface PermissionDecision {
  allow: boolean;
  scope: PermissionScope;
  at: number;
  until?: number;
}

export interface PermissionRequestProps {
  agent: PermissionAgent;
  action: string;
  target?: string;
  toolIcon?: TemplateRef<unknown>;
  risk?: PermissionRisk;
  reason?: string;
  preview?: PermissionPreview[];
  previewTitle?: string;
  previewLimit?: number;
  scopes?: PermissionScope[];
  scope?: PermissionScope;
  defaultScope?: PermissionScope;
  onScopeChange?: (scope: PermissionScope) => void;
  duration?: number;
  decision?: PermissionDecision | null;
  defaultDecision?: PermissionDecision | null;
  onDecisionChange?: (decision: PermissionDecision | null) => void;
  now?: number;
  className?: string;
}

const MINUTE = 60_000;
const DAY = 24 * 60;

function durationWords(minutes: number): string {
  if (minutes >= DAY && minutes % DAY === 0) {
    return `${minutes / DAY} day${minutes === DAY ? "" : "s"}`;
  }
  if (minutes % 60 === 0) {
    return `${minutes / 60} hour${minutes === 60 ? "" : "s"}`;
  }
  return `${minutes} min`;
}

const scopeLabel = (scope: PermissionScope, minutes: number): string =>
  scope === "once"
    ? "Allow once"
    : scope === "always"
      ? "Always allow"
      : `Allow for ${durationWords(minutes)}`;

const scopeChoice = (scope: PermissionScope, minutes: number): string =>
  scope === "once" ? "Just once" : scope === "always" ? "Always" : durationWords(minutes);

const timeText = (at: number, reference: number): string => {
  const date = new Date(at);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date(reference).toDateString()) return time;
  const near = Math.abs(at - reference) < 6 * DAY * MINUTE;
  const day = date.toLocaleDateString(
    [],
    near ? { weekday: "short" } : { month: "short", day: "numeric" },
  );
  return `${day} ${time}`;
};

const leftText = (ms: number): string => {
  const minutes = Math.max(0, Math.ceil(ms / MINUTE));
  if (minutes >= DAY) {
    const hours = Math.floor((minutes % DAY) / 60);
    return `${Math.floor(minutes / DAY)} d ${hours ? `${hours} h ` : ""}left`;
  }
  if (minutes >= 60) {
    return `${Math.floor(minutes / 60)} h ${minutes % 60 ? `${minutes % 60} min ` : ""}left`;
  }
  return `${minutes} min left`;
};

const allowedScopes = (risk: PermissionRisk, scopes?: PermissionScope[]): PermissionScope[] => {
  const base = (scopes ?? ["once", "timed", "always"]).filter((scope) =>
    (["once", "timed", "always"] as PermissionScope[]).includes(scope),
  );
  return risk === "destructive" ? base.filter((scope) => scope !== "always") : base;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

const metaParts = (meta: string): { key: string; part: string }[] => {
  const seen = new Map<string, number>();
  return meta
    .trim()
    .split(/\s+/)
    .map((part) => {
      const count = (seen.get(part) ?? 0) + 1;
      seen.set(part, count);
      return { key: `${part}#${count}`, part };
    });
};

const UNSET = Symbol("unset");
const HOST = ":where(:host) { display: contents; }";

@Component({
  selector: "dz-permission-request",
  imports: [NgTemplateOutlet, UiRadio, UiRadioGroup],
  styles: [HOST],
  template: `
    <div [attr.class]="rootClass()" [attr.data-risk]="risk()" [attr.data-state]="kind()">
      <div
        class="ui-prc__card"
        [attr.role]="finished() ? null : 'dialog'"
        [attr.aria-labelledby]="finished() ? null : uid + '-title'"
        [attr.aria-describedby]="finished() || !reason() ? null : uid + '-why'"
        (keydown)="onKeyDown($event)"
      >
        @if (finished() && current(); as current) {
          <div class="ui-prc__result" [attr.data-kind]="kind()" role="status">
            <span class="ui-prc__result-icon">
              @if (kind() === "denied") {
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M18 6L6 18M6 6L18 18"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                  ></path>
                </svg>
              } @else if (kind() === "expired") {
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"></circle>
                  <path
                    d="M12 7V12L15 14"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-width="1.6"
                  ></path>
                </svg>
              } @else {
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 12.5L9 17.5L20 6.5"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                  ></path>
                </svg>
              }
            </span>
            <span class="ui-prc__result-text">
              <span class="ui-prc__result-head" [attr.title]="statusLabel() + ' · ' + action()">
                {{ statusLabel() }}
                <span class="ui-prc__result-action">
                  {{ " · " }}
                  <span dir="auto">{{ action() }}</span>
                </span>
              </span>
              <span class="ui-prc__result-note" [attr.title]="statusNote()">{{
                statusNote()
              }}</span>
            </span>
            <button type="button" class="ui-prc__ghost" (click)="revoke()">
              {{ ghostLabel() }}
            </button>
            @if (kind() === "allowed" && expiresAt() !== undefined && left() > 0) {
              <span class="ui-prc__drain" aria-hidden="true">
                <span [attr.style]="cssText({ transform: 'scaleX(' + drainScale() + ')' })"></span>
              </span>
            }
          </div>
        } @else {
          <div class="ui-prc__ask">
            <div class="ui-prc__body">
              <header class="ui-prc__head">
                <span
                  class="ui-prc__avatar"
                  [attr.data-logo]="agent().avatar ? '' : null"
                  aria-hidden="true"
                >
                  @if (avatarUrl(); as url) {
                    <img [src]="url" alt="" width="16" height="16" />
                  } @else if (avatarTemplate(); as template) {
                    <ng-container *ngTemplateOutlet="template" />
                  } @else {
                    {{ avatarText() }}
                  }
                </span>
                <span class="ui-prc__heading">
                  <span class="ui-prc__title" [id]="uid + '-title'">
                    <b dir="auto">{{ name() }}</b>
                    {{ " wants to " }}
                    <b dir="auto">{{ action() }}</b>
                  </span>
                  @if (where()) {
                    <span class="ui-prc__sub" [attr.title]="where()">
                      @if (toolIcon(); as icon) {
                        <span class="ui-prc__tool" aria-hidden="true">
                          <ng-container *ngTemplateOutlet="icon" />
                        </span>
                      }
                      <span class="ui-prc__sub-text" dir="auto">{{ where() }}</span>
                    </span>
                  }
                </span>
                @if (risk() !== "safe") {
                  <span class="ui-prc__risk" [attr.data-risk]="risk()">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="1.5"
                      ></path>
                      <path
                        d="M12 9V13"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="1.5"
                      ></path>
                      <path
                        d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="1.5"
                      ></path>
                    </svg>
                    {{ risk() === "destructive" ? "Destructive" : "Risky" }}
                  </span>
                }
              </header>

              @if (reason()) {
                <p class="ui-prc__why" [id]="uid + '-why'" dir="auto">{{ reason() }}</p>
              }

              @if (rows().length > 0) {
                <section
                  class="ui-prc__preview"
                  [attr.aria-labelledby]="uid + '-what'"
                  [attr.data-open]="expanded() ? '' : null"
                >
                  <h4 class="ui-prc__label" [id]="uid + '-what'">
                    <span class="ui-prc__label-text" dir="auto">{{ previewTitle() }}</span>
                    <span class="ui-prc__count">{{ rows().length }}</span>
                  </h4>
                  <ul class="ui-prc__list">
                    @for (row of visible(); track row.id + "#" + row.label; let index = $index) {
                      <li
                        class="ui-prc__item"
                        [attr.style]="
                          cssText({ 'animation-delay': Math.min(index, 12) * 40 + 'ms' })
                        "
                      >
                        <span class="ui-prc__item-icon">
                          @if (row.icon; as icon) {
                            <ng-container *ngTemplateOutlet="icon" />
                          } @else {
                            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path
                                d="M4 12.0001V8.00008C4 5.17166 4 3.75744 4.87868 2.87876C5.75736 2.00008 7.17157 2.00008 10 2.00008H14C16.8284 2.00008 18.2426 2.00008 19.1213 2.87876C20 3.75744 20 5.17166 20 8.00008V16.0001C20 18.8285 20 20.2427 19.1213 21.1214C18.2426 22.0001 16.8284 22.0001 14 22.0001H10C7.17157 22.0001 5.75736 22.0001 4.87868 21.1214C4 20.2427 4 18.8285 4 16.0001V12.0001Z"
                                stroke="currentColor"
                                stroke-width="1.5"
                              ></path>
                              <path
                                d="M8 7H16M8 12H16M8 17H12"
                                stroke="currentColor"
                                stroke-linecap="round"
                                stroke-width="1.5"
                              ></path>
                            </svg>
                          }
                        </span>
                        <span class="ui-prc__item-label" dir="auto" [attr.title]="row.label">{{
                          row.label
                        }}</span>
                        @if (row.meta) {
                          <span class="ui-prc__item-meta">
                            @for (part of metaParts(row.meta); track part.key; let at = $index) {
                              {{ at > 0 ? " " : ""
                              }}<span [attr.style]="metaStyle(part.part)">{{ part.part }}</span>
                            }
                          </span>
                        }
                      </li>
                    }
                  </ul>
                  @if ((rest() > 0 || expanded()) && rows().length > limit()) {
                    <button
                      type="button"
                      class="ui-prc__more"
                      [attr.aria-expanded]="expanded()"
                      (click)="expanded.set(!expanded())"
                    >
                      {{ expanded() ? "Show less" : rest() + " more" }}
                    </button>
                  }
                </section>
              }
            </div>

            <div class="ui-prc__answer">
              @if (choices().length > 1) {
                <div
                  uiRadioGroup
                  class="ui-prc__scopes"
                  aria-label="How long"
                  [value]="effective()"
                  (valueChange)="pickScope($event)"
                >
                  @for (choice of choices(); track choice) {
                    <button
                      uiRadio
                      [value]="choice"
                      type="button"
                      class="ui-prc__scope"
                      [attr.data-scope]="choice"
                    >
                      {{ scopeChoice(choice, minutes()) }}
                    </button>
                  }
                </div>
              }
              @if (
                risk() === "destructive" &&
                (scopes() ?? ["once", "timed", "always"]).includes("always")
              ) {
                <p class="ui-prc__hint">Destructive actions can&rsquo;t be allowed for always</p>
              }
              <div class="ui-prc__buttons">
                <button type="button" class="ui-prc__btn" (click)="settle(false)">
                  Deny
                  <kbd class="ui-prc__kbd">Esc</kbd>
                </button>
                <button
                  type="button"
                  class="ui-prc__btn ui-prc__btn--primary"
                  (click)="settle(true)"
                >
                  @for (choice of [effective()]; track choice) {
                    <span class="ui-prc__btn-label">{{ scopeLabel(choice, minutes()) }}</span>
                  }
                  <kbd class="ui-prc__kbd">↵</kbd>
                </button>
              </div>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PermissionRequest {
  private readonly uid = `dz-prc-${nextRequestId++}`;

  readonly agent = input.required<PermissionAgent>();
  readonly action = input.required<string>();
  readonly target = input<string>();
  readonly toolIcon = input<TemplateRef<unknown> | null>(null);
  readonly risk = input<PermissionRisk>("risky");
  readonly reason = input<string>();
  readonly preview = input<PermissionPreview[]>();
  readonly previewTitle = input("What will happen");
  readonly previewLimit = input(3);
  readonly scopes = input<PermissionScope[]>();
  readonly scope = input<PermissionScope>();
  readonly defaultScope = input<PermissionScope>("once");
  readonly onScopeChange = output<PermissionScope>();
  readonly duration = input(60);
  readonly decision = input<PermissionDecision | null | undefined>();
  readonly defaultDecision = input<PermissionDecision | null>();
  readonly onDecisionChange = output<PermissionDecision | null>();
  readonly now = input<number>();
  readonly className = input("");

  protected readonly picked = signal<PermissionScope | null>(null);
  protected readonly local = signal<PermissionDecision | null | typeof UNSET>(UNSET);
  protected readonly expanded = signal(false);

  protected readonly rootClass = computed(() => cn("ui-prc", this.className()));

  protected readonly current = computed<PermissionDecision | null | undefined>(() => {
    const given = this.decision();
    if (given !== undefined) return given;
    const stored = this.local();
    if (stored !== UNSET) return stored;
    return this.defaultDecision() ?? null;
  });

  protected readonly choices = computed(() => allowedScopes(this.risk(), this.scopes()));

  protected readonly effective = computed<PermissionScope>(() => {
    const chosen = this.scope() ?? this.picked() ?? this.defaultScope();
    return this.choices().includes(chosen) ? chosen : (this.choices()[0] ?? "once");
  });

  protected readonly minutes = computed(() => {
    const value = this.duration();
    return value > 0 ? Math.max(1, Math.round(value)) : 60;
  });

  protected readonly limit = computed(() => {
    const value = this.previewLimit();
    return value >= 0 ? Math.floor(value) : 3;
  });

  private readonly clock = useNow(
    () => {
      const current = this.current();
      return (
        this.now() === undefined &&
        current?.allow === true &&
        current.scope === "timed" &&
        typeof current.until === "number"
      );
    },
    () => this.now(),
  );

  protected readonly stamp = computed(() => this.now() ?? this.clock());
  protected readonly expiresAt = computed(() => this.current()?.until);
  protected readonly left = computed(() => {
    const until = this.expiresAt();
    return until !== undefined ? Math.max(0, until - this.stamp()) : 0;
  });

  protected readonly kind = computed<"pending" | "allowed" | "denied" | "expired">(() => {
    const current = this.current();
    if (!current) return "pending";
    if (!current.allow) return "denied";
    const until = this.expiresAt();
    return until !== undefined && this.stamp() >= until ? "expired" : "allowed";
  });

  protected readonly finished = computed(
    () => this.current() !== null && this.current() !== undefined && this.kind() !== "pending",
  );

  protected readonly total = computed(() => {
    const until = this.expiresAt();
    const current = this.current();
    return until !== undefined && current ? Math.max(1, until - current.at) : 1;
  });

  protected readonly rows = computed(() => this.preview() ?? []);
  protected readonly visible = computed(() =>
    this.expanded() ? this.rows() : this.rows().slice(0, this.limit()),
  );
  protected readonly rest = computed(() => this.rows().length - this.visible().length);
  protected readonly where = computed(() => this.target() ?? this.agent().model);
  protected readonly name = computed(() => this.agent().name.trim() || "Agent");

  protected readonly avatarUrl = computed(() => {
    const avatar = this.agent().avatar;
    return typeof avatar === "string" && /^(https?:|data:|\/)/.test(avatar) ? avatar : null;
  });
  protected readonly avatarTemplate = computed(() => {
    const avatar = this.agent().avatar;
    return avatar && typeof avatar !== "string" ? avatar : null;
  });
  protected readonly avatarText = computed(() => {
    const avatar = this.agent().avatar;
    if (avatar && typeof avatar === "string") return avatar;
    return initials(this.name()) || "AI";
  });

  protected readonly statusLabel = computed(() => {
    const current = this.current();
    if (this.kind() === "expired") return "Access expired";
    if (this.kind() === "allowed") {
      if (current?.scope === "once") return "Allowed once";
      if (current?.scope === "timed") {
        return this.granted() > 0
          ? `Allowed for ${durationWords(Math.round(this.granted() / MINUTE))}`
          : "Allowed";
      }
      return "Always allowed";
    }
    return "Denied";
  });

  protected readonly granted = computed(() => {
    const current = this.current();
    const until = this.expiresAt();
    return until !== undefined && current ? until - current.at : 0;
  });

  protected readonly statusNote = computed(() => {
    const current = this.current();
    const name = this.name();
    if (this.kind() === "expired") return `${name} will ask again`;
    if (this.kind() === "allowed") {
      if (current?.scope === "timed") {
        const until = this.expiresAt();
        if (until === undefined) return "No end time given";
        return `${leftText(until - this.stamp())} · until ${timeText(until, this.stamp())}`;
      }
      if (current?.scope === "once") {
        const startedAt = current && Number.isFinite(current.at) ? current.at : this.stamp();
        return `At ${timeText(startedAt, this.stamp())} · it won't carry over`;
      }
      return `${name} won't ask for this again`;
    }
    return `${name} was told and won't do it`;
  });

  protected readonly ghostLabel = computed(() => {
    const current = this.current();
    if (current?.allow && this.kind() !== "expired" && current.scope !== "once") return "Revoke";
    return this.kind() === "expired" ? "Ask again" : "Change";
  });

  protected readonly drainScale = computed(() =>
    Math.max(0, Math.min(1, this.left() / this.total())),
  );

  protected cssText = cssText;
  protected readonly Math = Math;
  protected metaParts = metaParts;
  protected scopeChoice = scopeChoice;
  protected scopeLabel = scopeLabel;

  protected metaStyle(part: string): string {
    if (part.startsWith("+")) return "color: var(--ui-prc-ok-fg, var(--ui-pr-ok-fg));";
    if (/^[−-]/.test(part)) return "color: var(--ui-prc-danger-fg, var(--ui-pr-danger-fg));";
    return "";
  }

  protected pickScope(next: string | null): void {
    if (next === "once" || next === "timed" || next === "always") {
      this.picked.set(next);
      this.onScopeChange.emit(next);
    }
  }

  protected settle(allow: boolean): void {
    const effective = this.effective();
    const stamp = this.stamp();
    const next: PermissionDecision =
      allow && effective === "timed"
        ? { allow: true, scope: "timed", at: stamp, until: stamp + this.minutes() * 60_000 }
        : allow
          ? { allow: true, scope: effective, at: stamp }
          : { allow: false, scope: effective, at: stamp };
    this.local.set(next);
    this.onDecisionChange.emit(next);
  }

  protected revoke(): void {
    this.local.set(null);
    this.onDecisionChange.emit(null);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (this.finished()) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.settle(false);
      return;
    }
    if (event.key === "Enter") {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(".ui-prc__btn, .ui-prc__ghost, .ui-prc__more")
      ) {
        return;
      }
      event.preventDefault();
      this.settle(true);
    }
  }
}

let nextRequestId = 0;
