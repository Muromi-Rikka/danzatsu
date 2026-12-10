import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { Button as UiButton } from "@ui-sdk/angular/button";
import { Radio as UiRadio, RadioGroup as UiRadioGroup } from "@ui-sdk/angular/radio";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/autonomy-dial/autonomy-dial.css";

export type AutonomyLevel = 0 | 1 | 2;
export type AgentActionRisk = "safe" | "risky" | "destructive";

export interface AgentAction {
  id: string;
  label: string;
  detail?: string;
  risk: AgentActionRisk;
  icon?: TemplateRef<unknown>;
}

export interface AutonomyDialProps {
  actions: AgentAction[];
  level?: AutonomyLevel;
  defaultLevel?: AutonomyLevel;
  onLevelChange?: (level: AutonomyLevel) => void;
  pinned?: string[];
  defaultPinned?: string[];
  onPinnedChange?: (pinned: string[]) => void;
  title?: string;
  subtitle?: string;
  className?: string;
}

const LEVELS = [
  { level: 0, label: "Always ask", note: "Nothing happens without your OK" },
  { level: 1, label: "If risky", note: "Safe actions run, risky ones wait for you" },
  { level: 2, label: "Full auto", note: "Everything runs, except what you locked" },
] as const;

const RISK_WORD: Record<AgentActionRisk, string> = {
  safe: "",
  risky: "Risky",
  destructive: "Destructive",
};

type RollDir = "up" | "down";

type KeyedAction = AgentAction & { key: string };

const ROW_EASE = "cubic-bezier(0.4, 0, 0.2, 1)";

let nextId = 0;

function clampLevel(value: unknown, fallback: AutonomyLevel): AutonomyLevel {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  if (rounded <= 0) return 0;
  return rounded >= 2 ? 2 : 1;
}

function motionEnabled(root: HTMLElement | null): boolean {
  if (!root || root.closest('[data-motion="off"]')) return false;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function slideRow(node: HTMLLIElement, offset: number, delay: number, timers: Set<number>) {
  node.style.transition = "none";
  node.style.transform = `translateY(${offset}px)`;
  node.style.zIndex = "2";
  void node.getBoundingClientRect();
  node.style.transition = `transform 420ms ${ROW_EASE} ${delay}ms`;
  node.style.transform = "none";
  let timer = 0;
  let cleared = false;
  const clear = (event?: TransitionEvent) => {
    if (cleared) return;
    if (event && (event.propertyName !== "transform" || event.target !== node)) return;
    cleared = true;
    node.removeEventListener("transitionend", clear);
    window.clearTimeout(timer);
    timers.delete(timer);
    node.style.transition = "";
    node.style.transform = "";
    node.style.zIndex = "";
  };
  node.addEventListener("transitionend", clear);
  timer = window.setTimeout(clear, 420 + delay + 60);
  timers.add(timer);
}

export function asksFirst(
  action: AgentAction,
  level: AutonomyLevel,
  pinned: readonly string[],
): boolean {
  if (pinned.includes(action.id)) return true;
  if (level === 0) return true;
  if (level === 1) return action.risk !== "safe";
  return false;
}

@Component({
  selector: "li[dz-autonomy-row]",
  imports: [NgTemplateOutlet, UiButton],
  host: {
    "[attr.data-row-key]": "action().key",
    "[attr.data-asks]": "asks() ? '' : null",
  },
  template: `
    <span class="ui-adlc__icon">
      @if (action().icon; as icon) {
        <ng-container *ngTemplateOutlet="icon" />
      } @else {
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="2.4" fill="currentColor" />
        </svg>
      }
    </span>
    <span class="ui-adlc__name">
      <span class="ui-adlc__line">
        <span class="ui-adlc__label" dir="auto" [attr.title]="action().label">{{
          action().label
        }}</span>
        @if (action().risk !== "safe") {
          <span class="ui-adlc__risk" [attr.data-risk]="action().risk">
            @if (action().risk === "destructive") {
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M5.92089 5.92089C8.15836 3.68342 9.2771 2.56468 10.5857 2.19562C11.5105 1.93479 12.4895 1.93479 13.4143 2.19562C14.7229 2.56468 15.8416 3.68342 18.0791 5.92089C20.3166 8.15836 21.4353 9.2771 21.8044 10.5857C22.0652 11.5105 22.0652 12.4895 21.8044 13.4143C21.4353 14.7229 20.3166 15.8416 18.0791 18.0791C15.8416 20.3166 14.7229 21.4353 13.4143 21.8044C12.4895 22.0652 11.5105 22.0652 10.5857 21.8044C9.2771 21.4353 8.15836 20.3166 5.92089 18.0791C3.68342 15.8416 2.56468 14.7229 2.19562 13.4143C1.93479 12.4895 1.93479 11.5105 2.19562 10.5857C2.56468 9.2771 3.68342 8.15836 5.92089 5.92089Z"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                />
                <path
                  d="M12 8V12"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                />
                <path
                  d="M12.125 15.75H12M12.25 15.75C12.25 15.8881 12.1381 16 12 16C11.8619 16 11.75 15.8881 11.75 15.75C11.75 15.6119 11.8619 15.5 12 15.5C12.1381 15.5 12.25 15.6119 12.25 15.75Z"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                />
              </svg>
            } @else {
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                />
                <path
                  d="M12 9V13"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                />
                <path
                  d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                />
              </svg>
            }
            {{ riskWord[action().risk] }}
          </span>
        }
      </span>
      @if (action().detail; as detail) {
        <span class="ui-adlc__detail">{{ detail }}</span>
      }
    </span>
    <button
      uiButton
      type="button"
      class="ui-adlc__pin"
      [attr.aria-pressed]="locked()"
      [attr.aria-label]="
        locked()
          ? action().label + ': always asks – unlock'
          : 'Always ask before: ' + action().label
      "
      [attr.title]="
        locked()
          ? 'Always asks – click to follow the dial again'
          : 'Always ask, whatever the dial says'
      "
      (action)="lock.emit(action().id)"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 14.5V17.5M13 14.5C13 15.0523 12.5523 15.5 12 15.5C11.4477 15.5 11 15.0523 11 14.5C11 13.9477 11.4477 13.5 12 13.5C12.5523 13.5 13 13.9477 13 14.5Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
        <path
          [attr.d]="
            locked()
              ? 'M7.5 9V6.5C7.5 4.01472 9.51472 2 12 2C13.9593 2 15.8664 3.25221 16.5 5'
              : 'M16.5 9V6.5C16.5 4.01472 14.4853 2 12 2C9.51471 2 7.49999 4.01472 7.49999 6.5V9'
          "
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
        <path
          d="M4.26781 18.8447C4.49269 20.515 5.87613 21.8235 7.55966 21.9009C8.97627 21.966 10.4153 22 12 22C13.5847 22 15.0237 21.966 16.4403 21.9009C18.1239 21.8235 19.5073 20.515 19.7322 18.8447C19.879 17.7547 20 16.6376 20 15.5C20 14.3624 19.879 13.2453 19.7322 12.1553C19.5073 10.485 18.1239 9.17649 16.4403 9.09909C15.0237 9.03397 13.5847 9 12 9C10.4153 9 8.97627 9.03397 7.55966 9.09909C5.87613 9.17649 4.49269 10.485 4.26781 12.1553C4.12104 13.2453 4 14.3624 4 15.5C4 16.6376 4.12104 17.7547 4.26781 18.8447Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
      </svg>
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AutonomyRow {
  readonly action = input.required<KeyedAction>();
  readonly asks = input(false);
  readonly locked = input(false);
  readonly lock = output<string>();

  protected readonly riskWord = RISK_WORD;
}

@Component({
  selector: "dz-autonomy-dial",
  imports: [UiRadioGroup, UiRadio, AutonomyRow],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div #root [attr.class]="rootClass()" [attr.data-level]="current()">
      <div class="ui-adlc__card">
        <header class="ui-adlc__head">
          <span class="ui-adlc__spark">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                fill="currentColor"
              />
              <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
            </svg>
          </span>
          <span class="ui-adlc__heading">
            <span class="ui-adlc__title" dir="auto" [attr.title]="title()">{{ title() }}</span>
            <span class="ui-adlc__sub" dir="auto" [attr.title]="subtitle()">{{ subtitle() }}</span>
          </span>
        </header>

        <div class="ui-adlc__levels">
          <div
            uiRadioGroup
            class="ui-adlc__segmented"
            aria-label="Autonomy"
            [attr.aria-describedby]="hintId"
            [loop]="false"
            [value]="groupValue()"
            (valueChange)="onRadioValue($event)"
          >
            @for (entry of levels; track entry.level) {
              <button
                uiRadio
                [value]="entry.value"
                [attr.data-level]="entry.level"
                class="ui-adlc__level"
              >
                {{ entry.label }}
              </button>
            }
          </div>
          <span class="ui-adlc__sr" [attr.id]="hintId">{{ levels[current()]?.note }}</span>
        </div>

        <div class="ui-adlc__groups">
          <section class="ui-adlc__group" [attr.aria-labelledby]="ownHeadId">
            <h4 class="ui-adlc__group-head" [attr.id]="ownHeadId">
              Runs on its own
              <span class="ui-adlc__count">
                @for (count of ownRoll(); track count) {
                  <span class="ui-adlc__roll" [attr.data-dir]="rollDir().own">{{ count }}</span>
                }
              </span>
            </h4>
            <ul class="ui-adlc__list">
              @if (ownCount() === 0) {
                <li class="ui-adlc__empty">Every action waits for you</li>
              } @else {
                @for (action of splits().own; track action.key) {
                  <li
                    dz-autonomy-row
                    class="ui-adlc__row"
                    [action]="action"
                    [locked]="lockIds().includes(action.id)"
                    (lock)="toggleLock($event)"
                  ></li>
                }
              }
            </ul>
          </section>

          <section class="ui-adlc__group" [attr.aria-labelledby]="askHeadId">
            <h4 class="ui-adlc__group-head" [attr.id]="askHeadId">
              Asks you first
              <span class="ui-adlc__count">
                @for (count of askRoll(); track count) {
                  <span class="ui-adlc__roll" [attr.data-dir]="rollDir().ask">{{ count }}</span>
                }
              </span>
            </h4>
            <ul class="ui-adlc__list">
              @if (askCount() === 0) {
                <li class="ui-adlc__empty">The agent runs everything itself</li>
              } @else {
                @for (action of splits().ask; track action.key) {
                  <li
                    dz-autonomy-row
                    class="ui-adlc__row"
                    [asks]="true"
                    [action]="action"
                    [locked]="lockIds().includes(action.id)"
                    (lock)="toggleLock($event)"
                  ></li>
                }
              }
            </ul>
          </section>
        </div>
      </div>

      <span class="ui-adlc__sr" aria-live="polite"
        >{{ levels[current()]?.label }}: {{ ownCount() }} on its own, {{ askCount() }} ask
        first</span
      >
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AutonomyDial {
  readonly actions = input<AgentAction[]>([]);
  readonly level = input<AutonomyLevel>();
  readonly defaultLevel = input<AutonomyLevel>();
  readonly pinned = input<string[]>();
  readonly defaultPinned = input<string[]>();
  readonly title = input("Agent permissions");
  readonly subtitle = input("What it may do without asking you");
  readonly className = input("");
  readonly onLevelChange = output<AutonomyLevel>();
  readonly onPinnedChange = output<string[]>();

  private readonly levelState = useChange<AutonomyLevel>(
    () => this.level(),
    () => clampLevel(undefined, this.defaultLevel() ?? 1),
  );
  private readonly pinState = useChange<string[]>(
    () => this.pinned(),
    () => {
      const pinned = this.defaultPinned();
      return Array.isArray(pinned) ? pinned : [];
    },
  );

  private readonly base = `dz-adlc-${nextId++}`;
  protected readonly hintId = `${this.base}-hint`;
  protected readonly ownHeadId = `${this.base}-own`;
  protected readonly askHeadId = `${this.base}-ask`;
  protected readonly levels = LEVELS.map((entry) => ({
    ...entry,
    value: String(entry.level),
  }));

  protected readonly current = computed(() => this.levelState.value());
  protected readonly lockIds = computed(() => this.pinState.value());
  protected readonly groupValue = computed(() => String(this.current()));
  protected readonly rootClass = computed(() => cn("ui-adlc", this.className()));

  private readonly list = computed<KeyedAction[]>(() => {
    const seen = new Map<string, number>();
    const keyed: KeyedAction[] = [];
    const actions = this.actions();
    for (const action of Array.isArray(actions) ? actions : []) {
      if (!action) continue;
      const id = action.id;
      const repeat = seen.get(id) ?? 0;
      seen.set(id, repeat + 1);
      keyed.push({
        id,
        label: action.label,
        detail: action.detail,
        risk: action.risk === "safe" || action.risk === "destructive" ? action.risk : "risky",
        icon: action.icon,
        key: repeat ? `${id}#${repeat}` : id,
      });
    }
    return keyed;
  });

  protected readonly splits = computed(() => {
    const own: KeyedAction[] = [];
    const ask: KeyedAction[] = [];
    for (const action of this.list()) {
      (asksFirst(action, this.current(), this.lockIds()) ? ask : own).push(action);
    }
    return { own, ask };
  });

  protected readonly ownCount = computed(() => this.splits().own.length);
  protected readonly askCount = computed(() => this.splits().ask.length);
  protected readonly ownRoll = computed(() => [this.ownCount()]);
  protected readonly askRoll = computed(() => [this.askCount()]);
  protected readonly rollDir = signal<{ own?: RollDir; ask?: RollDir }>({});

  private counts: { own: number; ask: number } | undefined;
  private readonly signature = computed(
    () =>
      `${this.splits()
        .own.map((action) => action.key)
        .join(",")}|${this.splits()
        .ask.map((action) => action.key)
        .join(",")}`,
  );
  private readonly rootRef = viewChild<ElementRef<HTMLDivElement>>("root");
  private readonly motionTimers = new Set<number>();
  private rowRects = new Map<string, DOMRect>();
  private lastSignature: string | undefined;

  constructor() {
    effect(() => {
      const own = this.ownCount();
      const ask = this.askCount();
      const prev = this.counts;
      if (!prev) {
        this.counts = { own, ask };
        return;
      }
      if (prev.own === own && prev.ask === ask) return;
      this.rollDir.set({
        own: prev.own === own ? undefined : own > prev.own ? "up" : "down",
        ask: prev.ask === ask ? undefined : ask > prev.ask ? "up" : "down",
      });
      this.counts = { own, ask };
    });

    afterRenderEffect(() => {
      const next = this.signature();
      const moved = this.lastSignature !== undefined && this.lastSignature !== next;
      this.lastSignature = next;
      const root = this.rootRef()?.nativeElement ?? null;
      const nodes = root ? [...root.querySelectorAll<HTMLLIElement>("li[data-row-key]")] : [];
      if (moved && motionEnabled(root)) {
        let stagger = 0;
        for (const node of nodes) {
          const key = node.getAttribute("data-row-key");
          const before = key === null ? undefined : this.rowRects.get(key);
          if (!before) continue;
          const offset = before.top - node.getBoundingClientRect().top;
          if (!Number.isFinite(offset) || Math.abs(offset) < 1) continue;
          slideRow(node, offset, stagger * 20, this.motionTimers);
          stagger += 1;
        }
      }
      const rects = new Map<string, DOMRect>();
      for (const node of nodes) {
        const key = node.getAttribute("data-row-key");
        if (key !== null) rects.set(key, node.getBoundingClientRect());
      }
      this.rowRects = rects;
    });

    inject(DestroyRef).onDestroy(() => {
      for (const timer of this.motionTimers) window.clearTimeout(timer);
      this.motionTimers.clear();
    });
  }

  protected choose(next: AutonomyLevel): void {
    const value = clampLevel(next, this.current());
    if (value === this.current()) return;
    this.levelState.set(value);
    this.onLevelChange.emit(value);
  }

  protected onRadioValue(next: string | null): void {
    this.choose(clampLevel(Number(next), this.current()));
  }

  protected toggleLock(id: string): void {
    const ids = this.lockIds();
    const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    this.pinState.set(next);
    this.onPinnedChange.emit(next);
  }
}
