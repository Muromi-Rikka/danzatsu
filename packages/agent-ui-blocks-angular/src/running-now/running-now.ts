import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import {
  Popover as UiPopover,
  PopoverContent as UiPopoverContent,
  PopoverTrigger as UiPopoverTrigger,
} from "@ui-sdk/angular/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/running-now/running-now.css";

export type RunningTaskState = "running" | "paused" | "needs-you" | "done";

export interface RunningTask {
  id: string;
  title: string;
  step: string;
  done: number;
  total: number;
  state: RunningTaskState;
}

export interface RunningNowLabels {
  title: string;
  running: string;
  attention: string;
  attentionOne: string;
  attentionBadge: string;
  paused: string;
  pausedCount: string;
  done: string;
  pause: string;
  resume: string;
  open: string;
  openAll: string;
  empty: string;
  idle: string;
}

export interface RunningNowProps {
  tasks?: RunningTask[];
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  onOpen?: (id: string) => void;
  onOpenAll?: () => void;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  labels?: Partial<RunningNowLabels>;
  className?: string;
}

const DEFAULT_LABELS: RunningNowLabels = {
  title: "Background tasks",
  running: "running",
  attention: "need you",
  attentionOne: "needs you",
  attentionBadge: "Needs you",
  paused: "paused",
  pausedCount: "paused",
  done: "done",
  pause: "Pause",
  resume: "Resume",
  open: "Open",
  openAll: "Open Tasks",
  empty: "No background tasks",
  idle: "No tasks running",
};

const NO_TASKS: RunningTask[] = [];

/* The pie's circumference, r = 2 in the 14 × 14 mark. */
const PIE = 2 * Math.PI * 2;
const SWAP_MS = 340;

function ringColor(task: RunningTask): string {
  if (task.state === "paused") return "var(--ui-rnc-muted)";
  if (task.state === "done") return "var(--ui-rnc-blue)";
  if (task.state === "needs-you") return "var(--ui-rnc-amber)";
  const share = task.total > 0 ? Math.min(1, task.done / task.total) : 0;
  if (share >= 0.75) return "var(--ui-rnc-teal)";
  if (share >= 0.34) return "var(--ui-rnc-amber)";
  return "var(--ui-rnc-orange)";
}

function ringFill(task: RunningTask): string {
  const share = task.total > 0 ? Math.min(1, task.done / task.total) : 0;
  return `${(share * PIE).toFixed(5)}, ${PIE.toFixed(5)}`;
}

const HOST = ":where(:host) { display: contents; }";

/*
 * Text that crossfades in place: the old line slides up and out while the new
 * one rises in, driven by the author CSS's ui-rnc-swap-in / ui-rnc-swap-out.
 */
@Component({
  selector: "dz-rnc-swap",
  styles: [HOST],
  template: `
    <span [attr.class]="wrapper()">
      @if (leaving() !== null) {
        <span
          [attr.class]="item()"
          data-out=""
          dir="auto"
          [attr.title]="title() === undefined ? null : leaving()"
          >{{ leaving() }}</span
        >
      }
      <span
        [attr.class]="item()"
        [attr.data-fresh]="fresh() ? '' : null"
        dir="auto"
        [attr.title]="title() === undefined ? null : shown()"
        >{{ shown() }}</span
      >
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunningSwap {
  readonly value = input.required<string>();
  readonly wrapper = input("");
  readonly item = input<string>();
  readonly title = input<string>();

  private readonly current = signal<string | null>(null);
  protected readonly leaving = signal<string | null>(null);
  protected readonly fresh = signal(false);
  protected readonly shown = computed(() => this.current() ?? this.value());

  constructor() {
    effect(() => {
      const value = this.value();
      const shown = untracked(() => this.current());
      if (shown === null) {
        this.current.set(value);
        return;
      }
      if (shown === value) return;
      this.leaving.set(shown);
      this.current.set(value);
      this.fresh.set(true);
    });
    effect((onCleanup) => {
      if (this.leaving() === null) return;
      const timer = window.setTimeout(() => {
        this.leaving.set(null);
        this.fresh.set(false);
      }, SWAP_MS);
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}

@Component({
  selector: "dz-running-now",
  imports: [UiPopover, UiPopoverContent, UiPopoverTrigger, RunningSwap],
  styles: [HOST],
  template: `
    <div
      #root
      uiPopover
      [attr.class]="rootClass()"
      [attr.data-align]="align()"
      [attr.data-open]="isOpen() ? '' : null"
      [attr.data-both]="both() ? '' : null"
      [attr.data-long]="long() ? '' : null"
      [open]="isOpen()"
      (openChange)="setOpen($event)"
      (keydown)="onRootKey($event)"
    >
      <p class="ui-rnc__sr" aria-live="polite">{{ announcement() }}</p>

      <div
        *uiPopoverContent="{ inline: true, keepMounted: true, initialFocus: initialFocusTarget }"
        class="ui-rnc__panel"
        role="dialog"
        [attr.aria-label]="text().title"
        tabindex="-1"
      >
        <div class="ui-rnc__head">
          <span class="ui-rnc__label">{{ text().title }}</span>
          <span class="ui-rnc__count">{{ tasks().length }}</span>
        </div>
        <div class="ui-rnc__body">
          @if (tasks().length === 0) {
            <p class="ui-rnc__empty">{{ text().empty }}</p>
          } @else {
            <ul class="ui-rnc__list">
              @for (task of tasks(); track task.id; let index = $index) {
                <li class="ui-rnc__row" [attr.data-state]="task.state" [attr.data-id]="task.id">
                  <button
                    type="button"
                    class="ui-rnc__main"
                    [attr.aria-label]="rowLabel(task)"
                    (focus)="rowFocused(task, index)"
                    (click)="openTask(task)"
                  >
                    <svg
                      class="ui-rnc__mark"
                      viewBox="0 0 14 14"
                      width="14"
                      height="14"
                      aria-hidden="true"
                      [attr.style]="styleText({ color: ringColor(task) })"
                    >
                      <circle
                        cx="7"
                        cy="7"
                        r="6"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                      ></circle>
                      <circle
                        class="ui-rnc__pie"
                        cx="7"
                        cy="7"
                        r="2"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="4"
                        transform="rotate(-90 7 7)"
                        [attr.style]="styleText({ 'stroke-dasharray': ringFill(task) })"
                      ></circle>
                    </svg>
                    <span class="ui-rnc__text">
                      <span class="ui-rnc__title" dir="auto" [attr.title]="task.title">{{
                        task.title
                      }}</span>
                      <dz-rnc-swap
                        [value]="task.step"
                        wrapper="ui-rnc__swap ui-rnc__step"
                        [title]="task.step"
                      />
                    </span>
                    @if (task.state === "needs-you") {
                      <span class="ui-rnc__badge">{{ text().attentionBadge }}</span>
                    } @else {
                      <span class="ui-rnc__steps">{{ task.done }}/{{ task.total }}</span>
                    }
                  </button>
                  <span class="ui-rnc__act">
                    @if (task.state === "running") {
                      <button
                        type="button"
                        class="ui-rnc__btn"
                        [attr.aria-label]="text().pause + ' ' + task.title"
                        [attr.title]="text().pause"
                        (click)="pauseTask(task)"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          aria-hidden="true"
                        >
                          <path
                            d="M4 7C4 5.59 4 4.88 4.44 4.44C4.88 4 5.59 4 7 4C8.41 4 9.12 4 9.56 4.44C10 4.88 10 5.59 10 7V17C10 18.41 10 19.12 9.56 19.56C9.12 20 8.41 20 7 20C5.59 20 4.88 20 4.44 19.56C4 19.12 4 18.41 4 17V7Z"
                          ></path>
                          <path
                            d="M14 7C14 5.59 14 4.88 14.44 4.44C14.88 4 15.59 4 17 4C18.41 4 19.12 4 19.56 4.44C20 4.88 20 5.59 20 7V17C20 18.41 20 19.12 19.56 19.56C19.12 20 18.41 20 17 20C15.59 20 14.88 20 14.44 19.56C14 19.12 14 18.41 14 17V7Z"
                          ></path>
                        </svg>
                      </button>
                    } @else if (task.state === "paused") {
                      <button
                        type="button"
                        class="ui-rnc__btn"
                        [attr.aria-label]="text().resume + ' ' + task.title"
                        [attr.title]="text().resume"
                        (click)="resumeTask(task)"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          aria-hidden="true"
                        >
                          <path
                            d="M18.89 12.85C18.54 14.19 16.87 15.14 13.53 17.04C10.3 18.87 8.68 19.79 7.38 19.42C6.84 19.27 6.35 18.98 5.96 18.58C5 17.61 5 15.74 5 12C5 8.26 5 6.39 5.96 5.42C6.35 5.02 6.84 4.73 7.38 4.58C8.68 4.21 10.3 5.13 13.53 6.96C16.87 8.86 18.54 9.81 18.89 11.15C19.04 11.71 19.04 12.29 18.89 12.85Z"
                          ></path>
                        </svg>
                      </button>
                    } @else if (task.state === "needs-you") {
                      <button
                        type="button"
                        class="ui-rnc__btn ui-rnc__btn--text"
                        [attr.aria-label]="openLabel(task)"
                        (click)="openTask(task)"
                      >
                        {{ text().open }}
                      </button>
                    } @else {
                      <span class="ui-rnc__btn" aria-hidden="true">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M4.5 12.5 9.5 17.5 19.5 6.5"></path>
                        </svg>
                      </span>
                    }
                  </span>
                </li>
              }
            </ul>
          }
        </div>
        @if (onOpenAll()) {
          <div class="ui-rnc__foot">
            <button type="button" class="ui-rnc__all" (click)="openAllTasks()">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M13.5 2H8.5C7.67 2 7 2.67 7 3.5C7 4.33 7.67 5 8.5 5H13.5C14.33 5 15 4.33 15 3.5C15 2.67 14.33 2 13.5 2Z"
                ></path>
                <path d="M7 15H10.43M7 11H15"></path>
                <path
                  d="M19 13.5V9.48C19 6.65 19 5.24 18.12 4.36C17.48 3.72 16.55 3.55 15 3.5M12 22L9 22C6.17 22 4.76 22 3.88 21.12C3 20.24 3 18.83 3 16L3 9.48C3 6.65 3 5.24 3.88 4.36C4.52 3.72 5.44 3.55 7 3.5"
                ></path>
                <path d="M14 20C14 20 15 20 16 22C16 22 18.17 17 21 16"></path>
              </svg>
              <span>{{ text().openAll }}</span>
              <svg
                class="ui-rnc__chev"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18"></path>
              </svg>
            </button>
          </div>
        }
      </div>

      <button
        uiPopoverTrigger
        type="button"
        class="ui-rnc__trigger"
        [attr.aria-label]="triggerLabel()"
        (keydown)="onTriggerKey($event)"
      >
        @if (counts().running > 0) {
          <span class="ui-rnc__part">
            <span
              class="ui-rnc__ring"
              [attr.data-idle]="counts().running === 0 ? '' : null"
              aria-hidden="true"
            ></span>
            <dz-rnc-swap
              [value]="counts().running.toString()"
              wrapper="ui-rnc__swap"
              item="ui-rnc__n"
            />
            <span class="ui-rnc__word">{{ text().running }}</span>
          </span>
        }
        @if (counts().running > 0 && counts().needs > 0) {
          <span class="ui-rnc__sep" aria-hidden="true">·</span>
        }
        @if (counts().needs > 0) {
          <span class="ui-rnc__part">
            <span class="ui-rnc__dot" aria-hidden="true"></span>
            <dz-rnc-swap
              [value]="counts().needs.toString()"
              wrapper="ui-rnc__swap"
              item="ui-rnc__n"
            />
            <span class="ui-rnc__word">{{
              counts().needs === 1 ? text().attentionOne : text().attention
            }}</span>
          </span>
        }
        @if (counts().running === 0 && counts().needs === 0 && counts().paused > 0) {
          <span class="ui-rnc__part">
            <dz-rnc-swap
              [value]="counts().paused.toString()"
              wrapper="ui-rnc__swap"
              item="ui-rnc__n"
            />
            <span class="ui-rnc__word">{{ text().pausedCount }}</span>
          </span>
        }
        @if (parts().length === 0) {
          <span class="ui-rnc__word">{{ text().idle }}</span>
        }
        <svg
          class="ui-rnc__chev"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18"></path>
        </svg>
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunningNow {
  readonly tasks = input<RunningTask[]>(NO_TASKS);
  readonly onPause = output<string>();
  readonly onResume = output<string>();
  readonly onOpen = output<string>();
  readonly onOpenAll = input<(() => void) | undefined>();
  readonly defaultOpen = input(false);
  readonly open = input<boolean>();
  readonly onOpenChange = output<boolean>();
  readonly align = input<"start" | "end">("end");
  readonly labels = input<Partial<RunningNowLabels>>({});
  readonly className = input("");
  readonly unstyled = input(false);

  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");
  private readonly store = useChange<boolean>(
    () => this.open(),
    this.defaultOpen(),
    (next) => this.onOpenChange.emit(next),
  );
  protected readonly isOpen = this.store.value;
  protected readonly text = computed<RunningNowLabels>(() => ({
    ...DEFAULT_LABELS,
    ...this.labels(),
  }));
  protected readonly counts = computed(() => {
    const items = this.tasks();
    return {
      running: items.filter((task) => task.state === "running").length,
      paused: items.filter((task) => task.state === "paused").length,
      needs: items.filter((task) => task.state === "needs-you").length,
    };
  });
  protected readonly parts = computed<string[]>(() => {
    const { running, needs, paused } = this.counts();
    const words = this.text();
    return [
      running > 0 ? `${running} ${words.running}` : "",
      needs > 0 ? `${needs} ${needs === 1 ? words.attentionOne : words.attention}` : "",
      paused > 0 ? `${paused} ${words.pausedCount}` : "",
    ].filter(Boolean);
  });
  protected readonly summary = computed(() =>
    this.parts().length > 0 ? this.parts().join(", ") : this.text().idle,
  );
  protected readonly both = computed(() => this.counts().running > 0 && this.counts().needs > 0);
  protected readonly long = computed(() =>
    this.tasks().some((task) => task.done >= 1000 || task.total >= 1000),
  );
  protected readonly triggerLabel = computed(() => `${this.text().title}: ${this.summary()}`);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-rnc", this.className()),
  );
  protected readonly announcement = signal("");

  private focusedId: string | null = null;
  private pendingFocus: number | null = null;
  private focusedIndex = 0;
  private readonly announced = new Map<string, RunningTaskState>();

  constructor() {
    effect(() => {
      const items = this.tasks();
      const words = this.text();
      const messages: string[] = [];
      for (const task of items) {
        const before = this.announced.get(task.id);
        if (before !== undefined && before !== task.state) {
          if (task.state === "needs-you") messages.push(`${task.title} ${words.attentionOne}`);
          if (task.state === "done") messages.push(`${task.title} ${words.done}`);
        }
      }
      this.announced.clear();
      for (const task of items) this.announced.set(task.id, task.state);
      if (messages.length === 0) return;
      this.announcement.set(messages.join(". "));
    });

    /* Focus never drops to the page: when the focused task leaves the list, land on its neighbour. */
    effect(() => {
      const items = this.tasks();
      if (!this.isOpen()) return;
      const id = this.focusedId;
      if (id === null) return;
      if (items.some((task) => task.id === id)) return;
      const list = this.mains();
      if (list.length === 0) return;
      const index = Math.min(this.focusedIndex, list.length - 1);
      this.focusedId = items[index]?.id ?? null;
      list[index]?.focus();
    });
  }

  protected setOpen(next: boolean): void {
    this.store.set(next);
  }

  protected pauseTask(task: RunningTask): void {
    this.onPause.emit(task.id);
  }

  protected resumeTask(task: RunningTask): void {
    this.onResume.emit(task.id);
  }

  protected openTask(task: RunningTask): void {
    this.onOpen.emit(task.id);
  }

  protected openAllTasks(): void {
    this.onOpenAll()?.();
  }

  protected rowFocused(task: RunningTask, index: number): void {
    this.focusedId = task.id;
    this.focusedIndex = index;
  }

  protected rowState(task: RunningTask): string {
    if (task.state === "needs-you") return this.text().attentionBadge;
    if (task.state === "paused" || task.state === "done") {
      return task.state.charAt(0).toUpperCase() + task.state.slice(1);
    }
    return this.text().running;
  }

  protected rowLabel(task: RunningTask): string {
    return `${task.title} – ${this.rowState(task)}. ${task.step}. ${task.done} of ${task.total} steps`;
  }

  protected openLabel(task: RunningTask): string {
    return `${this.text().open} ${task.title} – ${this.text().attentionBadge.toLowerCase()}`;
  }

  protected ringColor(task: RunningTask): string {
    return ringColor(task);
  }

  protected ringFill(task: RunningTask): string {
    return ringFill(task);
  }

  protected styleText(style: Record<string, string | number | undefined>): string {
    return cssText(style);
  }

  protected onRootKey(event: KeyboardEvent): void {
    if (!this.isOpen()) return;
    const list = this.mains();
    const active = document.activeElement;
    const index = active instanceof HTMLButtonElement ? list.indexOf(active) : -1;
    if (index === -1) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.focusRow(index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.focusRow(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      this.focusRow(0);
    } else if (event.key === "End") {
      event.preventDefault();
      this.focusRow(-1);
    }
  }

  protected onTriggerKey(event: KeyboardEvent): void {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      this.openList(event.key === "ArrowDown" ? 0 : -1);
    }
  }

  private mains(): HTMLButtonElement[] {
    const root = this.root()?.nativeElement;
    return root ? [...root.querySelectorAll<HTMLButtonElement>(".ui-rnc__main")] : [];
  }

  private focusRow(index: number): void {
    const list = this.mains();
    if (list.length === 0) return;
    list[(index + list.length) % list.length]?.focus();
  }

  private openList(index: number): void {
    this.pendingFocus = index;
    this.setOpen(true);
  }

  /* Arrow keys on the trigger ask the popover for the row to land on. */
  protected initialFocusTarget = (): HTMLElement | null => {
    const list = this.mains();
    if (list.length === 0) return null;
    const index = this.pendingFocus ?? 0;
    this.pendingFocus = null;
    return list[(index + list.length) % list.length] ?? null;
  };
}
