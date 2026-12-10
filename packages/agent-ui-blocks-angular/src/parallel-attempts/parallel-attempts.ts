import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  input,
  output,
  signal,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { renderCostDefault, formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/parallel-attempts/parallel-attempts.css";

export type AttemptStatus = "running" | "done" | "failed";

export interface Attempt {
  id: string;
  name: string;
  approach: string;
  model?: string;
  /** Icon for the attempt; a template renders an SVG or mark. */
  icon?: TemplateRef<unknown>;
  status: AttemptStatus;
  progress?: number;
  step?: string;
  score?: number;
  note?: string;
  took?: number;
  cost?: number;
}

export interface ParallelAttemptsProps {
  attempts: Attempt[];
  task?: string;
  picked?: string | null;
  onPick?: (attempt: Attempt) => void;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const STATUS_WORD: Record<AttemptStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

function spanOf(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`;
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

let nextId = 0;

@Component({
  selector: "dz-parallel-attempts",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()">
      <header class="ui-pac__bar">
        <span class="ui-pac__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1.5" y="2.5" width="9" height="2.4" rx="1.2" fill="currentColor" />
            <rect
              x="1.5"
              y="6.8"
              width="12"
              height="2.4"
              rx="1.2"
              fill="currentColor"
              opacity="0.55"
            />
            <rect
              x="1.5"
              y="11.1"
              width="6"
              height="2.4"
              rx="1.2"
              fill="currentColor"
              opacity="0.3"
            />
          </svg>
        </span>
        <span class="ui-pac__title" [attr.id]="titleId" dir="auto">{{ title() }}</span>
        @if (task()) {
          <span class="ui-pac__task" dir="auto" [attr.title]="task()">{{ task() }}</span>
        }
        <span class="ui-pac__sum"
          ><span
            ><b>{{ formatCount(done().length) }}</b
            >{{ " of " + formatCount(attempts().length) + " done" }}</span
          ><span
            ><b>{{ renderCost()(totalCost()) }}</b></span
          ></span
        >
      </header>
      <div class="ui-pac__panel" role="radiogroup" [attr.aria-labelledby]="titleId">
        @for (attempt of attempts(); track attempt.id; let index = $index) {
          <div
            class="ui-pac__row"
            [attr.data-status]="attempt.status"
            [attr.data-picked]="isPicked(attempt) ? '' : null"
            [attr.data-quiet]="isQuiet(attempt) ? '' : null"
            [attr.data-best]="isBest(attempt) ? '' : null"
            [attr.style]="rowStyle(attempt, index)"
          >
            <span class="ui-pac__icon" aria-hidden="true">
              @if (attempt.icon) {
                <ng-container *ngTemplateOutlet="attempt.icon" />
              } @else {
                {{ attempt.name.slice(0, 1) }}
              }
            </span>
            <div class="ui-pac__who">
              <span
                class="ui-pac__name"
                [attr.title]="
                  attempt.name +
                  (attempt.model ? ' (' + attempt.model + ')' : '') +
                  ' · ' +
                  attempt.approach
                "
              >
                <span class="ui-pac__name-text" dir="auto">{{ attempt.name }}</span>
                @if (attempt.model) {
                  <span class="ui-pac__model" dir="auto">{{ attempt.model }}</span>
                }
                @if (attempt.approach) {
                  <span class="ui-pac__approach" dir="auto">{{ attempt.approach }}</span>
                }
              </span>
              @if (lineOf(attempt)) {
                <span class="ui-pac__line" dir="auto" [attr.title]="lineOf(attempt)">
                  {{ lineOf(attempt) }}
                </span>
              }
            </div>
            <div class="ui-pac__lane" aria-hidden="true">
              <span class="ui-pac__fill"></span>
            </div>
            <div class="ui-pac__end">
              <span class="ui-pac__score">
                @if (attempt.status === "done") {
                  {{ scoreText(attempt) }}
                  @if (isBest(attempt)) {
                    <span class="ui-pac__best">Best</span>
                  }
                } @else if (attempt.status === "failed") {
                  <span class="ui-pac__failed">Failed</span>
                } @else {
                  <span class="ui-pac__pct">{{ Math.round(barOf(attempt) * 100) }}%</span>
                }
              </span>
              <span class="ui-pac__meta-slot">
                <span
                  class="ui-pac__meta"
                  [attr.data-hide]="
                    attempt.status === 'done' && (isPicked(attempt) || allDone()) ? '' : null
                  "
                >
                  {{ metaOf(attempt) }}
                </span>
                @if (attempt.status === "done" && allDone()) {
                  <button
                    type="button"
                    role="radio"
                    [attr.aria-checked]="isPicked(attempt)"
                    [attr.aria-label]="pickLabel(attempt)"
                    class="ui-pac__use"
                    [attr.data-on]="isPicked(attempt) ? '' : null"
                    (click)="pick(attempt)"
                  >
                    @if (isPicked(attempt)) {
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
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2.4"
                        />
                      </svg>
                      In use
                    } @else {
                      Use this one
                    }
                  </button>
                }
              </span>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParallelAttempts {
  readonly attempts = input<Attempt[]>([]);
  readonly task = input<string>();
  readonly picked = input<string | null | undefined>(undefined);
  readonly renderCost = input<(amount: number) => string>(renderCostDefault);
  readonly title = input("Best of N");
  readonly className = input("");
  readonly onPick = output<Attempt>();

  protected readonly titleId = `dz-pac-${nextId++}`;
  protected readonly Math = Math;
  protected readonly formatCount = formatCount;
  private readonly own = signal<string | null>(null);

  protected readonly rootClass = computed(() => cn("ui-pac", this.className()));
  protected readonly finished = computed(() =>
    this.attempts().filter((attempt) => attempt.status !== "running"),
  );
  protected readonly done = computed(() =>
    this.attempts().filter((attempt) => attempt.status === "done"),
  );
  protected readonly best = computed<Attempt | null>(() =>
    this.done().reduce<Attempt | null>(
      (top, attempt) => (top === null || (attempt.score ?? 0) > (top.score ?? 0) ? attempt : top),
      null,
    ),
  );
  protected readonly allDone = computed(
    () => this.finished().length === this.attempts().length && this.attempts().length > 0,
  );
  protected readonly chosen = computed<string | null>(() => {
    const given = this.picked();
    if (given !== undefined) return given;
    return this.own() ?? (this.allDone() ? (this.best()?.id ?? null) : null);
  });
  protected readonly totalCost = computed(() =>
    this.attempts().reduce((sum, attempt) => sum + (attempt.cost ?? 0), 0),
  );

  protected isBest(attempt: Attempt): boolean {
    const best = this.best();
    return this.allDone() && best !== null && best.id === attempt.id;
  }

  protected isPicked(attempt: Attempt): boolean {
    return this.chosen() === attempt.id;
  }

  protected isQuiet(attempt: Attempt): boolean {
    return this.allDone() && this.chosen() !== null && !this.isPicked(attempt);
  }

  protected barOf(attempt: Attempt): number {
    return attempt.status === "done" ? 1 : Math.max(0.03, Math.min(1, attempt.progress ?? 0));
  }

  protected rowStyle(attempt: Attempt, index: number): string {
    return cssText({ "--i": index, "--p": this.barOf(attempt) });
  }

  protected lineOf(attempt: Attempt): string {
    return attempt.status === "running"
      ? (attempt.step ?? "Working…")
      : (attempt.note ?? STATUS_WORD[attempt.status]);
  }

  protected scoreText(attempt: Attempt): string {
    const score = attempt.score;
    return score === undefined ? STATUS_WORD.done : String(Math.round(score));
  }

  protected metaOf(attempt: Attempt): string {
    return [
      Number.isFinite(attempt.took) ? spanOf(attempt.took ?? 0) : "",
      Number.isFinite(attempt.cost) ? this.renderCost()(attempt.cost ?? 0) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  protected pickLabel(attempt: Attempt): string {
    const score = attempt.score;
    return `${this.isPicked(attempt) ? "Using" : "Use"} ${attempt.name}${
      score === undefined ? "" : `, score ${Math.round(score)}`
    }`;
  }

  protected pick(attempt: Attempt): void {
    if (this.chosen() === attempt.id) return;
    this.own.set(attempt.id);
    this.onPick.emit(attempt);
  }
}
