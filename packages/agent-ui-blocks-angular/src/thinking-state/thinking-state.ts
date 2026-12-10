import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  input,
  output,
  signal,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/thinking-state/thinking-state.css";

export interface ThinkingSource {
  label: string;
  href?: string;
  tooltip?: string;
  icon?: TemplateRef<unknown>;
}

export interface ThinkingStep {
  kind?: "step";
  label: string;
}

export interface ThinkingSearchStep {
  kind: "search";
  label: string;
  /** Label shown while this step is the active one */
  activeLabel?: string;
  sources: ThinkingSource[];
  /** Sources behind the "+N more" chip */
  moreSources?: ThinkingSource[];
}

export type ThinkingEntry = ThinkingStep | ThinkingSearchStep;

export interface ThinkingStateProps {
  steps: ThinkingEntry[];
  doneLabel?: string;
  /** How long each step stays, in ms */
  stepMs?: number;
  /** Starts over a few seconds after finishing */
  loop?: boolean;
  /** Folds the list away when the work finishes */
  collapseOnDone?: boolean;
  onDone?: (seconds: number) => void;
  className?: string;
}

const STEP_DELAY = 160;
const MAX_SHOWN = 12;
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

const GLOBE_PATHS = [
  "M22 12A10 10 0 1 0 12 22",
  "M20 5.7c-.93.07-2.13.43-2.96 1.5-1.5 1.94-3 2.1-4 1.46-1.5-.97-.24-2.54-2-3.4-1.15-.56-1.31-2.07-.67-3.26",
  "M2 11c.76.66 1.83 1.27 3.09 1.27 2.6 0 3.12.5 3.12 2.48s0 1.99.52 3.48c.34.97.46 1.94-.22 2.77",
  "m19.9 19.93 2.1 2.07m-.89-4.95a4.05 4.05 0 1 1-8.11 0 4.05 4.05 0 0 1 8.11 0Z",
];

function durationLabel(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function sourcesOf(value: unknown): ThinkingSource[] {
  return Array.isArray(value)
    ? value
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => ({
          ...(entry as ThinkingSource),
          label: String((entry as ThinkingSource).label ?? ""),
        }))
    : [];
}

type Entry =
  | { kind: "step"; label: string }
  | {
      kind: "search";
      label: string;
      activeLabel?: string;
      sources: ThinkingSource[];
      moreSources: ThinkingSource[];
    };

function normalize(steps: ThinkingEntry[]): Entry[] {
  return Array.isArray(steps)
    ? steps
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) =>
          entry.kind === "search"
            ? {
                ...entry,
                label: String(entry.label ?? ""),
                sources: sourcesOf(entry.sources),
                moreSources: sourcesOf(entry.moreSources),
              }
            : { kind: "step" as const, label: String(entry.label ?? "") },
        )
    : [];
}

@Component({
  selector: "dz-thinking-state",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @for (turn of roundKey(); track turn) {
      <div [attr.class]="rootClass()" [attr.data-done]="done() ? 'true' : null">
        <button
          type="button"
          class="ui-thinkc__head"
          [attr.aria-expanded]="open() ? 'true' : 'false'"
          (click)="toggleOpen()"
        >
          <span class="ui-thinkc__mark" aria-hidden="true">
            @for (delay of markDelays; track $index) {
              <i [attr.style]="'animation-delay: ' + delay + 'ms;'"></i>
            }
          </span>
          @for (state of titleState(); track state) {
            <span class="ui-thinkc__title">
              @if (done()) {
                Worked for {{ duration() }}
              } @else {
                <span class="ui-thinkc__shimmer" data-text="Thinking">Thinking</span>
                <span class="ui-thinkc__time">{{ timerText() }}</span>
              }
            </span>
          }
          <span class="ui-thinkc__chevron" aria-hidden="true">
            <svg viewBox="0 0 16 16">
              <path d="M4.5 6.25 8 9.75l3.5-3.5" />
            </svg>
          </span>
        </button>
        <div class="ui-thinkc__body" [attr.data-open]="open() ? 'true' : 'false'">
          <div class="ui-thinkc__clip">
            <ol class="ui-thinkc__list" aria-live="polite">
              @for (entry of visible(); track $index; let at = $index) {
                <li
                  class="ui-thinkc__item"
                  [attr.data-kind]="entry.kind"
                  [attr.data-active]="isActive(at) ? 'true' : null"
                >
                  <span class="ui-thinkc__node" aria-hidden="true">
                    @if (entry.kind === "search") {
                      <svg viewBox="0 0 24 24" class="ui-thinkc__globe">
                        @for (d of globePaths; track $index) {
                          <path [attr.d]="d" />
                        }
                      </svg>
                    } @else {
                      <span class="ui-thinkc__dot"></span>
                    }
                  </span>
                  <div class="ui-thinkc__content">
                    <span
                      [attr.class]="labelClass(at)"
                      [attr.data-text]="labelOf(entry, at)"
                      dir="auto"
                    >
                      {{ labelOf(entry, at) }}
                    </span>
                    @if (entry.kind === "search") {
                      <div class="ui-thinkc__sources">
                        @for (source of sourcesFor(entry, at); track $index; let si = $index) {
                          @if (source.href) {
                            <a
                              class="ui-thinkc__source"
                              [attr.data-count]="source.icon ? null : 'true'"
                              [attr.style]="sourceStyle(entry, si)"
                              [attr.href]="source.href"
                              target="_blank"
                              rel="noreferrer"
                            >
                              @if (source.icon) {
                                <span class="ui-thinkc__favicon">
                                  <ng-container *ngTemplateOutlet="source.icon ?? null" />
                                </span>
                              }
                              <span
                                class="ui-thinkc__source-label"
                                dir="auto"
                                [attr.title]="tipOf(source) ? null : source.label"
                              >
                                {{ source.label }}
                              </span>
                              @if (tipOf(source); as tip) {
                                <span class="ui-thinkc__tip" aria-hidden="true">{{ tip }}</span>
                              }
                            </a>
                          } @else {
                            <span
                              class="ui-thinkc__source"
                              [attr.data-count]="source.icon ? null : 'true'"
                              [attr.style]="sourceStyle(entry, si)"
                            >
                              @if (source.icon) {
                                <span class="ui-thinkc__favicon">
                                  <ng-container *ngTemplateOutlet="source.icon ?? null" />
                                </span>
                              }
                              <span
                                class="ui-thinkc__source-label"
                                dir="auto"
                                [attr.title]="tipOf(source) ? null : source.label"
                              >
                                {{ source.label }}
                              </span>
                              @if (tipOf(source); as tip) {
                                <span class="ui-thinkc__tip" aria-hidden="true">{{ tip }}</span>
                              }
                            </span>
                          }
                        }
                        @if (entry.moreSources.length > 0) {
                          <button
                            type="button"
                            class="ui-thinkc__source ui-thinkc__more"
                            [attr.aria-expanded]="more().has(at) ? 'true' : 'false'"
                            [attr.style]="moreStyle(entry)"
                            (click)="toggleMore(at)"
                          >
                            {{
                              more().has(at)
                                ? "Show less"
                                : "+" + entry.moreSources.length.toLocaleString("en-US") + " more"
                            }}
                          </button>
                        }
                      </div>
                    }
                  </div>
                </li>
              }
              @if (done()) {
                <li class="ui-thinkc__item" data-kind="done">
                  <span class="ui-thinkc__node" aria-hidden="true">
                    <svg viewBox="0 0 16 16" class="ui-thinkc__check">
                      <circle cx="8" cy="8" r="6.5" />
                      <path d="M5.4 8.3l1.75 1.75L10.7 6.4" />
                    </svg>
                  </span>
                  <div class="ui-thinkc__content">
                    <span class="ui-thinkc__label" dir="auto">{{ doneLabel() }}</span>
                  </div>
                </li>
              }
            </ol>
          </div>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThinkingState {
  readonly steps = input<ThinkingEntry[]>([]);
  readonly doneLabel = input("Finished thinking");
  readonly stepMs = input(1300);
  readonly loop = input(false);
  readonly collapseOnDone = input(false);
  readonly className = input("");
  readonly onDone = output<number>();

  protected readonly markDelays = MARK_DELAYS;
  protected readonly globePaths = GLOBE_PATHS;

  private readonly round = signal(0);
  private readonly shown = signal(1);
  protected readonly done = signal(false);
  private readonly seconds = signal(0);
  private readonly startedAt = signal(Date.now());
  protected readonly open = signal(true);
  protected readonly more = signal<Set<number>>(new Set());
  private readonly now = signal(Date.now());
  private started = false;

  protected readonly normalized = computed(() => normalize(this.steps()));

  private readonly pace = computed(() => {
    const value = this.stepMs();
    return value !== undefined && Number.isFinite(value) && value >= 0 ? value : 1300;
  });

  protected readonly roundKey = computed(() => [this.round()]);
  protected readonly titleState = computed(() => [this.done() ? "done" : "busy"]);
  protected readonly visible = computed(() => this.normalized().slice(0, this.shown()));
  protected readonly rootClass = computed(() => cn("ui-thinkc", this.className()));
  protected readonly duration = computed(() => durationLabel(this.seconds()));
  protected readonly timerText = computed(() =>
    durationLabel((this.now() - this.startedAt()) / 1000),
  );

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(() => this.now.set(Date.now()), 250);
      onCleanup(() => window.clearInterval(timer));
    });

    effect((onCleanup) => {
      // Read the round so a loop restart reschedules the whole storyboard.
      this.round();
      const entries = this.normalized();
      const pace = this.pace();
      const cycles = this.loop();
      const collapse = this.collapseOnDone();
      const begin = Date.now();
      this.startedAt.set(begin);
      this.shown.set(Math.min(1, entries.length));
      this.done.set(false);
      this.seconds.set(0);
      this.open.set(true);
      this.more.set(new Set());
      const timers: number[] = [];
      let wait = 0;
      entries.forEach((entry, index) => {
        if (index > 0) timers.push(window.setTimeout(() => this.shown.set(index + 1), wait));
        wait +=
          pace +
          (entry.kind === "search"
            ? (Math.min(entry.sources.length, MAX_SHOWN) + 1) * STEP_DELAY
            : 0);
      });
      timers.push(
        window.setTimeout(() => {
          const spent = Math.max(1, Math.round((Date.now() - begin) / 1000));
          this.seconds.set(spent);
          this.done.set(true);
          if (collapse) this.open.set(false);
          this.onDone.emit(spent);
        }, wait),
      );
      if (cycles) {
        timers.push(
          window.setTimeout(() => {
            if (!this.started) this.round.update((value) => value + 1);
          }, wait + 4000),
        );
      }
      onCleanup(() => timers.forEach((timer) => window.clearTimeout(timer)));
    });
  }

  protected isActive(at: number): boolean {
    return !this.done() && at === this.shown() - 1;
  }

  protected labelOf(entry: Entry, at: number): string {
    return entry.kind === "search" && this.isActive(at)
      ? (entry.activeLabel ?? "Searching")
      : entry.label;
  }

  protected labelClass(at: number): string {
    return this.isActive(at) ? "ui-thinkc__label ui-thinkc__shimmer" : "ui-thinkc__label";
  }

  protected sourcesFor(entry: Entry, at: number): ThinkingSource[] {
    if (entry.kind !== "search") return [];
    return [...entry.sources, ...(this.more().has(at) ? entry.moreSources : [])];
  }

  protected tipOf(source: ThinkingSource): string | undefined {
    return source.tooltip ?? source.href?.replace(/^https?:\/\//, "");
  }

  protected sourceStyle(entry: Entry, index: number): string {
    if (entry.kind !== "search") return "";
    const delay =
      index < entry.sources.length
        ? 120 + Math.min(index, MAX_SHOWN) * STEP_DELAY
        : Math.min(index - entry.sources.length, MAX_SHOWN) * 70;
    return cssText({ animationDelay: `${delay}ms` });
  }

  protected moreStyle(entry: Entry): string {
    if (entry.kind !== "search") return "";
    return cssText({
      animationDelay: `${120 + Math.min(entry.sources.length, MAX_SHOWN) * STEP_DELAY}ms`,
    });
  }

  protected toggleOpen(): void {
    this.open.update((value) => !value);
  }

  protected toggleMore(at: number): void {
    this.started = true;
    this.more.update((current) => {
      const next = new Set(current);
      if (next.has(at)) next.delete(at);
      else next.add(at);
      return next;
    });
  }
}
