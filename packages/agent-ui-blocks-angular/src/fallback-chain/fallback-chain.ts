import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  inject,
  afterRenderEffect,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/fallback-chain/fallback-chain.css";

export type FallbackStatus = "waiting" | "trying" | "failed" | "answered" | "skipped";

export interface ChainDetail {
  label: string;
  value: string;
}

export interface FallbackAttempt {
  id: string;
  /** The model's name, as the model card shows it. */
  model: string;
  provider?: string;
  /** Logo for the provider, used in the hover card instead of the model's. */
  providerLogo?: TemplateRef<unknown>;
  region?: string;
  logo?: TemplateRef<unknown>;
  status: FallbackStatus;
  startedAt?: number | Date;
  /** Time the attempt took, once it is over. */
  duration?: number;
  /** Time allowed before the next model is tried. */
  timeout?: number;
  /** Cost in USD. */
  cost?: number;
  /** Why the attempt failed, e.g. "Rate limited · 429". */
  reason?: string;
  note?: string;
  details?: ChainDetail[];
}

export interface ChainEnd {
  name: string;
  logo?: TemplateRef<unknown>;
  text?: string;
  details?: ChainDetail[];
}

export interface FallbackChainProps {
  attempts: FallbackAttempt[];
  title?: string;
  route?: string;
  request?: ChainEnd;
  response?: ChainEnd;
  now?: number;
  onRetry?: () => void;
  className?: string;
}

const STATUS_WORD: Record<FallbackStatus, string> = {
  waiting: "Waiting",
  trying: "Trying",
  failed: "Failed",
  answered: "Answered",
  skipped: "Not needed",
};

const ROW = 60;
const GAP = 10;
const LINK = 48;
const DEFAULT_TIMEOUT = 10_000;
const ACTIVE: Record<FallbackStatus, boolean> = {
  waiting: false,
  trying: true,
  failed: true,
  answered: true,
  skipped: false,
};

function statusOf(attempt: FallbackAttempt): FallbackStatus {
  return attempt.status in STATUS_WORD ? attempt.status : "waiting";
}

function isActive(status: FallbackStatus): boolean {
  return ACTIVE[status];
}

function toMs(value: unknown): number {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  return NaN;
}

function clockOf(ms: number): string {
  const t = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  if (t < 1000) return `${Math.round(t / 10) * 10}ms`;
  if (t < 60_000) return `${(t / 1000).toFixed(1)}s`;
  const seconds = Math.round(t / 1000);
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
  }
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60).toLocaleString("en-US")}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function moneyOf(usd: number): string {
  const t = Math.max(0, Number.isFinite(usd) ? usd : 0);
  if (t === 0) return "$0";
  if (t < 1e-4) return "<$0.0001";
  if (t < 0.01) return `$${t.toFixed(4)}`;
  if (t < 1) return `$${t.toFixed(3)}`;
  return `$${t.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function timeoutOf(attempt: FallbackAttempt): number {
  return typeof attempt.timeout === "number" &&
    Number.isFinite(attempt.timeout) &&
    attempt.timeout > 0
    ? attempt.timeout
    : DEFAULT_TIMEOUT;
}

function initialsOf(model: string): string {
  const words = model.trim().split(/\s+/).filter(Boolean);
  const letters = words.filter((word) => /^\p{L}/u.test(word));
  return (letters.length ? letters : words)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}

function elapsedOf(attempt: FallbackAttempt, now: number): number {
  const status = statusOf(attempt);
  const value =
    status === "trying"
      ? now - toMs(attempt.startedAt)
      : status === "failed" || status === "answered"
        ? Number(attempt.duration)
        : 0;
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function costOf(attempt: FallbackAttempt): number {
  return typeof attempt.cost === "number" && Number.isFinite(attempt.cost)
    ? Math.max(0, attempt.cost)
    : 0;
}

function fromPath(y: number, to: number): string {
  return `M0 ${y}C${LINK * 0.55} ${y} ${LINK * 0.45} ${to} ${LINK} ${to}`;
}

function treePath(y: number, x: number): string {
  return `M${x} 0V${Math.max(0, y - GAP)}Q${x} ${y} ${x + 10} ${y}H${x + 22}`;
}

type Overall = "waiting" | "trying" | "answered" | "failed";

let nextId = 0;

@Component({
  selector: "dz-fallback-chain",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()">
      <header class="ui-fbkc__bar">
        <span class="ui-fbkc__title" [attr.title]="title()">{{ title() }}</span>
        <span class="ui-fbkc__summary" [attr.data-state]="overall()" role="status">
          <span class="ui-fbkc__state">
            @if (overall() === "answered") {
              Answered
            } @else if (overall() === "failed") {
              No model answered
            } @else if (overall() === "trying") {
              Attempt <b>{{ tryingIndex() + 1 }}</b> of {{ count() }}
            } @else {
              Waiting
            }
          </span>
          <span class="ui-fbkc__total" aria-label="Time so far">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <circle cx="6" cy="6" r="4.6" stroke="currentColor" strokeWidth="1.2" />
              <path
                d="M6 3.6V6l1.6 1"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </svg>
            {{ clockOf(totalTime()) }}
          </span>
          <span class="ui-fbkc__total" aria-label="Cost so far">{{ moneyOf(totalCost()) }}</span>
        </span>
        @if (overall() === "failed" && retryable()) {
          <button class="ui-fbkc__btn" type="button" (click)="onRetry.emit()">Retry</button>
        }
      </header>
      <div class="ui-fbkc__card">
        <div class="ui-fbkc__flow">
          <div
            class="ui-fbkc__node ui-fbkc__node--from ui-fbkc__hov"
            tabindex="0"
            [attr.aria-describedby]="uid + '-req'"
          >
            <span class="ui-fbkc__node-icon">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="3.5" cy="3.5" r="1.75" fill="currentColor" opacity="0.45" />
                <circle cx="12.5" cy="8" r="1.75" fill="currentColor" opacity="0.45" />
                <circle cx="3.5" cy="12.5" r="2.25" fill="currentColor" />
                <path
                  d="M5.2 3.5h4.3a3 3 0 0 1 0 6H6.3a1.5 1.5 0 0 0 0 3"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              </svg>
            </span>
            <span class="ui-fbkc__node-text">
              <span class="ui-fbkc__node-title">Request</span>
              @if (route()) {
                <span class="ui-fbkc__node-sub" [attr.title]="route()">{{ route() }}</span>
              }
            </span>
            <span class="ui-fbkc__pop" [attr.id]="uid + '-req'" role="tooltip" data-place="start">
              <span class="ui-fbkc__pop-head">
                <span class="ui-fbkc__pop-logo">
                  @if (request()?.logo) {
                    <ng-container *ngTemplateOutlet="request()!.logo!" />
                  } @else {
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <circle cx="3.5" cy="3.5" r="1.75" fill="currentColor" opacity="0.45" />
                      <circle cx="12.5" cy="8" r="1.75" fill="currentColor" opacity="0.45" />
                      <circle cx="3.5" cy="12.5" r="2.25" fill="currentColor" />
                      <path
                        d="M5.2 3.5h4.3a3 3 0 0 1 0 6H6.3a1.5 1.5 0 0 0 0 3"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                        opacity="0.7"
                      />
                    </svg>
                  }
                </span>
                <span class="ui-fbkc__pop-who">
                  <span class="ui-fbkc__pop-title">{{ request()?.name ?? "Request" }}</span>
                  @if (route()) {
                    <span class="ui-fbkc__pop-sub">{{ route() }}</span>
                  }
                </span>
              </span>
              @if (request()?.text) {
                <span class="ui-fbkc__pop-quote">
                  <span>{{ request()!.text }}</span>
                </span>
              }
              <span class="ui-fbkc__pop-rows">
                @for (detail of request()?.details ?? []; track detail.label) {
                  <span class="ui-fbkc__pop-row">
                    <span class="ui-fbkc__pop-label">{{ detail.label }}</span>
                    <span class="ui-fbkc__pop-value">{{ detail.value }}</span>
                  </span>
                }
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Tried so far</span>
                  <span class="ui-fbkc__pop-value">
                    {{ attempted().toLocaleString("en-US") }} of
                    {{ count().toLocaleString("en-US") }}
                  </span>
                </span>
              </span>
            </span>
          </div>
          <svg
            class="ui-fbkc__links ui-fbkc__links--wide"
            [attr.width]="LINK"
            [attr.height]="height()"
            [attr.viewBox]="'0 0 ' + LINK + ' ' + height()"
            aria-hidden="true"
          >
            @for (attempt of list(); track attempt.id; let index = $index) {
              <g>
                <path
                  class="ui-fbkc__link"
                  [attr.data-status]="statusOf(attempt)"
                  [attr.d]="fromPath(middle(), centre(index))"
                  [attr.pathLength]="1"
                ></path>
                @if (statusOf(attempt) === "trying") {
                  <defs>
                    <linearGradient
                      [attr.id]="uid + '-w' + index"
                      gradientUnits="userSpaceOnUse"
                      x1="0"
                      y1="0"
                      [attr.x2]="lightA(LINK)"
                      y2="0"
                    >
                      <stop offset="0" [attr.style]="lightStop(0)"></stop>
                      <stop offset="0.5" [attr.style]="lightStop(1)"></stop>
                      <stop offset="1" [attr.style]="lightStop(0)"></stop>
                      <animateTransform
                        attributeName="gradientTransform"
                        type="translate"
                        [attr.from]="lightFrom(LINK, false)"
                        [attr.to]="lightTo(LINK, false)"
                        dur="1.4s"
                        repeatCount="indefinite"
                        calcMode="spline"
                        keyTimes="0;1"
                        keySplines="0.45 0 0.55 1"
                      ></animateTransform>
                    </linearGradient>
                  </defs>
                  <path
                    class="ui-fbkc__light"
                    [attr.d]="fromPath(middle(), centre(index))"
                    [attr.stroke]="'url(#' + uid + '-w' + index + ')'"
                  ></path>
                }
              </g>
            }
          </svg>
          <svg
            class="ui-fbkc__links ui-fbkc__links--tree"
            width="44"
            [attr.height]="height()"
            [attr.viewBox]="'0 0 44 ' + height()"
            aria-hidden="true"
          >
            @for (attempt of list(); track attempt.id; let index = $index) {
              <g>
                <path
                  class="ui-fbkc__link"
                  [attr.data-status]="statusOf(attempt)"
                  [attr.d]="treePath(centre(index), 20)"
                  [attr.pathLength]="1"
                ></path>
                @if (statusOf(attempt) === "trying") {
                  <defs>
                    <linearGradient
                      [attr.id]="uid + '-t' + index"
                      gradientUnits="userSpaceOnUse"
                      x1="0"
                      y1="0"
                      x2="0"
                      [attr.y2]="lightA(height())"
                    >
                      <stop offset="0" [attr.style]="lightStop(0)"></stop>
                      <stop offset="0.5" [attr.style]="lightStop(1)"></stop>
                      <stop offset="1" [attr.style]="lightStop(0)"></stop>
                      <animateTransform
                        attributeName="gradientTransform"
                        type="translate"
                        [attr.from]="lightFrom(height(), true)"
                        [attr.to]="lightTo(height(), true)"
                        dur="1.4s"
                        repeatCount="indefinite"
                        calcMode="spline"
                        keyTimes="0;1"
                        keySplines="0.45 0 0.55 1"
                      ></animateTransform>
                    </linearGradient>
                  </defs>
                  <path
                    class="ui-fbkc__light"
                    [attr.d]="treePath(centre(index), 20)"
                    [attr.stroke]="'url(#' + uid + '-t' + index + ')'"
                  ></path>
                }
              </g>
            }
          </svg>
          <ol #models class="ui-fbkc__models" aria-label="Models, in the order they're tried">
            @if (count() === 0) {
              <li class="ui-fbkc__empty">No models in this chain</li>
            } @else {
              @for (attempt of list(); track attempt.id; let index = $index) {
                <li
                  class="ui-fbkc__model ui-fbkc__hov"
                  [attr.data-status]="statusOf(attempt)"
                  tabindex="0"
                  [attr.aria-describedby]="uid + '-m' + index"
                >
                  <span class="ui-fbkc__logo">
                    <span
                      class="ui-fbkc__mark"
                      [attr.data-id]="attempt.id"
                      [attr.data-logo]="attempt.logo && logoVisible(attempt) ? '' : null"
                    >
                      @if (attempt.logo && logoVisible(attempt)) {
                        <ng-container *ngTemplateOutlet="attempt.logo" />
                      } @else {
                        {{ initialsOf(attempt.model) }}
                      }
                    </span>
                    <span class="ui-fbkc__n">{{ index + 1 }}</span>
                  </span>
                  <span class="ui-fbkc__who">
                    <span class="ui-fbkc__top">
                      <span class="ui-fbkc__name" [attr.title]="attempt.model">
                        {{ attempt.model }}
                      </span>
                      @if (attempt.provider) {
                        <span class="ui-fbkc__provider">{{ attempt.provider }}</span>
                      }
                    </span>
                    <span class="ui-fbkc__status" [attr.title]="attemptWord(attempt, index)">
                      {{ attemptWord(attempt, index) }}
                    </span>
                  </span>
                  <span class="ui-fbkc__meta">
                    <span>
                      {{ isActive(statusOf(attempt)) ? clockOf(elapsedOf(attempt, clock())) : "–" }}
                    </span>
                    <span>{{ isActive(statusOf(attempt)) ? moneyOf(costOf(attempt)) : "" }}</span>
                  </span>
                  <span class="ui-fbkc__blocks" aria-hidden="true">
                    @for (block of blockList(); track $index) {
                      <i
                        [attr.data-on]="block < blocksOn(attempt) ? '' : null"
                        [attr.data-head]="
                          statusOf(attempt) === 'trying' && block === blocksOn(attempt) - 1
                            ? ''
                            : null
                        "
                      ></i>
                    }
                  </span>
                  <span
                    class="ui-fbkc__pop"
                    [attr.id]="uid + '-m' + index"
                    role="tooltip"
                    [attr.data-place]="index < rows() / 2 ? 'below' : 'above'"
                  >
                    <span class="ui-fbkc__pop-head">
                      @if (attempt.providerLogo ?? attempt.logo) {
                        <span class="ui-fbkc__pop-logo">
                          <ng-container
                            *ngTemplateOutlet="attempt.providerLogo ?? attempt.logo ?? null"
                          />
                        </span>
                      }
                      <span class="ui-fbkc__pop-who">
                        <span class="ui-fbkc__pop-title">
                          {{ attempt.provider ?? attempt.model }}
                        </span>
                        @if (attempt.region) {
                          <span class="ui-fbkc__pop-sub">{{ attempt.region }}</span>
                        }
                      </span>
                      <span class="ui-fbkc__pop-badge" [attr.data-tone]="statusOf(attempt)">
                        {{ STATUS_WORD[statusOf(attempt)] }}
                      </span>
                    </span>
                    <span class="ui-fbkc__pop-rows">
                      <span class="ui-fbkc__pop-row">
                        <span class="ui-fbkc__pop-label">Model</span>
                        <span class="ui-fbkc__pop-value">{{ attempt.model }}</span>
                      </span>
                      <span class="ui-fbkc__pop-row">
                        <span class="ui-fbkc__pop-label">Time</span>
                        <span class="ui-fbkc__pop-value">
                          @if (isActive(statusOf(attempt))) {
                            {{ clockOf(elapsedOf(attempt, clock())) }} of
                            {{ clockOf(timeoutOf(attempt)) }}
                          } @else {
                            up to {{ clockOf(timeoutOf(attempt)) }}
                          }
                        </span>
                      </span>
                      @if (isActive(statusOf(attempt))) {
                        <span class="ui-fbkc__pop-row">
                          <span class="ui-fbkc__pop-label">Cost</span>
                          <span class="ui-fbkc__pop-value">{{ moneyOf(costOf(attempt)) }}</span>
                        </span>
                      }
                      @for (detail of attempt.details ?? []; track detail.label) {
                        <span class="ui-fbkc__pop-row">
                          <span class="ui-fbkc__pop-label">{{ detail.label }}</span>
                          <span class="ui-fbkc__pop-value">{{ detail.value }}</span>
                        </span>
                      }
                      @if (statusOf(attempt) === "failed") {
                        <span class="ui-fbkc__pop-row">
                          <span class="ui-fbkc__pop-label">Why</span>
                          <span class="ui-fbkc__pop-value ui-fbkc__pop-err">
                            {{ attempt.reason || "Failed" }}
                          </span>
                        </span>
                      }
                    </span>
                  </span>
                </li>
              }
            }
          </ol>
          <svg
            class="ui-fbkc__links ui-fbkc__links--wide"
            [attr.width]="LINK"
            [attr.height]="height()"
            [attr.viewBox]="'0 0 ' + LINK + ' ' + height()"
            aria-hidden="true"
          >
            @for (attempt of list(); track attempt.id; let index = $index) {
              <path
                class="ui-fbkc__link ui-fbkc__link--out"
                [attr.data-status]="index === answeredIndex() ? 'answered' : 'idle'"
                [attr.d]="fromPath(centre(index), middle())"
                [attr.pathLength]="1"
              ></path>
            }
          </svg>
          <div
            class="ui-fbkc__node ui-fbkc__node--to ui-fbkc__hov"
            [attr.data-state]="overall()"
            tabindex="0"
            [attr.aria-describedby]="uid + '-res'"
          >
            <span class="ui-fbkc__node-icon">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11h-.5A1.5 1.5 0 0 1 3 9.5v-5Z"
                  [attr.fill]="overall() === 'answered' ? 'currentColor' : 'none'"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <path
                  d="M5.75 6.25h4.5M5.75 8.25h2.75"
                  [attr.stroke]="overall() === 'answered' ? 'var(--ui-fbkc-card)' : 'currentColor'"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span class="ui-fbkc__node-text">
              <span class="ui-fbkc__node-title">
                {{ overall() === "failed" ? "No answer" : "Response" }}
              </span>
              <span class="ui-fbkc__node-sub" [attr.title]="responseSub()">{{
                responseSub()
              }}</span>
            </span>
            <span class="ui-fbkc__pop" [attr.id]="uid + '-res'" role="tooltip" data-place="end">
              <span class="ui-fbkc__pop-head">
                <span class="ui-fbkc__pop-logo">
                  @if (response()?.logo) {
                    <ng-container *ngTemplateOutlet="response()!.logo!" />
                  } @else {
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11h-.5A1.5 1.5 0 0 1 3 9.5v-5Z"
                        [attr.fill]="overall() === 'answered' ? 'currentColor' : 'none'"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M5.75 6.25h4.5M5.75 8.25h2.75"
                        [attr.stroke]="
                          overall() === 'answered' ? 'var(--ui-fbkc-card)' : 'currentColor'
                        "
                        strokeWidth="1.3"
                        strokeLinecap="round"
                      />
                    </svg>
                  }
                </span>
                <span class="ui-fbkc__pop-who">
                  <span class="ui-fbkc__pop-title">{{ response()?.name ?? "Response" }}</span>
                  <span class="ui-fbkc__pop-sub">{{ responseDrawerSub() }}</span>
                </span>
                <span
                  class="ui-fbkc__pop-badge"
                  [attr.data-tone]="
                    overall() === 'answered'
                      ? 'answered'
                      : overall() === 'failed'
                        ? 'failed'
                        : 'waiting'
                  "
                >
                  {{ responseBadge() }}
                </span>
              </span>
              @if (overall() === "answered" && response()?.text) {
                <span class="ui-fbkc__pop-quote">
                  <span>{{ response()!.text }}</span>
                </span>
              }
              <span class="ui-fbkc__pop-rows">
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Total time</span>
                  <span class="ui-fbkc__pop-value">{{ clockOf(totalTime()) }}</span>
                </span>
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Total cost</span>
                  <span class="ui-fbkc__pop-value">{{ moneyOf(totalCost()) }}</span>
                </span>
                <span class="ui-fbkc__pop-row">
                  <span class="ui-fbkc__pop-label">Attempts</span>
                  <span class="ui-fbkc__pop-value">
                    {{ attempted().toLocaleString("en-US") }} of
                    {{ count().toLocaleString("en-US") }}
                  </span>
                </span>
                @if (overall() === "answered") {
                  @for (detail of response()?.details ?? []; track detail.label) {
                    <span class="ui-fbkc__pop-row">
                      <span class="ui-fbkc__pop-label">{{ detail.label }}</span>
                      <span class="ui-fbkc__pop-value">{{ detail.value }}</span>
                    </span>
                  }
                }
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FallbackChain {
  readonly attempts = input<FallbackAttempt[]>([]);
  readonly title = input("Request");
  readonly route = input<string>();
  readonly request = input<ChainEnd>();
  readonly response = input<ChainEnd>();
  readonly now = input<number>();
  readonly className = input("");
  /** Outputs cannot report whether a consumer is bound, so the retry control asks explicitly. */
  readonly retryable = input(false);
  readonly onRetry = output<void>();

  protected readonly LINK = LINK;
  protected readonly STATUS_WORD = STATUS_WORD;
  protected readonly Math = Math;
  protected readonly list = computed<FallbackAttempt[]>(() =>
    Array.isArray(this.attempts()) ? this.attempts().filter(Boolean) : [],
  );
  protected readonly count = computed(() => this.list().length);
  protected readonly rows = computed(() => Math.max(1, this.count()));
  protected readonly height = computed(() => this.rows() * ROW + (this.rows() - 1) * GAP);
  protected readonly middle = computed(() => this.height() / 2);
  protected readonly uid = `fccdz${nextId++}`;
  protected readonly blocks = signal(30);
  private readonly clockTick = signal(Date.now());
  private readonly modelsRef = viewChild<ElementRef<HTMLElement>>("models");
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Logos that failed to load fall back to initials, as the React error capture does. */
  protected readonly hiddenLogos = signal<ReadonlySet<string>>(new Set());

  protected readonly rootClass = computed(() => cn("ui-fbkc", this.className()));
  protected readonly anyTrying = computed(() =>
    this.list().some(
      (attempt) => statusOf(attempt) === "trying" && Number.isFinite(toMs(attempt.startedAt)),
    ),
  );
  protected readonly clock = computed(() => this.now() ?? this.clockTick());
  protected readonly active = computed(() =>
    this.list().filter((attempt) => isActive(statusOf(attempt))),
  );
  protected readonly tryingIndex = computed(() =>
    this.list().findIndex((attempt) => statusOf(attempt) === "trying"),
  );
  protected readonly answeredIndex = computed(() =>
    this.list().findIndex((attempt) => statusOf(attempt) === "answered"),
  );
  protected readonly failedCount = computed(
    () => this.list().filter((attempt) => statusOf(attempt) === "failed").length,
  );
  protected readonly allBroke = computed(() => {
    const list = this.list();
    return (
      list.length > 0 &&
      list.every((attempt) => ["failed", "skipped"].includes(statusOf(attempt))) &&
      this.failedCount() > 0
    );
  });
  protected readonly attempted = computed(() => this.active().length);
  protected readonly totalTime = computed(() =>
    this.active().reduce((sum, attempt) => sum + elapsedOf(attempt, this.clock()), 0),
  );
  protected readonly totalCost = computed(() =>
    this.active().reduce((sum, attempt) => sum + costOf(attempt), 0),
  );
  protected readonly answeredAttempt = computed(() => {
    const index = this.answeredIndex();
    return index >= 0 ? this.list()[index] : undefined;
  });
  protected readonly overall = computed<Overall>(() => {
    if (this.answeredAttempt() !== undefined) return "answered";
    if (this.allBroke()) return "failed";
    if (this.tryingIndex() >= 0) return "trying";
    return "waiting";
  });
  protected readonly responseSub = computed(() => {
    if (this.overall() === "answered") {
      return this.answeredAttempt()?.note || this.answeredAttempt()?.model || "";
    }
    if (this.overall() === "failed") return `${this.failedCount().toLocaleString("en-US")} failed`;
    return "Waiting…";
  });
  protected readonly responseDrawerSub = computed(() => {
    if (this.overall() === "answered") return `from ${this.answeredAttempt()?.model}`;
    if (this.overall() === "failed") return "No model answered";
    return "Waiting for an answer";
  });
  protected readonly responseBadge = computed(() => {
    if (this.overall() === "answered") return "Delivered";
    if (this.overall() === "failed") return "Failed";
    return "Pending";
  });
  protected readonly blockList = computed(() =>
    Array.from({ length: this.blocks() }, (_, block) => block),
  );

  constructor() {
    afterRenderEffect((onCleanup) => {
      const element = this.host.nativeElement;
      const listener = (event: Event): void => {
        const target = event.target;
        const mark = target instanceof Element ? target.closest(".ui-fbkc__mark") : null;
        const id = mark?.getAttribute("data-id");
        if (!id || this.hiddenLogos().has(id)) return;
        this.hiddenLogos.update((seen) => new Set(seen).add(id));
      };
      element.addEventListener("error", listener, true);
      onCleanup(() => element.removeEventListener("error", listener, true));
    });
    afterRenderEffect((onCleanup) => {
      const element = this.modelsRef()?.nativeElement?.querySelector(".ui-fbkc__blocks");
      if (!element) return;
      const measure = () => this.blocks.set(Math.max(8, Math.floor((element.clientWidth + 2) / 7)));
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
    effect((onCleanup) => {
      if (this.now() !== undefined || !this.anyTrying()) return;
      const id = window.setInterval(() => this.clockTick.set(Date.now()), 100);
      onCleanup(() => window.clearInterval(id));
    });
  }

  protected readonly statusOf = statusOf;
  protected readonly isActive = isActive;
  protected readonly elapsedOf = elapsedOf;
  protected readonly timeoutOf = timeoutOf;
  protected readonly costOf = costOf;
  protected readonly clockOf = clockOf;
  protected readonly moneyOf = moneyOf;
  protected readonly initialsOf = initialsOf;
  protected readonly fromPath = fromPath;
  protected readonly treePath = treePath;
  protected readonly centre = (index: number): number => index * (ROW + GAP) + ROW / 2;

  protected lightA(size: number): number {
    return Math.min(size * 0.7, 120);
  }

  protected lightStop(opacity: number): string {
    return `stop-color: var(--ui-fbkc-accent); stop-opacity: ${opacity};`;
  }

  protected lightFrom(size: number, vertical: boolean): string {
    const a = this.lightA(size);
    return vertical ? `0 ${-a}` : `${-a} 0`;
  }

  protected lightTo(size: number, vertical: boolean): string {
    return vertical ? `0 ${size}` : `${size} 0`;
  }

  protected attemptWord(attempt: FallbackAttempt, index: number): string {
    const status = statusOf(attempt);
    if (status === "trying") return "Trying…";
    if (status === "failed") return attempt.reason || "Failed";
    if (status === "answered") return attempt.note ? `Answered · ${attempt.note}` : "Answered";
    if (status === "skipped") return "Not needed";
    if (
      this.attempted() === this.active().length &&
      index === this.attempted() &&
      this.overall() === "trying"
    ) {
      return "Up next";
    }
    return "Waiting";
  }

  protected logoVisible(attempt: FallbackAttempt): boolean {
    return Boolean(attempt.logo) && !this.hiddenLogos().has(attempt.id);
  }

  protected blocksOn(attempt: FallbackAttempt): number {
    const ratio = Math.min(1, elapsedOf(attempt, this.clock()) / timeoutOf(attempt));
    return Math.round(ratio * this.blocks());
  }
}
