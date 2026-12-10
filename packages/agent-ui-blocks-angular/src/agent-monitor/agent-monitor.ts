import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  afterRenderEffect,
  computed,
  contentChild,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from "@angular/core";
import { Popover as UiPopover, PopoverContent as UiPopoverContent } from "@ui-sdk/angular/popover";
import { Button } from "@danzatsu/agent-ui-angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration, formatSpan } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-monitor/agent-monitor.css";

export type AgentRunState =
  | "idle"
  | "running"
  | "waiting"
  | "paused"
  | "finished"
  | "failed"
  | "cancelled";

export type AgentRunStepState = "queued" | "running" | "done" | "failed";

export type AgentStepKind = "read" | "search" | "edit" | "run" | "think" | "web";

export interface AgentRunStep {
  id: string;
  label: string;
  kind?: AgentStepKind;
  icon?: TemplateRef<unknown> | null;
  state: AgentRunStepState;
  since?: number;
  took?: number;
  tool?: string;
  detail?: string;
  output?: string;
}

export interface AgentMonitorProps {
  state?: AgentRunState;
  agent?: { name: string; role?: string; mark?: TemplateRef<unknown> | null };
  steps?: AgentRunStep[];
  current?: { label: string; kind?: AgentStepKind; icon?: TemplateRef<unknown> | null };
  since?: number;
  until?: number;
  now?: number;
  pausedFor?: number;
  cost?: number;
  ask?: {
    title: string;
    command?: string;
    icon?: TemplateRef<unknown> | null;
  };
  outcome?: { added?: number; removed?: number; files?: number; note?: string };
  error?: string;
  defaultFolded?: boolean;
  className?: string;
}

const STATE_LABEL: Record<AgentRunState, string> = {
  idle: "Idle",
  running: "Running",
  waiting: "Needs you",
  paused: "Paused",
  finished: "Finished",
  failed: "Failed",
  cancelled: "Cancelled",
};

const DEFAULT_AGENT = { name: "Agent" };
const NO_STEPS: AgentRunStep[] = [];
const SWAP_MS = 420;

const KIND_LABEL: Record<AgentStepKind, string> = {
  read: "Read",
  search: "Search",
  edit: "Edit",
  run: "Terminal",
  think: "Thinking",
  web: "Web",
};

function renderCost(usd: number): string {
  if (!Number.isFinite(usd)) return "$0.00";
  if (usd > 0 && usd < 0.001) return "<$0.001";
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

/** m:ss, or h:mm:ss past an hour, from a millisecond span. */
function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const rest = total % 3600;
  const mm = String(Math.floor(rest / 60)).padStart(2, "0");
  const ss = String(rest % 60).padStart(2, "0");
  return hours ? `${hours}:${mm}:${ss}` : `${Math.floor(rest / 60)}:${ss}`;
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

interface SwapLayer {
  id: number;
  value: unknown;
  state?: "leaving" | "coming";
}

/**
 * One soft swap: the old layer fades away while the new one comes in. Angular
 * cannot replay the old element tree, so every layer shows the current content;
 * the layer bookkeeping and timing still match the React swap.
 */
@Component({
  selector: "dz-am-swap",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span #host [attr.class]="className()" [attr.style]="hostStyle()">
      @for (layer of layers(); track layer.id) {
        <span
          [attr.class]="layerClassName()"
          [attr.data-leaving]="layer.state === 'leaving' ? '' : null"
          [attr.data-coming]="layer.state === 'coming' ? '' : null"
          [attr.aria-hidden]="layer.state === 'leaving' ? 'true' : null"
        >
          <ng-container *ngTemplateOutlet="template()" />
        </span>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Swap {
  readonly value = input<any>();
  readonly className = input("");
  readonly layerClassName = input.required<string>();
  readonly measure = input(false);

  protected readonly template = contentChild(TemplateRef);
  protected readonly layers = signal<SwapLayer[]>([{ id: 0, value: undefined }]);
  private readonly width = signal<number | undefined>(undefined);
  private readonly hostRef = viewChild<ElementRef<HTMLSpanElement>>("host");
  protected readonly hostStyle = computed(() => {
    const width = this.width();
    return this.measure() && width !== undefined ? `width: ${width}px` : null;
  });

  private seq = 0;
  private started = false;

  constructor() {
    effect(() => {
      const value = this.value();
      untracked(() => {
        if (!this.started) {
          this.started = true;
          this.layers.set([{ id: 0, value }]);
          return;
        }
        const top = this.layers().at(-1);
        if (top && Object.is(top.value, value)) return;
        this.seq += 1;
        this.layers.update((previous) => [
          ...previous.map((layer) =>
            layer.state === "leaving" ? layer : { ...layer, state: "leaving" as const },
          ),
          { id: this.seq, value, state: "coming" as const },
        ]);
      });
    });

    effect((onCleanup) => {
      if (!this.layers().some((layer) => layer.state !== undefined)) return;
      const timer = setTimeout(() => {
        this.layers.update((previous) => {
          const retained =
            previous.length > 1 ? previous.filter((layer) => layer.state !== "leaving") : previous;
          return retained.map((layer) => ({ ...layer, state: undefined }));
        });
      }, SWAP_MS);
      onCleanup(() => clearTimeout(timer));
    });

    afterRenderEffect((onCleanup) => {
      if (!this.measure()) return;
      const last = this.layers().at(-1);
      const element = this.hostRef()?.nativeElement;
      const target = element?.lastElementChild;
      if (!last || !element || !(target instanceof HTMLElement)) return;
      let live = true;
      const read = () => {
        if (!live) return;
        // The host's own width clamps the layer while it animates, and entry animations
        // scale the box, so measure it unconstrained and restore the binding afterwards.
        const previous = element.style.width;
        element.style.width = "auto";
        const size = target.offsetWidth;
        element.style.width = previous;
        this.width.set(size);
      };
      read();
      const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
      fonts?.ready.then(() => read()).catch(() => {});
      const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(read);
      observer?.observe(target);
      onCleanup(() => {
        live = false;
        observer?.disconnect();
      });
    });
  }
}

@Component({
  selector: "dz-am-kind",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      @switch (kind() ?? "think") {
        @case ("read") {
          <path d="M4 1.75h5.25L12 4.5v9.75H4z" />
          <path d="M9 1.75V4.75h3M6.25 8h3.5M6.25 10.5h3.5" />
        }
        @case ("search") {
          <circle cx="7.25" cy="7.25" r="4.25" />
          <path d="m10.5 10.5 3.25 3.25" />
        }
        @case ("edit") {
          <path d="M10.75 2.75 13.25 5.25 6 12.5H3.5V10z" />
          <path d="m9.25 4.25 2.5 2.5" />
        }
        @case ("run") {
          <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" />
          <path d="m4.75 6.25 2 1.75-2 1.75M8.5 10h2.75" />
        }
        @case ("web") {
          <circle cx="8" cy="8" r="6.25" />
          <path
            d="M1.75 8h12.5M8 1.75c1.75 1.9 2.6 4 2.6 6.25S9.75 12.35 8 14.25C6.25 12.35 5.4 10.25 5.4 8S6.25 3.65 8 1.75z"
          />
        }
        @default {
          <path
            d="M8 1.75c.4 3.1 1.6 4.4 4.75 4.75-3.15.35-4.35 1.65-4.75 4.75-.4-3.1-1.6-4.4-4.75-4.75C6.4 6.15 7.6 4.85 8 1.75z"
          />
        }
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class KindGlyph {
  readonly kind = input<AgentStepKind>();
}

interface FoldedTool {
  id: string;
  icon: TemplateRef<unknown> | null;
  kind: AgentStepKind;
  live?: "run" | "ask";
  title: string;
  sub: string;
}

interface Segment {
  id: string;
  label: string;
  state: AgentRunStepState;
  since?: number;
  took?: number;
  ms: number;
}

interface StripSegment extends Segment {
  grow: number;
}

@Component({
  selector: "dz-agent-monitor",
  imports: [UiPopover, UiPopoverContent, NgTemplateOutlet, Swap, KindGlyph, Button],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiPopover
      [open]="openInfo() !== null"
      (openChange)="onPopoverChange($event)"
      [attr.class]="rootClass()"
      [attr.data-status]="state()"
      [attr.data-pointing]="lit() ? '' : null"
      [attr.data-folded]="folded() ? '' : null"
    >
      @if (folded()) {
        <button
          type="button"
          class="ui-agmc__icon"
          [attr.title]="label() + ' – open'"
          [attr.aria-label]="label() + ' – open'"
          aria-expanded="false"
          [attr.aria-controls]="cardId"
          (click)="setFolded(false)"
        >
          <span class="ui-agmc__face" aria-hidden="true">
            @if (agent().mark) {
              <ng-container *ngTemplateOutlet="agent().mark" />
            } @else {
              {{ face() }}
            }
          </span>
          <span class="ui-agmc__icon-name">{{ agent().name }}</span>
          @if (shownTools().length > 0) {
            <span class="ui-agmc__tools" aria-hidden="true">
              @if (toolOverflow() > 0) {
                <span class="ui-agmc__tools-more">+{{ toolOverflow() }}</span>
              }
              @for (tool of shownTools(); track tool.id) {
                <span class="ui-agmc__tool" [attr.data-live]="tool.live ?? null">
                  @if (tool.icon) {
                    <ng-container *ngTemplateOutlet="tool.icon" />
                  } @else {
                    <dz-am-kind [kind]="tool.kind" />
                  }
                  <span class="ui-agmc__tip">
                    <span class="ui-agmc__tip-title">{{ tool.title }}</span>
                    @if (tool.sub) {
                      <span class="ui-agmc__tip-sub">{{ tool.sub }}</span>
                    }
                  </span>
                </span>
              }
            </span>
          }
          <dz-am-swap
            className="ui-agmc__morph ui-agmc__icon-end"
            layerClassName="ui-agmc__morph-layer"
            [measure]="true"
            [value]="endSwapValue()"
          >
            <ng-template>
              @if (state() === "finished") {
                <span class="ui-agmc__done-tag" data-tone="done">
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m3.75 8.25 2.75 2.75 5.75-6" />
                  </svg>
                  {{ formatDuration(elapsed() ?? 0) }}
                </span>
              } @else if (state() === "waiting") {
                <span class="ui-agmc__done-tag" data-tone="ask">
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path
                      d="M7.13 2.5a1 1 0 0 1 1.74 0l5.5 9.75a1 1 0 0 1-.87 1.5H2.5a1 1 0 0 1-.87-1.5z"
                    />
                    <path d="M8 6.25v3M8 11.5v.25" />
                  </svg>
                  Needs you
                </span>
              } @else if (state() === "failed") {
                <span class="ui-agmc__done-tag" data-tone="fail">
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 5 6 6M11 5l-6 6" />
                  </svg>
                  Failed
                </span>
              } @else {
                <span [attr.class]="metaClass()" [attr.data-status]="state()">
                  @if (state() === "running" || state() === "paused") {
                    {{ clock() }}
                  } @else {
                    {{ stateLabel(state()) }}
                  }
                </span>
              }
            </ng-template>
          </dz-am-swap>
        </button>
      } @else {
        <section
          [id]="cardId"
          #card
          class="ui-agmc__card"
          [attr.aria-label]="label()"
          [attr.tabindex]="state() === 'waiting' ? 0 : null"
          (keydown)="onCardKeyDown($event)"
        >
          <div class="ui-agmc__top">
            <span class="ui-agmc__face" aria-hidden="true">
              @if (agent().mark) {
                <ng-container *ngTemplateOutlet="agent().mark" />
              } @else {
                {{ face() }}
              }
            </span>
            <span class="ui-agmc__who">
              <span class="ui-agmc__name">{{ agent().name }}</span>
              @if (agent().role) {
                <span class="ui-agmc__role">{{ agent().role }}</span>
              }
            </span>
            @if (cost() !== undefined && state() !== "idle") {
              <span
                class="ui-agmc__cost"
                [attr.data-live]="busy() ? '' : null"
                [attr.aria-label]="'Cost so far ' + renderCost(cost() ?? 0)"
              >
                {{ renderCost(cost() ?? 0) }}
              </span>
            }
            <span class="ui-agmc__state" [attr.data-status]="state()">
              <span class="ui-agmc__dot"></span>
              <dz-am-swap
                className="ui-agmc__roll"
                layerClassName="ui-agmc__roll-layer"
                [value]="state()"
              >
                <ng-template>{{ stateLabel(state()) }}</ng-template>
              </dz-am-swap>
            </span>
            <button
              #fold
              type="button"
              class="ui-agmc__fold"
              aria-label="Fold away"
              title="Fold away"
              aria-expanded="true"
              [attr.aria-controls]="cardId"
              (click)="setFolded(true)"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m5 3 3 3 3-3M5 13l3-3 3 3" />
              </svg>
            </button>
          </div>

          <div class="ui-agmc__well" [attr.data-status]="state()">
            <dz-am-swap
              className="ui-agmc__roll ui-agmc__well-line"
              layerClassName="ui-agmc__roll-layer"
              [value]="wellKey()"
            >
              <ng-template>
                @switch (state()) {
                  @case ("running") {
                    @if (head(); as runningHead) {
                      <span class="ui-agmc__tile">
                        @if (runningHead.icon) {
                          <ng-container *ngTemplateOutlet="runningHead.icon" />
                        } @else {
                          <dz-am-kind [kind]="runningHead.kind ?? 'think'" />
                        }
                      </span>
                      <span class="ui-agmc__task ui-agmc__shine">{{ runningHead.label }}</span>
                    } @else {
                      <span class="ui-agmc__task ui-agmc__task--quiet">No task yet</span>
                    }
                  }
                  @case ("waiting") {
                    @if (ask()?.icon) {
                      <span class="ui-agmc__tile">
                        <ng-container *ngTemplateOutlet="ask()!.icon" />
                      </span>
                    }
                    <span class="ui-agmc__task">{{ ask()?.title ?? "Waiting on you" }}</span>
                    @if (ask()?.command) {
                      <code class="ui-agmc__code" [attr.title]="ask()!.command">
                        {{ ask()!.command }}
                      </code>
                    }
                  }
                  @case ("paused") {
                    <span class="ui-agmc__task ui-agmc__task--quiet">
                      Paused
                      @if (head()) {
                        · {{ head()!.label }}
                      }
                    </span>
                  }
                  @case ("finished") {
                    <span class="ui-agmc__task ui-agmc__task--quiet">
                      Finished in {{ formatDuration(elapsed() ?? 0) }}
                    </span>
                    @if (hasDiff()) {
                      <span class="ui-agmc__diff">
                        <span class="ui-agmc__add">+{{ formatCount(outcome()?.added ?? 0) }}</span>
                        <span class="ui-agmc__del"
                          >−{{ formatCount(outcome()?.removed ?? 0) }}</span
                        >
                      </span>
                    }
                    @if (outcome()?.files != null) {
                      <span class="ui-agmc__note">{{ filesNote() }}</span>
                    }
                    @if (outcome()?.note) {
                      <span class="ui-agmc__note">{{ outcome()!.note }}</span>
                    }
                  }
                  @case ("failed") {
                    <span class="ui-agmc__flag" aria-hidden="true"></span>
                    <span class="ui-agmc__task">{{ error() ?? "Something went wrong" }}</span>
                  }
                  @case ("cancelled") {
                    <span class="ui-agmc__task ui-agmc__task--quiet">
                      Cancelled after {{ formatDuration(elapsed() ?? 0) }}
                    </span>
                  }
                  @default {
                    <span class="ui-agmc__task ui-agmc__task--quiet">No task yet</span>
                  }
                }
              </ng-template>
            </dz-am-swap>
            @if (showClock()) {
              <span
                class="ui-agmc__clock"
                [attr.aria-label]="'Running for ' + formatDuration(elapsed() ?? 0)"
              >
                {{ clock() }}
              </span>
            }
          </div>

          @if (stripSegments().length > 0) {
            <div #strip class="ui-agmc__strip-wrap" role="img" [attr.aria-label]="stripLabel()">
              <span class="ui-agmc__strip" aria-hidden="true">
                @for (seg of stripSegments(); track seg.id) {
                  <span
                    class="ui-agmc__seg"
                    [attr.data-state]="seg.state"
                    [attr.data-hot]="lit() === seg.id ? '' : null"
                    [attr.title]="seg.label + ' · ' + formatSpan(seg.ms)"
                    [attr.style]="cssText({ flexGrow: seg.grow })"
                    (mouseenter)="focusEntry(seg.id, true)"
                    (mouseleave)="hot.set(null)"
                    (click)="toggleInfo(seg.id, 'bar')"
                  ></span>
                }
                @if (state() === "waiting") {
                  <span class="ui-agmc__seg" data-state="waiting"></span>
                }
              </span>
            </div>
          }

          @if (rows().length > 0) {
            <ol
              #steps
              class="ui-agmc__steps"
              [attr.aria-label]="rows().length > 3 ? 'Finished steps' : null"
              [attr.tabindex]="rows().length > 3 ? 0 : null"
              [attr.style]="stepsStyle()"
              [attr.data-fade-top]="fade().top ? '' : null"
              [attr.data-fade-bottom]="fade().bottom ? '' : null"
              (scroll)="syncFade()"
              (keydown)="onStepsKeyDown($event)"
            >
              @for (step of rows(); track step.id; let index = $index) {
                <li
                  #row
                  class="ui-agmc__step"
                  [attr.data-id]="step.id"
                  [attr.data-state]="step.state"
                  [attr.data-hot]="lit() === step.id ? '' : null"
                  (mouseenter)="focusEntry(step.id)"
                  (mouseleave)="hot.set(null)"
                >
                  <button
                    #hit
                    type="button"
                    class="ui-agmc__step-hit"
                    [attr.aria-expanded]="openInfo()?.id === step.id ? 'true' : 'false'"
                    [attr.aria-label]="step.label + ' – details'"
                    (click)="toggleInfo(step.id, 'row')"
                  ></button>
                  <span class="ui-agmc__step-icon" aria-hidden="true">
                    @if (step.icon) {
                      <ng-container *ngTemplateOutlet="step.icon" />
                    } @else {
                      <dz-am-kind [kind]="step.kind ?? 'think'" />
                    }
                  </span>
                  <span class="ui-agmc__step-label" [attr.title]="step.label">{{
                    step.label
                  }}</span>
                  <span class="ui-agmc__step-time">
                    {{ step.state === "failed" ? "Failed" : formatSpan(durationOf(step)) }}
                  </span>
                </li>
              }
            </ol>
          }

          <div class="ui-agmc__foot">
            @if (controlsVisible()) {
              <dz-am-swap
                className="ui-agmc__morph ui-agmc__controls"
                layerClassName="ui-agmc__morph-layer"
                [measure]="true"
                [value]="controlsValue()"
              >
                <ng-template>
                  @if (state() === "waiting") {
                    @if (hasDecline() || hasAllow()) {
                      <span class="ui-agmc__group">
                        @if (hasDecline()) {
                          <dz-button
                            [unstyled]="true"
                            type="button"
                            className="ui-agmc__btn"
                            (onAction)="onDecline.emit()"
                            >Decline <kbd>Esc</kbd></dz-button
                          >
                        }
                        @if (hasAllow()) {
                          <dz-button
                            [unstyled]="true"
                            type="button"
                            className="ui-agmc__btn ui-agmc__btn--go"
                            (onAction)="onAllow.emit()"
                            >Allow <kbd>⏎</kbd></dz-button
                          >
                        }
                      </span>
                    }
                  } @else if (state() === "failed" && hasRetry()) {
                    <dz-button
                      [unstyled]="true"
                      type="button"
                      className="ui-agmc__btn ui-agmc__btn--go"
                      (onAction)="onRetry.emit()"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.4"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3.25 8a4.75 4.75 0 1 0 1.4-3.35M3.25 2.75v2.5h2.5" />
                      </svg>
                      Try again
                    </dz-button>
                  } @else if (steer() || hasCancel()) {
                    <span class="ui-agmc__group">
                      @if (steer()) {
                        <dz-button
                          [unstyled]="true"
                          type="button"
                          className="ui-agmc__seg-btn"
                          (onAction)="steerEmit()"
                        >
                          <dz-am-swap
                            className="ui-agmc__morph ui-agmc__seg-label"
                            layerClassName="ui-agmc__morph-layer"
                            [measure]="true"
                            [value]="steer() === 'resume' ? 'Resume' : 'Pause'"
                          >
                            <ng-template>
                              @if (steer() === "resume") {
                                <svg
                                  width="11"
                                  height="11"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  stroke-width="1.4"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M5.5 3.75v8.5L12 8z" />
                                </svg>
                                Resume
                              } @else {
                                <svg
                                  width="11"
                                  height="11"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  stroke-width="1.4"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M6 4v8M10 4v8" />
                                </svg>
                                Pause
                              }
                            </ng-template>
                          </dz-am-swap>
                        </dz-button>
                      }
                      @if (hasCancel()) {
                        <dz-button
                          [unstyled]="true"
                          type="button"
                          className="ui-agmc__seg-btn"
                          (onAction)="onCancel.emit()"
                        >
                          <svg
                            width="11"
                            height="11"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.4"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                          >
                            <path d="m5 5 6 6M11 5l-6 6" />
                          </svg>
                          Cancel
                        </dz-button>
                      }
                    </span>
                  }
                </ng-template>
              </dz-am-swap>
            }
            @if (steps().length > 0 && state() !== "idle") {
              <span class="ui-agmc__where">{{ started() }}/{{ steps().length }}</span>
            }
            @if (hasOpenLog()) {
              <dz-button
                [unstyled]="true"
                type="button"
                className="ui-agmc__btn ui-agmc__btn--quiet"
                (onAction)="onOpenLog.emit()"
              >
                Log
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5.5 10.5 10.75 5.25M6 5h4.75v4.75" />
                </svg>
              </dz-button>
            }
          </div>

          @if (open(); as entry) {
            <div
              *uiPopoverContent="{ inline: true }"
              class="ui-agmc__info"
              role="dialog"
              [attr.aria-label]="entry.label"
              [attr.data-state]="entry.state"
              [attr.style]="infoStyle()"
            >
              <div class="ui-agmc__info-head">
                <span class="ui-agmc__tile" aria-hidden="true">
                  @if (entry.icon) {
                    <ng-container *ngTemplateOutlet="entry.icon" />
                  } @else {
                    <dz-am-kind [kind]="entry.kind ?? 'think'" />
                  }
                </span>
                <span class="ui-agmc__info-title">
                  <span class="ui-agmc__info-label">{{ entry.label }}</span>
                  <span class="ui-agmc__info-sub">{{ kindLabel(entry) }}</span>
                </span>
                <button
                  #close
                  type="button"
                  class="ui-agmc__info-close"
                  aria-label="Close"
                  (click)="closeInfo(true)"
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
                  </svg>
                </button>
              </div>
              <dl class="ui-agmc__info-facts">
                <div>
                  <dt>Started</dt>
                  <dd>+{{ formatClock(startedOf(entry)) }}</dd>
                </div>
                <div>
                  <dt>Took</dt>
                  <dd>{{ formatSpan(durationOf(entry)) }}</dd>
                </div>
                <div>
                  <dt>Share</dt>
                  <dd>{{ shareOf(entry) }}%</dd>
                </div>
                <div>
                  <dt>State</dt>
                  <dd [attr.data-state]="entry.state">{{ stateOf(entry) }}</dd>
                </div>
              </dl>
              @if (entry.detail) {
                <p class="ui-agmc__info-detail">{{ entry.detail }}</p>
              }
              @if (entry.output) {
                <code class="ui-agmc__info-output" [attr.title]="entry.output">
                  {{ entry.output }}
                </code>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentMonitor {
  readonly state = input<AgentRunState>("idle");
  readonly agent = input<{ name: string; role?: string; mark?: TemplateRef<unknown> | null }>(
    DEFAULT_AGENT,
  );
  readonly steps = input<AgentRunStep[]>(NO_STEPS);
  readonly current = input<{
    label: string;
    kind?: AgentStepKind;
    icon?: TemplateRef<unknown> | null;
  }>();
  readonly since = input<number>();
  readonly until = input<number>();
  readonly now = input<number>();
  readonly pausedFor = input(0);
  readonly cost = input<number>();
  readonly ask = input<{
    title: string;
    command?: string;
    icon?: TemplateRef<unknown> | null;
  }>();
  readonly outcome = input<{ added?: number; removed?: number; files?: number; note?: string }>();
  readonly error = input<string>();
  readonly defaultFolded = input(false);
  readonly className = input("");

  readonly onAllow = output<void>();
  readonly onDecline = output<void>();
  readonly onPause = output<void>();
  readonly onResume = output<void>();
  readonly onCancel = output<void>();
  readonly onRetry = output<void>();
  readonly onOpenLog = output<void>();

  protected readonly cardId = `dz-am-${nextMonitorId++}`;
  protected readonly rootClass = computed(() => cn("ui-agmc", this.className()));
  protected readonly formatDuration = formatDuration;
  protected readonly formatSpan = formatSpan;
  protected readonly formatCount = formatCount;
  protected readonly formatClock = formatClock;
  protected readonly cssText = cssText;

  private readonly foldedState = useChange<boolean>(
    () => undefined,
    () => this.defaultFolded(),
  );
  protected readonly folded = this.foldedState.value;

  protected readonly openInfo = signal<{ id: string; from: "row" | "bar" } | null>(null);
  protected readonly hot = signal<string | null>(null);
  protected readonly infoTop = signal<number | undefined>(undefined);
  protected readonly fade = signal({ top: false, bottom: false });

  protected readonly busy = computed(() => this.state() === "running");
  protected readonly nowTick = useNow(
    () => this.busy() || this.state() === "waiting",
    () => this.now(),
  );

  protected readonly running = computed(() =>
    this.steps().find((step) => step.state === "running"),
  );
  protected readonly nonQueued = computed(() =>
    this.steps().filter((step) => step.state !== "queued"),
  );
  protected readonly rows = computed(() =>
    [...this.nonQueued().filter((step) => step.state !== "running")].reverse(),
  );
  protected readonly started = computed(() =>
    Math.min(this.steps().length, this.nonQueued().length),
  );
  protected readonly head = computed(() => this.current() ?? this.running());
  protected readonly end = computed(() => this.until() ?? this.nowTick());
  protected readonly elapsed = computed(() => {
    const since = this.since();
    if (since === undefined) return undefined;
    return Math.max(0, this.end() - since - this.pausedFor());
  });
  protected readonly clock = computed(() => {
    const elapsed = this.elapsed();
    return elapsed === undefined ? undefined : formatClock(elapsed);
  });
  protected readonly showClock = computed(() => {
    const elapsed = this.elapsed();
    return (
      elapsed !== undefined &&
      (this.state() === "running" ||
        this.state() === "paused" ||
        this.state() === "waiting" ||
        this.state() === "failed")
    );
  });
  protected readonly label = computed(() => {
    const head = this.head();
    return `${this.agent().name}: ${STATE_LABEL[this.state()]}${
      this.state() === "running" && head ? ` – ${head.label}` : ""
    }${this.state() === "waiting" && this.ask() ? ` – ${this.ask()!.title}` : ""}`;
  });
  protected readonly face = computed(() => this.agent().name.trim().slice(0, 1).toUpperCase());

  protected readonly segments = computed<Segment[]>(() =>
    this.nonQueued().map((step) => ({
      id: step.id,
      label: step.label,
      state: step.state,
      since: step.since,
      took: step.took,
      ms: this.durationOf(step),
    })),
  );
  private readonly segmentTotal = computed(() =>
    this.segments().reduce((sum, segment) => sum + Math.max(segment.ms, 1), 0),
  );
  protected readonly stripSegments = computed<StripSegment[]>(() => {
    const total = this.segmentTotal();
    return this.segments().map((segment) => ({
      ...segment,
      grow: total > 0 ? Math.max(segment.ms, 40) / total : 1 / Math.max(this.segments().length, 1),
    }));
  });
  protected readonly stripLabel = computed(() =>
    this.nonQueued()
      .map((step) => `${step.label}, ${formatSpan(this.durationOf(step))}`)
      .join("; "),
  );
  protected readonly totalDuration = computed(() =>
    this.nonQueued().reduce((sum, step) => sum + Math.max(this.durationOf(step), 1), 0),
  );
  protected readonly open = computed(() => {
    const info = this.openInfo();
    return info ? this.nonQueued().find((step) => step.id === info.id) : undefined;
  });
  protected readonly lit = computed(() => {
    const hot = this.hot();
    if (hot !== null) return hot;
    const info = this.openInfo();
    return info ? info.id : null;
  });
  protected readonly wellKey = computed(() => {
    const state = this.state();
    return `${state}:${
      state === "waiting"
        ? (this.ask()?.title ?? "")
        : state === "failed"
          ? (this.error() ?? "")
          : state === "finished"
            ? (this.outcome()?.note ?? "")
            : (this.head()?.label ?? "")
    }`;
  });
  protected readonly endSwapValue = computed(() =>
    this.state() === "running" || this.state() === "paused" ? "clock" : this.state(),
  );
  protected readonly metaClass = computed(() =>
    cn("ui-agmc__icon-meta", this.state() === "running" && "ui-agmc__shine"),
  );
  protected readonly hasDiff = computed(() => {
    const outcome = this.outcome();
    return outcome?.added != null || outcome?.removed != null;
  });
  protected readonly filesNote = computed(() => {
    const files = this.outcome()?.files;
    return files === 1 ? "1 file" : `${files ?? 0} files`;
  });
  protected readonly stepsStyle = computed(() =>
    cssText({ "--ui-agmc-shown": Math.min(3, this.rows().length) }),
  );
  protected readonly infoStyle = computed(() => {
    const top = this.infoTop();
    return top === undefined ? null : cssText({ top: `${top}px` });
  });

  protected readonly hasAllow = computed(() => hasListeners(this.onAllow));
  protected readonly hasDecline = computed(() => hasListeners(this.onDecline));
  protected readonly hasPause = computed(() => hasListeners(this.onPause));
  protected readonly hasResume = computed(() => hasListeners(this.onResume));
  protected readonly hasCancel = computed(() => hasListeners(this.onCancel));
  protected readonly hasRetry = computed(() => hasListeners(this.onRetry));
  protected readonly hasOpenLog = computed(() => hasListeners(this.onOpenLog));
  protected readonly steer = computed<"pause" | "resume" | undefined>(() => {
    if (this.state() === "running") return this.hasPause() ? "pause" : undefined;
    if (this.state() === "paused") return this.hasResume() ? "resume" : undefined;
    return undefined;
  });
  protected readonly controlsVisible = computed(() => {
    if (this.state() === "waiting") return this.hasDecline() || this.hasAllow();
    if (this.state() === "failed") return this.hasRetry();
    return (
      (this.state() === "running" || this.state() === "paused") &&
      (this.steer() !== undefined || this.hasCancel())
    );
  });
  protected readonly controlsValue = computed(() => this.state());

  protected readonly foldedTools = computed<FoldedTool[]>(() => {
    const tools: FoldedTool[] = [];
    const slots = new Map<unknown, number>();
    for (const step of this.nonQueued()) {
      const key = step.icon ?? `kind-${step.kind ?? "think"}`;
      const live = step.state === "running" && this.state() === "running" ? "run" : undefined;
      const title = step.label;
      const sub = [
        step.tool ?? KIND_LABEL[step.kind ?? "think"],
        step.state === "failed" ? "Failed" : formatSpan(this.durationOf(step)),
      ].join(" · ");
      const slot = slots.get(key);
      const existing = slot === undefined ? undefined : tools[slot];
      if (slot !== undefined && existing) {
        tools[slot] = { ...existing, live: live ?? existing.live, title, sub };
      } else {
        slots.set(key, tools.length);
        tools.push({
          id: step.id,
          icon: step.icon ?? null,
          kind: step.kind ?? "think",
          live,
          title,
          sub,
        });
      }
    }
    const ask = this.ask();
    if (this.state() === "waiting" && ask?.icon) {
      const key = ask.icon;
      const title = ask.title;
      const sub = "Waiting on you";
      const slot = slots.get(key);
      const existing = slot === undefined ? undefined : tools[slot];
      if (slot !== undefined && existing) {
        tools[slot] = { ...existing, live: "ask", title, sub };
      } else {
        slots.set(key, tools.length);
        tools.push({ id: "ask", icon: ask.icon, kind: "think", live: "ask", title, sub });
      }
    }
    return tools;
  });
  protected readonly shownTools = computed(() => this.foldedTools().slice(-4));
  protected readonly toolOverflow = computed(
    () => this.foldedTools().length - this.shownTools().length,
  );

  private readonly cardRef = viewChild<ElementRef<HTMLElement>>("card");
  private readonly stepsRef = viewChild<ElementRef<HTMLOListElement>>("steps");
  private readonly stripRef = viewChild<ElementRef<HTMLElement>>("strip");
  private readonly closeRef = viewChild<ElementRef<HTMLButtonElement>>("close");
  private readonly foldRef = viewChild<ElementRef<HTMLButtonElement>>("fold");
  private readonly rowRefs = viewChildren<ElementRef<HTMLLIElement>>("row");
  private readonly hitRefs = viewChildren<ElementRef<HTMLButtonElement>>("hit");

  private wasFolded = false;
  private lastOpenId: string | null = null;

  constructor() {
    effect((onCleanup) => {
      const element = this.stepsRef()?.nativeElement;
      if (!element || this.rows().length === 0 || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.syncFade());
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });

    afterRenderEffect(() => {
      if (this.rows().length === 0) return;
      this.syncFade();
    });

    afterRenderEffect(() => {
      const info = this.openInfo();
      if (!info) {
        this.lastOpenId = null;
        return;
      }
      if (this.lastOpenId !== info.id) {
        this.lastOpenId = info.id;
        this.closeRef()?.nativeElement.focus({ preventScroll: true });
      }
      const card = this.cardRef()?.nativeElement;
      const target =
        info.from === "row"
          ? this.rowRefs()[this.rows().findIndex((step) => step.id === info.id)]?.nativeElement
          : this.stripRef()?.nativeElement;
      if (!card || !target) return;
      const top = target.getBoundingClientRect().bottom - card.getBoundingClientRect().top + 6;
      this.infoTop.set(top);
    });

    afterRenderEffect(() => {
      const folded = this.folded();
      if (this.wasFolded && !folded) this.foldRef()?.nativeElement.focus();
      this.wasFolded = folded;
    });
  }

  protected setFolded(next: boolean): void {
    this.foldedState.set(next);
  }

  protected stateLabel(state: AgentRunState): string {
    return STATE_LABEL[state];
  }

  protected renderCost(usd: number): string {
    return renderCost(usd);
  }

  protected durationOf(step: AgentRunStep): number {
    if (step.state === "running") {
      return step.since === undefined ? 0 : Math.max(0, this.end() - step.since);
    }
    return step.took ?? 0;
  }

  protected startedOf(step: AgentRunStep): number {
    const since = this.since();
    if (step.since !== undefined && since !== undefined) {
      return Math.max(0, step.since - since);
    }
    const previous = this.nonQueued().slice(0, this.nonQueued().indexOf(step));
    return previous.reduce((sum, entry) => sum + this.durationOf(entry), 0);
  }

  protected shareOf(step: AgentRunStep): number {
    const total = this.totalDuration();
    return Math.max(1, Math.round((Math.max(this.durationOf(step), 1) / total) * 100));
  }

  protected stateOf(step: AgentRunStep): string {
    return step.state === "running" ? "Running" : step.state === "failed" ? "Failed" : "Done";
  }

  protected kindLabel(step: AgentRunStep): string {
    return step.tool ?? KIND_LABEL[step.kind ?? "think"];
  }

  protected onPopoverChange(next: boolean): void {
    if (!next) this.closeInfo(true);
  }

  protected onCardKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      if (this.openInfo()) {
        event.preventDefault();
        this.closeInfo(true);
        return;
      }
      if (this.state() === "waiting" && event.target === event.currentTarget) {
        event.preventDefault();
        if (this.hasDecline()) this.onDecline.emit();
      }
      return;
    }
    if (
      event.key === "Enter" &&
      this.state() === "waiting" &&
      event.target === event.currentTarget &&
      !this.openInfo()
    ) {
      event.preventDefault();
      if (this.hasAllow()) this.onAllow.emit();
    }
  }

  protected closeInfo(returnFocus: boolean): void {
    const id = this.openInfo()?.id;
    this.openInfo.set(null);
    if (returnFocus && id) {
      const index = this.rows().findIndex((step) => step.id === id);
      this.hitRefs()[index]?.nativeElement.focus({ preventScroll: true });
    }
  }

  protected toggleInfo(id: string, from: "row" | "bar"): void {
    const previous = this.openInfo();
    this.openInfo.set(previous?.id === id ? null : { id, from });
  }

  protected focusEntry(id: string, scroll = false): void {
    this.hot.set(id);
    if (!scroll) return;
    const list = this.stepsRef()?.nativeElement;
    const row = this.rowRefs()[this.rows().findIndex((step) => step.id === id)]?.nativeElement;
    if (!list || !row) return;
    if (
      row.offsetTop >= list.scrollTop &&
      row.offsetTop + row.offsetHeight <= list.scrollTop + list.clientHeight
    ) {
      return;
    }
    list.scrollTo({
      top: row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2,
      behavior: "smooth",
    });
  }

  protected syncFade(): void {
    const element = this.stepsRef()?.nativeElement;
    if (!element) return;
    const top = element.scrollTop > 2;
    const bottom = element.scrollHeight - element.clientHeight - element.scrollTop > 2;
    this.fade.update((previous) =>
      previous.top === top && previous.bottom === bottom ? previous : { top, bottom },
    );
  }

  protected onStepsKeyDown(event: KeyboardEvent): void {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const element = event.currentTarget as HTMLElement;
    element.scrollBy({ top: event.key === "ArrowDown" ? 26 : -26 });
  }

  protected steerEmit(): void {
    if (this.state() === "paused") {
      this.onResume.emit();
    } else {
      this.onPause.emit();
    }
  }
}

let nextMonitorId = 0;
