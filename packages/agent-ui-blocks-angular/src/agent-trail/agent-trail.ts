import { NgTemplateOutlet } from "@angular/common";
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  DestroyRef,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { cssText } from "../lib/css";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/agent-trail/agent-trail.css";

export type TrackStepState = "done" | "running" | "pending" | "waiting" | "failed" | "declined";

export interface TrackSubstep {
  id?: string;
  title: string;
  state?: "done" | "running" | "pending";
  detail?: string;
}

export interface TrackStep {
  id: string;
  title: string;
  state: TrackStepState;
  duration?: number | string;
  status?: string;
  startedAt?: number;
  gate?: boolean;
  tool?: { logo: TemplateRef<unknown>; name: string };
  substeps?: TrackSubstep[];
  ask?: string;
}

export interface AgentTrailLabels {
  title: string;
  running: string;
  approval: string;
  waiting: string;
  failed: string;
  declined: string;
  done: string;
  pending: string;
  empty: string;
  untitled: string;
  earlier: string;
  more: string;
  fewer: string;
  approve: string;
  decline: string;
}

export interface AgentTrailProps {
  steps: TrackStep[];
  title?: string;
  agent?: { name: string; logo?: TemplateRef<unknown> };
  expanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  onApprove?: (step: TrackStep) => void;
  onDecline?: (step: TrackStep) => void;
  now?: number;
  labels?: Partial<AgentTrailLabels>;
  className?: string;
}

const LABELS: AgentTrailLabels = {
  title: "Trail",
  running: "Running",
  approval: "Approval",
  waiting: "Needs you",
  failed: "Failed",
  declined: "Declined",
  done: "Done",
  pending: "Up next",
  empty: "No steps yet",
  untitled: "Untitled step",
  earlier: "earlier",
  more: "more",
  fewer: "fewer",
  approve: "Approve",
  decline: "Decline",
};

const BEND = "M9 0 C9 8 21 6 21 14";
const BEND_OUT = "M21 0 C21 8 9 6 9 14";
const BEND_HEAD = 14;
const LIGHT = 28;
const SLICE = 2;
const SUB_ROW_LIMIT = 5;
const FOLD_AT = 6;
const BEND_PATH = "M9 0 C9 8 21 6 21 14 L21 ";

const SLICES: readonly { k: number; style: string }[] = (() => {
  const out: { k: number; style: string }[] = [];
  for (let k = LIGHT; k >= SLICE; k -= SLICE) {
    out.push({
      k,
      style: cssText({
        "--k": k,
        opacity: (LIGHT - k + SLICE) / LIGHT,
        strokeDasharray: "2, 9999",
      }),
    });
  }
  return out;
})();

interface SubView {
  key: string;
  sub: TrackSubstep;
  state: "done" | "running" | "pending";
  title: string;
}

interface StepView {
  step: TrackStep;
  index: number;
  hasSubs: boolean;
  isOpen: boolean;
  previousOpen: boolean;
  kind: string;
  durationText: string;
  statusText: string;
  clock: string;
  label: string;
  titleText: string;
  toolName: string | undefined;
  toolLogo: TemplateRef<unknown> | null;
  dataIn: "on" | "off" | undefined;
  dataOut: "on" | "off" | undefined;
  dataAfterBranch: "true" | undefined;
  askOpen: boolean;
  folding: boolean;
  expandedAll: boolean;
  hiddenBefore: number;
  hiddenAfter: number;
  visible: SubView[];
  spark: { height: number; viewBox: string } | undefined;
  sparkStyle: string | undefined;
  subsId: string;
  askId: string;
}

let nextId = 0;

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-agent-trail",
  imports: [NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div #root [attr.class]="rootClass()">
      @if (title() || agent()) {
        <div class="ui-atrc__head">
          @if (title()) {
            <span class="ui-atrc__task" dir="auto" [attr.title]="title()">{{ title() }}</span>
          }
          @if (agent(); as info) {
            <span class="ui-atrc__agent" [attr.title]="info.name">
              @if (info.logo; as logo) {
                <span class="ui-atrc__logo" aria-hidden="true">
                  <ng-container *ngTemplateOutlet="logo" />
                </span>
              }
              <span class="ui-atrc__agent-name" dir="auto">{{ info.name }}</span>
            </span>
          }
          <span class="ui-atrc__count" [attr.aria-label]="doneLabel()">
            {{ doneCount() }}/{{ steps().length }}
          </span>
        </div>
      }

      <ol
        class="ui-atrc__list"
        [attr.aria-label]="title() ?? text().title"
        [attr.hidden]="steps().length === 0 ? '' : null"
      >
        @for (view of views(); track view.step.id; let index = $index) {
          <li
            class="ui-atrc__step"
            [attr.data-state]="view.step.state"
            [attr.data-open]="view.hasSubs && view.isOpen ? 'true' : null"
            [attr.data-in]="view.dataIn"
            [attr.data-out]="view.dataOut"
            [attr.data-after-branch]="view.dataAfterBranch"
            [attr.data-gate]="view.step.gate ? 'true' : null"
            [attr.aria-current]="view.step.state === 'running' ? 'step' : null"
          >
            @if (view.hasSubs) {
              <button
                type="button"
                class="ui-atrc__row"
                [attr.aria-expanded]="view.isOpen"
                [attr.aria-controls]="view.subsId"
                [attr.aria-label]="view.label"
                (click)="toggle(view.step.id)"
              >
                <ng-container
                  *ngTemplateOutlet="rowBody; context: { $implicit: view, chevron: true }"
                />
              </button>
            } @else {
              <div class="ui-atrc__row" role="group" [attr.aria-label]="view.label" tabindex="-1">
                <ng-container
                  *ngTemplateOutlet="rowBody; context: { $implicit: view, chevron: false }"
                />
              </div>
            }

            @if (view.hasSubs) {
              <span class="ui-atrc__wire" aria-hidden="true">
                <svg class="ui-atrc__bend" viewBox="0 0 28 14" width="28" height="14">
                  <path [attr.d]="BEND" />
                </svg>
                <span class="ui-atrc__spine"></span>
                <svg
                  class="ui-atrc__bend ui-atrc__bend--out"
                  viewBox="0 0 28 14"
                  width="28"
                  height="14"
                >
                  <path [attr.d]="BEND_OUT" />
                </svg>
              </span>
            }

            @if (view.hasSubs && view.isOpen && view.spark; as spark) {
              <svg
                class="ui-atrc__spark"
                [attr.viewBox]="spark.viewBox"
                width="28"
                [attr.height]="spark.height"
                aria-hidden="true"
                [attr.style]="view.sparkStyle"
              >
                <path class="ui-atrc__probe" [attr.d]="BEND_PATH + (spark.height - 2)" />
                @for (slice of slices; track slice.k) {
                  <path
                    class="ui-atrc__slice"
                    [attr.d]="BEND_PATH + (spark.height - 2)"
                    [attr.style]="slice.style"
                  />
                }
              </svg>
            }

            @if (view.hasSubs) {
              <div
                class="ui-atrc__subs"
                [id]="view.subsId"
                [attr.data-open]="view.isOpen ? 'true' : null"
                [attr.inert]="view.isOpen ? null : ''"
              >
                <ul class="ui-atrc__sublist">
                  @if (view.folding && view.hiddenBefore > 0) {
                    <li class="ui-atrc__sub ui-atrc__sub--fold">
                      <button
                        type="button"
                        class="ui-atrc__fold"
                        [attr.data-fold]="index"
                        (click)="toggleFold(view.step.id, index)"
                      >
                        <span class="ui-atrc__dot" aria-hidden="true"></span>
                        <span>+{{ view.hiddenBefore }} {{ text().earlier }}</span>
                      </button>
                    </li>
                  }
                  @for (entry of view.visible; track entry.key) {
                    <li
                      class="ui-atrc__sub"
                      [attr.data-state]="entry.state"
                      [attr.aria-current]="entry.state === 'running' ? 'step' : null"
                    >
                      <span class="ui-atrc__dot" aria-hidden="true"></span>
                      <span
                        class="ui-atrc__subtitle"
                        dir="auto"
                        [attr.title]="entry.title"
                        [attr.data-untitled]="entry.sub.title ? null : true"
                      >
                        {{ entry.title }}
                      </span>
                      @if (entry.sub.detail) {
                        <span class="ui-atrc__detail" dir="auto" [attr.title]="entry.sub.detail">
                          {{ entry.sub.detail }}
                        </span>
                      }
                    </li>
                  }
                  @if (view.folding && view.hiddenAfter > 0) {
                    <li class="ui-atrc__sub ui-atrc__sub--fold">
                      <button
                        type="button"
                        class="ui-atrc__fold"
                        [attr.data-fold]="index"
                        (click)="toggleFold(view.step.id, index)"
                      >
                        <span class="ui-atrc__dot" aria-hidden="true"></span>
                        <span>+{{ view.hiddenAfter }} {{ text().more }}</span>
                      </button>
                    </li>
                  }
                  @if (view.expandedAll && (view.step.substeps?.length ?? 0) > 6) {
                    <li class="ui-atrc__sub ui-atrc__sub--fold">
                      <button
                        type="button"
                        class="ui-atrc__fold"
                        [attr.data-fold]="index"
                        aria-expanded="true"
                        (click)="toggleFold(view.step.id, index)"
                      >
                        <span class="ui-atrc__dot" aria-hidden="true"></span>
                        <span>Show {{ text().fewer }}</span>
                      </button>
                    </li>
                  }
                </ul>
              </div>
            }

            @if (canAnswer(view.step)) {
              <div
                class="ui-atrc__ask"
                [id]="view.askId"
                [attr.data-open]="view.askOpen ? 'true' : null"
                (keydown)="onAskKeyDown($event, view.step.id, index)"
              >
                <div class="ui-atrc__ask-in">
                  @if (view.step.ask) {
                    <p class="ui-atrc__ask-text">{{ view.step.ask }}</p>
                  }
                  <div class="ui-atrc__ask-actions">
                    <button
                      type="button"
                      class="ui-atrc__ask-btn"
                      data-approve=""
                      (click)="approve(view.step)"
                    >
                      {{ text().approve }}
                    </button>
                    <button type="button" class="ui-atrc__ask-btn" (click)="decline(view.step)">
                      {{ text().decline }}
                    </button>
                  </div>
                </div>
              </div>
            }
          </li>
        }
      </ol>

      @if (steps().length === 0) {
        <p class="ui-atrc__empty">{{ text().empty }}</p>
      }

      <span class="ui-atrc__sr" role="status" aria-live="polite">{{ announce() }}</span>
    </div>

    <ng-template #rowBody let-view let-withChevron="chevron">
      @if (view.kind === "pending") {
        <span class="ui-atrc__mark" data-kind="pending"></span>
      } @else {
        <span class="ui-atrc__mark" [attr.data-kind]="view.kind" aria-hidden="true">
          @switch (view.kind) {
            @case ("done") {
              <svg viewBox="0 0 16 16" width="16" height="16">
                <path d="M5 8.3L7 10.2L11 6" [attr.pathLength]="1" />
              </svg>
            }
            @case ("running") {
              <svg viewBox="0 0 16 16" width="16" height="16">
                <circle class="ui-atrc__track" cx="8" cy="8" r="6.25" />
                <circle class="ui-atrc__arc" cx="8" cy="8" r="6.25" [attr.pathLength]="40" />
              </svg>
            }
            @case ("gate") {
              <svg viewBox="0 0 16 16" width="16" height="16">
                <circle cx="8" cy="8" r="6.25" />
              </svg>
            }
            @case ("waiting") {
              <svg viewBox="0 0 16 16" width="16" height="16">
                <path d="M6.4 5.7v4.6M9.6 5.7v4.6" />
              </svg>
            }
            @case ("failed") {
              <svg viewBox="0 0 16 16" width="16" height="16">
                <path d="M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2" />
              </svg>
            }
            @case ("declined") {
              <svg viewBox="0 0 16 16" width="16" height="16">
                <path d="M5.2 8h5.6" />
              </svg>
            }
          }
        </span>
      }
      @if (view.toolLogo; as logo) {
        <span class="ui-atrc__tool ui-atrc__logo" [attr.title]="view.toolName" aria-hidden="true">
          <ng-container *ngTemplateOutlet="logo" />
        </span>
      }
      <span
        class="ui-atrc__title"
        dir="auto"
        [attr.title]="view.titleText"
        [attr.data-untitled]="view.step.title ? null : true"
      >
        {{ view.titleText }}
      </span>
      @if (withChevron) {
        <svg
          class="ui-atrc__chev"
          viewBox="0 0 24 24"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" />
        </svg>
      }
      <span class="ui-atrc__meta">
        @switch (view.step.state) {
          @case ("running") {
            <span class="ui-atrc__live">
              @if (view.step.status) {
                <span class="ui-atrc__status" dir="auto" [attr.title]="view.step.status">
                  {{ view.step.status }}
                </span>
              }
              @if (view.clock) {
                <span class="ui-atrc__clock" dir="auto">{{ view.clock }}</span>
              }
            </span>
          }
          @case ("done") {
            @if (view.durationText) {
              <span class="ui-atrc__time" dir="auto">{{ view.durationText }}</span>
            }
          }
          @case ("failed") {
            <span class="ui-atrc__fail" dir="auto">{{ text().failed }}</span>
            @if (view.durationText) {
              <span class="ui-atrc__time" dir="auto">{{ view.durationText }}</span>
            }
          }
          @case ("declined") {
            <span class="ui-atrc__declined" dir="auto">{{ text().declined }}</span>
          }
          @case ("waiting") {
            @if (canAnswer(view.step)) {
              <button
                type="button"
                class="ui-atrc__needs ui-atrc__badge"
                [attr.aria-expanded]="view.askOpen"
                [attr.aria-controls]="view.askId"
                (click)="toggleAsk(view.step.id, view.index)"
              >
                {{ text().waiting }}
                <svg
                  viewBox="0 0 24 24"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" />
                </svg>
              </button>
            } @else {
              <span class="ui-atrc__badge" dir="auto" [attr.title]="text().waiting">
                {{ text().waiting }}
              </span>
            }
          }
          @default {
            @if (view.step.gate) {
              <span class="ui-atrc__badge" dir="auto" [attr.title]="text().approval">
                {{ text().approval }}
              </span>
            }
          }
        }
      </span>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentTrail {
  readonly steps = input<TrackStep[]>([]);
  readonly title = input<string>();
  readonly agent = input<{ name: string; logo?: TemplateRef<unknown> }>();
  readonly expanded = input<string[]>();
  readonly onExpandedChange = output<string[]>();
  readonly onApprove = output<TrackStep>();
  readonly onDecline = output<TrackStep>();
  readonly now = input<number>();
  readonly labels = input<Partial<AgentTrailLabels>>();
  readonly className = input("");

  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");

  protected readonly BEND = BEND;
  protected readonly BEND_OUT = BEND_OUT;
  protected readonly BEND_PATH = BEND_PATH;
  protected readonly slices = SLICES;
  protected readonly uid = `dz-atrc-${nextId++}`;
  protected readonly text = computed<AgentTrailLabels>(() => ({ ...LABELS, ...this.labels() }));
  protected readonly rootClass = computed(() => cn("ui-atrc", this.className()));

  private readonly runningId = computed(
    () => this.steps().find((step) => step.state === "running")?.id,
  );
  private readonly internalOpen = signal<string[] | null>(null);
  protected readonly open = computed(() => {
    const given = this.expanded();
    if (given !== undefined) return given;
    const internal = this.internalOpen();
    if (internal !== null) return internal;
    const running = this.runningId();
    return running ? [running] : [];
  });

  private readonly showing = signal<Record<string, boolean>>({});
  private readonly answering = signal<string | null>(null);
  protected readonly announce = signal("");
  private readonly lights = signal<Record<string, { height: number; len: number }>>({});
  private readonly states = new Map<string, TrackStepState>();
  private foldFocus: number | null = null;

  protected readonly doneCount = computed(
    () => this.steps().filter((step) => step.state === "done").length,
  );
  protected readonly doneLabel = computed(
    () => `${this.doneCount()} of ${this.steps().length} steps done`,
  );
  private readonly live = computed(() =>
    this.steps().some((step) => step.state === "running" && step.startedAt !== undefined),
  );
  private readonly clock = useNow(
    () => this.live(),
    () => this.now(),
  );

  constructor() {
    effect(() => {
      const text = this.text();
      const next = new Map<string, TrackStepState>();
      let message = "";
      for (const step of this.steps()) {
        next.set(step.id, step.state);
        const before = this.states.get(step.id);
        if (before === undefined || before === step.state) continue;
        if (step.state !== "done" && step.state !== "failed" && step.state !== "waiting") continue;
        const label =
          step.state === "failed"
            ? text.failed
            : step.state === "waiting"
              ? text.waiting
              : text.done;
        message = `${step.title || text.untitled} – ${label}`;
      }
      this.states.clear();
      for (const [id, state] of next) this.states.set(id, state);
      if (message) this.announce.set(message);
    });

    afterRenderEffect(() => {
      const root = this.root()?.nativeElement;
      this.steps();
      this.open();
      if (root) this.measure(root);
    });

    afterNextRender(
      () => {
        const root = this.root()?.nativeElement;
        if (!root) return;
        const observer = new ResizeObserver(() => {
          const element = this.root()?.nativeElement;
          if (element) this.measure(element);
        });
        observer.observe(root);
        this.destroyRef.onDestroy(() => observer.disconnect());
      },
      { injector: this.injector },
    );
  }

  protected readonly views = computed<StepView[]>(() => {
    const text = this.text();
    const steps = this.steps();
    const open = this.open();
    const showing = this.showing();
    const answering = this.answering();
    const lights = this.lights();
    const now = this.clock();

    return steps.map((step, index) => {
      const sub = step.substeps ?? [];
      const hasSubs = sub.length > 0;
      const isOpen = open.includes(step.id);
      const previous = steps[index - 1];
      const next = steps[index + 1];
      const previousOpen = previous
        ? open.includes(previous.id) && (previous.substeps?.length ?? 0) > 0
        : false;
      const runningIndex = sub.findIndex((entry) => (entry.state ?? "done") === "running");
      const expandedAll = showing[step.id] ?? false;
      const folding = hasSubs && !expandedAll && sub.length > FOLD_AT;
      let start = 0;
      if (folding) {
        const anchor = runningIndex < 0 ? 0 : runningIndex;
        start = Math.min(Math.max(0, anchor - 2), sub.length - SUB_ROW_LIMIT);
      }
      const spaced = folding ? sub.slice(start, start + SUB_ROW_LIMIT) : sub;
      const hiddenBefore = start;
      const hiddenAfter = sub.length - start - spaced.length;
      const kind = step.state === "pending" ? (step.gate ? "gate" : "pending") : step.state;
      const durationText =
        step.duration === undefined
          ? ""
          : typeof step.duration === "number"
            ? formatDuration(step.duration)
            : step.duration;
      const statusText =
        step.state === "running"
          ? (step.status ?? text.running)
          : step.state === "waiting"
            ? text.waiting
            : step.state === "failed"
              ? text.failed
              : step.state === "declined"
                ? text.declined
                : step.state === "done"
                  ? text.done
                  : step.gate
                    ? text.approval
                    : text.pending;
      const stepClock =
        step.state === "running" && step.startedAt !== undefined
          ? formatDuration(Math.max(0, now - step.startedAt))
          : "";
      const label = `${step.title || text.untitled}${step.tool ? ` (${step.tool.name})` : ""} – ${statusText}${
        step.state === "done" && durationText ? `, ${durationText}` : ""
      }`;
      const light = lights[step.id];
      const visible: SubView[] = spaced.map((entry, offset) => ({
        key: entry.id ?? `${step.id}-${start + offset}`,
        sub: entry,
        state: entry.state ?? "done",
        title: entry.title || text.untitled,
      }));

      return {
        step,
        index,
        hasSubs,
        isOpen,
        previousOpen,
        kind,
        durationText,
        statusText,
        clock: stepClock,
        label,
        titleText: step.title || text.untitled,
        toolName: step.tool?.name,
        toolLogo: step.tool?.logo ?? null,
        dataIn: previous
          ? step.state === "done" || step.state === "running" || step.state === "failed"
            ? "on"
            : "off"
          : undefined,
        dataOut: next
          ? isOpen
            ? "off"
            : next.state === "done" || next.state === "running" || next.state === "failed"
              ? "on"
              : "off"
          : undefined,
        dataAfterBranch: previousOpen ? "true" : undefined,
        askOpen: answering === step.id,
        folding,
        expandedAll,
        hiddenBefore,
        hiddenAfter,
        visible,
        spark: light ? { height: light.height, viewBox: `0 0 28 ${light.height}` } : undefined,
        sparkStyle: light ? cssText({ "--len": light.len, "--tail": LIGHT }) : undefined,
        subsId: `${this.uid}-${index}`,
        askId: `${this.uid}-${index}-ask`,
      };
    });
  });

  protected canAnswer(step: TrackStep): boolean {
    return step.state === "waiting";
  }

  protected toggle(id: string): void {
    const current = this.open();
    const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
    this.internalOpen.set(next);
    this.onExpandedChange.emit(next);
  }

  protected toggleFold(id: string, index: number): void {
    this.foldFocus = index;
    this.showing.update((current) => ({ ...current, [id]: !current[id] }));
    afterNextRender(
      () => {
        const at = this.foldFocus;
        if (at === null) return;
        this.foldFocus = null;
        this.root()?.nativeElement.querySelector<HTMLButtonElement>(`[data-fold="${at}"]`)?.focus();
      },
      { injector: this.injector },
    );
  }

  protected toggleAsk(id: string, index: number): void {
    if (this.answering() === id) {
      this.answering.set(null);
      return;
    }
    this.answering.set(id);
    afterNextRender(
      () => {
        this.root()
          ?.nativeElement.querySelector<HTMLElement>(`#${this.uid}-${index}-ask [data-approve]`)
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  protected onAskKeyDown(event: KeyboardEvent, id: string, index: number): void {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    this.answering.set(null);
    afterNextRender(
      () => {
        this.root()
          ?.nativeElement.querySelector<HTMLElement>(`[aria-controls="${this.uid}-${index}-ask"]`)
          ?.focus();
      },
      { injector: this.injector },
    );
  }

  protected approve(step: TrackStep): void {
    this.answering.set(null);
    this.onApprove.emit(step);
  }

  protected decline(step: TrackStep): void {
    this.answering.set(null);
    this.onDecline.emit(step);
  }

  private measure(root: HTMLElement): void {
    const items = root.querySelectorAll<HTMLElement>(".ui-atrc__list > .ui-atrc__step");
    const next: Record<string, { height: number; len: number }> = {};
    const openSet = new Set(this.open());
    const steps = this.steps();
    items.forEach((item, index) => {
      const step = steps[index];
      if (!step || !openSet.has(step.id)) return;
      const row = item.querySelector<HTMLElement>(".ui-atrc__row");
      const dot = item.querySelector<HTMLElement>('.ui-atrc__sub[data-state="running"]');
      if (!row || !dot || dot.offsetHeight === 0) return;
      const top = row.offsetHeight / 2 + 8;
      const end = dot.offsetTop + dot.offsetHeight / 2 - top;
      if (!(end > BEND_HEAD)) return;
      const height = Math.round(end) + 2;
      const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
      probe.setAttribute("d", `${BEND_PATH}${height - 2}`);
      const total = typeof probe.getTotalLength === "function" ? probe.getTotalLength() : 0;
      if (!(total > 0)) return;
      next[step.id] = { height, len: Math.round(total) };
    });
    this.lights.update((previous) => {
      const keys = Object.keys(next);
      const same =
        keys.length === Object.keys(previous).length &&
        keys.every((key) => {
          const before = previous[key];
          const after = next[key];
          return (
            before !== undefined &&
            after !== undefined &&
            before.height === after.height &&
            before.len === after.len
          );
        });
      return same ? previous : next;
    });
  }
}
